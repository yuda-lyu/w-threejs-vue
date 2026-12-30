//VTP載入之91案對照集: 產生各案之檔案內容, 並以vtk.js直接計算其逐面座標(即改用loadVtpAsGeometry之前之作法: 只取第一個Piece, 一律經TriangleFilter)
//結果存於 test/baseline/vtp-load.json, 由 unit-vtp-load.test.mjs 比對; 重新產生: node test/tools/cmpVtpLoad.mjs <輸出json>
//規則帳本對應: sgud/rule/rulebook.md 之 R06、R13
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath } from 'url'
import vtkXMLPolyDataReader from '@kitware/vtk.js/IO/XML/XMLPolyDataReader.js'
import vtkTriangleFilter from '@kitware/vtk.js/Filters/General/TriangleFilter.js'


//vtk.js之XMLReader於appended分支使用瀏覽器全域Node, Node.js無此全域, 補最小墊片(僅測試用)
if (typeof globalThis.Node === 'undefined') {
    globalThis.Node = { ELEMENT_NODE: 1 }
}


let enc = (s) => new TextEncoder().encode(s).buffer
let toAb = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)


//純文字檔
let P4 = '0 0 0 1 0 0 1 1 0 0 1 0.5'
let T2 = '0 1 2 0 2 3'
let O2 = '3 6'
let attrLe = 'type="PolyData" version="0.1" byte_order="LittleEndian"'
let da = (type, name, nc, data, format = 'ascii') => {
    return `<DataArray type="${type}"${name ? ` Name="${name}"` : ''}${nc ? ` NumberOfComponents="${nc}"` : ''} format="${format}">${data}</DataArray>`
}
let daPts = (data, type = 'Float32') => da(type, 'Points', 3, data)
let daConn = (data, type = 'Int32') => da(type, 'connectivity', 0, data)
let daOffs = (data, type = 'Int32') => da(type, 'offsets', 0, data)
let genPiece = ({ np = 4, nv = 0, nl = 0, ns = 0, npo = 2, pts = daPts(P4), polys = daConn(T2) + daOffs(O2), pointData = '', cellData = '', cells = '' } = {}) => {
    return `<Piece NumberOfPoints="${np}" NumberOfVerts="${nv}" NumberOfLines="${nl}" NumberOfStrips="${ns}" NumberOfPolys="${npo}">${pointData}${cellData}<Points>${pts}</Points>${cells}<Polys>${polys}</Polys></Piece>`
}
let genDoc = (piece = {}, { attr = attrLe, pre = '', tail = '</VTKFile>' } = {}) => {
    let s = typeof piece === 'string' ? piece : genPiece(piece)
    return `<?xml version="1.0"?><VTKFile ${attr}>${pre}<PolyData>${s}</PolyData>${tail}`
}
let genPolys = (conn, offs) => ({ polys: daConn(conn) + daOffs(offs) })
let genCells = (name, conn, offs) => `<${name}>${daConn(conn)}${daOffs(offs)}</${name}>`


//格網, 每格二個三角形(quad為每格一個四邊形)
let genGrid = (n, quad = false) => {
    let pts = []
    let conn = []
    let offs = []
    for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n; j++) {
            pts.push(i * 1.25, j * 0.5, Math.sin(i * 0.3) * Math.cos(j * 0.2))
        }
    }
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            let a = i * (n + 1) + j
            if (quad) {
                conn.push(a, a + 1, a + n + 2, a + n + 1)
                offs.push(conn.length)
            }
            else {
                conn.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1)
                offs.push(conn.length - 3, conn.length)
            }
        }
    }
    return { pts, conn, offs }
}


