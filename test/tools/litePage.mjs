//精簡繪圖與背景載入於真瀏覽器測試共用: 編UMD, 起本機伺服器(只聽127.0.0.1)與無頭瀏覽器(軟體繪圖), 可指定頁面之內容安全性原則
//頁面不用行內腳本, Vue用不含樣板編譯之版本, 使各種內容安全性原則皆用同一份頁面
import fs from 'fs'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import launchBrowser from 'w-package-tools-e2e/src/launchBrowser.mjs'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'


let dirRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')


let html = '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0"><script src="/vue.js"></script><script src="/umd.js"></script><script src="/main.js"></script></body></html>'
let main = `
let el = document.createElement('div')
document.body.appendChild(el)
window.vm = new Vue({
    el,
    data: { opt: window.__opt },
    render: function(h) {
        return h(window['w-threejs-vue'], { ref: 'thr', props: { opt: this.opt }, on: {
            init: () => window.__evs.push(['init']),
            warn: (msg) => window.__evs.push(['warn', msg]),
            error: (err) => window.__evs.push(['error', err.message]),
        } })
    },
})
`


//initPage, 於頁面任何腳本之前執行: 取得three之場景與繪圖器(元件未對外公開), 記錄各次繪製、各執行緒與各WebGL緩衝
let initPage = ({ opt, hasWorker }) => {
    window.__opt = opt
    window.__evs = []
    window.__rejects = []
    window.addEventListener('unhandledrejection', (e) => window.__rejects.push(String((e.reason && e.reason.message) || e.reason)))

    //__workers, 所起與尚未終止之執行緒數
    window.__workers = { made: 0, live: 0 }
    class CountedWorker extends window.Worker {

        constructor(...args) {
            super(...args)
            window.__workers.made++
            window.__workers.live++
        }

        terminate() {
            window.__workers.live--
            super.terminate()
        }

    }
    window.Worker = hasWorker ? CountedWorker : undefined

    //__buffers, 尚未釋放之WebGL緩衝數
    window.__buffers = 0
    let gl = window.WebGL2RenderingContext.prototype
    let { createBuffer, deleteBuffer } = gl
    gl.createBuffer = function() {
        window.__buffers++
        return createBuffer.call(this)
    }
    gl.deleteBuffer = function(b) {
        window.__buffers--
        return deleteBuffer.call(this, b)
    }

    window.__THREE_DEVTOOLS__ = new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => {
        if (e.detail.isScene) {
            window.__scene = e.detail
            window.__scene.onBeforeRender = onDraw
        }
    })
    window.__inst = () => window.vm.$refs.thr.getInst()
    let pick = (fun) => {
        let rs = []
        window.__scene.traverse((o) => fun(o) && rs.push(o))
        return rs
    }
    window.__meshs = () => pick((o) => o.isMesh && o.name)
    window.__labels = () => pick((o) => o.isCSS2DObject).map((o) => [o.element.textContent, o.element.style.zIndex])

    //__draws, 各次繪製: ns為各模型之三角形數, caps為切面等未命名者之三角形數, t為時刻, at為場景內固定一點(不在旋轉中心)之畫面位置px
    window.__draws = []
    let count = (o) => (o.geometry.getIndex() || o.geometry.getAttribute('position')).count / 3
    let onDraw = (renderer, scene, camera) => {
        window.__renderer = renderer
        window.__camera = camera
        let { x, y } = scene.position.clone().set(0.3, 0.2, 0.1).project(camera)
        let { clientWidth, clientHeight } = renderer.domElement
        window.__draws.push({
            at: [(x + 1) / 2 * clientWidth, (1 - y) / 2 * clientHeight],
            ns: window.__meshs().map(count),
            caps: pick((o) => o.isMesh && !o.name && o.visible).map(count),
            t: performance.now(),
        })
    }

    //__still, 等至ms毫秒內沒有繪製, 回傳繪製總數
    window.__still = (ms) => new Promise((resolve) => {
        let from = performance.now()
        let check = () => {
            let n = window.__draws.length
            if (performance.now() - Math.max(from, n > 0 ? window.__draws[n - 1].t : 0) > ms) {
                resolve(n)
                return
            }
            setTimeout(check, 30)
        }
        check()
    })

    //__sha, 各模型之頂點與索引之型別、長度與雜湊
    window.__sha = () => {
        let hex = async(ta) => {
            let d = await window.crypto.subtle.digest('SHA-256', ta.slice().buffer)
            return `${ta.constructor.name}:${ta.length}:${[...new Uint8Array(d)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
        }
        return Promise.all(window.__meshs().map(async(m) => [await hex(m.geometry.getAttribute('position').array), await hex(m.geometry.getIndex().array)]))
    }
}


/**
 * 建立測試頁
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.dir 輸入中介資料夾路徑, 供放置所編之UMD, close時刪除
 * @param {Object} opt.models 輸入各模型檔, 鍵為檔名, 值為內容
 * @returns {Promise} 回傳Promise, resolve回傳{ open, close }
 */
let createLitePage = async({ dir, models }) => {
    await rollupFiles({
        fns: 'WThreejsVue.vue',
        fdSrc: path.join(dirRoot, 'src', 'components') + '/',
        fdTar: dir,
        format: 'umd',
        nameDistType: 'kebabCase',
        globals: {},
        external: [],
        bLog: false,
    })
    let files = new Map([
        ['/', ['text/html; charset=utf-8', Buffer.from(html)]],
        ['/umd.js', ['application/javascript', fs.readFileSync(path.join(dir, 'w-threejs-vue.umd.js'))]],
        ['/vue.js', ['application/javascript', fs.readFileSync(path.join(dirRoot, 'node_modules', 'vue', 'dist', 'vue.runtime.min.js'))]],
        ['/main.js', ['application/javascript', Buffer.from(main)]],
        ...Object.entries(models).map(([name, b]) => [`/${name}`, ['application/octet-stream', b]]),
    ])
    let csp = null //目前頁面之內容安全性原則
    let hits = [] //各檔之請求
    let server = http.createServer((req, res) => {
        let file = files.get(req.url)
        hits.push(req.url)
        res.statusCode = file ? 200 : 404
        res.setHeader('content-type', file ? file[0] : 'text/plain')
        if (req.url === '/' && csp !== null) {
            res.setHeader('content-security-policy', csp)
        }
        res.end(file ? file[1] : 'not found')
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    let browser = await launchBrowser({
        args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    })

    //toItems, 由檔名產生opt.items
    let toItems = (names) => names.map((name, i) => ({ url: `/${name}`, type: name.slice(-3), name: `m${i}`, color: ['#d65c5c', '#5c8cd6', '#8cd65c'][i % 3] }))

    /**
     * 開啟新頁並等待init
     *
     * @param {Array} names 輸入各模型之檔名
     * @param {Object} [opt={}] 輸入併入元件opt之設定
     * @param {Object} [optPage={}] 輸入頁面之設定
     * @param {String} [optPage.csp=null] 輸入內容安全性原則
     * @param {Boolean} [optPage.hasWorker=true] 輸入頁面是否有Worker
     * @param {Boolean} [optPage.hasTouch=false] 輸入是否為有觸控之環境
     * @returns {Promise} 回傳Promise, resolve回傳{ page, errs, close, count }, errs為頁面錯誤, count為某檔之請求數
     */
    let open = async(names, opt = {}, { csp: cspPage = null, hasWorker = true, hasTouch = false } = {}) => {
        csp = cspPage
        let from = hits.length
        let ctx = await browser.newContext({ viewport: { width: 680, height: 520 }, deviceScaleFactor: 1, hasTouch })
        let errs = []
        try {
            await ctx.addInitScript(initPage, { opt: { width: 640, height: 480, ...opt, items: toItems(names) }, hasWorker })
            let page = await ctx.newPage()
            page.on('pageerror', (e) => errs.push(`[pageerror] ${e.message}`))
            page.on('console', (m) => {
                if (m.type() === 'error') {
                    errs.push(`[console.error] ${m.text()}`)
                }
            })
            await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' })
            await page.waitForFunction(() => window.__evs.some((e) => e[0] !== 'warn'), null, { timeout: 60000 })
            return {
                page,
                errs,
                close: () => ctx.close(),
                count: (name) => hits.slice(from).filter((u) => u === `/${name}`).length,
            }
        }
        catch (err) {
            await ctx.close()
            throw err
        }
    }

    let close = async() => {
        await browser.close()
        await new Promise((resolve) => server.close(resolve))
        fs.rmSync(dir, { recursive: true, force: true })
    }

    return { open, close, toItems }
}


export default createLitePage
