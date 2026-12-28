import assert from 'assert'
import fs from 'fs'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import captureStable from 'w-package-tools-e2e/src/captureStable.mjs'
import launchBrowser from 'w-package-tools-e2e/src/launchBrowser.mjs'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R07(three渲染與生命週期於真瀏覽器之行為)、R10(設定鍵只在設定表定義一次)
//本檔為語意斷言之煙霧測試(起頁, 真滑鼠拖曳/滾輪, 設定更新與點選, 元件銷毀後釋放WebGL), 未使用pixel標準圖(不新增標準圖)
//測試中介資料(建置之UMD)置於test/_tmp/e2e-render-smoke/, 測完刪除; 不使用./tmp


let dirTest = path.dirname(fileURLToPath(import.meta.url))
let dirRoot = path.resolve(dirTest, '..')
let dirCase = path.join(dirTest, '_tmp', 'e2e-render-smoke')
let dirDist = path.join(dirCase, 'dist')
let fpDist = path.join(dirDist, 'w-threejs-vue.umd.js')
let fpVue = path.join(dirRoot, 'node_modules', 'vue', 'dist', 'vue.min.js')


//二進位STL立方體(邊長100, 中心於原點), 12個三角形, 供光影層次判讀
let makeCubeStl = () => {
    let s = 50
    let v = (x, y, z) => [x * s, y * s, z * s]
    //每個面: 法向 + 兩個三角形(逆時針)
    let faces = [
        { n: [1, 0, 0], q: [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)] },
        { n: [-1, 0, 0], q: [v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)] },
        { n: [0, 1, 0], q: [v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)] },
        { n: [0, -1, 0], q: [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)] },
        { n: [0, 0, 1], q: [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)] },
        { n: [0, 0, -1], q: [v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), v(1, -1, -1)] },
    ]
    let tris = []
    for (let f of faces) {
        tris.push([f.n, f.q[0], f.q[1], f.q[2]])
        tris.push([f.n, f.q[0], f.q[2], f.q[3]])
    }
    let buf = Buffer.alloc(80 + 4 + 50 * tris.length)
    buf.writeUInt32LE(tris.length, 80)
    tris.forEach((t, i) => {
        let o = 84 + 50 * i
        let vals = [...t[0], ...t[1], ...t[2], ...t[3]]
        vals.forEach((x, j) => buf.writeFloatLE(x, o + 4 * j))
    })
    return buf
}


let htmlHarness = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<script src="/vue.min.js"></script>
<script src="/w-threejs-vue.umd.js"></script>
</head>
<body style="margin:0; padding:0; background:#fff;">
<div id="app" style="padding:20px;">
    <w-threejs-vue v-if="show" ref="thr" :opt="opt" @init="onEvt('init')" @error="onErr" @dispose="onEvt('dispose')" @click-mesh="onEvt('click-mesh')" @warn="onWarn"></w-threejs-vue>
