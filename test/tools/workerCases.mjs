//背景與主執行緒兩條載入路徑之比對案(VTP之格式細節另以cmpVtpLoad之91案與壓縮案比對): 各格式之較大模型、含非有限座標者、內容有錯者
import genBigModel, { formats } from './bigModel.mjs'


let enc = (s) => new Uint8Array(new TextEncoder().encode(s))
let genFacet = (vs) => `facet normal 0 0 1\nouter loop\n${vs.map((v) => `vertex ${v}\n`).join('')}endloop\nendfacet\n`
let A = ['0 0 0', '1 0 0', '0 1 0']


//toStlText, 純文字STL
let toStlText = ({ points, conn }) => {
    let rs = ['solid a\n']
    for (let i = 0; i < conn.length; i += 3) {
        rs.push(genFacet([0, 1, 2].map((j) => Array.from(points.subarray(conn[i + j] * 3, conn[i + j] * 3 + 3)).join(' '))))
    }
    rs.push('endsolid a\n')
    return enc(rs.join(''))
}


//buildCases, 由約n個三角形之模型產生各案: [名稱, 種類, 內容]; 依序為正常者9案(其中2案含剔除)與有錯者3案
let buildCases = (n) => {
    let m = genBigModel(n)
    let u8 = (b) => new Uint8Array(b) //複製為獨立之緩衝
    let nan = u8(formats.stl.gen(m))
    new DataView(nan.buffer).setFloat32(84 + 12, NaN, true)
    let stl = u8(formats.stl.gen(m))
    let far = genBigModel(n, { oz: 250000 })
    return [
        ['stl', 'stl', stl],
        ['text', 'vtp', u8(formats.text.gen(m))],
        ['zip', 'vtp', u8(formats.zip.gen(m))],
        ['stl far', 'stl', u8(formats.stl.gen(far))],
        ['zip far', 'vtp', u8(formats.zip.gen(far))],
        ['stl text', 'stl', toStlText(m)],
        ['stl one', 'stl', enc(`solid a\n${genFacet(A)}endsolid a\n`)],
        ['stl nan', 'stl', nan],
        ['stl text nan', 'stl', enc(`solid a\n${genFacet(A)}${genFacet(['0 0 0', 'nan 0 0', '0 1 0'])}endsolid a\n`)],
        ['stl truncated', 'stl', stl.slice(0, stl.length - 7)],
        ['stl facet', 'stl', enc(`solid a\n${genFacet([...A, '1 1 0'])}endsolid a\n`)],
        ['vtp html', 'vtp', enc('<html></html>')],
    ]
}


export {
    buildCases
}
