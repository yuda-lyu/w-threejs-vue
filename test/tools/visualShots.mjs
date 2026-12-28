//升版視覺回歸截圖(規則帳本R08): 編UMD -> headless Chromium(軟體WebGL) -> test-html代表頁(初始+前三個按鈕) + 合成VTP頁(四種編碼並排, 初始+setCameraViewAngle改視角)
//用法: node test/tools/visualShots.mjs --label <標籤> --stl-dir <STL夾> [--rounds 2] [--out <輸出夾>]
//  --stl-dir: 內含 3d_wheel-hub.stl、3d_ushape-connector.stl 等範例STL(由w-demores發布包之res/model/stl取得: npm pack w-demores 後解壓)
//  --out: 預設 ./tmp/upgrade-visual (相對於工作目錄); 截圖寫入 <out>/shots/<標籤>-r<輪>/, UMD編至 <out>/umd-<標籤>/
//  升版前以現行安裝跑一次(標籤before), 升版後重編再跑一次(標籤after), 以 test/tools/visualCompare.mjs 逐像素比對
//網路: 經w-package-tools-e2e之createCdnLocal(離線, 清單內之網址由本機檔供應, CSS/腳本改空內容, 僅放行本機伺服器之埠), 未列入者中止並記為違規(meta之violations, 有違規則結束碼為1); 不連外
//瀏覽器與穩定判定: launchBrowser預設旗標(WebGL於軟體渲染下可用, 不另加旗標)、captureStable(連續兩次連拍之結果逐位元相同才算穩定)
import fs from 'fs'
import path from 'path'
import http from 'http'
import crypto from 'crypto'
import { fileURLToPath, pathToFileURL } from 'url'
import captureStable from 'w-package-tools-e2e/src/captureStable.mjs'
import createCdnLocal from 'w-package-tools-e2e/src/createCdnLocal.mjs'
import launchBrowser from 'w-package-tools-e2e/src/launchBrowser.mjs'
import pollUntil from 'w-package-tools-e2e/src/pollUntil.mjs'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'

let here = path.dirname(fileURLToPath(import.meta.url))
let root = path.resolve(here, '..', '..')
let { genMesh, variants } = await import(pathToFileURL(path.join(here, 'vtpGen.mjs')).href)

let arg = (k, d) => {
    let i = process.argv.indexOf('--' + k)
    return i >= 0 ? process.argv[i + 1] : d
}
let label = arg('label', '')
let rounds = Number(arg('rounds', '2'))
let dirOut0 = path.resolve(arg('out', path.join('tmp', 'upgrade-visual')))
let dirStl = arg('stl-dir', '')
if (!label || !dirStl || !fs.existsSync(dirStl)) {
    throw new Error('usage: node test/tools/visualShots.mjs --label <label> --stl-dir <dir of demo stl> [--rounds 2] [--out <dir>]')
}
dirStl = path.resolve(dirStl)

//代表性範例頁: 基本、mesh、標籤、光源三種、相機、輔助軸/網格、座標軸、圖例、選單
let pages = [
    'AppBasicSize', 'AppBasicBackgroundColor',
    'AppMhSetMeshColor', 'AppMhSetMeshLabelText', 'AppMhSetMeshVisible',
    'AppLtUseLightAmbient', 'AppLtUseLightDirection', 'AppLtUseLightPoint',
    'AppCmCameraType', 'AppCmSetCameraViewAngle',
    'AppHpUseHelperAxes', 'AppHpUseHelperGrid',
    'AppAxAxisXTitle', 'AppAxAxisZTickLabelDig',
    'AppLgLegendHeight', 'AppMuMenuIcons',
]

let dirTest = path.join(root, 'test-html')
let dirUmd = path.join(dirOut0, 'umd-' + label)
let fpUmd = path.join(dirUmd, 'w-threejs-vue.umd.js')
let nm = (...a) => path.join(root, 'node_modules', ...a)