//二進位區塊: 未壓縮為[位元組數, 資料], 壓縮為[區塊數, 區塊大小, 末區塊大小, 各壓縮後大小, 各壓縮區塊]
let genHead = (n, headerType) => {
    let b = Buffer.alloc(headerType === 'UInt64' ? 8 : 4)
    b.writeUInt32LE(n, 0)
    return b
}
let genBlock = (ta, headerType, compress) => {
    let raw = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength)
    if (!compress) {
        return { head: genHead(raw.length, headerType), body: raw }
    }
    let bs = 32768
    let n = Math.max(1, Math.ceil(raw.length / bs))
    let zs = Array.from({ length: n }, (v, i) => zlib.deflateSync(raw.subarray(i * bs, Math.min(raw.length, (i + 1) * bs))))
    let hs = [n, bs, raw.length - (n - 1) * bs, ...zs.map((b) => b.length)]
    return { head: Buffer.concat(hs.map((v) => genHead(v, headerType))), body: Buffer.concat(zs) }
}


//二進位檔, mode為binary(行內base64)、raw(附加原始位元組)、base64(附加base64)
let genBin = ({ mode, headerType = 'UInt32', compress = false, typeIndex = 'Int32', typePts = 'Float32', n = 12, byteOrder = 'LittleEndian', compressor = 'vtkZLibDataCompressor', quad = false }) => {
    let g = genGrid(n, quad)
    let toInt = (vs) => typeIndex === 'Int64' ? new BigInt64Array(vs.map((v) => BigInt(v))) : new Int32Array(vs)
    let arrs = [
        { type: typePts, name: 'Points', nc: 3, ta: typePts === 'Float64' ? new Float64Array(g.pts) : new Float32Array(g.pts) },
        { type: typeIndex, name: 'connectivity', nc: 0, ta: toInt(g.conn) },
        { type: typeIndex, name: 'offsets', nc: 0, ta: toInt(g.offs) },
    ]
    let offset = 0
    let datas = []
    let els = arrs.map((v) => {
        let { head, body } = genBlock(v.ta, headerType, compress)
        let data = Buffer.concat([head, body])
        if (mode !== 'raw') { //壓縮者之標頭與資料各自編碼
            data = compress ? head.toString('base64') + body.toString('base64') : data.toString('base64')
        }
        if (mode === 'binary') {
            return da(v.type, v.name, v.nc, data, 'binary')
        }
        let s = `<DataArray type="${v.type}" Name="${v.name}"${v.nc ? ` NumberOfComponents="${v.nc}"` : ''} format="appended" offset="${offset}"/>`
        datas.push(data)
        offset += data.length
        return s
    })
    let attr = `type="PolyData" version="1.0" byte_order="${byteOrder}" header_type="${headerType}"${compress ? ` compressor="${compressor}"` : ''}`
    let doc = genDoc({ np: g.pts.length / 3, npo: g.offs.length, pts: els[0], polys: els[1] + els[2] }, { attr, tail: '' })
    if (mode === 'binary') {
        return enc(`${doc}</VTKFile>`)
    }
    if (mode === 'base64') {
        return enc(`${doc}\n<AppendedData encoding="base64">\n_${datas.join('')}\n</AppendedData>\n</VTKFile>\n`)
    }
    return toAb(Buffer.concat([Buffer.from(`${doc}\n  <AppendedData encoding="raw">\n   _`), ...datas, Buffer.from('\n  </AppendedData>\n</VTKFile>\n')]))
}


let ascii = genDoc()
let g12 = genGrid(12)
let g20 = genGrid(20)
let toF32Text = (vs) => new Float32Array(vs).join(' ')
let pieceB = genPiece({ np: 3, npo: 1, pts: daPts('5 0 0 6 0 0 5 1 0'), ...genPolys('0 1 2', '3') })
let attrsLz4 = `${attrLe} compressor="vtkLZ4DataCompressor"`
let truncRaw = genBin({ mode: 'raw' })


