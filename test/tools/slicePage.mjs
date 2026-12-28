//剖面於真瀏覽器測試共用: 編UMD, 起本機伺服器(只聽127.0.0.1)與無頭瀏覽器, 並於頁內提供讀取畫布像素之函數
//畫布像素一律於getInst().render()返回之同一段同步程式內讀取, 不受幀時序影響; 模型座標之點以繪製所用之相機投影為像素
import assert from 'assert'
import fs from 'fs'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import launchBrowser from 'w-package-tools-e2e/src/launchBrowser.mjs'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'
import { genStlUrl, getBox } from './sliceScene.mjs'


let dirRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')


let html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<script src="/vue.min.js"></script>
<script src="/w-threejs-vue.umd.js"></script>
</head>
<body style="margin:0; padding:0; background:#fff;">
<div id="app">
    <w-threejs-vue v-if="show" ref="thr" :opt="opt" @init="onEvt('init')" @error="onErr" @click-mesh="(msg) => clicks.push(msg.name)" @warn="(msg) => warns.push(msg)" @change-slices="(slices, msg) => changes.push({ slices, done: msg.done })" @change-slice-panel="(msg) => panels.push(msg)"></w-threejs-vue>
</div>
<script>
Vue.component('w-threejs-vue', window['w-threejs-vue'])
window.vm = new Vue({
    el: '#app',
    data: function() {
        return { show: true, events: [], errors: [], warns: [], clicks: [], changes: [], panels: [], opt: window.__opt }
    },
    methods: {
        onEvt: function(name) {
            this.events.push(name)
        },
        onErr: function(err) {
            this.errors.push(String(err && err.message || err))
        },
    },
})
</script>
</body>
</html>
`


//initPage, 於頁面任何腳本之前執行: three建立場景與繪圖器時會對__THREE_DEVTOOLS__發observe, 藉此取得(元件未對外公開), 並定義讀取函數
let initPage = ({ opt, box }) => {
    window.__opt = opt
    window.__box = box
    window.__THREE_DEVTOOLS__ = new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => {
        let o = e.detail
        if (o.isScene) {
            window.__scene = o
            o.onBeforeRender = (renderer, scene, camera) => {
                window.__renderer = renderer
                window.__camera = camera
            }
        }
    })
    window.__inst = () => window.vm.$refs.thr.getInst()

    //toWorld, 模型座標換為世界座標, 以第一個模型之範圍盒求換算
    let toWorld = (p) => {
        let mesh = null
        window.__scene.traverse((o) => {
            if (mesh === null && o.isMesh && o.name) {
                mesh = o
            }
        })
        let { min, max } = mesh.geometry.boundingBox
        let [lo, hi] = [min.toArray(), max.toArray()]
        let { min: a, max: b } = window.__box
        let k = [0, 1, 2].reduce((r, i) => b[i] - a[i] > b[r] - a[r] ? i : r, 0)
        let s = (hi[k] - lo[k]) / (b[k] - a[k])
        return p.map((v, i) => (v - (a[i] + b[i]) / 2) * s + (lo[i] + hi[i]) / 2)
    }

    //toPixel, 模型座標換為畫布像素
    window.__toPixel = (p) => {
        let camera = window.__camera
        let canvas = window.__renderer.domElement
        let v = window.__scene.position.clone().set(...toWorld(p)).project(camera)
        return [(v.x + 1) / 2 * canvas.width, (1 - v.y) / 2 * canvas.height]
    }

    //shot, 立即繪製並取回畫布之全部像素
    window.__shot = () => {
        window.__inst().render()
        let canvas = window.__renderer.domElement
        let cx = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true })
        cx.drawImage(canvas, 0, 0)
        return cx.getImageData(0, 0, canvas.width, canvas.height)
    }

    //read, 立即繪製並讀取各點(模型座標)之顏色; 點在畫布外者拋錯, 否則會讀到鄰列之像素
    window.__read = (ps) => {
        let { data, width, height } = window.__shot()
        return ps.map((p) => {
            let [x, y] = window.__toPixel(p).map(Math.floor)
            if (!(x >= 0 && x < width && y >= 0 && y < height)) {
                throw new Error(`point ${p} is outside the canvas at ${x},${y}`)
            }
            return [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)]
        })
    }
}


/**
 * 建立剖面測試頁
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.dir 輸入中介資料夾路徑, 供放置所編之UMD, close時刪除
 * @param {Object} opt.models 輸入各模型, 鍵為名稱, 值為三角形陣列(soup)
 * @param {Function} [opt.init=null] 輸入於頁面任何腳本之前執行之函數
 * @returns {Promise} 回傳Promise, resolve回傳{ open, close }
 */
let createSlicePage = async({ dir, models, init = null }) => {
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
        ['/w-threejs-vue.umd.js', ['application/javascript', fs.readFileSync(path.join(dir, 'w-threejs-vue.umd.js'))]],
        ['/vue.min.js', ['application/javascript', fs.readFileSync(path.join(dirRoot, 'node_modules', 'vue', 'dist', 'vue.min.js'))]],
    ])
    for (let [name, soup] of Object.entries(models)) {
        files.set(`/${name}.stl`, ['application/octet-stream', Buffer.from(genStlUrl(soup).split(',')[1], 'base64')])
    }
    let server = http.createServer((req, res) => {
        let file = files.get(req.url)
        res.statusCode = file ? 200 : 404
        res.setHeader('content-type', file ? file[0] : 'text/plain')
        res.end(file ? file[1] : 'not found')
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

    //getBrowser, 取得瀏覽器, 用到才啟動: 預設之無頭瀏覽器不顯示原生捲軸, 依其寬度分支之元件只會走寬度為0者, 故isBar為true者另起一個顯示捲軸之瀏覽器
    let browsers = new Map()
    let getBrowser = (isBar) => {
        if (!browsers.has(isBar)) {
            browsers.set(isBar, launchBrowser({
                args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
                ...(isBar ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}),
            }))
        }
        return browsers.get(isBar)
    }
    await getBrowser(false)

    /**
     * 開啟新頁並等待init
     *
     * @param {Array} items 輸入各模型[名稱, 顏色]
     * @param {Object} [opt={}] 輸入併入元件opt之設定
     * @param {Object} [viewport={ width: 700, height: 520 }] 輸入視窗尺寸
     * @param {Object} [optPage={}] 輸入頁面之設定
     * @param {Boolean} [optPage.isBar=false] 輸入是否顯示捲軸
     * @param {Boolean} [optPage.hasTouch=false] 輸入是否為有觸控之環境
     * @returns {Promise} 回傳Promise, resolve回傳{ page, errs, close }, errs為頁面錯誤
     */
    let open = async(items, opt = {}, viewport = { width: 700, height: 520 }, { isBar = false, hasTouch = false } = {}) => {
        let browser = await getBrowser(isBar)
        let ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch })
        let errs = []
        try {
            await ctx.addInitScript(initPage, {
                opt: {
                    width: 640,
                    height: 480,
                    useAxis: false,
                    useHelperAxes: false,
                    useHelperGrid: false,
                    useLiteRender: false, //無頭瀏覽器為軟體繪圖, 不指定即自動精簡
                    ...opt,
                    items: items.map(([name, color]) => ({ url: `/${name}.stl`, name, color })),
                },
                box: getBox(models[items[0][0]]),
            })
            if (init !== null) {
                await ctx.addInitScript(init)
            }
            let page = await ctx.newPage()
            page.on('pageerror', (e) => errs.push(`[pageerror] ${e.message}`))
            page.on('console', (m) => {
                if (m.type() === 'error') {
                    errs.push(`[console.error] ${m.text()}`)
                }
            })
            await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' })
            await page.waitForFunction(() => window.vm.events.includes('init') || window.vm.errors.length > 0, null, { timeout: 60000 })
            assert.deepStrictEqual(await page.evaluate(() => window.vm.errors), [])
            return { page, errs, close: () => ctx.close() }
        }
        catch (err) {
            await ctx.close()
            throw err
        }
    }

    let close = async() => {
        for (let browser of browsers.values()) {
            await (await browser).close()
        }
        await new Promise((resolve) => server.close(resolve))
        fs.rmSync(dir, { recursive: true, force: true })
    }

    return { open, close }
}


export default createSlicePage
