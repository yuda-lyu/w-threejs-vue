//大型模型產生器: 起伏之格網曲面, 三角形數可指定, 輸出純文字VTP、壓縮VTP、二進位STL; 供兩條載入路徑之比對與效能量測使用, 即時產生, 不存入版控
import zlib from 'zlib'


//genBigModel, 產生約n個三角形(取整至格網), 回傳{ points, conn }; oz為整體之z位移
let genBigModel = (n, { oz = 0 } = {}) => {
    let nx = Math.round(Math.sqrt(n / 2))
    let ny = Math.round(n / 2 / nx)
    let points = new Float32Array((nx + 1) * (ny + 1) * 3)
    let k = 0
    for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
            let x = i / nx * 1000
            let y = j / ny * 800
            points[k++] = x
            points[k++] = y
            points[k++] = oz + 40 * Math.sin(x / 90) * Math.cos(y / 70) + 6 * Math.sin(x / 11 + y / 17)
        }
    }
    let conn = new Uint32Array(nx * ny * 6)
    k = 0
    for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
            let a = j * (nx + 1) + i
            conn.set([a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1], k)
            k += 6
        }
    }
    return { points, conn }
}


//toStl, 二進位STL
let toStl = ({ points, conn }) => {
    let n = conn.length / 3
    let b = Buffer.alloc(84 + n * 50)
    b.writeUInt32LE(n, 80)
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < 3; j++) {
            for (let k = 0; k < 3; k++) {
                b.writeFloatLE(points[conn[i * 3 + j] * 3 + k], 84 + i * 50 + 12 + (j * 3 + k) * 4)
            }
        }
    }
    return b
}


//genOffs, 三角形各面之結束位置
let genOffs = (n) => Array.from({ length: n }, (v, i) => i * 3 + 3)


//toVtpText, 純文字VTP
let toVtpText = ({ points, conn }) => {
    let n = conn.length / 3
    return Buffer.from([
        '<?xml version="1.0"?>\n<VTKFile type="PolyData" version="0.1" byte_order="LittleEndian">\n<PolyData>\n',
        `<Piece NumberOfPoints="${points.length / 3}" NumberOfPolys="${n}">\n<Points><DataArray type="Float32" NumberOfComponents="3" format="ascii">\n`,
        points.join(' '),
        '\n</DataArray></Points>\n<Polys><DataArray type="Int32" Name="connectivity" format="ascii">\n',
        conn.join(' '),
        '\n</DataArray><DataArray type="Int32" Name="offsets" format="ascii">\n',
        genOffs(n).join(' '),
        '\n</DataArray></Polys>\n</Piece>\n</PolyData>\n</VTKFile>\n',
    ].join(''))
}


//zipBlocks, 分區塊壓縮, 前附[區塊數, 區塊大小, 末區塊大小, 各區塊壓縮後大小]
let zipBlocks = (ta, size = 32768) => {
    let raw = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength)
    let blocks = []
    for (let i = 0; i < raw.length; i += size) {
        blocks.push(zlib.deflateSync(raw.subarray(i, i + size)))
    }
    let head = new Uint32Array([blocks.length, size, raw.length % size, ...blocks.map((b) => b.length)])
    return Buffer.concat([Buffer.from(head.buffer), ...blocks])
}


//toVtpZip, 附加資料以zlib壓縮之VTP, 索引為64位元整數(同ParaView預設)
let toVtpZip = ({ points, conn }) => {
    let n = conn.length / 3
    let to64 = (vs) => BigInt64Array.from(vs, (v) => BigInt(v))
    let blocks = [points, to64(conn), to64(genOffs(n))].map((v) => zipBlocks(v))
    let at = [0, blocks[0].length, blocks[0].length + blocks[1].length]
    let arr = (type, name, i, nc = '') => `<DataArray type="${type}" Name="${name}"${nc} format="appended" offset="${at[i]}"/>`
    return Buffer.concat([
        Buffer.from([
            '<?xml version="1.0"?>\n<VTKFile type="PolyData" version="1.0" byte_order="LittleEndian" header_type="UInt32" compressor="vtkZLibDataCompressor">\n<PolyData>\n',
            `<Piece NumberOfPoints="${points.length / 3}" NumberOfPolys="${n}">\n`,
            `<Points>${arr('Float32', 'Points', 0, ' NumberOfComponents="3"')}</Points>\n`,
            `<Polys>${arr('Int64', 'connectivity', 1)}${arr('Int64', 'offsets', 2)}</Polys>\n`,
            '</Piece>\n</PolyData>\n<AppendedData encoding="raw">\n_',
        ].join('')),
        ...blocks,
        Buffer.from('\n</AppendedData>\n</VTKFile>\n'),
    ])
}


//formats, 各格式: 副檔名與輸出函數
let formats = {
    text: { ext: 'vtp', gen: toVtpText },
    zip: { ext: 'vtp', gen: toVtpZip },
    stl: { ext: 'stl', gen: toStl },
}


export {
    formats
}

export default genBigModel