</div>
<script>
window.__events = []
window.__errors = []
window.__warns = []
Vue.component('w-threejs-vue', window['w-threejs-vue'])
window.vm = new Vue({
    el: '#app',
    data: function() {
        return {
            show: true,
            opt: Object.assign({
                width: 640,
                height: 480,
                useLiteRender: false, //無頭瀏覽器為軟體繪圖, 不指定即自動精簡
                items: [
                    { url: '/cube.stl', name: 'Cube', color: 'rgba(214, 92, 92, 1)' },
                ],
            }, window.__optExtra || {}),
        }
    },
    methods: {
        onEvt: function(name) {
            window.__events.push(name)
        },
        onErr: function(err) {
            window.__errors.push(String(err && err.message || err))
        },
        onWarn: function(msg) {
            window.__warns.push(msg)
        },
    },
})
</script>
</body>
</html>
`


//於頁內以canvas解碼PNG截圖並統計像素(本檔不直接匯入未宣告之PNG解碼套件; 解碼不做色彩轉換、不預乘alpha, 讀回值即PNG之像素值)
//colors: [{ rgb, tol }], 回傳各項之「顏色接近目標色(rgb距離<tol)之像素數」; b有給時另回傳「任一通道(R,G,B)差>16之像素數」及兩張之寬高
let analyzePng = (page, a, colors, b) => page.evaluate(async({ a, colors, b }) => {
    let dec = async(b64) => {
        let bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
        let cx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true })
        cx.drawImage(bmp, 0, 0)
        return cx.getImageData(0, 0, bmp.width, bmp.height)
    }
    let ia = await dec(a)
    let d = ia.data
    let r = { w: ia.width, h: ia.height, nColors: [] }
    for (let { rgb, tol } of colors) {
        let n = 0
        for (let i = 0; i < d.length; i += 4) {
            let dr = d[i] - rgb[0]
            let dg = d[i + 1] - rgb[1]
            let db = d[i + 2] - rgb[2]
            if (Math.sqrt(dr * dr + dg * dg + db * db) < tol) {
                n++
            }
        }
        r.nColors.push(n)
    }
    if (b) {
        let ib = await dec(b)
        r.wB = ib.width
        r.hB = ib.height
        let e = ib.data
        let n = 0
        if (ib.width === ia.width && ib.height === ia.height) {
            for (let i = 0; i < d.length; i += 4) {
                if (Math.abs(d[i] - e[i]) > 16 || Math.abs(d[i + 1] - e[i + 1]) > 16 || Math.abs(d[i + 2] - e[i + 2]) > 16) {
                    n++
                }
            }
        }
        r.nDiff = n
    }
    return r
}, { a: a.toString('base64'), colors, b: b ? b.toString('base64') : null })


describe('e2e-render-smoke', function() {

    this.timeout(180000)

    let server = null
    let baseUrl = ''
    let browser = null
    let closed = false //after是否已執行
    let ctx = null
    let page = null
    let errs = []

    //連續兩張相同視為畫面穩定(camera-controls有平滑過渡): 共用函數captureStable(連拍至相鄰兩張位元組相同, 30次仍未穩定即拋錯), 回傳PNG之Buffer
    let settle = async() => {
        let box = await page.locator('canvas').first().boundingBox()
        let clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.width), height: Math.ceil(box.height) }
        return captureStable(page, { initialWaitMs: 0, intervalMs: 300, maxRetries: 30, strict: true, shotOpts: { fullPage: false, clip } })
    }

    //統計截圖中顏色接近目標色(rgb距離<tol)之像素數
    let countColor = async(buf, rgb, tol) => {
        let r = await analyzePng(page, buf, [{ rgb, tol }])
        return r.nColors[0]
    }

    //統計兩張截圖中任一通道差>16之像素數(尺寸須相同)
    let countDiff = async(a, b) => {
        let r = await analyzePng(page, a, [], b)
        assert.strictEqual(r.w, r.wB)
        assert.strictEqual(r.h, r.hB)
        return r.nDiff
    }

    //opt: 併入harness之opt; initScript: 於頁面任何腳本之前執行; onPage: 開啟網址之前執行, 供攔截請求
    let open = async(dpr, { opt = null, initScript = null, onPage = null } = {}) => {
        errs = []
        ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: dpr })
        if (opt) {
            await ctx.addInitScript((o) => {
                window.__optExtra = o
            }, opt)
        }
        if (initScript) {
            await ctx.addInitScript(initScript)
        }
        page = await ctx.newPage()
        page.on('pageerror', (e) => errs.push('[pageerror] ' + String((e && e.message) || e)))
        page.on('console', (m) => {
            if (m.type() === 'error') {
                errs.push('[console.error] ' + m.text())
            }
        })
        if (onPage) {
            await onPage()
        }
        await page.goto(`${baseUrl}/`, { waitUntil: 'load' })
        await page.waitForFunction(() => window.__events.includes('init'), null, { timeout: 60000 })
    }

    let setup = async() => {

        //建置UMD(同toolg/gDistRollupComps.mjs設定, 輸出至測試中介資料夾)
        fs.mkdirSync(dirCase, { recursive: true })
        await rollupFiles({
            fns: 'WThreejsVue.vue',
            fdSrc: path.join(dirRoot, 'src', 'components') + '/',
            fdTar: dirDist,
            format: 'umd',
            nameDistType: 'kebabCase',
            globals: {},
            external: [],
            bLog: false,
        })
        if (closed) {
            return
        }
        assert.ok(fs.existsSync(fpDist), 'UMD建置失敗')

        //server
        let stl = makeCubeStl()
        let umd = fs.readFileSync(fpDist)
        let vue = fs.readFileSync(fpVue)
        let s = http.createServer((req, res) => {
            let u = req.url.split('?')[0]
            if (u === '/') {
                res.setHeader('content-type', 'text/html; charset=utf-8')
                res.end(htmlHarness)
            }
            else if (u === '/w-threejs-vue.umd.js') {
                res.setHeader('content-type', 'application/javascript')
                res.end(umd)
            }
            else if (u === '/vue.min.js') {
                res.setHeader('content-type', 'application/javascript')
                res.end(vue)
            }
            else if (u === '/cube.stl') {
                res.setHeader('content-type', 'application/octet-stream')
                res.end(stl)
            }
            else {
                res.statusCode = 404
                res.end('not found')
            }
        })
        await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
        server = s
        baseUrl = `http://127.0.0.1:${server.address().port}`

        //browser: 確定性渲染旗標(launchBrowser)另加軟體WebGL旗標, 無頭
        browser = await launchBrowser({
            args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
        })

    }

    //cleanup, 關閉已開啟之瀏覽器與伺服器並刪除中介資料, 可重複呼叫
    let cleanup = async() => {
        let b = browser
        let s = server
        browser = null
        server = null
        if (b) {
            await b.close()
        }
        if (s) {
            await new Promise((resolve) => s.close(resolve))
        }
        fs.rmSync(dirCase, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.join(dirTest, '_tmp')) //空才刪
        }
        catch (err) {}
    }

    before(async function() {
        try {
            await setup()
        }
        finally {
            if (closed) { //本鉤子逾時後mocha即執行after, 而setup仍在執行, 其後所開者由此關閉, 否則mocha不結束
                await cleanup()
            }
        }
    })

    afterEach(async function() {
        if (ctx) {
            await ctx.close()
            ctx = null
            page = null
        }
    })

    after(async function() {
        closed = true
        await cleanup()
    })

    describe('設定更新與點選', function() {

        //頁面任何腳本之前掛鉤: 記錄最後一次上傳至WebGL之projectionMatrix(相機未對外公開, 由投影矩陣反算視角)
        let hookProjection = () => {
            let names = new WeakMap()
            for (let C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
                if (!C) {
                    continue
                }
                let getLoc = C.prototype.getUniformLocation
                C.prototype.getUniformLocation = function(program, name) {
                    let loc = getLoc.call(this, program, name)
                    if (loc) {
                        names.set(loc, name)
                    }
                    return loc
                }
                let m4 = C.prototype.uniformMatrix4fv
                C.prototype.uniformMatrix4fv = function(loc, transpose, data, ...rest) {
                    if (names.get(loc) === 'projectionMatrix') {
                        window.__proj = Array.from(data).slice(0, 16)
                    }
                    return m4.call(this, loc, transpose, data, ...rest)
                }
            }
        }

        //由投影矩陣反算相機視角(度): 元件以setViewOffset將視區中心上移, 垂直縮放項m[5]=(1-m[9])/tan(fov/2)
        let waitFov = async(fov) => {
            await page.waitForFunction((fov) => {
                let m = window.__proj
                return Boolean(m) && Math.abs(2 * Math.atan((1 - m[9]) / m[5]) * 180 / Math.PI - fov) < 0.01
            }, fov, { timeout: 30000 })
        }

        //x軸刻度標籤(以專用顏色辨識)之DOM元素數
        let waitTickLabels = async(n) => {
            await page.waitForFunction((n) => {
                return Array.from(document.querySelectorAll('div')).filter((d) => d.style.color === 'rgb(1, 2, 3)').length === n
            }, n, { timeout: 30000 })
        }

        //checkTickLabels, x軸刻度標籤之數值: 外框為立方體之範圍球(邊長100, 中心於原點, 半徑50√3)之兩端, 其間等分, 4個側邊相同
        let checkTickLabels = async(n) => {
            let texts = await page.evaluate(() => Array.from(document.querySelectorAll('div')).filter((d) => d.style.color === 'rgb(1, 2, 3)').map((d) => Number(d.textContent)))
            let r = 50 * Math.sqrt(3)
            let wants = Array.from({ length: n * 4 }, (v, i) => Math.round(-r + Math.floor(i / 4) * 2 * r / (n - 1)) + 0)
            assert.deepStrictEqual(texts.sort((a, b) => a - b), wants)
        }

        it('[R17] axisXTickNum由5改為刪鍵後, X軸刻度標籤數回到預設11之數量; 各標籤為其刻度位置之座標', async function() {

            //spec: 更新時刪鍵回到預設值; X軸刻度標籤於4個側邊各繪axisXTickNum個, 預設11即44個; 標籤為該刻度位置所對應之原始座標
            await open(1, { opt: { useAxis: true, axisXTickLabelColor: 'rgb(1, 2, 3)' } })
            await waitTickLabels(44)
            await checkTickLabels(11)

            await page.evaluate(() => window.vm.$set(window.vm.opt, 'axisXTickNum', 5))
            await waitTickLabels(20)
            await checkTickLabels(5)

            await page.evaluate(() => window.vm.$delete(window.vm.opt, 'axisXTickNum'))
            await waitTickLabels(44)
            await checkTickLabels(11)

            assert.deepStrictEqual(errs, [])

        })

        it('[R18] 個別設定之標註樣式於重設視角後保留, 瀏覽器不採用之值不取代原值', async function() {

            //spec: 個別設定之標註樣式跟著模型保存, 重建時沿用; 隱藏之模型其標註亦隱藏
            await open(1)
            await settle()
            let read = () => page.evaluate(() => Array.from(document.querySelector('canvas').parentElement.querySelectorAll('div'))
                .filter((e) => /translate\(/.test(e.style.transform) && e.children.length === 0)
                .map((e) => {
                    let { color, fontSize, fontFamily, visibility } = getComputedStyle(e)
                    return [e.textContent, color, fontSize, fontFamily, visibility]
                }))
            let call = (steps) => page.evaluate((steps) => {
                let ev = window.vm.$refs.thr.ev
                steps.forEach(([fun, ...args]) => ev[fun](...args))
                ev.render()
            }, steps)
            assert.deepStrictEqual((await read()).map((v) => v[0]), ['Cube'])

            let want = ['Cube', 'rgb(16, 32, 48)', '30px', 'serif', 'visible']
            await call([['setMeshLabelTextColor', 0, '#102030'], ['setMeshLabelTextFontSize', 0, '30px'], ['setMeshLabelTextFontFamily', 0, 'serif']])
            assert.deepStrictEqual(await read(), [want])
            await call([['setMeshLabelTextColor', 0, 'not-a-color'], ['setMeshLabelTextFontSize', 0, 'big'], ['resetView']])
            assert.deepStrictEqual(await read(), [want])
            await call([['setMeshVisible', 0, false], ['resetView']])
            assert.deepStrictEqual(await read(), [[...want.slice(0, 4), 'hidden']])

            assert.deepStrictEqual(errs, [])

        })

        it('[R11] 圖例之選色器已選色而未確認時更換模型: 選色器隨前一個模型消失, 未確認之顏色不套到新模型; 新模型之選色器自其顏色開始', async function() {

            //spec: 圖例各列以模型本身之識別為鍵, 前一個模型未確認之顏色與開啟中之選色器不套到新模型
            await open(1)
            await settle()

            //openPicker, 以真滑鼠點圖例內名稱為name者之色塊, 等選色器展開
            let confirm = page.getByText('Confirm', { exact: true }).filter({ visible: true })
            let openPicker = async(name) => {
                let at = await page.evaluate((name) => {
                    let texts = [...document.querySelectorAll('div')].filter((e) => e.children.length === 0 && e.textContent.trim() === name && !/translate\(/.test(e.style.transform))
                    if (texts.length !== 1) {
                        throw new Error(`圖例之列數${texts.length}`)
                    }
                    let block = [...texts[0].parentElement.querySelectorAll('div')].find((e) => getComputedStyle(e).backgroundColor === 'rgb(214, 92, 92)')
                    let r = block.getBoundingClientRect()
                    return [r.x + r.width / 2, r.y + r.height / 2]
                }, name)
                await page.mouse.click(...at)
                await confirm.waitFor({ timeout: 10000 })
            }

            //readRgb, 選色器內色碼欄之值, 即待確認之顏色
            let hex = page.getByRole('textbox', { name: 'HEX' }).filter({ visible: true })
            let readRgb = async() => (await hex.inputValue()).match(/[0-9a-f]{2}/gi).slice(0, 3).map((v) => parseInt(v, 16))
            let getColors = () => page.evaluate(() => window.vm.$refs.thr.getInst().getMeshsInfor().map((m) => [m.labelText, m.color.match(/[\d.]+/g).map(Number)]))

            await openPicker('Cube')
            assert.deepStrictEqual(await readRgb(), [214, 92, 92])
            await confirm.click({ trial: true }) //不點擊, 只等選色器停住(展開之過場結束)
            let field = await page.getByRole('slider', { name: 'Color field' }).filter({ visible: true }).boundingBox()
            await page.mouse.click(field.x + field.width - 5, field.y + 5) //色域之右上角內側, 近純紅
            await page.waitForFunction(() => {
                let e = [...document.querySelectorAll('input[aria-label="HEX"]')].find((e) => e.getBoundingClientRect().width > 0)
                let [r, g, b] = e.value.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16))
                return r > 230 && g < 40 && b < 40
            }, null, { timeout: 10000 })
            assert.deepStrictEqual(await getColors(), [['Cube', [214, 92, 92, 1]]]) //尚未確認

            await page.evaluate(() => {
                window.vm.opt.items = [{ url: '/cube.stl', name: 'Other', color: 'rgba(214, 92, 92, 1)' }]
            })
            await page.waitForFunction(() => window.vm.$refs.thr.meshs.map((m) => m.labelText).join() === 'Other', null, { timeout: 10000 })
            await confirm.waitFor({ state: 'hidden', timeout: 10000 })
            assert.deepStrictEqual(await getColors(), [['Other', [214, 92, 92, 1]]])

            //新模型之選色器自其顏色開始, 確認後顏色不變
            await openPicker('Other')
            assert.deepStrictEqual(await readRgb(), [214, 92, 92])
            await confirm.click()
            await confirm.waitFor({ state: 'hidden', timeout: 10000 })
            assert.deepStrictEqual(await getColors(), [['Other', [214, 92, 92, 1]]])

            assert.deepStrictEqual(errs, [])

        })

        it('cameraFov設為null後, 相機視角回到預設35度', async function() {

            //spec: 更新時給null回到預設值; 預設視角35度
            await open(1, { initScript: hookProjection })
            await settle()
            await waitFov(35)

            await page.evaluate(() => window.vm.$set(window.vm.opt, 'cameraFov', 60))
            await waitFov(60)

            await page.evaluate(() => window.vm.$set(window.vm.opt, 'cameraFov', null))
            await waitFov(35)

            assert.deepStrictEqual(errs, [])

        })

        it('左鍵點模型發一次click-mesh; 右鍵、中鍵、拖曳、雙指觸控皆不發', async function() {

            //spec: 只有主要按鍵且主要指標之點擊(移動不超過5px)發出click-mesh
            await open(1)
            await settle()
            let box = await page.locator('canvas').first().boundingBox()
            let cx = box.x + box.width / 2
            let cy = box.y + box.height / 2
            let cdp = await ctx.newCDPSession(page)
            let touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })

            let count = () => page.evaluate(() => window.__events.filter((e) => e === 'click-mesh').length)
            let n = 0
            let clickOnce = async(label) => {
                //哨兵: 緊接著一次左鍵點擊, 總數恰加1即表示前一個操作沒有另外發出事件
                await page.mouse.click(cx, cy)
                n += 1
                await page.waitForFunction((n) => window.__events.filter((e) => e === 'click-mesh').length >= n, n, { timeout: 30000 })
                assert.strictEqual(await count(), n, label)
            }

            await clickOnce('左鍵點模型應發一次')

            await page.mouse.click(cx, cy, { button: 'right' })
            await clickOnce('右鍵不應發click-mesh')

            await page.mouse.click(cx, cy, { button: 'middle' })
            await clickOnce('中鍵不應發click-mesh')

            await page.mouse.move(cx, cy)
            await page.mouse.down()
            await page.mouse.move(cx + 40, cy, { steps: 5 })
            await page.mouse.up()
            await settle()
            await clickOnce('拖曳不應發click-mesh')

            //單指輕點為正對照(確認觸控注入確實走到點選處理)
            await touch('touchStart', [{ x: cx, y: cy, id: 1 }])
            await touch('touchEnd', [])
            n += 1
            await page.waitForFunction((n) => window.__events.filter((e) => e === 'click-mesh').length >= n, n, { timeout: 30000 })
            assert.strictEqual(await count(), n, '單指輕點應發一次')

            //雙指: 第二指按下後一起放開
            await touch('touchStart', [{ x: cx, y: cy, id: 1 }])
            await touch('touchStart', [{ x: cx, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }])
            await touch('touchEnd', [])
            await clickOnce('雙指觸控不應發click-mesh')

            assert.deepStrictEqual(errs, [])

        })

    })

    describe('標註與選單、圖例之疊放', function() {

        //選單與圖例為輔助區內pointer-events為auto之兩個元素(依序為選單、圖例); 標註為圖台內以translate定位之文字元素
        //對每一組相重疊之標註與選單(或圖例), 取重疊處之中心為取樣點, 暫時令標註可被命中, 取該點最上層元素是否為標註(標註平時為pointer-events:none, 不處理則恆不命中)
        let sample = () => page.evaluate(() => {
            let panel = document.querySelector('canvas').parentElement
            let areas = Array.from(panel.parentElement.querySelectorAll('div')).filter((e) => !panel.contains(e) && e.style.pointerEvents === 'auto').map((e) => e.getBoundingClientRect())
            let labels = Array.from(panel.querySelectorAll('div')).filter((e) => /translate\(/.test(e.style.transform) && e.children.length === 0 && e.textContent.trim() !== '' && getComputedStyle(e).display !== 'none')
            let r = { nAreas: areas.length, nLabels: labels.length, inArea: areas.map(() => 0), above: areas.map(() => 0) }
            for (let e of labels) {
                let b = e.getBoundingClientRect()
                for (let [i, a] of areas.entries()) {
                    let [x0, x1] = [Math.max(a.left, b.left), Math.min(a.right, b.right)]
                    let [y0, y1] = [Math.max(a.top, b.top), Math.min(a.bottom, b.bottom)]
                    if (x1 - x0 < 4 || y1 - y0 < 4) { //重疊過窄者不取, 避免落在邊緣之圓角與次像素
                        continue
                    }
                    r.inArea[i]++
                    let pe = e.style.pointerEvents
                    let pp = e.parentElement.style.pointerEvents
                    e.style.pointerEvents = 'auto'
                    e.parentElement.style.pointerEvents = 'auto'
                    if (document.elementsFromPoint((x0 + x1) / 2, (y0 + y1) / 2)[0] === e) {
                        r.above[i]++
                    }
                    e.style.pointerEvents = pe
                    e.parentElement.style.pointerEvents = pp
                }
            }
            return r
        })

        it('[畫-1] 標註轉到選單與圖例之位置時, 最上層恆為選單或圖例(圖例33個以上、選單10個以上取樣點, 標註在最上層者0個)', async function() {

            //spec: 選單與圖例永遠在標註之上
            //多個長名稱之模型使圖例寬達圖台中央, 每一視角皆與各模型之標註重疊; 刻度用大字級, 使其常落在選單上
            let size = '40px'
            let items = Array.from({ length: 8 }, (v, i) => ({ url: '/cube.stl', name: `Cube ${i + 1} with a long name for legend`, color: 'rgba(214, 92, 92, 1)' }))
            await open(1, { opt: { items, useAxis: true, axisXTickNum: 31, axisYTickNum: 31, axisZTickNum: 31, axisXTickLabelFontSize: size, axisYTickLabelFontSize: size, axisZTickLabelFontSize: size } })
            await settle()
            let box = await page.locator('canvas').first().boundingBox()
            let cx = box.x + box.width * 0.8 //右下, 不落在圖例上
            let cy = box.y + box.height * 0.8

            //拉近使刻度標註佈滿圖台, 再逐次旋轉取樣
            await page.mouse.move(cx, cy)
            for (let i = 0; i < 3; i++) {
                await page.mouse.wheel(0, -400)
            }
            await settle()
            let nMenu = 0
            let nLegend = 0
            for (let i = 0; i < 60 && (nMenu < 10 || nLegend < 33); i++) {
                await page.mouse.move(cx, cy)
                await page.mouse.down()
                await page.mouse.move(cx + 45, cy + (i % 2 ? 10 : -10), { steps: 3 })
                await page.mouse.up()
                await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))) //等標註隨視角移動
                let r = await sample()
                assert.strictEqual(r.nAreas, 2, '應有選單與圖例兩個區域')
                assert.ok(r.nLabels > 0)
                assert.deepStrictEqual(r.above, [0, 0], `選單、圖例之取樣點${r.inArea}中, 標註在最上層者${r.above}`)
                nMenu += r.inArea[0]
                nLegend += r.inArea[1]
            }
            assert.ok(nMenu >= 10 && nLegend >= 33, `取樣點不足: 選單${nMenu}、圖例${nLegend}`)
            assert.deepStrictEqual(errs, [])

        })

    })

    describe('圖台', function() {

        it('圖台之寬高等於opt.width與opt.height; 起始載入期間不顯示, 載入後顯示', async function() {
            let getStyle = () => page.evaluate(() => {
                let { opacity, width, height } = window.vm.$refs.thr.$refs.panel.style
                return { opacity, width, height }
            })

            //下載模型之當下即為載入期間
            let during = null
            await open(1, {
                onPage: () => page.route('**/cube.stl', async(route) => {
                    during = await getStyle()
                    await route.continue()
                }),
            })
            assert.deepStrictEqual(during, { opacity: '0', width: '640px', height: '480px' })
            await page.waitForFunction(() => window.vm.$refs.thr.loading === false, null, { timeout: 30000 })
            assert.deepStrictEqual(await getStyle(), { opacity: '1', width: '640px', height: '480px' })
            assert.deepStrictEqual(errs, [])
        })

    })

    describe('重繪', function() {

        it('[繪-2] getInst().render()返回時畫布已為最新設定: 一般、批次更新之中', async function() {

            //spec: render()為同步繪製, 於同一段同步程式內讀回畫布像素即得新底色; 批次中呼叫亦立即畫且不結束批次
            await open(1)
            await settle()
            let r = await page.evaluate(() => {
                let inst = window.vm.$refs.thr.getInst()
                let cv = document.querySelector('canvas')
                let read = () => {
                    let cx = Object.assign(document.createElement('canvas'), { width: cv.width, height: cv.height }).getContext('2d')
                    cx.drawImage(cv, 0, 0)
                    return Array.from(cx.getImageData(3, 3, 1, 1).data)
                }
                let rs = []
                inst.setBackgroundColor('#ff0000')
                inst.render()
                rs.push(read())
                inst.beginBatchUpdate()
                inst.setBackgroundColor('#00ff00')
                inst.render()
                rs.push(read())
                inst.setBackgroundColor('#0000ff')
                inst.endBatchUpdate()
                return rs
            })
            assert.deepStrictEqual(r, [[255, 0, 0, 255], [0, 255, 0, 255]])
            let png = await settle()
            assert.ok(await countColor(png, [0, 0, 255], 5) > 100000, '批次結束後應畫出最後之底色')
            assert.deepStrictEqual(errs, [])

        })

        it('[繪-4] 首次載入所畫之每一格皆為正規化後之模型', async function() {

            //spec: 模型未正規化前不畫. 立方體(邊長100)正規化前相機在其內部, 四周亦被其面填滿; 正規化後四角為底色
            let hookFrames = () => {
                window.__frames = []
                let C = window.WebGL2RenderingContext
                let clear = C.prototype.clear
                let queued = false
                C.prototype.clear = function(...m) {
                    let cv = this.canvas
                    if (!queued) {
                        queued = true
                        queueMicrotask(() => { //該格於同一段同步程式畫完後才讀
                            queued = false
                            let cx = Object.assign(document.createElement('canvas'), { width: cv.width, height: cv.height }).getContext('2d')
                            cx.drawImage(cv, 0, 0)
                            window.__frames.push([[3, 3], [cv.width >> 1, cv.height >> 1]].map(([x, y]) => Array.from(cx.getImageData(x, y, 1, 1).data).slice(0, 3)))
                        })
                    }
                    return clear.apply(this, m)
                }
            }
            await open(1, { opt: { useHelperGrid: false, useHelperAxes: false }, initScript: hookFrames })
            await settle()
            let frames = await page.evaluate(() => window.__frames)
            assert.ok(frames.length > 0)
            frames.forEach(([corner, center], i) => {
                assert.deepStrictEqual(corner, [34, 34, 34], `第${i}格之角落應為底色#222: ${JSON.stringify(frames.slice(0, 5))}`)
                assert.ok(center[0] > center[1] + 20, `第${i}格之中央應為模型之紅色: ${center}`)
            })
            assert.deepStrictEqual(errs, [])

        })

        it('[敗-4] WebGL內容遺失發出warn一次; 復原後重畫, 與遺失前0像素差', async function() {

            //spec: 復原後重畫一次, 畫面與遺失前逐像素相同
            await open(1, { opt: { useAxis: true } })
            let a = await settle()
            await page.evaluate(() => {
                let gl = document.querySelector('canvas').getContext('webgl2')
                window.__lose = gl.getExtension('WEBGL_lose_context')
                window.__lose.loseContext()
            })
            await page.waitForFunction(() => window.__warns.length > 0, null, { timeout: 30000 })
            let b = await settle()
            assert.ok(await countDiff(a, b) > 1000, '遺失期間畫布應為空白(對照)')
            await page.evaluate(() => {
                window.__lose.restoreContext()
            })
            await page.waitForFunction(() => !document.querySelector('canvas').getContext('webgl2').isContextLost(), null, { timeout: 30000 })
            let c = await settle()
            assert.ok(a.equals(c), `復原後與遺失前應逐像素相同, 差>16之像素${await countDiff(a, c)}個`)
            assert.deepStrictEqual(await page.evaluate(() => window.__warns), [{ code: 'context-lost' }])
            assert.deepStrictEqual(errs, [])

        })

    })

    for (let dpr of [1, 2]) {

        describe(`deviceScaleFactor=${dpr}`, function() {

            it('起頁後觸發init, 無頁面錯誤; canvas尺寸等於opt(元件不隨devicePixelRatio縮放); 立方體以指定顏色呈現於深色背景', async function() {

                //spec: 元件依opt.width/height建立三維畫面, 載入items之STL並以color呈現
                await open(dpr)
                let info = await page.evaluate(() => {
                    let cv = document.querySelector('canvas')
                    let r = cv.getBoundingClientRect()
                    return { w: cv.width, h: cv.height, cssW: Math.round(r.width), cssH: Math.round(r.height), n: document.querySelectorAll('canvas').length }
                })
                assert.strictEqual(info.n, 1)
                assert.strictEqual(info.cssW, 640)
                assert.strictEqual(info.cssH, 480)
                assert.strictEqual(info.w, 640, 'canvas位元尺寸應等於opt.width(不乘devicePixelRatio)')
                assert.strictEqual(info.h, 480)

                let png = await settle()
                let st = await analyzePng(page, png, [{ rgb: [214, 92, 92], tol: 90 }, { rgb: [34, 34, 34], tol: 24 }])
                let nTotal = st.w * st.h
                let nRed = st.nColors[0] //受光面呈現mesh顏色附近(含明暗)
                let nBg = st.nColors[1] //預設背景(深色)
                assert.ok(nRed > 3000, `立方體色彩像素過少: ${nRed}`)
                assert.ok(nBg > nTotal * 0.3, `背景像素過少: ${nBg}`)
                assert.deepStrictEqual(errs, [])
                let errors = await page.evaluate(() => window.__errors)
                assert.deepStrictEqual(errors, [])

            })

            it('真滑鼠拖曳旋轉與滾輪縮放後畫面改變(camera-controls作用於三維畫布)', async function() {

                //spec: 使用者以滑鼠操作視角
                await open(dpr)
                let before = await settle()
                let box = await page.locator('canvas').first().boundingBox()
                let cx = box.x + box.width / 2
                let cy = box.y + box.height / 2

                await page.mouse.move(cx, cy)
                await page.mouse.down()
                await page.mouse.move(cx + 120, cy + 40, { steps: 12 })
                await page.mouse.up()
                let afterRotate = await settle()
                assert.ok(await countDiff(before, afterRotate) > 2000, '拖曳後畫面應改變')

                await page.mouse.move(cx, cy)
                await page.mouse.wheel(0, -400)
                let afterZoom = await settle()
                assert.ok(await countDiff(afterRotate, afterZoom) > 2000, '滾輪後畫面應改變')

                assert.deepStrictEqual(errs, [])

            })

            it('元件銷毀: canvas自DOM移除、WebGL context已釋放、無頁面錯誤; 再掛載可重新初始化', async function() {

                //spec: 元件銷毀時釋放renderer與WebGL資源(renderer.dispose與forceContextLoss), 再掛載不受舊實例影響
                //註: 銷毀時元件不會向父層發出dispose事件(beforeDestroy先置disposed, 事件處理器早退; 既有行為, 與three版本無關), 故以DOM狀態為同步點
                await open(dpr)
                await settle()

                //保留舊canvas之參照以檢查其context
                await page.evaluate(() => {
                    window.__oldCanvas = document.querySelector('canvas')
                })

                await page.evaluate(() => {
                    window.vm.show = false
                })
                await page.waitForFunction(() => document.querySelectorAll('canvas').length === 0, null, { timeout: 30000 })
                await page.waitForTimeout(1000) //觀察窗: 銷毀後之非同步釋放不應再拋錯(否定斷言)

                let st = await page.evaluate(() => {
                    let cv = window.__oldCanvas
                    let gl = cv.getContext('webgl2') || cv.getContext('webgl')
                    return { n: document.querySelectorAll('canvas').length, lost: gl ? gl.isContextLost() : null }
                })
                assert.strictEqual(st.n, 0, '銷毀後canvas應自DOM移除')
                assert.strictEqual(st.lost, true, '銷毀後WebGL context應已釋放')
                assert.deepStrictEqual(errs, [])

                //再掛載
                await page.evaluate(() => {
                    window.__events = []
                    window.vm.show = true
                })
                await page.waitForFunction(() => window.__events.includes('init'), null, { timeout: 60000 })
                let png = await settle()
                assert.ok(await countColor(png, [214, 92, 92], 90) > 3000, '再掛載後立方體應顯示')
                assert.deepStrictEqual(errs, [])

            })

        })

    }

})
