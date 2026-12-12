//逐像素比對兩個截圖資料夾(任一通道不同即計), 差異者產並排圖(A | B | 差異遮罩); 輸出JSON摘要(規則帳本R08)
//用法: node test/tools/visualCompare.mjs <dirA> <dirB> <outDir> [sideBySide=1] [全同者仍產並排圖之檔名正則]
//  dirA、dirB為 test/tools/visualShots.mjs 之輸出夾(<out>/shots/<標籤>-r<輪>); 兩夾檔名須一一對應
//  同版連拍兩輪(before-r1 對 before-r2)須為0差異, 才可據以比對升版前後
import fs from 'fs'
import path from 'path'
import { PNG } from 'pngjs'

let [dirA, dirB, outDir, sbs, forcePat] = process.argv.slice(2)
let side = sbs !== '0'
let force = forcePat ? new RegExp(forcePat) : null
fs.mkdirSync(outDir, { recursive: true })

let list = (d) => fs.readdirSync(d).filter((f) => f.endsWith('.png')).sort()
let fa = list(dirA)
let fb = list(dirB)
let onlyA = fa.filter((f) => !fb.includes(f))
let onlyB = fb.filter((f) => !fa.includes(f))
let both = fa.filter((f) => fb.includes(f))

let rows = []
for (let f of both) {
    let a = PNG.sync.read(fs.readFileSync(path.join(dirA, f)))
    let b = PNG.sync.read(fs.readFileSync(path.join(dirB, f)))
    if (a.width !== b.width || a.height !== b.height) {
        rows.push({ file: f, sizeDiff: [a.width, a.height, b.width, b.height] })
        continue
    }
    let n = 0
    let maxD = 0
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
    let mask = new PNG({ width: a.width, height: a.height })
    for (let i = 0; i < a.data.length; i += 4) {
        let d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]), Math.abs(a.data[i + 3] - b.data[i + 3]))
        let p = i / 4
        if (d > 0) {
            n++
            maxD = Math.max(maxD, d)
            let x = p % a.width
            let y = Math.floor(p / a.width)
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
            mask.data[i] = 255; mask.data[i + 1] = 0; mask.data[i + 2] = 0; mask.data[i + 3] = 255
        }
        else {
            let g = Math.round((a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3 * 0.25 + 191)
            mask.data[i] = g; mask.data[i + 1] = g; mask.data[i + 2] = g; mask.data[i + 3] = 255
        }
    }
    let row = { file: f, diffPixels: n, maxChannelDelta: maxD }
    if (n > 0) {
        row.bbox = [x0, y0, x1, y1]
    }
    //差異者必產並排圖; 全同者僅於檔名符合第5參數(正則)時產, 供報告附代表性並排圖
    if (side && (n > 0 || (force && force.test(f)))) {
        let out = new PNG({ width: a.width * 3, height: a.height })
        PNG.bitblt(a, out, 0, 0, a.width, a.height, 0, 0)
        PNG.bitblt(b, out, 0, 0, b.width, b.height, a.width, 0)
        PNG.bitblt(mask, out, 0, 0, a.width, a.height, a.width * 2, 0)
        fs.writeFileSync(path.join(outDir, 'sbs-' + f), PNG.sync.write(out))
        row.sbs = 'sbs-' + f
    }
    rows.push(row)
}

let sum = {
    dirA, dirB,
    nA: fa.length, nB: fb.length, nCompared: both.length,
    onlyA, onlyB,
    nIdentical: rows.filter((r) => r.diffPixels === 0).length,
    nDiffer: rows.filter((r) => r.diffPixels > 0 || r.sizeDiff).length,
    totalDiffPixels: rows.reduce((s, r) => s + (r.diffPixels || 0), 0),
    differ: rows.filter((r) => r.diffPixels > 0 || r.sizeDiff),
}
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(sum, null, 2))
console.log(`compared=${sum.nCompared} identical=${sum.nIdentical} differ=${sum.nDiffer} totalDiffPixels=${sum.totalDiffPixels} onlyA=${onlyA.length} onlyB=${onlyB.length}`)
for (let r of sum.differ) {
    console.log('  DIFF', JSON.stringify(r))
}
