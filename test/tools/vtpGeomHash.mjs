//以本套件實際使用之loadVtpAsGeometry載入四種編碼之合成VTP, 輸出vtk.js解析結果與geometry之雜湊(升版前後比對用, 規則帳本R08)
//用法: node test/tools/vtpGeomHash.mjs <輸出json>   (升版前、後各跑一次, 兩份json應逐位相同, 僅vtkVer不同)
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath, pathToFileURL } from 'url'

//XMLReader之appended分支於Node無全域Node(瀏覽器才有), 補最小墊片(僅本探測腳本)
if (typeof globalThis.Node === 'undefined') {
    globalThis.Node = { ELEMENT_NODE: 1 }
}

let here = path.dirname(fileURLToPath(import.meta.url))
let root = path.resolve(here, '..', '..')
let { genMesh, variants } = await import(pathToFileURL(path.join(here, 'vtpGen.mjs')).href)
let { default: loadVtpAsGeometry } = await import(pathToFileURL(path.join(root, 'src', 'js', 'loadVtpAsGeometry.mjs')).href)
let { default: vtkXMLPolyDataReader } = await import('@kitware/vtk.js/IO/XML/XMLPolyDataReader.js')

let fpOut = process.argv[2]
if (!fpOut) {
    throw new Error('usage: node test/tools/vtpGeomHash.mjs <out.json>')
}

let sha = (ta) => crypto.createHash('sha256').update(Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength)).digest('hex').slice(0, 16)
let toAb = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)

let vtkVer = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', '@kitware', 'vtk.js', 'package.json'), 'utf8')).version
let out = { vtkVer, meshes: {} }

let m = genMesh({})
for (let [name, fn] of Object.entries(variants)) {
    let buf = fn(m)
    let reader = vtkXMLPolyDataReader.newInstance()
    reader.parseAsArrayBuffer(toAb(buf))
    let polyData = reader.getOutputData(0)
    let raw = {
        points: sha(polyData.getPoints().getData()),
        nPoints: polyData.getPoints().getNumberOfPoints(),
        polys: sha(polyData.getPolys().getData()),
        nPolysRaw: polyData.getPolys().getData().length,
        strips: sha(polyData.getStrips().getData()),
    }
    let url = URL.createObjectURL(new Blob([buf]))
    let g = await loadVtpAsGeometry(url)
    URL.revokeObjectURL(url)
    let bb = g.boundingBox
    out.meshes[name] = {
        bytes: buf.length,
        raw,
        geom: {
            pos: sha(g.getAttribute('position').array),
            idx: sha(g.getIndex().array),
            nIdx: g.getIndex().count,
            bbMin: bb.min.toArray(),
            bbMax: bb.max.toArray(),
        },
    }
}

fs.mkdirSync(path.dirname(path.resolve(fpOut)), { recursive: true })
fs.writeFileSync(fpOut, JSON.stringify(out, null, 2))
console.log('vtk.js', vtkVer, '->', fpOut)
for (let [k, v] of Object.entries(out.meshes)) {
    console.log(k, v.bytes, 'pos', v.geom.pos, 'idx', v.geom.idx, 'nIdx', v.geom.nIdx)
}