//cases, 各為[名稱, 檔案內容(字串或ArrayBuffer)]
let cases = [
    ['純文字三角', ascii],
    ['純文字三角 12x12格 Int64索引 換行與tab分隔', genDoc({ np: g12.pts.length / 3, npo: g12.offs.length, pts: daPts(toF32Text(g12.pts)), polys: daConn(g12.conn.join('\n'), 'Int64') + daOffs(g12.offs.join('\t'), 'Int64') })],
    ['點為Float64 大座標', genDoc({ pts: daPts('250000.123456 2650000.987654 -31.25 250001.5 2650000.1 -31 250001.7 2650001.3 -30.5 250000.1 2650001.9 -30', 'Float64') })],
    ['四邊形', genDoc({ npo: 1, ...genPolys('0 1 2 3', '4') })],
    ['三角與四邊形混合', genDoc({ npo: 2, ...genPolys('0 1 2 0 1 2 3', '3 7') })],
    ['四邊形與二點面, offsets末值恰為6', genDoc({ npo: 2, ...genPolys('0 1 2 3 0 1', '4 6') })],
    ['凹五邊形', genDoc({ np: 5, npo: 1, pts: daPts('0 0 0 4 0 0 4 4 0 2 1 0 0 4 0'), ...genPolys('0 1 2 3 4', '5') })],
    ['條帶與三角', genDoc({ ns: 1, cells: genCells('Strips', '0 1 3 2', '4') })],
    ['只有條帶', genDoc({ ns: 1, npo: 0, cells: genCells('Strips', '0 1 3 2', '4'), ...genPolys('', '') })],
    ['線與點混入', genDoc({ nv: 1, nl: 1, cells: genCells('Verts', '3', '1') + genCells('Lines', '0 1 2 3', '4') })],
    ['只有線', genDoc({ nl: 1, npo: 0, cells: genCells('Lines', '0 1 2 3', '4'), polys: '' })],
    ['點在面之後', genDoc(`<Piece NumberOfPoints="4" NumberOfPolys="2"><Polys>${daConn(T2)}${daOffs(O2)}</Polys><Points>${daPts(P4)}</Points></Piece>`)],
    ['兩個Piece皆有面', genDoc(genPiece() + pieceB)],
    ['首個Piece為空 次個有面', genDoc(genPiece({ np: 0, npo: 0, pts: daPts(''), ...genPolys('', '') }) + pieceB)],
    ['含PointData與CellData', genDoc({ pointData: `<PointData Scalars="a">${da('Float32', 'a', 0, '1 2 3 4')}</PointData>`, cellData: `<CellData>${daConn('9 9')}</CellData>` })],
    ['含InformationKey(數值在前)', genDoc({ pts: `<DataArray type="Float32" Name="Points" NumberOfComponents="3" format="ascii" RangeMin="0" RangeMax="1">${P4}<InformationKey name="L2_NORM_RANGE" location="vtkDataArray" length="2"><Value index="0">0</Value><Value index="1">1.5</Value></InformationKey></DataArray>` })],
    ['含InformationKey(數值在後)', genDoc({ pts: `<DataArray type="Float32" Name="Points" NumberOfComponents="3" format="ascii"><InformationKey name="A" location="b" length="1"><Value index="0">0</Value></InformationKey>${P4}</DataArray>` })],
    ['科學記號', genDoc({ pts: daPts('0 0 0 1.5e+00 -2.5E-3 1e2 1.0000001e0 1 1e-45 .5 +1. -0') })],
    ['17位以上有效數字', genDoc({ pts: daPts('0.12345678901234567890123 0 0 9007199254740993 0 0 1.00000005960464477539 1.00000005960464477540 0 0.1 123456789.12345678 0.000000000000000000000000001') })],
    ['nan', genDoc({ pts: daPts('0 0 0 1 0 0 1 1 0 nan 1 0.5') })],
    ['1.#QNAN與inf', genDoc({ pts: daPts('0 0 0 1 0 0 1 1 0 1.#QNAN inf 0.5') })],
    ['Infinity', genDoc({ pts: daPts('0 0 0 1 0 0 1 1 0 Infinity 1 0.5') })],
    ['未引用之點為nan', genDoc({ np: 5, pts: daPts(`${P4} nan nan nan`) })],
    ['未引用之遠點', genDoc({ np: 5, pts: daPts(`${P4} 999 999 999`) })],
    ['逗號分隔', genDoc({ pts: daPts(P4.replaceAll(' ', ', ')) })],
    ['大端 純文字', genDoc({}, { attr: 'type="PolyData" version="0.1" byte_order="BigEndian"' })],
    ['純文字 但標頭寫有壓縮器', genDoc({}, { attr: `${attrLe} compressor="vtkZLibDataCompressor"` })],
    ['純文字 LZ4壓縮器', genDoc({}, { attr: attrsLz4 })],
    ['XML註解', genDoc({}, { pre: '<!-- made by x -->' })],
    ['註解在資料內', genDoc({ pts: daPts('0 0 0 1 0 0 <!-- c --> 1 1 0 0 1 0.5') })],
    ['單引號與換行屬性', ascii.replaceAll('"', '\'').replaceAll(' NumberOf', '\n NumberOf')],
    ['BOM', `\ufeff${ascii}`],
    ['UTF-16', toAb(Buffer.from(`\ufeff${ascii}`, 'utf16le'))],
    ['format大寫', ascii.replaceAll('format="ascii"', 'format="ASCII"')],
    ['缺format', ascii.replace(' format="ascii"', '')],
    ['點缺NumberOfComponents', genDoc({ pts: da('Float32', 'Points', 0, P4) })],
    ['缺NumberOfPolys', ascii.replace(' NumberOfPolys="2"', '')],
    ['缺NumberOfPoints', ascii.replace(' NumberOfPoints="4"', '')],
    ['缺NumberOfStrips', ascii.replace(' NumberOfStrips="0"', '')],
    ['缺offsets', genDoc({ polys: daConn(T2) })],
    ['缺connectivity', genDoc({ polys: daOffs(O2) })],
    ['缺Points', ascii.replace(/<Points>.*<\/Points>/, '')],
    ['Points自閉合', ascii.replace(/<Points>.*<\/Points>/, '<Points />')],
    ['點數宣告多於實際', genDoc({ np: 5 })],
    ['點數宣告少於實際', genDoc({ np: 3, npo: 1, ...genPolys('0 1 2', '3') })],
    ['面數宣告多於實際', genDoc({ npo: 3 })],
    ['面數宣告少於實際', genDoc({ npo: 1 })],
    ['索引超出範圍', genDoc(genPolys('0 1 2 0 2 9', O2))],
    ['索引為負', genDoc(genPolys('0 1 2 0 2 -1', O2))],
    ['索引為非數值', genDoc(genPolys('0 1 2 0 2 x', O2))],
    ['索引為小數', genDoc(genPolys('0 1 2 0 2 3.7', O2))],
    ['退化三角(a a b)', genDoc(genPolys('0 0 1 0 2 3', O2))],
    ['退化三角(a b a)', genDoc(genPolys('0 1 0 0 2 3', O2))],
    ['屬性值含大於符號', genDoc({ pts: `<DataArray type="Float32" NumberOfComponents="3" format="ascii" Name="z>0">${P4}</DataArray>` })],
    ['Points內有兩個DataArray', genDoc({ pts: daPts(P4) + da('Float32', 'Other', 3, '9 9 9 8 8 8 7 7 7 6 6 6') })],
    ['點型別Int32含小數', genDoc({ pts: daPts('0 0 0 10 0 0 10 10 0 0 10 5.7', 'Int32') })],
    ['點型別UInt8含負值', genDoc({ pts: daPts('0 0 0 10 0 0 10 10 0 0 10 -5', 'UInt8') })],
    ['索引型別Int16 441點', genDoc({ np: g20.pts.length / 3, npo: g20.offs.length, pts: daPts(toF32Text(g20.pts)), polys: daConn(g20.conn.join(' '), 'Int16') + daOffs(g20.offs.join(' '), 'Int16') })],
    ['空檔', ''],
    ['只有空白', '   \n'],
    ['截斷 在點資料中', ascii.slice(0, ascii.indexOf('1 1 0'))],
    ['截斷 在offsets資料中', ascii.slice(0, ascii.lastIndexOf('</DataArray>') - 1)],
    ['截斷 offsets末值後無結尾標籤', ascii.slice(0, ascii.lastIndexOf('</DataArray>'))],
    ['截斷 在Polys結束後', ascii.slice(0, ascii.indexOf('</Polys>') + 8)],
    ['截斷 結尾標籤只剩半個', ascii.slice(0, -4)],
    ['截斷 在offsets標籤前', ascii.slice(0, ascii.indexOf('<DataArray type="Int32" Name="offsets"'))],
    ['HTML頁', '<!DOCTYPE html><html><head><title>x</title></head><body><div id="app"></div></body></html>'],
    ['HTML頁無DOCTYPE', '<html><head><title>x</title></head><body>a</body></html>'],
    ['JSON', '{"state":"error","msg":"not found"}'],
    ['UnstructuredGrid純文字', ascii.replaceAll('PolyData', 'UnstructuredGrid')],
    ['ImageData', '<VTKFile type="ImageData"></VTKFile>'],
    ['svg', '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'],
    ['舊式vtk純文字', '# vtk DataFile Version 3.0\nx\nASCII\nDATASET POLYDATA\nPOINTS 3 float\n0 0 0 1 0 0 0 1 0\nPOLYGONS 1 4\n3 0 1 2\n'],
    ['無VTKFile根而有Piece', ascii.replace(/<VTKFile[^>]*>/, '<X>').replace('</VTKFile>', '</X>')],
    ['base64 UInt32', genBin({ mode: 'binary' })],
    ['base64 UInt64標頭 Int64索引', genBin({ mode: 'binary', headerType: 'UInt64', typeIndex: 'Int64' })],
    ['base64 UInt32標頭 Int64索引', genBin({ mode: 'binary', typeIndex: 'Int64' })],
    ['base64 zlib UInt32', genBin({ mode: 'binary', compress: true, n: 60 })],
    ['base64 zlib UInt64標頭 Int64索引', genBin({ mode: 'binary', compress: true, headerType: 'UInt64', typeIndex: 'Int64', n: 60 })],
    ['base64 點為Float64', genBin({ mode: 'binary', headerType: 'UInt64', typePts: 'Float64' })],
    ['base64 四邊形', genBin({ mode: 'binary', quad: true })],
    ['appended raw UInt32', genBin({ mode: 'raw' })],
    ['appended raw UInt64標頭 Int64索引', genBin({ mode: 'raw', headerType: 'UInt64', typeIndex: 'Int64' })],
    ['appended raw zlib', genBin({ mode: 'raw', compress: true, n: 60 })],
    ['appended raw zlib UInt64標頭 Int64索引', genBin({ mode: 'raw', compress: true, headerType: 'UInt64', typeIndex: 'Int64', n: 60 })],
    ['appended base64', genBin({ mode: 'base64' })],
    ['appended base64 zlib', genBin({ mode: 'base64', compress: true, n: 60 })],
    ['appended raw 四邊形', genBin({ mode: 'raw', quad: true })],
    ['大端 base64', genBin({ mode: 'binary', byteOrder: 'BigEndian' })],
    ['LZ4壓縮器 base64', genBin({ mode: 'binary', compress: true, compressor: 'vtkLZ4DataCompressor' })],
    ['appended raw 截斷末200位元組', truncRaw.slice(0, truncRaw.byteLength - 200)],
].map(([name, v]) => [name, typeof v === 'string' ? enc(v) : v])


