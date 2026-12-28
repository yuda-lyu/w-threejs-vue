import createWorkerRunner, { createQueue } from './createWorkerRunner.mjs'
import { confWorker } from './plot3dOpts.mjs'


let queue = createQueue(confWorker.numLoadMax)


let loadGen = async() => {
    let mod = await import(/* webpackChunkName: "w-threejs-vue-worker-load" */ './workerLoad.wk.umd.js')
    return mod.default
}


//createLoadCalc, 產生一個圖台載入模型檔時之計算函數: 大於門檻者以背景執行緒計算, 不能使用時改以主執行緒由同一份已下載之內容計算, 首次改用時呼叫onFallback
let createLoadCalc = (onFallback, gen = loadGen) => {
    let runner = createWorkerRunner(gen, queue)
    let isTold = false

    //calc, kind為stl或vtp, u8為檔案內容, calcMain為主執行緒之計算函數; 檔案內容有錯者不重算, 直接以原訊息拋出
    return async(kind, u8, calcMain, signal) => {
        if (u8.length < confWorker.sizeMin[kind]) {
            return calcMain(u8)
        }
        let r = await runner.run([kind, u8], { size: u8.length, signal })
        if (r === null) {
            if (!isTold) {
                isTold = true
                onFallback()
            }
            return calcMain(u8)
        }
        let { data, message } = r.value
        if (message !== undefined) {
            throw new Error(message)
        }
        return data
    }
}


export default createLoadCalc