//1.編UMD(同toolg/gDistRollupComps.mjs選項, 輸出至暫存夾)
fs.mkdirSync(dirUmd, { recursive: true })
await rollupFiles({
    fns: 'WThreejsVue.vue',
    fdSrc: path.join(root, 'src', 'components') + '/',
    fdTar: dirUmd,
    format: 'umd',
    nameDistType: 'kebabCase',
    globals: {},
    external: [],
    bLog: false,
})
if (!fs.existsSync(fpUmd)) {
    throw new Error('UMD build failed')
}
let umd = fs.readFileSync(fpUmd)
let vtkVer = JSON.parse(fs.readFileSync(nm('@kitware', 'vtk.js', 'package.json'), 'utf8')).version
let threeVer = JSON.parse(fs.readFileSync(nm('three', 'package.json'), 'utf8')).version
let umdSha = crypto.createHash('sha256').update(umd).digest('hex')
console.log(`[build] label=${label} vtk.js=${vtkVer} three=${threeVer} umd=${umd.length}B sha256=${umdSha.slice(0, 16)}`)

//2.本機伺服器
let vtpMeshes = [
    ['ascii', -105, 'rgba(214, 92, 92, 1)'],
    ['base64', -35, 'rgba(92, 214, 92, 1)'],
    ['appendedPlain', 35, 'rgba(92, 92, 214, 1)'],
    ['appendedZlib', 105, 'rgba(214, 214, 92, 1)'],
]
let vtpBuf = {}
for (let [name, ox] of vtpMeshes) {
    vtpBuf[name] = variants[name](genMesh({ ox, r: 24 }))
}
let htmlVtp = `<!doctype html>
<html><head><meta charset="utf-8">
<script src="/vue.min.js"></script>
<script src="/umd.js"></script>
</head>
<body style="margin:0; padding:0; background:#fff;">
<div id="app" style="padding:20px;">
    <w-threejs-vue ref="thr" :opt="opt" @init="onEvt('init')" @error="onErr"></w-threejs-vue>
</div>
<script>
window.__events = []
window.__errors = []
Vue.component('w-threejs-vue', window['w-threejs-vue'])
window.vm = new Vue({
    el: '#app',
    data: function() {
        return {
            opt: {
                width: 800,
                height: 600,
                useLiteRender: false,
                items: ${JSON.stringify(vtpMeshes.map(([name, ox, color]) => ({ url: `/vtp/${name}.vtp`, name, color })))},
            },
        }
    },
    methods: {
        onEvt: function(n) { window.__events.push(n) },
        onErr: function(e) { window.__errors.push(String(e && e.message || e)) },
    },
})
</script>
</body></html>
`

let server = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split('?')[0])
    let send = (buf, type) => {
        res.setHeader('content-type', type)
        res.end(buf)
    }
    let m
    if (u === '/umd.js') {
        send(umd, 'application/javascript')
    }
    else if (u === '/vue.min.js') {
        send(fs.readFileSync(nm('vue', 'dist', 'vue.min.js')), 'application/javascript')
    }
    else if (u === '/vtp.html') {
        send(htmlVtp, 'text/html; charset=utf-8')
    }
    else if ((m = u.match(/^\/vtp\/(\w+)\.vtp$/)) && vtpBuf[m[1]]) {
        send(vtpBuf[m[1]], 'application/octet-stream')
    }
    else if ((m = u.match(/^\/pages\/(ex-\w+)\.html$/))) {
        let html = fs.readFileSync(path.join(dirTest, m[1] + '.html'), 'utf8')
        html = html.replace('../dist/w-threejs-vue.umd.js', '/umd.js')
        if (html.split('opt: {').length !== 2) {
            throw new Error(`${u}: opt not found`)
        }
        html = html.replace('opt: {', 'opt: { useLiteRender: false,') //無頭瀏覽器為軟體繪圖, 不指定即自動精簡
        send(html, 'text/html; charset=utf-8')
    }
    else {
        res.statusCode = 404
        res.end('not found')
    }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let base = `http://127.0.0.1:${server.address().port}`