//genZipped, 格網之各陣列以多個區塊壓縮之檔; edit(name, head, blocks)可就地改動各陣列之標頭([區塊數, 區塊大小, 末區塊大小, 各區塊壓縮後大小])與各壓縮區塊, name為Points、connectivity、offsets
let genZipped = ({ mode = 'raw', headerType = 'UInt32', size = 256, n = 12, edit = () => {} } = {}) => {
    let { pts, conn, offs } = genGrid(n)
    let datas = []
    let gen = (type, name, ta, nc = 0) => {
        let raw = Buffer.from(ta.buffer)
        let blocks = []
        for (let i = 0; i < raw.length; i += size) {
            blocks.push(zlib.deflateSync(raw.subarray(i, i + size)))
        }
        let head = [blocks.length, size, raw.length % size, ...blocks.map((b) => b.length)]
        edit(name, head, blocks)
        let h = Buffer.from((headerType === 'UInt64' ? BigUint64Array.from(head, BigInt) : Uint32Array.from(head)).buffer)
        let body = Buffer.concat(blocks)
        if (mode === 'binary') {
            return da(type, name, nc, h.toString('base64') + body.toString('base64'), 'binary')
        }
        let offset = datas.reduce((s, v) => s + v.length, 0)
        datas.push(mode === 'raw' ? Buffer.concat([h, body]) : Buffer.from(h.toString('base64') + body.toString('base64')))
        return da(type, name, nc, '', `appended" offset="${offset}`)
    }
    let piece = {
        np: pts.length / 3,
        npo: offs.length,
        pts: gen('Float32', 'Points', Float32Array.from(pts), 3),
        polys: gen('Int32', 'connectivity', Int32Array.from(conn)) + gen('Int32', 'offsets', Int32Array.from(offs)),
    }
    let doc = genDoc(piece, { attr: `type="PolyData" version="1.0" byte_order="LittleEndian" header_type="${headerType}" compressor="vtkZLibDataCompressor"`, tail: '' })
    if (datas.length === 0) {
        return toAb(Buffer.from(`${doc}</VTKFile>`))
    }
    return toAb(Buffer.concat([Buffer.from(`${doc}<AppendedData encoding="${mode}">_`), ...datas, Buffer.from('</AppendedData></VTKFile>')]))
}


