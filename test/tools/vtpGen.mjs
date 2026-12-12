//合成VTP產生器(供升版視覺回歸與VTP解析等價比對, 規則帳本R08)
//四種編碼: ascii / base64未壓縮 / appended raw未壓縮 / appended raw zlib壓縮(同ParaView預設之vtkZLibDataCompressor)
//幾何: UV球(四邊形+極冠三角形) + 一個五邊形 + 一條三角帶, 點座標逐點相異
import zlib from 'zlib'


let genMesh = ({ seg = 24, rings = 16, r = 40, ox = 0 } = {}) => {
    let pts = []
    let polys = [] //每個為點索引陣列
    let strips = []

    //北極
    pts.push(ox, 0, r)
    for (let i = 1; i < rings; i++) {
        let phi = Math.PI * i / rings
        for (let j = 0; j < seg; j++) {
            let th = 2 * Math.PI * j / seg
            pts.push(ox + r * Math.sin(phi) * Math.cos(th), r * Math.sin(phi) * Math.sin(th), r * Math.cos(phi))
        }
    }
    let south = pts.length / 3
    pts.push(ox, 0, -r)

    let ring = (i, j) => 1 + (i - 1) * seg + (j % seg)
    for (let j = 0; j < seg; j++) {
        polys.push([0, ring(1, j), ring(1, j + 1)])
    }
    for (let i = 1; i < rings - 1; i++) {
        for (let j = 0; j < seg; j++) {
            polys.push([ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j + 1)])
        }
    }
    for (let j = 0; j < seg; j++) {
        polys.push([ring(rings - 1, j + 1), ring(rings - 1, j), south])
    }

    //五邊形(球下方之平面)
    let p0 = pts.length / 3
    for (let k = 0; k < 5; k++) {
        let a = 2 * Math.PI * k / 5
        pts.push(ox + 25 * Math.cos(a), 25 * Math.sin(a) + 0.37 * k, -r - 12)
    }
    polys.push([p0, p0 + 1, p0 + 2, p0 + 3, p0 + 4])

    //三角帶(球上方, 6點鋸齒)
    let s0 = pts.length / 3
    for (let k = 0; k < 6; k++) {
        pts.push(ox - 30 + 12 * k, (k % 2 === 0 ? -8 : 8) + 0.11 * k, r + 14)
    }
    strips.push([s0, s0 + 1, s0 + 2, s0 + 3, s0 + 4, s0 + 5])

    let flat = (cells) => {
        let conn = []
        let offs = []
        let n = 0
        for (let c of cells) {
            conn.push(...c)
            n += c.length
            offs.push(n)
        }
        return { conn, offs }
    }

    let P = flat(polys)
    let S = flat(strips)
    return { pts, polyConn: P.conn, polyOffs: P.offs, stripConn: S.conn, stripOffs: S.offs, nPolys: polys.length, nStrips: strips.length }
}


let head = (m, extra) => {
    return `<?xml version="1.0"?>\n<VTKFile type="PolyData" version="0.1" byte_order="LittleEndian" header_type="UInt32"${extra || ''}>\n  <PolyData>\n    <Piece NumberOfPoints="${m.pts.length / 3}" NumberOfVerts="0" NumberOfLines="0" NumberOfStrips="${m.nStrips}" NumberOfPolys="${m.nPolys}">\n`
}

let arrays = (m) => {
    return [
        ['Points', 'Float32', 3, '', new Float32Array(m.pts)],
        ['Strips', 'Int32', 1, 'connectivity', new Int32Array(m.stripConn)],
        ['Strips', 'Int32', 1, 'offsets', new Int32Array(m.stripOffs)],
        ['Polys', 'Int32', 1, 'connectivity', new Int32Array(m.polyConn)],
        ['Polys', 'Int32', 1, 'offsets', new Int32Array(m.polyOffs)],
    ]
}

//依區段名分組輸出 <Points>/<Strips>/<Polys>
let body = (m, fmtOf) => {
    let out = ''
    let cur = ''
    let list = arrays(m)
    for (let i = 0; i < list.length; i++) {
        let [sec, type, nc, name, ta] = list[i]
        if (sec !== cur) {
            if (cur) {
                out += `      </${cur}>\n`
            }
            out += `      <${sec}>\n`
            cur = sec
        }
        let attrName = name ? ` Name="${name}"` : ''
        let attrNc = nc > 1 ? ` NumberOfComponents="${nc}"` : ''
        out += `        ${fmtOf(i, type, attrName, attrNc, ta)}\n`
    }
    out += `      </${cur}>\n    </Piece>\n  </PolyData>\n`
    return out
}

let u8 = (ta) => new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength)

//未壓縮: UInt32位元組數標頭 + 資料
let plainBlock = (ta) => {
    let b = Buffer.alloc(4 + ta.byteLength)
    b.writeUInt32LE(ta.byteLength, 0)
    Buffer.from(u8(ta)).copy(b, 4)
    return b
}

//zlib壓縮: 標頭[nblocks, blocksize, lastblocksize, ...壓縮後各區塊位元組數](UInt32) + 各壓縮區塊, 分區塊(blocksize取32768)
let zBlock = (ta) => {
    let raw = Buffer.from(u8(ta))
    let bs = 32768
    let n = Math.max(1, Math.ceil(raw.length / bs))
    let blocks = []
    for (let i = 0; i < n; i++) {
        blocks.push(zlib.deflateSync(raw.subarray(i * bs, Math.min(raw.length, (i + 1) * bs))))
    }
    let last = raw.length - (n - 1) * bs
    let h = Buffer.alloc(4 * (3 + n))
    h.writeUInt32LE(n, 0)
    h.writeUInt32LE(bs, 4)
    h.writeUInt32LE(last, 8)
    blocks.forEach((b, i) => h.writeUInt32LE(b.length, 12 + 4 * i))
    return Buffer.concat([h, ...blocks])
}

let asciiVtp = (m) => {
    let xml = head(m) + body(m, (i, type, an, nc, ta) => `<DataArray type="${type}"${an}${nc} format="ascii">${Array.from(ta).join(' ')}</DataArray>`) + '</VTKFile>\n'
    return Buffer.from(xml)
}

let base64Vtp = (m) => {
    let xml = head(m) + body(m, (i, type, an, nc, ta) => `<DataArray type="${type}"${an}${nc} format="binary">${plainBlock(ta).toString('base64')}</DataArray>`) + '</VTKFile>\n'
    return Buffer.from(xml)
}

let appended = (m, blockFn, extra) => {
    let list = arrays(m)
    let blocks = list.map((a) => blockFn(a[4]))
    let offs = []
    let o = 0
    for (let b of blocks) {
        offs.push(o)
        o += b.length
    }
    let xml = head(m, extra) + body(m, (i, type, an, nc) => `<DataArray type="${type}"${an}${nc} format="appended" offset="${offs[i]}"/>`)
    return Buffer.concat([Buffer.from(xml + '  <AppendedData encoding="raw">\n    _'), ...blocks, Buffer.from('\n  </AppendedData>\n</VTKFile>\n')])
}

let appendedPlainVtp = (m) => appended(m, plainBlock, '')
let appendedZlibVtp = (m) => appended(m, zBlock, ' compressor="vtkZLibDataCompressor"')

let variants = {
    ascii: asciiVtp,
    base64: base64Vtp,
    appendedPlain: appendedPlainVtp,
    appendedZlib: appendedZlibVtp,
}


export { genMesh, variants }
