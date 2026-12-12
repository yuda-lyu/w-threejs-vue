//逐像素比對兩個截圖資料夾(任一通道不同即計), 差異者產並排圖(A | B | 差異遮罩); 輸出JSON摘要(規則帳本R08)
//比對與並排圖經w-package-tools-e2e之compareImageDirs, 不自寫逐像素比對, 亦不直接匯入PNG解碼套件
//用法: node test/tools/visualCompare.mjs <dirA> <dirB> <outDir> [sideBySide=1]
//  dirA、dirB為 test/tools/visualShots.mjs 之輸出夾(<out>/shots/<標籤>-r<輪>); 兩夾檔名須一一對應
//  同版連拍兩輪(before-r1 對 before-r2)須為0差異, 才可據以比對升版前後
//  並排圖寫入<outDir>/sbs-<檔名>, 僅差異者(RGBA不相同且尺寸相同)產; 全同者不產(右欄必為均勻灰, 無額外資訊, 代表性畫面直接取<dirA>/<檔名>)
//  summary.json之鍵: dirA、dirB、nA、nB、nCompared、onlyA、onlyB、nIdentical、nDiffer、totalDiffPixels、differ[{file,diffPixels,maxChannelDelta,bbox,sbs}或{file,sizeDiff}]
import fs from 'fs'
import path from 'path'
import compareImageDirs from 'w-package-tools-e2e/src/compareImageDirs.mjs'

let [dirA, dirB, outDir, sbs, forcePat] = process.argv.slice(2)
if (!dirA || !dirB || !outDir) {
    throw new Error('usage: node test/tools/visualCompare.mjs <dirA> <dirB> <outDir> [sideBySide=1]')
}
for (let d of [dirA, dirB]) {
    //共用函數對不存在之夾視為空(0檔), 比對工具須明確報錯, 免兩邊皆空而判為0差異
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) {
        throw new Error(`not a directory: ${d}`)
    }
}
//共用函數以existsSync判dirB有無該檔, 於Windows不分大小寫: 兩夾檔名僅大小寫不同(foo.png對FOO.png)者會被當同一檔比對、又列入onlyB; 改前為onlyA/onlyB各一, 故先擋下
let pngNames = (d) => fs.readdirSync(d).filter((f) => /\.png$/.test(f))
let namesB = new Set(pngNames(dirB))
for (let f of pngNames(dirA)) {
    if (!namesB.has(f) && fs.existsSync(path.join(dirB, f))) {
        throw new Error(`file names differ only by case (case-insensitive file system): ${f}`)
    }
}
if (forcePat) {
    console.warn('[warn] 第5參數(全同者仍產並排圖)已移除, 不產生全同者之並排圖; 代表性畫面請直接取 <dirA>/<檔名>')
}
let side = sbs !== '0'
fs.mkdirSync(outDir, { recursive: true })

//共用函數之並排圖以來源檔名寫入指定夾(不加前綴), 先寫入暫存夾, 再改名為 <outDir>/sbs-<檔名>
let dirStage = path.join(outDir, '_sbs_stage')
fs.rmSync(dirStage, { recursive: true, force: true })

//讀PNG標頭(IHDR)之寬高; 尺寸不同時共用函數只標status, 兩邊寬高由此補
let pngSize = (fp) => {
    let fd = fs.openSync(fp, 'r')
    try {
        let b = Buffer.alloc(24)
        fs.readSync(fd, b, 0, 24, 0)
        if (b.toString('latin1', 12, 16) !== 'IHDR') {
            throw new Error(`not a png: ${fp}`)
        }
        return [b.readUInt32BE(16), b.readUInt32BE(20)]
    }
    finally {
        fs.closeSync(fd)
    }
}

let r = null
let rows = []
try {
    r = compareImageDirs(dirA, dirB, { pattern: /\.png$/, ...(side ? { sideBySideDir: dirStage } : {}) })
    for (let f of r.files) {
        if (f.status === 'missingInB') {
            continue
        }
        if (f.status === 'sizeMismatch') {
            rows.push({ file: f.file, sizeDiff: [...pngSize(path.join(dirA, f.file)), ...pngSize(path.join(dirB, f.file))] })
            continue
        }
        let row = { file: f.file, diffPixels: f.rgbaDiff, maxChannelDelta: f.maxChannelDelta }
        if (f.rgbaDiff > 0) {
            let b = f.rgbaDiffBox
            row.bbox = [b.x0, b.y0, b.x1, b.y1]
        }
        if (f.sideBySide) {
            row.sbs = 'sbs-' + f.file
            fs.renameSync(f.sideBySide, path.join(outDir, row.sbs))
        }
        rows.push(row)
    }
}
finally {
    fs.rmSync(dirStage, { recursive: true, force: true }) //比對或改名中途拋錯時亦清除暫存夾
}

let sum = {
    dirA, dirB,
    nA: r.files.length, nB: rows.length + r.onlyInB.length, nCompared: rows.length,
    onlyA: r.onlyInA, onlyB: r.onlyInB,
    nIdentical: rows.filter((x) => x.diffPixels === 0).length,
    nDiffer: rows.filter((x) => x.diffPixels > 0 || x.sizeDiff).length,
    totalDiffPixels: rows.reduce((s, x) => s + (x.diffPixels || 0), 0),
    differ: rows.filter((x) => x.diffPixels > 0 || x.sizeDiff),
}
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(sum, null, 2))
console.log(`compared=${sum.nCompared} identical=${sum.nIdentical} differ=${sum.nDiffer} totalDiffPixels=${sum.totalDiffPixels} onlyA=${sum.onlyA.length} onlyB=${sum.onlyB.length}`)
for (let x of sum.differ) {
    console.log('  DIFF', JSON.stringify(x))
}