//zipCases, 壓縮之對照案(不計入91案): [名稱, 檔案內容, 是否可讀取]
let zipCases = []
for (let mode of ['binary', 'raw', 'base64']) {
    for (let headerType of ['UInt32', 'UInt64']) {
        let add = (name, isGood, opt = {}) => {
            zipCases.push([`${mode} ${headerType} ${name}`, genZipped({ mode, headerType, ...opt }), isGood])
        }

        //edit只改name所指之陣列
        let on = (name, fun) => ({ edit: (key, head, blocks) => key === name ? fun(head, blocks) : undefined })
        for (let name of ['Points', 'connectivity']) {
            add(`${name} 多區塊, 末區塊較小`, true)
            add(`${name} 單一區塊`, true, { size: 65536 })
            add(`${name} 首區塊內容截斷`, false, on(name, (head, blocks) => {
                blocks[0] = blocks[0].subarray(0, blocks[0].length >> 1)
                head[3] = blocks[0].length
            }))
            add(`${name} 末區塊內容截斷`, false, on(name, (head, blocks) => {
                let b = blocks.pop()
                blocks.push(b.subarray(0, b.length >> 1))
                head[head.length - 1] = b.length >> 1
            }))
            add(`${name} 宣告長度多4`, false, on(name, (head) => {
                head[2] += 4
            }))
            add(`${name} 宣告長度少4`, false, on(name, (head) => {
                head[2] -= 4
            }))
            add(`${name} 區塊大小多4`, false, on(name, (head) => {
                head[1] += 4
            }))
            add(`${name} 區塊大小少4`, false, on(name, (head) => {
                head[1] -= 4
            }))
            add(`${name} 非zlib位元組`, false, on(name, (head, blocks) => {
                blocks[1].fill(0x41)
            }))
            add(`${name} 中間區塊損毀`, false, on(name, (head, blocks) => {
                blocks[1][2] = 7
            }))
            add(`${name} 可解壓而長度相符, 內容與校驗值不符`, false, on(name, (head, blocks) => {
                let sum = blocks[1].subarray(-4)
                let raw = zlib.inflateSync(blocks[1])
                raw[0] ^= 1
                blocks[1] = Buffer.concat([zlib.deflateSync(raw).subarray(0, -4), sum])
                head[4] = blocks[1].length
            }))
            add(`${name} 末區塊之校驗值損毀`, false, on(name, (head, blocks) => {
                blocks.at(-1)[blocks.at(-1).length - 1] ^= 1
            }))
        }
    }
}


