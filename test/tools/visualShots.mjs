//升版視覺回歸截圖(規則帳本R08): 編UMD -> headless Chromium(SwiftShader) -> test-html代表頁(初始+前三個按鈕) + 合成VTP頁(四種編碼並排, 初始+setCameraViewAngle改視角)
//用法: node test/tools/visualShots.mjs --label <標籤> --stl-dir <STL夾> [--rounds 2] [--out <輸出夾>]
//  --stl-dir: 內含 3d_wheel-hub.stl、3d_ushape-connector.stl 等範例STL(由w-demores發布包之res/model/stl取得: npm pack w-demores 後解壓)
//  --out: 預設 ./tmp/upgrade-visual (相對於工作目錄); 截圖寫入 <out>/shots/<標籤>-r<輪>/, UMD編至 <out>/umd-<標籤>/
//  升版前以現行安裝跑一次(標籤before), 升版後重編再跑一次(標籤after), 以 test/tools/visualCompare.mjs 逐像素比對
//網路: 所有請求經context.route, 本機伺服器放行, 已知CDN改由本機檔供應, CSS/字型回空內容, 未列入者abort並記為違規(meta之violations); 不連外
import fs from 'fs'
import path from 'path'
import http from 'http'
import crypto from 'crypto'
import { fileURLToPath, pathToFileURL } from 'url'
import launchBrowser from 'w-package-tools-e2e/src/launchBrowser.mjs'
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
        send(html, 'text/html; charset=utf-8')
    }
    else {
        res.statusCode = 404
        res.end('not found')
    }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let base = `http://127.0.0.1:${server.address().port}`

//3.CDN對照(未列入者abort並記違規)
let violations = []
let emptyCss = ['fontawesome-free', 'materialdesignicons', 'fonts.googleapis.com']
let emptyJs = ['@babel/polyfill']
let cdn = (url) => {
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

let browser = await launchBrowser({
    args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

let sha = (b) => crypto.createHash('sha256').update(b).digest('hex')

let newPage = async() => {
    let ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 })
    await ctx.route('**/*', async(route) => {
        let url = route.request().url()
        if (url.startsWith(base + '/')) {
            return route.continue()
        }
        let c = cdn(url)
        if (c && fs.existsSync(c[0])) {
            return route.fulfill({ status: 200, path: c[0], contentType: c[1] })
        }
        if (emptyCss.some((s) => url.includes(s))) {
            return route.fulfill({ status: 200, body: '', contentType: 'text/css' })
        }
        if (emptyJs.some((s) => url.includes(s))) {
            return route.fulfill({ status: 200, body: '', contentType: 'application/javascript' })
        }
        violations.push(url)
        return route.abort()
    })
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

//連續三張(間隔400ms)位元相同視為穩定
let settle = async(page) => {
    let prev = null
    let eq = 0
    for (let i = 0; i < 60; i++) {
        await page.mouse.move(1, 1)
        let cur = await page.screenshot()
        if (prev && Buffer.compare(prev, cur) === 0) {
            eq++
            if (eq >= 2) {
                return { buf: cur, settled: true, tries: i + 1 }
            }
        }
        else {
            eq = 0
        }
        prev = cur
        await page.waitForTimeout(400)
    }
    return { buf: prev, settled: false, tries: 60 }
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
        let t0 = Date.now()
        while (stlDone < need && Date.now() - t0 < 90000) {
            await page.waitForTimeout(200)
        }
        await page.waitForTimeout(1500)
    }

    let k = 0
    let take = async(tag) => {
        let r = await settle(page)
        let file = `${name}-${String(k).padStart(2, '0')}-${tag}.png`
        fs.writeFileSync(path.join(dirOut, file), r.buf)
        results.push({ file, sha: sha(r.buf), settled: r.settled, tries: r.tries })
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
        fs.writeFileSync(path.join(dirOut, '_meta.json'), JSON.stringify({ label, round: r, vtkVer, threeVer, umdSha, umdBytes: umd.length, violations, results }, null, 2))
        let pics = results.filter((x) => x.sha)
        console.log(`[round ${r}] shots=${pics.length} unsettled=${pics.filter((x) => !x.settled).length} violations=${violations.length} errors=${results.filter((x) => x.errs || (x.errors && x.errors.length)).length}`)
    }
}
finally {
    await browser.close()
    await new Promise((resolve) => server.close(resolve))
}
