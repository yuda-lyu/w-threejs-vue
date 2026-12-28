import get from 'lodash-es/get.js'
import isfun from 'wsemi/src/isfun.mjs'
import pmQueue from 'wsemi/src/pmQueue.mjs'
import { confWorker } from './plot3dOpts.mjs'


//createQueue, 產生限制同時執行個數之佇列, 整頁共用一個
let createQueue = (numMax) => pmQueue(numMax)


//calcTimeout, 一次計算之時限(ms), 隨送入之位元組數增加
let calcTimeout = (size) => confWorker.timeout + size / 1e7 * confWorker.timeoutPer10MB


//waitAbort, signal中止時reject之Promise與解除監聽之函數, 供排隊中之計算立即結束
let waitAbort = (signal) => {
    let onAbort = () => {}
    let pm = new Promise((resolve, reject) => {
        onAbort = () => reject(signal.reason)
    })
    if (signal) {
        signal.addEventListener('abort', onAbort)
    }
    return {
        pm,
        off: () => {
            if (signal) {
                signal.removeEventListener('abort', onAbort)
            }
        },
    }
}


//createWorkerRunner, 產生以背景執行緒計算之函數, 每次計算起一個執行緒, 不論結果如何皆於結束時終止
//loadGen為取得執行緒產生函數(rollupWorkerCore之工廠)之非同步函數, queue為createQueue所產生
let createWorkerRunner = (loadGen, queue) => {

    //numFail, 連續失敗次數, 達上限後不再嘗試
    let numFail = 0
    let isDown = () => numFail >= confWorker.numFailMax

    //exec, 起一個執行緒計算一次; 不能建立、拋錯、逾時、中止者reject
    let exec = (args, size, signal) => new Promise((resolve, reject) => {
        let worker = null
        let ended = false
        let end = (fun, v) => {
            if (ended) {
                return
            }
            ended = true
            clearTimeout(timer)
            wait.off()
            if (worker !== null) {
                worker.terminate()
            }
            fun(v)
        }
        let timer = setTimeout(() => {
            end(reject, new Error('worker timeout'))
        }, calcTimeout(size))
        let wait = waitAbort(signal)
        wait.pm.catch((err) => {
            end(reject, err)
        })
        let start = async() => {
            let gen = await loadGen()
            if (ended) { //等待期間已逾時或中止者不再起
                return
            }
            worker = gen()
            worker.on('error', (err) => { //由本函數改以主執行緒計算, 不使其成為頁面之未處理錯誤
                if (isfun(get(err, 'preventDefault'))) {
                    err.preventDefault()
                }
            })
            end(resolve, await worker.main(...args))
        }
        start()
            .catch((err) => {
                end(reject, err)
            })
    })

    //run, 計算一次, 回傳{ value }, 未能以背景執行緒算出者(含先前已停用)回傳null; opt.size為送入之位元組數, opt.signal中止時以其reason拋出
    let run = async(args, opt = {}) => {
        let size = get(opt, 'size', 0)
        let signal = get(opt, 'signal', null)
        let wait = waitAbort(signal)
        let task = async() => {
            if (isDown() || get(signal, 'aborted') === true) { //排隊期間已停用或中止者不再起
                return null
            }
            try {
                let value = await exec(args, size, signal)
                if (!isDown()) { //已停用者不因先前起跑者之成功而恢復
                    numFail = 0
                }
                return { value }
            }
            catch (err) {
                if (get(signal, 'aborted') !== true) { //中止不算失敗
                    numFail++
                }
                return null
            }
        }
        try {
            if (signal) {
                signal.throwIfAborted()
            }
            return await Promise.race([queue(task), wait.pm])
        }
        finally {
            wait.off()
            args = null //排隊中被中止者, 其工作至排到前仍留在佇列, 故先放掉所送之內容
        }
    }

    return { run }
}


export {
    createQueue,
    calcTimeout
}

export default createWorkerRunner