//genFaces, 由頂點座標與索引(未給代表每3個頂點為一個三角形)取得逐面座標, 各面為9個值以逗號相連之字串; -0視同0, 取不到者為NaN
let genFaces = (position, index = null) => {
    let n = index ? index.length : position.length / 3
    let rs = []
    for (let i = 0; i < n; i += 3) {
        let t = []
        for (let j = i; j < i + 3; j++) {
            let k = index ? index[j] : j
            t.push(position[k * 3], position[k * 3 + 1], position[k * 3 + 2])
        }
        rs.push(t.map((v) => String(v === undefined ? NaN : v + 0)).join(','))
    }
    return rs
}


//sumFaces, 逐面座標之摘要: 面數與雜湊, 不超過4面者另列各面
let sumFaces = (faces) => {
    let r = { n: faces.length, sha: crypto.createHash('sha256').update(faces.join('\n')).digest('hex').slice(0, 16) }
    if (faces.length <= 4) {
        r.faces = faces
    }
    return r
}


//quiet, 執行期間不輸出主控台訊息(vtk.js對不支援之檔會輸出)
let quiet = async(fun) => {
    let keys = ['log', 'warn', 'error']
    let olds = keys.map((k) => console[k])
    keys.forEach((k) => {
        console[k] = () => {}
    })
    try {
        return await fun()
    }
    finally {
        keys.forEach((k, i) => {
            console[k] = olds[i]
        })
    }
}