//3.CDN本機副本(createCdnLocal, 離線): 代表頁之外部網址中有本機檔者列入清單(sha256與大小自該本機檔求得), CSS/字型與polyfill列為空內容, 其餘不列(實際被請求即為違規)
let sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
let emptyCss = ['fontawesome-free', 'materialdesignicons', 'fonts.googleapis.com']
let emptyJs = ['@babel/polyfill']
let cdnFile = (url) => {
    if (url.includes('/vue@2.x/dist/vue.min.js')) {
        return [nm('vue', 'dist', 'vue.min.js'), 'application/javascript']
    }
    if (url.includes('/lodash/lodash.min.js')) {
        return [nm('lodash', 'lodash.min.js'), 'application/javascript']
    }
    if (url.includes('yuda-lyu.github.io/wsemi/dist/wsemi.umd.js')) {
        return [nm('wsemi', 'dist', 'wsemi.umd.js'), 'application/javascript']
    }
    if (url.includes('yuda-lyu.github.io/w-jsonview-tree/dist/w-jsonview-tree.umd.js')) {
        return [nm('w-jsonview-tree', 'dist', 'w-jsonview-tree.umd.js'), 'application/javascript']
    }
    let m = url.match(/cdn\.jsdelivr\.net\/npm\/w-demores\/res\/model\/stl\/([\w\-().]+\.stl)$/)
    if (m) {
        return [path.join(dirStl, decodeURIComponent(m[1])), 'application/octet-stream']
    }
    return null
}

let urls = new Set()
for (let name of pages) {
    let html = fs.readFileSync(path.join(dirTest, `ex-${name}.html`), 'utf8')
    for (let u of html.match(/https?:\/\/[^\s'"<>)]+/g) || []) {
        urls.add(u)
    }
    for (let u of html.match(/https:\/\/cdn\.jsdelivr\.net\/npm\/w-demores\/res\/model\/stl\/[\w\-().]+\.stl/g) || []) { //檔名含括號者上式會被截斷
        urls.add(u)
    }
}
let manifest = { schema: 1, files: {} }
let sources = {}
let stubs = []
for (let u of urls) {
    let c = cdnFile(u)
    if (c && fs.existsSync(c[0])) {
        let b = fs.readFileSync(c[0])
        manifest.files[u] = { sha256: sha(b), size: b.length, type: c[1] }
        sources[u] = c[0]
    }
    else if (emptyCss.some((s) => u.includes(s))) {
        stubs.push({ url: u, type: 'text/css' })
    }
    else if (emptyJs.some((s) => u.includes(s))) {
        stubs.push({ url: u, type: 'application/javascript' })
    }
}
let cdn = createCdnLocal({
    manifest,
    sources,
    stubs,
    cacheDir: path.join(dirOut0, 'cdn-cache'),
    offline: true, //清單內全為本機檔或空內容, 不連網
    loopbackPorts: [Number(new URL(base).port)], //只放行本機伺服器之埠
})
await cdn.ensure()
console.log(`[cdn] manifest=${Object.keys(manifest.files).length} stubs=${stubs.length} sourced=${cdn.stats().sourced}`)

//瀏覽器: 預設旗標(含確定性渲染旗標), 不另加軟體WebGL旗標; 其後建立之context皆掛CDN路由(違規於結束時統一判定, 不於close拋錯)
let browser = await launchBrowser()
await cdn.routeBrowser(browser, { failOnClose: false })
if (!cdn.isRouted(browser)) {
    throw new Error('CDN route not installed')
}

let newPage = async() => {
    let ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 })
    let page = await ctx.newPage()
    let errs = []
    page.on('pageerror', (e) => errs.push('[pageerror] ' + String(e && e.message || e)))
    page.on('console', (m) => {
        if (m.type() === 'error') {
            errs.push('[console.error] ' + m.text())
        }
    })
    return { ctx, page, errs }
}

//畫面穩定: captureStable(間隔400ms連拍至相鄰兩張位元相同, 視窗截圖)連續兩次之結果逐位元相同才算穩定(至少4張相同); 未穩定者記settled:false並回傳最後一張
let capOpt = { initialWaitMs: 0, intervalMs: 400, maxRetries: 30, strict: true, shotOpts: { fullPage: false } }
let settle = async(page) => {
    let prev = null
    for (let i = 0; i < 3; i++) {
        let cur = null
        try {
            cur = await captureStable(page, capOpt)
        }
        catch (err) {
            break
        }
        if (prev && prev.equals(cur)) {
            return { buf: cur, settled: true }
        }
        prev = cur
    }
    return { buf: prev || await page.screenshot({ fullPage: false }), settled: false }
}

let results = []

