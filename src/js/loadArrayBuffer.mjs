import get from 'lodash-es/get.js'
import clamp from 'lodash-es/clamp.js'
import isfun from 'wsemi/src/isfun.mjs'


//genEmitProg, 產生回報進度之函數, 內容為{ url, loaded, total, prog }, total未知時為0且prog為null; 壓縮傳輸時loaded為解壓後之量而可大於total, 故prog限於0～100
let genEmitProg = (url, onProgress) => {
    return (loaded, total) => {
        if (!isfun(onProgress)) {
            return
        }
        onProgress({
            url,
            loaded,
            total,
            prog: total > 0 ? clamp((loaded / total) * 100, 0, 100) : null,
        })
    }
}


//loadByXhr, 以XMLHttpRequest下載
let loadByXhr = (url, opt = {}) => {
    let signal = get(opt, 'signal')
    let genErr = get(opt, 'genErr')
    let emitProg = genEmitProg(url, get(opt, 'onProgress'))

    return new Promise((resolve, reject) => {
        let xhr = new XMLHttpRequest()

        //中止, 完成後須移除監聽
        let onAbort = () => {
            xhr.abort()
        }
        let done = (fun, v) => {
            if (signal) {
                signal.removeEventListener('abort', onAbort)
            }
            fun(v)
        }

        xhr.open('GET', url, true)
        xhr.responseType = 'arraybuffer'
        xhr.onprogress = (evt) => {
            emitProg(evt.loaded || 0, evt.total || 0)
        }
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                done(resolve, xhr.response)
                return
            }
            done(reject, genErr({ status: xhr.status, statusText: xhr.statusText, url: xhr.responseURL }))
        }
        xhr.onerror = () => {
            done(reject, genErr(null))
        }
        xhr.onabort = () => {
            done(reject, get(signal, 'reason'))
        }
        if (signal) {
            signal.addEventListener('abort', onAbort)
        }
        xhr.send()
    })
}


//loadByFetch, 以fetch下載, 逐段讀取並回報進度
let loadByFetch = async(url, opt = {}) => {
    let signal = get(opt, 'signal')
    let genErr = get(opt, 'genErr')
    let emitProg = genEmitProg(url, get(opt, 'onProgress'))

    let res = await fetch(url, { signal })
    if (!res.ok && res.status !== 0) { //非http協定者之狀態碼可為0
        throw genErr(res)
    }

    //reader
    let total = Number(res.headers.get('X-File-Size') || res.headers.get('Content-Length')) || 0
    if (!res.body || !isfun(res.body.getReader)) {
        return res.arrayBuffer()
    }
    let reader = res.body.getReader()

    //read
    let chunks = []
    let loaded = 0
    for (;;) {
        let { done, value } = await reader.read()
        if (done) {
            break
        }
        chunks.push(value)
        loaded += value.byteLength
        emitProg(loaded, total)
    }

    //merge
    let u8 = new Uint8Array(loaded)
    let n = 0
    for (let chunk of chunks) {
        u8.set(chunk, n)
        n += chunk.byteLength
    }
    return u8.buffer
}


//loadArrayBuffer, 下載為ArrayBuffer
//opt.useXhr為是否優先使用XMLHttpRequest; opt.genErr由回應({ status, statusText, url }, 連線失敗為null)產生錯誤物件; opt.signal中止時以其reason拋出
let loadArrayBuffer = async(url, opt = {}) => {
    let signal = get(opt, 'signal')
    if (signal) {
        signal.throwIfAborted()
    }
    let load = get(opt, 'useXhr') === true && typeof XMLHttpRequest === 'function' ? loadByXhr : loadByFetch
    let buffer = await load(url, opt)
    if (signal) {
        signal.throwIfAborted() //下載完成與中止同時發生時, 不再解析
    }
    return buffer
}


export default loadArrayBuffer
