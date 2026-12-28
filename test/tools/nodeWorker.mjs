//以Node之worker_threads執行瀏覽器用之Worker產物(src/js/*.wk.umd.js): 提供產物所用之window、Worker, 使產物內嵌之程式於另一執行緒真正執行
//只模擬產物用到之成員; 瀏覽器之內容安全性原則與頁面來源之差異須以真瀏覽器驗(見e2e-lite)
import { resolveObjectURL } from 'buffer'
import { Worker as NodeThread } from 'worker_threads'


//shim, 於執行緒內先執行, 將worker_threads之訊息介面換為瀏覽器Worker之介面
let genShim = (extra) => `
let { parentPort } = require('worker_threads')
globalThis.self = globalThis
self.postMessage = (d) => parentPort.postMessage(d)
parentPort.on('message', (data) => self.onmessage({ data }))
${extra}
`


//workers, 所建立者: { terminated }
let workers = []
let extra = ''


class Worker {

    constructor(url) {
        this.terminated = false
        workers.push(this)
        this.thread = resolveObjectURL(url).text().then((code) => {
            if (this.terminated) {
                return null
            }
            let t = new NodeThread(genShim(extra) + code, { eval: true })
            t.on('message', (data) => this.onmessage({ data }))
            t.on('error', (err) => this.onerror(err))
            return t
        })
    }

    postMessage(data) {
        let d = structuredClone(data)
        this.thread.then((t) => t && t.postMessage(d))
    }

    terminate() {
        this.terminated = true
        this.thread.then((t) => t && t.terminate())
    }

}


//installWorker, 掛上window與Worker, 回傳還原函數
let installWorker = () => {
    let olds = ['window', 'Worker'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    let set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
    set('window', { document: {}, URL })
    set('Worker', Worker)
    return () => {
        for (let [k, d] of olds) {
            delete globalThis[k]
            if (d) {
                Object.defineProperty(globalThis, k, d)
            }
        }
    }
}


//loadProduct, 載入產物, 回傳其產生執行緒之函數; 須先installWorker(產物於匯入當下判定環境)
let loadProduct = async(name) => {
    let mod = await import(`${new URL(`../../src/js/${name}.wk.umd.js`, import.meta.url).href}?node`)
    return mod.default
}


//setExtra, 其後所建立之執行緒先執行code, 供模擬不支援WebAssembly等環境
let setExtra = (code) => {
    extra = code
}


export {
    workers,
    installWorker,
    loadProduct,
    setExtra
}