//calcByVtk, 以vtk.js直接計算, 回傳sumFaces之結果或{ err }
let calcByVtk = async(ab) => {
    return quiet(() => {
        try {
            let reader = vtkXMLPolyDataReader.newInstance()
            reader.parseAsArrayBuffer(ab.slice(0))
            let filter = vtkTriangleFilter.newInstance()
            filter.setInputData(reader.getOutputData(0))
            filter.update()
            let r = filter.getOutputData(0)
            let index = r.getPolys().getData().filter((v, i) => i % 4 !== 0)
            if (index.length === 0) {
                return { err: 'vtp has no points data' }
            }
            return sumFaces(genFaces(new Float32Array(r.getPoints().getData()), index))
        }
        catch (err) {
            return { err: String(err.message).split('\n')[0] }
        }
    })
}


//直接執行時輸出結果檔
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    let fp = process.argv[2]
    if (!fp) {
        throw new Error('usage: node test/tools/cmpVtpLoad.mjs <out.json>')
    }
    let rs = {}
    for (let [name, ab] of cases) {
        rs[name] = await calcByVtk(ab)
    }
    fs.mkdirSync(path.dirname(path.resolve(fp)), { recursive: true })
    fs.writeFileSync(fp, `${JSON.stringify(rs, null, 1)}\n`)
    console.log(`${Object.keys(rs).length} cases -> ${fp}`)
}


export {
    cases,
    genDoc,
    genPiece,
    genPolys,
    genBin,
    daPts,
    genFaces,
    sumFaces,
    quiet,
    calcByVtk,
    genZipped,
    zipCases
}