let runPage = async(dirOut, name) => {
    let { ctx, page, errs } = await newPage()
    let stlDone = 0
    page.on('requestfinished', (r) => {
        if (r.url().endsWith('.stl')) {
            stlDone++
        }
    })
    let isVtp = name === 'vtp'
    let url = isVtp ? `${base}/vtp.html` : `${base}/pages/ex-${name}.html`
    let need = 0
    if (!isVtp) {
        let html = fs.readFileSync(path.join(dirTest, `ex-${name}.html`), 'utf8')
        need = new Set(html.match(/3d_[\w\-().]+\.stl/g) || []).size
    }
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForSelector('canvas', { timeout: 90000 })
    if (isVtp) {
        await page.waitForFunction(() => window.__events.includes('init') || window.__errors.length > 0, null, { timeout: 90000 })
    }
    else {
        //以STL請求完成數為載入同步點(init事件由頁面自行接收), 其後再等1.5秒供解析與繪製, 並由settle確認畫面穩定
        await pollUntil(`${name} STL載入`, () => stlDone >= need, { timeout: 90000, interval: 200 })
        await page.waitForTimeout(1500)
    }

    let k = 0
    let take = async(tag) => {
        let r = await settle(page)
        let file = `${name}-${String(k).padStart(2, '0')}-${tag}.png`
        fs.writeFileSync(path.join(dirOut, file), r.buf)
        results.push({ file, sha: sha(r.buf), settled: r.settled })
        k++
    }
    await take('init')

    if (isVtp) {
        //改視角(公開方法setCameraViewAngle, 終點為精確值故畫面決定性; 真滑鼠拖曳之阻尼收斂隨幀時序而有數百像素之邊緣差, 同版兩輪不相同, 不採用)
        await page.evaluate(() => window.vm.$refs.thr.getInst().setCameraViewAngle(35, 65))
        await take('angle')
        let ev = await page.evaluate(() => ({ events: window.__events, errors: window.__errors }))
        results.push({ file: `${name}-events`, events: ev.events, errors: ev.errors })
    }
    else {
        let btns = page.locator('button')
        let n = Math.min(3, await btns.count())
        for (let i = 0; i < n; i++) {
            let txt = (await btns.nth(i).innerText()).trim().replace(/[^\w]+/g, '_').slice(0, 24)
            await btns.nth(i).click()
            await take('btn' + (i + 1) + '-' + txt)
        }
    }
    if (errs.length > 0) {
        results.push({ file: `${name}-errors`, errs })
    }
    await ctx.close()
}

try {
    //WebGL可用性探針: 無法建立WebGL時各頁畫面為空白, 前後版皆空白會被判為0差異(假綠), 故先擋下
    let ctx0 = await browser.newContext()
    let page0 = await ctx0.newPage()
    let hasGl = await page0.evaluate(() => {
        let c = document.createElement('canvas')
        return !!(c.getContext('webgl2') || c.getContext('webgl'))
    })
    await ctx0.close()
    if (!hasGl) {
        throw new Error('WebGL context unavailable in headless Chromium (screenshots would be blank)')
    }
    for (let r = 1; r <= rounds; r++) {
        let dirOut = path.join(dirOut0, 'shots', `${label}-r${r}`)
        fs.rmSync(dirOut, { recursive: true, force: true })
        fs.mkdirSync(dirOut, { recursive: true })
        results = []
        let t0 = Date.now()
        for (let name of [...pages, 'vtp']) {
            await runPage(dirOut, name)
            console.log(`[round ${r}] ${name} done (${results.length} records, ${Math.round((Date.now() - t0) / 1000)}s)`)
        }
        let violations = cdn.getViolations().map((v) => v.url)
        fs.writeFileSync(path.join(dirOut, '_meta.json'), JSON.stringify({ label, round: r, vtkVer, threeVer, umdSha, umdBytes: umd.length, violations, results }, null, 2))
        let pics = results.filter((x) => x.sha)
        console.log(`[round ${r}] shots=${pics.length} unsettled=${pics.filter((x) => !x.settled).length} violations=${violations.length} errors=${results.filter((x) => x.errs || (x.errors && x.errors.length)).length}`)
    }
}
finally {
    await browser.close()
    await new Promise((resolve) => server.close(resolve))
}
console.log(`[cdn] served.browser=${cdn.stats().served.browser} violations=${cdn.getViolations().length}`)
if (cdn.getViolations().length > 0) {
    console.error('[cdn] 有清單外之外部請求(已中止並記入_meta.json之violations)')
    process.exitCode = 1
}
