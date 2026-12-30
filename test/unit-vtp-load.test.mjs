import assert from 'assert/strict'
import fs from 'fs'
import zlib from 'zlib'
import loadVtpAsGeometry from '../src/js/loadVtpAsGeometry.mjs'
import parseVtpText, { readFloats, readInts, readVtpTags } from '../src/js/parseVtpText.mjs'
import readVtpPieces from '../src/js/readVtpPieces.mjs'
import loadArrayBuffer from '../src/js/loadArrayBuffer.mjs'
import { cases, zipCases, calcByVtk, genDoc, genPiece, genPolys, genBin, daPts, genFaces, sumFaces, quiet } from './tools/cmpVtpLoad.mjs'
import createFileServer from './tools/fileServer.mjs'


//VTP載入
//規則帳本對應: sgud/rule/rulebook.md 之 R06(vtk.js用法)、R13(載入)

let base = JSON.parse(fs.readFileSync(new URL('./baseline/vtp-load.json', import.meta.url), 'utf8'))
let enc = (s) => new TextEncoder().encode(s)


//load, 由檔案內容載入, 回傳{ geometry, position, index, warns }
let load = async(content, opt = {}) => {
    let url = URL.createObjectURL(new Blob([content]))
    let warns = []
    try {
        let geometry = await quiet(() => loadVtpAsGeometry(url, { onWarn: (msg) => warns.push(msg), ...opt }))
        return { geometry, position: geometry.getAttribute('position').array, index: geometry.getIndex().array, warns }
    }
    finally {
        URL.revokeObjectURL(url)
    }
}

//getMsg, 載入失敗之訊息, 未失敗為null
let getMsg = async(content) => {
    try {
        await load(content)
    }
    catch (err) {
        return err.message
    }
    return null
}

//isFast, 是否由快速解析處理(否則由readVtpPieces讀取)
let isFast = (content) => {
    let u8 = typeof content === 'string' ? enc(content) : new Uint8Array(content)
    return parseVtpText(u8, readVtpTags(u8)) !== null
}

//兩個三角形之純文字檔, 各案共用之點與面
let P4 = '0 0 0 1 0 0 1 1 0 0 1 0.5'
let F1 = '0,0,0,1,0,0,1,1,0'
let F2 = '0,0,0,1,1,0,0,1,0.5'
let F5 = '5,0,0,6,0,0,5,1,0'

let msgIndex = 'invalid vtp.connectivity: must be an index of a point'
let msgRoot = 'invalid vtp: must be a VTKFile of type PolyData'
let msgPart = 'invalid vtp: must have complete Points and Polys'
let msgCompressor = 'invalid vtp.compressor: must be vtkZLibDataCompressor'
let msgOrder = 'invalid vtp.byte_order: must be LittleEndian'
let msgCount = 'invalid vtp: must have as many values as declared'


//genTyped, 4點1個四邊形之檔, 可指定各陣列之型別、內容與儲存方式
//mode為text、cdata、binary(行內base64)、raw(附加原始位元組)、base64(附加base64), 後三者可加zip; junks為附加資料內插於各陣列之前與最末之無關資料, 由PointData引用
let typedArrays = { Int8: Int8Array, UInt8: Uint8Array, Int16: Int16Array, UInt16: Uint16Array, Int32: Int32Array, UInt32: Uint32Array, Int64: BigInt64Array, UInt64: BigUint64Array, Float32: Float32Array, Float64: Float64Array }
let genTyped = ({ mode = 'text', zip = false, pts = P4, conn = '0 1 2 3', offs = '4', typePts = 'Float32', typeConn = 'Int32', typeOffs = 'Int32', np = 4, npo = 1, headerType = 'UInt32', junks = null, setBlock = null } = {}) => {
    let toBlock = (type, text) => {
        let Type = typedArrays[type]
        let raw = Buffer.from(Type.from(text.split(' '), type.endsWith('Int64') ? BigInt : Number).buffer)
        let body = zip ? zlib.deflateSync(raw) : raw
        let head = zip ? [1, raw.length, raw.length, body.length] : [raw.length]
        if (setBlock) {
            head = setBlock(type, head, body) //body可就地修改
        }
        return { head: Buffer.from((headerType === 'UInt64' ? BigUint64Array.from(head, BigInt) : Uint32Array.from(head)).buffer), body }
    }
    let toData = ({ head, body }) => {
        if (mode === 'raw') {
            return Buffer.concat([head, body])
        }
        return Buffer.from(zip ? head.toString('base64') + body.toString('base64') : Buffer.concat([head, body]).toString('base64'))
    }
    let datas = []
    let add = (data) => {
        let offset = datas.reduce((s, v) => s + v.length, 0)
        datas.push(data)
        return offset
    }
    let addJunk = (k) => junks ? `<DataArray type="Float32" Name="j${k}" format="appended" offset="${add(Buffer.from(junks[k]))}"/>` : ''
    let gen = (attr, type, text) => {
        if (mode === 'text' || mode === 'cdata') {
            return `<DataArray type="${type}" ${attr} format="ascii">${mode === 'cdata' ? `<![CDATA[${text}]]>` : text}</DataArray>`
        }
        let data = toData(toBlock(type, text))
        return mode === 'binary' ? `<DataArray type="${type}" ${attr} format="binary">${data}</DataArray>` : `<DataArray type="${type}" ${attr} format="appended" offset="${add(data)}"/>`
    }
    let s = [
        addJunk(0), gen('Name="Points" NumberOfComponents="3"', typePts, pts),
        addJunk(1), gen('Name="connectivity"', typeConn, conn),
        addJunk(2), gen('Name="offsets"', typeOffs, offs),
        addJunk(3),
    ]
    let piece = `<Piece NumberOfPoints="${np}" NumberOfPolys="${npo}"><PointData>${s[0]}${s[2]}${s[4]}${s[6]}</PointData><Points>${s[1]}</Points><Polys>${s[3]}${s[5]}</Polys></Piece>`
    let doc = `<VTKFile type="PolyData" version="1.0" byte_order="LittleEndian" header_type="${headerType}"${zip ? ' compressor="vtkZLibDataCompressor"' : ''}><PolyData>${piece}</PolyData>`
    if (datas.length === 0) {
        return `${doc}</VTKFile>`
    }
    return new Uint8Array(Buffer.concat([Buffer.from(`${doc}<AppendedData encoding="${mode}">_`), ...datas, Buffer.from('</AppendedData></VTKFile>')]))
}
let typesInt = ['Int8', 'UInt8', 'Int16', 'UInt16', 'Int32', 'UInt32', 'Int64', 'UInt64']
let modesBin = [['binary', false], ['binary', true], ['raw', false], ['raw', true], ['base64', false], ['base64', true]].map(([mode, zip]) => ({ mode, zip }))
let quadFaces = [F1, F2] //四邊形0 1 2 3三角化之結果

//getFaces, 載入後之逐面座標, 各面之頂點輪轉為自座標最小者起(繞向不變), 使四邊形之結果可與三角形者相比
let getFaces = async(content) => {
    let { position, index } = await load(content)
    return genFaces(position, index).map((f) => {
        let vs = f.match(/[^,]+,[^,]+,[^,]+/g)
        let k = vs.indexOf([...vs].sort()[0])
        return [...vs.slice(k), ...vs.slice(0, k)].join()
    }).sort()
}


//diffs, 91案內依規格與改前不同者之預期結果: [所依規則, { faces, count }或{ err }], count為剔除之三角形數
let diffs = {

    //全部Piece合併
    '兩個Piece皆有面': ['載-5', { faces: [F1, F2, F5] }],
    '首個Piece為空 次個有面': ['載-5', { faces: [F5] }],

    //索引須為頂點之索引
    '索引超出範圍': ['載-3', { err: msgIndex }],
    '索引為負': ['載-3', { err: msgIndex }],
    '索引為非數值': ['載-3', { err: msgIndex }],
    '索引為小數': ['載-3', { err: msgIndex }],
    '點缺NumberOfComponents': ['載-3', { err: msgIndex }], //視為每點1值, 只有前4個值成點
    '缺NumberOfPoints': ['載-3', { err: msgIndex }], //視為0點
    '面數宣告多於實際': ['載-3', { err: msgIndex }], //缺少者為第3面之索引
    '截斷 在offsets資料中': ['載-3', { err: msgIndex }],

    //純文字檔不受位元組序、壓縮器、BOM影響
    '大端 純文字': ['載-7', { faces: [F1, F2] }],
    '純文字 LZ4壓縮器': ['載-7', { faces: [F1, F2] }],
    'BOM': ['載-7', { faces: [F1, F2] }],

    //註解不使其後之數值遺失
    '註解在資料內': ['載-7', { faces: [F1, F2] }],

    //非有限座標之三角形剔除
    'nan': ['載-8', { faces: [F1], count: 1 }],
    '1.#QNAN與inf': ['載-8', { faces: [F1], count: 1 }],
    'Infinity': ['載-8', { faces: [F1], count: 1 }],
    '逗號分隔': ['載-8', { faces: [], count: 2 }],
}
for (let name of ['UTF-16', '空檔', '只有空白', 'HTML頁', 'HTML頁無DOCTYPE', 'JSON', 'UnstructuredGrid純文字', 'ImageData', 'svg', '舊式vtk純文字', '無VTKFile根而有Piece']) {
    diffs[name] = ['載-7', { err: msgRoot }]
}
for (let name of ['含InformationKey(數值在後)', 'format大寫', '缺format', '缺offsets', '缺connectivity', '缺Points', 'Points自閉合', '截斷 在點資料中', '截斷 在offsets標籤前']) {
    diffs[name] = ['載-7', { err: msgPart }]
}
diffs['大端 base64'] = ['載-7', { err: msgOrder }]
diffs['LZ4壓縮器 base64'] = ['載-7', { err: msgCompressor }]


describe('unit-vtp-load', function() {

    describe('91案對照集: 除明列之差異外, 逐面座標與改前相同', function() {

        it('案數、基準與差異表一致: 91案皆有基準, 差異表內每案之預期確與基準不同', function() {
            assert.equal(cases.length, 91)
            assert.deepEqual(Object.keys(base), cases.map(([name]) => name))
            assert.equal(Object.keys(diffs).length, 40)
            for (let [name, [, want]] of Object.entries(diffs)) {
                assert.ok(base[name], name)
                assert.notDeepEqual(want.err ? { err: want.err } : sumFaces(want.faces), base[name], name)
            }
        })

        for (let [name, content] of cases) {
            let [rule, want] = diffs[name] || ['載-1', null]
            it(`[${rule}] ${name}${want ? '(與改前不同)' : ''}`, async function() {
                let err = want ? want.err : base[name].err
                if (err) {
                    assert.equal(String(await getMsg(content)).split('\n')[0], err) //vtk.js之訊息自次行起為輸入全文, 只比首行
                    return
                }
                let { position, index, warns } = await load(content)
                assert.deepEqual(sumFaces(genFaces(position, index)), want ? sumFaces(want.faces) : base[name])
                assert.deepEqual(warns, want && want.count ? [{ code: 'non-finite-vertex', count: want.count }] : [])
            })
        }

    })

    describe('快速解析', function() {

        it('[載-1] 回傳之geometry含position與index而無normal, 範圍已計算; 是否經快速解析皆同', async function() {
            let quad = genDoc({ npo: 1, ...genPolys('0 1 2 3', '4') })
            assert.deepEqual([isFast(genDoc()), isFast(quad)], [true, false])
            for (let content of [genDoc(), quad]) {
                let { geometry } = await load(content)
                assert.deepEqual(Object.keys(geometry.attributes), ['position'])
                assert.ok(geometry.getAttribute('position').array instanceof Float32Array)
                assert.equal(geometry.getAttribute('position').count, 4)
                assert.equal(geometry.getIndex().count, 6)
                assert.deepEqual([geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()], [[0, 0, 0], [1, 1, 0.5]])
                assert.ok(geometry.boundingSphere.radius > 0)
            }
        })

        it('[載-2] 只處理單一Piece、純文字、全為三角形且個數相符者', function() {
            let m = new Map(cases)
            let yes = ['純文字三角', '純文字三角 12x12格 Int64索引 換行與tab分隔', '點為Float64 大座標', '點在面之後', '含PointData與CellData', '含InformationKey(數值在前)', '科學記號', '17位以上有效數字', '大端 純文字', '純文字 LZ4壓縮器', 'XML註解', '單引號與換行屬性', 'BOM', '缺NumberOfStrips', '屬性值含大於符號']
            let no = ['四邊形', '三角與四邊形混合', '四邊形與二點面, offsets末值恰為6', '條帶與三角', '線與點混入', '兩個Piece皆有面', '註解在資料內', '缺NumberOfPolys', '點缺NumberOfComponents', 'Points內有兩個DataArray', '點數宣告多於實際', '點數宣告少於實際', '面數宣告多於實際', '面數宣告少於實際', '點型別Int32含小數', '索引型別Int16 441點', '截斷 在offsets資料中', '截斷 結尾標籤只剩半個', 'base64 UInt32', 'appended raw UInt32']
            assert.deepEqual(yes.filter((k) => !isFast(m.get(k))), [])
            assert.deepEqual(no.filter((k) => isFast(m.get(k))), [])
        })

        it('[載-2] 屬性值內之大於符號不視為標籤結尾: 其後之屬性與數值照常讀取', async function() {
            for (let q of ['"', '\'']) {
                let content = genDoc({ pts: `<DataArray Name=${q}z>0 1 2${q} type="Float32" NumberOfComponents="3" format="ascii">${P4}</DataArray>` })
                assert.equal(isFast(content), true)
                let { position, index } = await load(content)
                assert.deepEqual(genFaces(position, index), [F1, F2])
            }
        })

        it('[載-2] 屬性之等號前後可有空白, 屬性之間可無空白; 沒有值之文字略過', async function() {
            for (let attr of ['type = "Float32" NumberOfComponents\n=\t"3" format="ascii"', 'type="Float32"NumberOfComponents="3"format="ascii"', 'a type="Float32" b= NumberOfComponents="3" = format="ascii" c']) {
                let content = genDoc({ pts: `<DataArray ${attr}>${P4}</DataArray>` })
                assert.equal(isFast(content), true, attr)
                let { position, index } = await load(content)
                assert.deepEqual(genFaces(position, index), [F1, F2], attr)
            }
        })

        it('[載-2] 未以引號界定之屬性值視為未給', async function() {
            assert.equal(await getMsg(genDoc()), null)
            assert.equal(await getMsg(genDoc().replace('NumberOfPoints="4"', 'NumberOfPoints=x4x')), msgIndex) //點數視為0, 索引皆不為頂點
        })

        it('[載-2] 註解內之標籤與箭號、DOCTYPE、名稱含連字號之元素皆不影響解析', async function() {
            let content = genDoc(`<a-b/><ab-c/><a--b/>${genPiece()}`, { pre: '<!-- a>b ->c -x> <Piece NumberOfPoints="9"> -->' }).replace('<VTKFile', '<!DOCTYPE VTKFile><VTKFile')
            assert.equal(isFast(content), true)
            let { position, index } = await load(content)
            assert.deepEqual(genFaces(position, index), [F1, F2])
        })

        it('[載-1] 數值後緊接註解者不由快速解析處理, 結果與無註解者相同', async function() {
            for (let piece of [
                { pts: daPts(`${P4}<!--x-->`) },
                genPolys('0 1 2 0 2 3<!--x-->', '3 6'),
                genPolys('0 1 2 0 2 3', '3 6<!--x-->'),
            ]) {
                let content = genDoc(piece)
                assert.equal(isFast(content), false)
                let { position, index } = await load(content)
                assert.deepEqual(genFaces(position, index), [F1, F2])
            }
        })

        it('[載-2] 索引多於面數所需, 或offsets含非數值者, 不由快速解析處理', function() {
            assert.equal(isFast(genDoc(genPolys('0 1 2 0 2 3 1', '3 6'))), false)
            assert.equal(isFast(genDoc(genPolys('0 1 2 0 2 3', '3 x'))), false)
        })

        it('[載-2] 點數或面數為0, 或宣告個數遠超過文字所能容納者, 不由快速解析處理且不拋錯', function() {
            assert.equal(isFast(genDoc({ np: 0, pts: daPts('') })), false)
            assert.equal(isFast(genDoc({ npo: 0, ...genPolys('', '') })), false)
            assert.equal(isFast(genDoc({ np: 0, npo: 0, pts: daPts(''), ...genPolys('', '') })), false)
            assert.equal(isFast(genDoc({ np: 1e15 })), false) //依宣告個數配置記憶體者即拋RangeError
            assert.equal(isFast(genDoc({ npo: 1e15 })), false)
        })

        it('[載-4] 讀取函數回傳讀得之個數, 多於所需者回傳所需個數加1而不寫入多出者', function() {
            for (let fun of [readFloats, readInts]) {
                for (let [text, n] of [['', 0], [' 1', 1], ['1 2 ', 2], ['1 2 3', 3], ['1 2 3 4', 3]]) {
                    let out = new Float64Array(2)
                    assert.equal(fun(enc(text), 0, text.length, out, 9), n, text)
                    assert.deepEqual([...out], [n > 0 ? 1 : 0, n > 1 ? 2 : 0], text)
                }
            }
        })

        it('[載-4] 各種寫法之數值皆與Number()之結果逐位相同(20萬個固定種子之亂數與邊界值)', function() {
            let s = 20261226
            let rnd = () => { //mulberry32
                s = (s + 0x6D2B79F5) | 0
                let t = Math.imul(s ^ (s >>> 15), 1 | s)
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296
            }
            let texts = ['0', '-0', '+1.', '.5', '-.5e1', '1e-45', '7e-46', '1e-46', '3.4028235e38', '3.4028236e38', '16777217', '16777219', '9007199254740993', '1.00000005960464477539', '1.00000005960464477540', '1e22', '1e23', '1e-22', '1e-23', '123456789012345678901234567890e-30', '4.35', '0.1', '1E+2', '1e05', 'e5', '.e5', '.', '+', '-', '1e', '1e+', '1.2.3', '1e2.5', '--1', 'abc', '0x10', 'Infinity', '-Infinity', 'nan']
            let fmts = [
                (v) => String(v),
                (v) => v.toExponential(Math.floor(rnd() * 20)),
                (v) => v.toExponential(6).toUpperCase(),
                (v) => v.toFixed(Math.floor(rnd() * 12)),
                (v) => v.toPrecision(1 + Math.floor(rnd() * 20)),
            ]
            while (texts.length < 200000 || texts.length % 3 !== 0) {
                let v = (rnd() - 0.5) * 10 ** Math.floor(rnd() * 24 - 12)
                texts.push(fmts[texts.length % fmts.length](v))
            }
            let u8 = enc(genDoc({ np: texts.length / 3, npo: 1, pts: daPts(texts.join(' ')), ...genPolys('0 1 2', '3') }))
            let { position } = parseVtpText(u8, readVtpTags(u8))
            let want = new Int32Array(Float32Array.from(texts, Number).buffer)
            let got = new Int32Array(position.buffer)
            assert.equal(got.length, texts.length)
            assert.deepEqual(texts.filter((v, i) => got[i] !== want[i]), [])
        })

    })

    describe('索引檢查', function() {

        it('[載-3] 索引不為頂點之索引時拋固定訊息, 是否經快速解析皆同', async function() {
            for (let v of ['4', '9', '2147483648', '4294967296', '-1', 'x', '3.7', '1e9', 'nan']) {
                assert.equal(await getMsg(genDoc(genPolys(`0 1 2 0 2 ${v}`, '3 6'))), msgIndex, `三角形 ${v}`)
                assert.equal(await getMsg(genDoc({ npo: 1, ...genPolys(`0 1 2 ${v}`, '4') })), msgIndex, `四邊形 ${v}`)
            }
            assert.equal(await getMsg(genDoc(genPolys('0 1 2 0 2 3', '3 6'))), null)
            assert.equal(await getMsg(genDoc({ npo: 1, ...genPolys('0 1 2 3', '4') })), null)

        })

        it('[載-3] 純文字之索引與面偏移量以原值檢查: 依型別存放會折成有效值者亦報錯, 是否經快速解析與CDATA皆同', async function() {
            let folds = ['256', '65536', '4294967296', '18446744073709551616'] //8、16、32、64位元折回0之值
            for (let type of typesInt) {
                for (let mode of ['text', 'cdata']) {
                    assert.deepEqual(await getFaces(genTyped({ mode, typeConn: type, typeOffs: type })), quadFaces, type)
                    for (let v of [...folds, '-256', '2147483648', '259']) {
                        assert.equal(await getMsg(genTyped({ mode, typeConn: type, conn: `${v} 1 2 3` })), msgIndex, `connectivity ${type} ${mode} ${v}`)
                        assert.equal(await getMsg(genTyped({ mode, typeConn: type, conn: `${v} 1 2`, offs: '3' })), msgIndex, `三角形之connectivity ${type} ${mode} ${v}`)
                    }
                    for (let v of ['260', '65540', '4294967300', '-252', '5']) { //前四者折成4
                        assert.equal(await getMsg(genTyped({ mode, typeOffs: type, offs: v })), msgIndex, `offsets ${type} ${mode} ${v}`)
                    }
                    for (let v of ['259', '65539', '4294967299']) { //折成3
                        assert.equal(await getMsg(genTyped({ mode, typeOffs: type, conn: '0 1 2', offs: v })), msgIndex, `三角形之offsets ${type} ${mode} ${v}`)
                    }
                }
            }
        })

        it('[載-3] 二進位之索引與面偏移量以原值檢查: 8至64位元、行內與附加、壓縮與否皆同', async function() {
            let bads = {
                Int8: ['4', '127', '-1', '-128'],
                UInt8: ['4', '255'],
                Int16: ['4', '256', '-1', '-32768'],
                UInt16: ['4', '256', '65535'],
                Int32: ['4', '65536', '-1', '-2147483648'],
                UInt32: ['4', '65536', '4294967295'],
                Int64: ['4', '4294967296', '4294967299', '9007199254740993', '-1', '-4294967296', '-9223372036854775808'],
                UInt64: ['4', '4294967296', '4294967299', '18446744073709551615'],
                Float32: ['4', '0.5', '-1', 'NaN', 'Infinity', '4294967296'],
                Float64: ['4', '2.9999', '-1', 'NaN', '4294967299'],
            }
            for (let opt of modesBin) {
                for (let [type, vs] of Object.entries(bads)) {
                    let name = `${type} ${JSON.stringify(opt)}`
                    for (let headerType of ['UInt32', 'UInt64']) {
                        assert.deepEqual(await getFaces(genTyped({ ...opt, headerType, typeConn: type, typeOffs: type })), quadFaces, name)
                    }
                    for (let v of vs) {
                        assert.equal(await getMsg(genTyped({ ...opt, typeConn: type, conn: `0 1 ${v} 3` })), msgIndex, `connectivity ${name} ${v}`)
                        if (v !== '4') { //4為offsets之正確值
                            assert.equal(await getMsg(genTyped({ ...opt, typeOffs: type, offs: v })), msgIndex, `offsets ${name} ${v}`)
                        }
                    }
                }
            }
        })

        it('[載-3] 面偏移量須遞增, 純文字與二進位皆同; 索引0至點數減1皆可用', async function() {
            for (let opt of [{ mode: 'text' }, { mode: 'cdata' }, ...modesBin]) {
                assert.equal(await getMsg(genTyped({ ...opt, npo: 2, conn: '0 1 2 0 2 3', offs: '6 3' })), msgIndex, JSON.stringify(opt))
                assert.deepEqual(await getFaces(genTyped({ ...opt, npo: 2, conn: '0 1 2 0 2 3', offs: '3 6' })), quadFaces, JSON.stringify(opt))
                assert.deepEqual(await getFaces(genTyped({ ...opt, npo: 3, conn: '0 1 2 0 2 3', offs: '3 3 6' })), quadFaces, JSON.stringify(opt)) //沒有頂點之面略過
            }
        })

        it('[載-3] 以正號、小數點、指數寫成之整數索引照收, 是否經快速解析皆同', async function() {
            let quad = async(conn) => {
                let { position, index } = await load(genDoc({ npo: 1, ...genPolys(conn, '4') }))
                return genFaces(position, index)
            }
            let want = await quad('0 1 2 3')
            assert.equal(want.length, 2)
            for (let [a, b] of [['0.0', '3.0'], ['+0', '+3'], ['-0', '3e0']]) {
                let content = genDoc(genPolys(`${a} 1 2 0 2 ${b}`, '3 6'))
                assert.equal(isFast(content), true)
                let { position, index } = await load(content)
                assert.deepEqual(genFaces(position, index), [F1, F2], `${a} ${b}`)
                assert.deepEqual(await quad(`${a} 1 2 ${b}`), want, `${a} ${b}`)
            }
        })

        it('[載-3] 二進位檔亦檢查', async function() {
            let s = new TextDecoder('latin1').decode(genBin({ mode: 'binary', n: 1 }))
            let arrs = [...s.matchAll(/format="binary">([^<]*)</g)].map((m) => m[1])
            let bad = Buffer.from(arrs[1], 'base64')
            bad.writeInt32LE(4, 4 + 5 * 4) //共4點, 末一索引改為4
            assert.equal(await getMsg(s), null)
            assert.equal(await getMsg(s.replace(arrs[1], bad.toString('base64'))), msgIndex)
        })

    })

    describe('個數檢查', function() {

        it('[載-7] 純文字宣告之個數超過整個檔案所能容納者, 於配置記憶體之前以固定訊息拒絕', async function() {
            for (let mode of ['text', 'cdata']) {
                assert.deepEqual(await getFaces(genTyped({ mode })), quadFaces)
                for (let n of [1000, 1e9, 5e12, 1e15]) {
                    assert.equal(await getMsg(genTyped({ mode, np: n })), msgCount, `點 ${mode} ${n}`)
                    assert.equal(await getMsg(genTyped({ mode, npo: n })), msgCount, `面 ${mode} ${n}`)
                }
            }
        })

        it('[載-7] 二進位解得之個數與宣告不同者以固定訊息拒絕, 多與少皆同', async function() {
            for (let opt of modesBin) {
                for (let typePts of ['Float32', 'Float64', 'Int16', 'Int64']) {
                    let conf = { ...opt, typePts, pts: P4.replace('0.5', '0') }
                    assert.equal(await getMsg(genTyped(conf)), null)
                    for (let set of [{ np: 3 }, { np: 5 }, { np: 1e15 }, { npo: 2 }, { npo: 1e15 }]) {
                        assert.equal(await getMsg(genTyped({ ...conf, ...set })), msgCount, JSON.stringify({ ...opt, typePts, ...set }))
                    }
                }
                assert.equal(await getMsg(genTyped({ ...opt, npo: 1, conn: '0 1 2 0 2 3', offs: '3 6' })), msgCount, JSON.stringify(opt))
            }
        })

        it('[載-7] 二進位之位元組多於標頭所宣告者只讀所宣告之部分, 各型別皆同', async function() {
            let pts = P4.replace('0.5', '0')
            let want = await getFaces(genTyped({ pts }))
            for (let mode of ['binary', 'raw', 'base64']) {
                for (let typePts of ['Int8', 'UInt16', 'Int32', 'Int64', 'UInt64', 'Float32', 'Float64']) {
                    let content = genTyped({ mode, typePts, typeConn: 'UInt8', typeOffs: 'UInt8', pts: `${pts} 7 7 7`, setBlock: (type, [n]) => [type === typePts ? n / 5 * 4 : n] })
                    assert.deepEqual(await getFaces(content), want, `${mode} ${typePts}`)
                }
            }
        })

        it('[載-7] 純文字之座標個數不為3之倍數者, 不足3個之點捨去; 索引全為空白者視為不完整', async function() {
            for (let mode of ['text', 'cdata']) {
                let u8 = enc(genTyped({ mode, np: 5, pts: `${P4} 7 7` }))
                assert.equal(readVtpPieces(u8, readVtpTags(u8))[0].points.length, 12)
                assert.deepEqual(await getFaces(u8), quadFaces)
                for (let npo of [1, 2]) {
                    assert.equal(await getMsg(genTyped({ mode, npo, conn: ' '.repeat(50), offs: npo === 1 ? '4' : '3 6' })), msgPart, `${mode} ${npo}`)
                }
            }
        })

        it('[載-7] 壓縮資料之標頭與內容不符者以固定訊息拒絕, 不配置所宣告之記憶體', async function() {
            for (let mode of ['binary', 'raw', 'base64']) {
                for (let headerType of ['UInt32', 'UInt64']) {
                    let gen = (fun) => genTyped({ mode, zip: true, headerType, setBlock: (type, head) => type === 'Float32' ? fun(head) : head })
                    assert.deepEqual(await getFaces(gen((v) => v)), quadFaces)
                    for (let [name, fun] of Object.entries({
                        '區塊數極大': ([, ...v]) => [4000000000, ...v],
                        '區塊數多1': ([n, ...v]) => [n + 1, ...v],
                        '解得大小極大': ([n, , , z]) => [n, 4000000000, 4000000000, z],
                        '解得大小較小': ([n, a, b, z]) => [n, a, b - 4, z],
                        '解得大小較大': ([n, a, b, z]) => [n, a, b + 4, z],
                        '壓縮後大小極大': ([n, a, b]) => [n, a, b, 4000000000],
                        '壓縮後與解得大小皆極大': ([n]) => [n, 500000000, 500000000, 4000000000],
                    })) {
                        let mem = process.memoryUsage().arrayBuffers
                        assert.equal(await getMsg(gen(fun)), msgCount, `${mode} ${headerType} ${name}`)
                        assert.ok(process.memoryUsage().arrayBuffers - mem < 1e8, `${mode} ${headerType} ${name}`)
                    }

                    //標頭與宣告之個數相符而實際解得者較短(5點對4點)或較長(3點對4點), 不得以0補足或捨去
                    let zipped = (np, d) => genTyped({ mode, zip: true, headerType, np, conn: '0 1 2', offs: '3', setBlock: (type, [n, a, b, z]) => [n, a, type === 'Float32' ? b + d : b, z] })
                    assert.equal((await getFaces(zipped(4, 0))).length, 1)
                    assert.equal(await getMsg(zipped(5, 12)), msgCount, `${mode} ${headerType} 較短`)
                    assert.equal(await getMsg(zipped(3, -12)), msgCount, `${mode} ${headerType} 較長`)

                    //末區塊大小為0代表與區塊大小相同
                    assert.deepEqual(await getFaces(gen(([n, a, , z]) => [n, a, 0, z])), quadFaces)
                }
            }
        })

        it('[載-7] 位元組數不為整數個元素者以固定訊息拒絕, 壓縮與否皆同', async function() {
            for (let opt of modesBin) {
                let gen = (d) => genTyped({ ...opt, setBlock: (type, head) => type === 'Float32' ? head.map((v, i) => i === (opt.zip ? 2 : 0) ? v - d : v) : head })
                assert.equal(await getMsg(gen(0)), null)
                assert.equal(await getMsg(gen(1)), msgCount, JSON.stringify(opt))
                assert.equal(await getMsg(gen(2)), msgCount, JSON.stringify(opt))
            }

            //索引之個數不受宣告限制, 多出之位元組亦不得捨去
            for (let mode of ['binary', 'raw', 'base64']) {
                let gen = (d) => genTyped({ mode, typeConn: 'UInt16', setBlock: (type, [n]) => [type === 'UInt16' ? n + d : n] })
                assert.deepEqual(await getFaces(gen(0)), quadFaces)
                assert.equal(await getMsg(gen(1)), msgCount, mode)
            }
        })

        it('[載-7] 64位元之標頭連同高位讀取', async function() {
            for (let mode of ['binary', 'raw', 'base64']) {
                let gen = (d) => genTyped({ mode, headerType: 'UInt64', setBlock: (type, [n]) => [type === 'Float32' ? n + d : n] })
                assert.deepEqual(await getFaces(gen(0)), quadFaces)
                assert.equal(await getMsg(gen(4294967296)), msgCount, mode)

                //壓縮者之區塊數
                assert.equal(await getMsg(genTyped({ mode, zip: true, headerType: 'UInt64', setBlock: (type, [n, ...v]) => [n + 4294967296, ...v] })), msgCount, mode)
            }
        })

        it('[載-7] 壓縮內容損毀者拒絕, 訊息為固定訊息而非解壓函數所給者', async function() {
            for (let mode of ['binary', 'raw', 'base64']) {
                for (let [k, v] of [[1, 0], [2, 7]]) { //解壓函數之訊息依序為unexpected EOF、invalid block type
                    let content = genTyped({
                        mode,
                        zip: true,
                        setBlock: (type, head, body) => {
                            body[k] = type === 'Float32' ? v : body[k]
                            return head
                        }
                    })
                    assert.equal(await getMsg(content), msgCount, `${mode} ${k}`)
                }
            }
        })

        it('[載-7] 多個壓縮區塊: 正常者(含末區塊較小、64位元標頭)與vtk.js之結果相同; 截斷、長度多於或少於宣告、非zlib內容、校驗值不符者皆以固定訊息拒絕', async function() {
            let ns = { good: 0, bad: 0 }
            let byName = new Map(zipCases.map(([name, content]) => [name, content]))
            for (let [name, content, isGood] of zipCases) {
                if (isGood) {
                    let { position, index } = await load(content)
                    let want = await calcByVtk(byName.get(name.replace(/^raw /, 'base64 '))) //vtk.js不能讀取部分以原始位元組附加者, 以內容相同之base64者對照
                    let got = sumFaces(genFaces(position, index))
                    assert.equal(want.err, undefined, name)
                    assert.equal(JSON.stringify(got), JSON.stringify(want), name)
                    ns.good++
                }
                else {
                    assert.equal(await getMsg(content), msgCount, name)
                    ns.bad++
                }
            }
            assert.deepEqual(ns, { good: 24, bad: 120 })
        })

        it('[載-7] 附加資料之元素缺少、只有結尾標籤、無起始之底線或位移無效者, 視為不完整', async function() {
            let text = Buffer.from(genTyped({ mode: 'base64' })).toString('latin1')
            assert.equal(await getMsg(text), null)
            for (let [name, [from, to]] of Object.entries({
                '缺少': [/<AppendedData[^]*$/, ''],
                '只有結尾標籤': [/<AppendedData[^>]*>/, '</AppendedData>'],
                '無底線': [/(<AppendedData[^>]*>)_/, '$1'],
                '位移不為數字': [/offset="\d+"/, 'offset="x"'],
                '位移為負': [/offset="\d+"/, 'offset="-1"'],
                '未給位移': [/offset="\d+"/, ''],
            })) {
                assert.notEqual(text.replace(from, to), text, name)
                assert.equal(await getMsg(text.replace(from, to)), msgPart, name)
            }
        })

        it('[載-7] 附加資料之位移有重複、不依序、缺少或不為數值者, 各段仍止於其後最近之另一段之前', async function() {
            let junks = ['!!!!', '!!!!!!!!', '!!!!', '!!!!!!!!'] //非base64內容, 段落多讀到下一段即解不開
            let org = Buffer.from(genTyped({ mode: 'base64', junks })).toString('latin1')
            let offsets = [...org.matchAll(/offset="(\d+)"/g)].map((m) => Number(m[1]))
            assert.equal(new Set(offsets).size, 7)
            let gen = (attr) => `<DataArray type="Float32" Name="r" format="appended"${attr}/>`
            let rows = [
                [],
                [...offsets].reverse(),
                [...offsets, ...offsets],
                ['x', '', 'NaN', ...offsets],
                [-5, 1e9, ...offsets],
            ]
            for (let vs of rows) {
                let s = vs.map((v) => gen(` offset="${v}"`)).join('') + gen('')
                let content = new Uint8Array(Buffer.from(org.replace('<PointData>', `<PointData>${s}`), 'latin1'))
                assert.deepEqual(await getFaces(content), quadFaces, vs.join())
            }
        })

        it('[載-7] 標頭型別不為UInt32或UInt64者以固定訊息拒絕', async function() {
            assert.equal(await getMsg(genTyped({ mode: 'binary' }).replace('header_type="UInt32"', 'header_type="Int16"')), 'invalid vtp.header_type: must be UInt32 or UInt64')
            assert.deepEqual(await getFaces(genTyped({ mode: 'binary' }).replace(' header_type="UInt32"', '')), quadFaces) //未給者為UInt32
        })

    })

    describe('不使用之區段', function() {

        it('[載-7] FieldData、PointData、CellData、Verts、Lines、Strips之內容不解析: 無效者亦不影響結果', async function() {
            let bads = [
                '<DataArray type="Float32" Name="a" format="binary">!!!!</DataArray>',
                '<DataArray type="Float32" Name="a" NumberOfTuples="1e15" format="ascii">x</DataArray>',
                '<DataArray type="Unknown" Name="a" format="appended" offset="-1"/>',
                '<Array type="Unknown" Name="a" format="ascii">1</Array>',
            ]
            let quad = genPolys('0 1 2 3', '4')
            for (let bad of bads) {
                for (let polys of [{}, { npo: 1, ...quad }]) { //是否經快速解析
                    let contents = {
                        FieldData: genDoc(polys, { pre: `<FieldData>${bad}</FieldData>` }),
                        PointData: genDoc({ ...polys, pointData: `<PointData>${bad}</PointData>` }),
                        CellData: genDoc({ ...polys, cellData: `<CellData>${bad}</CellData>` }),
                    }
                    for (let name of ['Verts', 'Lines', 'Strips']) {
                        contents[name] = genDoc({ ...polys, [{ Verts: 'nv', Lines: 'nl', Strips: 'ns' }[name]]: 1e15, cells: `<${name}>${bad}</${name}>` })
                    }
                    for (let [name, content] of Object.entries(contents)) {
                        assert.ok(content.includes(bad), name)
                        assert.deepEqual(await getFaces(content), quadFaces, `${name} ${bad}`)
                    }
                }
            }
        })

        it('[載-7] 只有PolyData下之Piece視為Piece: 位於他處之Piece與PolyData下之其他元素皆不讀取', async function() {
            for (let pre of ['<FieldData NumberOfPoints="4" NumberOfPolys="2"/>', '<FieldData><Piece NumberOfPoints="4" NumberOfPolys="2"/></FieldData>']) {
                let content = genDoc(pre + genPiece())
                assert.ok(content.includes(`<PolyData>${pre}<Piece`), pre)
                assert.deepEqual(await getFaces(content), quadFaces, pre)
            }
        })

        it('[載-7] 附加資料內其他區段之資料不影響各陣列之位移, 不論位於其前、其間或其後', async function() {
            for (let mode of ['raw', 'base64']) {
                for (let zip of [false, true]) {
                    let junks = ['', 'AAAA', 'x', '<a>_</b>'.repeat(9)]
                    for (let k = 0; k < 4; k++) {
                        junks.push(junks.shift())
                        assert.deepEqual(await getFaces(genTyped({ mode, zip, junks })), quadFaces, `${mode} ${zip} ${k}`)
                    }
                }
            }
        })

    })

    describe('數值之寫法', function() {

        //各區段之內容: 三角形者經快速解析, 四邊形者不經
        let gen = (pts, conn, offs, npo = 2) => genDoc({ npo, pts: daPts(pts), ...genPolys(conn, offs) })

        it('[載-1] 內容含註解或數字之字元參照者, 結果與直接寫出者相同, 三角形與四邊形皆同', async function() {
            for (let [name, fun] of Object.entries({
                '十進位參照': (s) => s.replace('1', '&#49;'),
                '十六進位參照': (s) => s.replace('1', '&#x31;').replace(' ', '&#x20;'),
                '空白之參照': (s) => s.replaceAll(' ', '&#10;'),
                '註解在開頭': (s) => `<!-- 9 9 -->${s}`,
                '註解在中間': (s) => s.replaceAll(' ', ' <!-- 9 > 9 --> '),
                '註解在結尾': (s) => `${s} <!-- 9 -->`,
                '註解分隔兩段文字': (s) => s.replace(' ', '<!-- x --> '),
                '註解與參照': (s) => `<!-- &#49; -->${s.replace('0', '&#48;')}`,
            })) {
                assert.deepEqual(await getFaces(gen(fun(P4), '0 1 2 0 2 3', '3 6')), quadFaces, `點 三角形 ${name}`)
                assert.deepEqual(await getFaces(gen(fun(P4), '0 1 2 3', '4', 1)), quadFaces, `點 四邊形 ${name}`)
                assert.deepEqual(await getFaces(gen(P4, fun('0 1 2 0 2 3'), '3 6')), quadFaces, `connectivity 三角形 ${name}`)
                assert.deepEqual(await getFaces(gen(P4, fun('0 1 2 3'), '4', 1)), quadFaces, `connectivity 四邊形 ${name}`)
                assert.deepEqual(await getFaces(gen(P4, '0 1 2 0 2 3', fun('3 6').replace('3', '&#51;'))), quadFaces, `offsets 三角形 ${name}`)
            }

            //CDATA內之參照不還原
            assert.equal(await getMsg(genTyped({ mode: 'cdata', conn: '0 1 2 &#51;' })), msgIndex)

            //參照所還原者不為數值之字元, 視為非數值
            for (let ref of ['&amp;', '&#955;', '&#x3bb;', '&']) {
                assert.equal(await getMsg(gen(P4, `0 1 2 0 2 3${ref}`, '3 6')), msgIndex, ref)
            }
        })

        it('[載-4] 單一數值之文字極長者照常讀取, 不因長度拋錯', async function() {
            let long = (v) => `${v}.${'0'.repeat(300000)}`
            let zeros = `${'0'.repeat(300000)}3`
            for (let v of [long(1), `1${'0'.repeat(200000)}e-200000`, `${'0'.repeat(300000)}1.0e0`]) {
                assert.deepEqual(await getFaces(gen(P4.replace('1', v), '0 1 2 0 2 3', '3 6')), quadFaces)
                assert.deepEqual(await getFaces(gen(P4.replace('1', v), '0 1 2 3', '4', 1)), quadFaces)
            }
            for (let v of [long(3), zeros]) {
                assert.deepEqual(await getFaces(gen(P4, `0 1 2 0 2 ${v}`, '3 6')), quadFaces)
                assert.deepEqual(await getFaces(gen(P4, `0 1 2 ${v}`, '4', 1)), quadFaces)
                assert.deepEqual(await getFaces(gen(P4, '0 1 2 0 2 3', `${v} 6`)), quadFaces)
            }
        })

    })

    describe('多個Piece', function() {

        it('[載-5][載-6] 依序合併全部Piece, 含四邊形與空Piece者亦同, 索引各自對應其Piece之頂點', async function() {
            let gen = (x, polys) => genPiece({ np: 4, npo: 1, pts: daPts(`${x} 0 0 ${x + 1} 0 0 ${x + 1} 1 0 ${x} 1 0`), ...polys })
            let tri = genPolys('0 1 2', '3')
            let quad = genPolys('0 1 2 3', '4')
            let empty = genPiece({ np: 0, npo: 0, pts: daPts(''), ...genPolys('', '') })
            let { position, index, geometry } = await load(genDoc(gen(0, tri) + gen(10, quad) + empty + gen(20, tri)))
            let faces = genFaces(position, index)
            assert.equal(faces.length, 4)
            assert.equal(faces[0], '0,0,0,1,0,0,1,1,0')
            assert.equal(faces[3], '20,0,0,21,0,0,21,1,0')

            //四邊形所成之兩個三角形: 頂點全在第2個Piece, 合計面積為1
            let area = 0
            for (let f of faces.slice(1, 3)) {
                let [ax, ay, , bx, by, , cx, cy] = f.split(',').map(Number)
                assert.ok([ax, bx, cx].every((v) => v === 10 || v === 11), f)
                area += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2
            }
            assert.equal(area, 1)
            assert.deepEqual(geometry.boundingBox.max.toArray(), [21, 1, 0])
        })

        it('[載-5] 後面之Piece索引超出自己之頂點數時亦報錯, 不連到其他Piece之頂點', async function() {
            assert.equal(await getMsg(genDoc(genPiece() + genPiece({ np: 3, npo: 1, pts: daPts('5 0 0 6 0 0 5 1 0'), ...genPolys('0 1 3', '3') }))), msgIndex)
        })

    })

    describe('無法讀取之檔', function() {

        it('[載-7] 檔首只有部分BOM位元組者不視為BOM, 為無效檔', async function() {
            for (let head of [[239, 187, 32], [239, 32, 191], [32, 187, 191]]) {
                assert.equal(await getMsg(new Uint8Array([...head, ...enc(genDoc())])), msgRoot, head.join())
            }
        })

        it('[載-7] 損毀之標籤含整段資料者, 判讀耗時不隨資料長度之平方增加', async function() {
            let bad = genTyped({ mode: 'binary' }).replace(/format="binary">[^<]*/, `format="binary" ${'A'.repeat(200000)}`) //缺大於符號
            let t = performance.now()
            assert.equal(await getMsg(bad), msgCount)
            assert.ok(performance.now() - t < 5000) //隨平方增加者逾30秒
        })

        it('[載-7] 附加資料之段數極多者, 讀取耗時不隨段數之平方增加', async function() {
            let n = 20000
            let [pts, conn, offs] = [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), Int32Array.of(0, 1, 2), Int32Array.of(3)].map((ta) => Buffer.concat([Buffer.from(Uint32Array.of(ta.byteLength).buffer), Buffer.from(ta.buffer)]))
            let size = pts.length + conn.length + offs.length
            let gen = (type, attr, offset) => `<DataArray type="${type}" ${attr} format="appended" offset="${offset}"/>`
            let pieces = Array.from({ length: n }, (_, i) => genPiece({
                np: 3,
                npo: 1,
                pts: gen('Float32', 'Name="Points" NumberOfComponents="3"', i * size),
                polys: gen('Int32', 'Name="connectivity"', i * size + pts.length) + gen('Int32', 'Name="offsets"', i * size + pts.length + conn.length),
            }))
            let doc = `<VTKFile type="PolyData" version="1.0" byte_order="LittleEndian" header_type="UInt32"><PolyData>${pieces.join('')}</PolyData><AppendedData encoding="raw">_`
            let content = new Uint8Array(Buffer.concat([Buffer.from(doc), ...Array(n).fill([pts, conn, offs]).flat(), Buffer.from('</AppendedData></VTKFile>')]))
            let t = performance.now()
            let { index } = await load(content)
            let ms = performance.now() - t
            assert.equal(index.length, n * 3)
            assert.ok(ms < 5000, `${ms}`) //隨平方增加者逾10秒
        })

        it('[載-7] 標籤層數極多者, 判讀耗時不隨層數之平方增加; 不在所定層級之DataArray不讀取', async function() {
            let t = performance.now()
            assert.equal(await getMsg(`<VTKFile type="PolyData">${'<PolyData>'.repeat(100000)}`), 'vtp has no points data')
            assert.ok(performance.now() - t < 5000) //隨平方增加者逾30秒
            for (let polys of [{}, { npo: 1, ...genPolys('0 1 2 3', '4') }]) { //是否經快速解析
                let content = genDoc(polys)
                assert.deepEqual(await getFaces(content), quadFaces)
                for (let name of ['Points', 'Polys']) {
                    assert.equal(await getMsg(content.replace(`<${name}>`, `<${name}><Group>`).replace(`</${name}>`, `</Group></${name}>`)), msgPart, name)
                }
            }
        })

        it('[載-7] 檔案截斷於任一位置, 或載入成功或拋出明確訊息, 不出現程式內部之錯誤', async function() {
            let quad = genDoc({ npo: 1, ...genPolys('0 1 2 3', '4') })
            let bin = new Uint8Array(genBin({ mode: 'binary', n: 1 }))
            let known = [null, msgIndex, msgRoot, msgPart, 'vtp has no points data']
            for (let u8 of [enc(genDoc()), enc(quad), bin]) {
                let msgs = new Map()
                for (let n = 0; n <= u8.length; n += 3) {
                    let msg = await getMsg(u8.subarray(0, n))
                    msgs.set(msg, n)
                }
                for (let msg of msgs.keys()) {
                    assert.ok(known.includes(msg) || !/undefined|null|not a function|not iterable/.test(msg), `截斷於${msgs.get(msg)}: ${msg}`)
                }
                assert.ok(msgs.has(msgRoot) && msgs.has(msgPart), '截斷之範圍應含根標籤與資料')
            }
        })

    })

    describe('非有限座標與空模型', function() {

        it('[載-8] 剔除後position皆為有限數且只留被引用之頂點, 前後之正常三角形不變, 提示只發一次', async function() {
            let pts = '0 0 0 1 0 0 0 1 0 nan 0 0 5 5 5 7 7 7 2 0 0 3 0 0 2 1 0 inf 1 1'
            let want = ['0,0,0,1,0,0,0,1,0', '2,0,0,3,0,0,2,1,0']
            for (let [n, polys] of [
                [2, genPolys('0 1 2 3 4 5 6 7 8 9 0 1', '3 6 9 12')], //壞者在中與後
                [2, genPolys('3 4 5 0 1 2 9 0 1 6 7 8', '3 6 9 12')], //壞者在前與中
            ]) {
                let { position, index, warns, geometry } = await load(genDoc({ np: 10, npo: 4, pts: daPts(pts), ...polys }))
                assert.deepEqual(genFaces(position, index), want)
                assert.equal(position.length, 6 * 3)
                assert.ok(position.every(Number.isFinite))
                assert.deepEqual(warns, [{ code: 'non-finite-vertex', count: n }])
                assert.deepEqual(geometry.boundingBox.max.toArray(), [3, 1, 0])
            }
        })

        it('[載-8] 全部剔除者為空模型, 不拋錯; 未被引用之非有限頂點不發提示', async function() {
            let r = await load(genDoc({ pts: daPts(P4.replaceAll('1', 'nan')) }))
            assert.deepEqual([r.position.length, r.index.length, r.warns], [0, 0, [{ code: 'non-finite-vertex', count: 2 }]])
            r = await load(genDoc({ np: 5, pts: daPts(`${P4} nan inf nan`) }))
            assert.deepEqual([genFaces(r.position, r.index), r.warns], [[F1, F2], []])
        })

    })

    describe('下載', function() {

        let server = null
        let XhrOld = globalThis.XMLHttpRequest
        let fetchOld = globalThis.fetch
        before(async function() {
            server = await createFileServer()
        })
        afterEach(function() {
            globalThis.XMLHttpRequest = XhrOld
            globalThis.fetch = fetchOld
        })
        after(async function() {
            await server.close()
        })

        //genSignal, 可計算監聽數之AbortSignal
        let genSignal = () => {
            let ac = new AbortController()
            let funs = new Set()
            let { addEventListener, removeEventListener } = ac.signal
            ac.signal.addEventListener = (type, fun) => {
                funs.add(fun)
                return addEventListener.call(ac.signal, type, fun)
            }
            ac.signal.removeEventListener = (type, fun) => { //須傳入同一函數才算移除
                funs.delete(fun)
                return removeEventListener.call(ac.signal, type, fun)
            }
            return { ac, signal: ac.signal, count: () => funs.size }
        }

        //settled, 等待載入之結果; 5秒內未了結即報錯, 不拖到測試逾時
        let settled = (pm) => {
            let t = null
            let late = new Promise((resolve, reject) => {
                t = setTimeout(() => reject(new Error('not settled')), 5000)
            })
            return Promise.race([pm, late]).finally(() => clearTimeout(t))
        }

        //FakeXhr, 只含loadArrayBuffer所用之成員; 以on*函數由測試觸發
        class FakeXhr {
            constructor() {
                FakeXhr.last = this
                this.status = 200
                this.statusText = ''
                this.responseURL = ''
                this.nAbort = 0
            }

            open(method, url) {
                this.url = url
            }

            send() {
                this.sent = true
            }

            abort() {
                this.nAbort++
                this.onabort()
            }
        }

        it('進度與內容: fetch路徑回報{ url, loaded, total, prog }, 末次為100', async function() {
            let body = genDoc()
            let url = server.set('ok.vtp', body)
            let progs = []
            let geometry = await loadVtpAsGeometry(url, { onProgress: (msg) => progs.push(msg) })
            assert.equal(geometry.getIndex().count, 6)
            assert.deepEqual(progs.at(-1), { url, loaded: progs.at(-1).loaded, total: progs.at(-1).loaded, prog: 100 })
            assert.equal(progs.at(-1).loaded, enc(body).length)
        })

        it('狀態碼非2xx與連線失敗皆拋出含狀態碼或網址之訊息', async function() {
            let url = server.set('e.vtp', 'x', { status: 500 })
            await assert.rejects(loadVtpAsGeometry(url), { message: `load vtp failed[500] for url[${url}]` })
            await assert.rejects(loadVtpAsGeometry(`${server.base}/none.vtp`), { message: `load vtp failed[404] for url[${server.base}/none.vtp]` })
        })

        it('[載-12] 下載中以signal中止: 連線中斷, 以其reason拋出, 不留監聽', async function() {
            let url = server.set('hold.vtp', genDoc(), { hold: true })
            let ac = new AbortController()
            let pm = loadVtpAsGeometry(url, { signal: ac.signal })
            pm.catch(() => {})
            while (server.count('hold.vtp') === 0) {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            let reason = new Error('stop')
            ac.abort(reason)
            await assert.rejects(pm, (err) => err === reason)
            while (server.count('hold.vtp', 'aborted') === 0) {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            assert.equal(server.count('hold.vtp', 'done'), 0)
        })

        it('[載-12] 呼叫前已中止者不發出請求', async function() {
            let url = server.set('never.vtp', genDoc())
            let ac = new AbortController()
            ac.abort()
            await assert.rejects(loadVtpAsGeometry(url, { signal: ac.signal }), { name: 'AbortError' })
            assert.equal(server.count('never.vtp'), 0)
        })

        it('[載-12] 有XMLHttpRequest時以其下載: 完成、失敗、中止後皆移除signal之監聽', async function() {
            globalThis.XMLHttpRequest = FakeXhr

            //完成
            let s = genSignal()
            let progs = []
            let pm = loadVtpAsGeometry('u1', { signal: s.signal, onProgress: (msg) => progs.push(msg) })
            assert.deepEqual([FakeXhr.last.sent, FakeXhr.last.responseType, s.count()], [true, 'arraybuffer', 1])
            FakeXhr.last.onprogress({ loaded: 5, total: 0 })
            FakeXhr.last.onprogress({ loaded: 5, total: 10 })
            FakeXhr.last.response = enc(genDoc()).buffer
            FakeXhr.last.onload()
            assert.equal((await settled(pm)).getIndex().count, 6)
            assert.deepEqual(progs, [{ url: 'u1', loaded: 5, total: 0, prog: null }, { url: 'u1', loaded: 5, total: 10, prog: 50 }])
            assert.equal(s.count(), 0)

            //狀態碼與連線失敗
            for (let [act, message] of [
                [(xhr) => {
                    xhr.status = 404
                    xhr.onload()
                }, 'load vtp failed[404] for url[u2]'],
                [(xhr) => xhr.onerror(), 'load vtp failed for url[u2]'],
            ]) {
                s = genSignal()
                pm = loadVtpAsGeometry('u2', { signal: s.signal })
                act(FakeXhr.last)
                await assert.rejects(settled(pm), { message })
                assert.equal(s.count(), 0)
            }

            //中止
            s = genSignal()
            pm = loadVtpAsGeometry('u3', { signal: s.signal })
            s.ac.abort()
            assert.equal(FakeXhr.last.nAbort, 1)
            await assert.rejects(settled(pm), { name: 'AbortError' })
            assert.equal(s.count(), 0)

            //下載完成而尚未解析時中止, 不採用其結果
            s = genSignal()
            pm = loadVtpAsGeometry('u4', { signal: s.signal })
            FakeXhr.last.response = enc(genDoc()).buffer
            FakeXhr.last.onload()
            s.ac.abort()
            await assert.rejects(settled(pm), { name: 'AbortError' })
        })

        it('XMLHttpRequest之狀態碼200~299為成功, 其餘以genErr產生錯誤並傳入{ status, statusText, url }', async function() {
            globalThis.XMLHttpRequest = FakeXhr
            for (let [status, ok] of [[199, false], [200, true], [299, true], [300, false]]) {
                let ress = []
                let progs = []
                let pm = loadArrayBuffer('u5', {
                    useXhr: true,
                    onProgress: (msg) => progs.push(msg),
                    genErr: (res) => {
                        ress.push(res)
                        return new Error('bad')
                    },
                })
                let response = new ArrayBuffer(3)
                Object.assign(FakeXhr.last, { status, statusText: `s${status}`, responseURL: 'r5', response })
                FakeXhr.last.onprogress({})
                assert.deepEqual(progs, [{ url: 'u5', loaded: 0, total: 0, prog: null }])
                FakeXhr.last.onload()
                if (ok) {
                    assert.equal(await settled(pm), response)
                }
                else {
                    await assert.rejects(settled(pm), { message: 'bad' })
                }
                assert.deepEqual(ress, ok ? [] : [{ status, statusText: `s${status}`, url: 'r5' }])
            }
        })

        it('fetch之回應分段到達者依序合併; 總長度未知時total為0且prog為null, 有X-File-Size者以其為準', async function() {
            for (let [headers, total, progs] of [[{}, 0, [null, null]], [{ 'X-File-Size': '4' }, 4, [50, 100]]]) {
                globalThis.fetch = async() => new Response(new ReadableStream({
                    start: (c) => {
                        c.enqueue(new Uint8Array([1, 2]))
                        c.enqueue(new Uint8Array([3, 4]))
                        c.close()
                    },
                }), { headers })
                let msgs = []
                let buffer = await loadArrayBuffer('u6', { onProgress: (msg) => msgs.push(msg) })
                assert.deepEqual([...new Uint8Array(buffer)], [1, 2, 3, 4])
                assert.deepEqual(msgs, [2, 4].map((loaded, i) => ({ url: 'u6', loaded, total, prog: progs[i] })))
            }
        })

        it('[R13] 收到之量大於總長度(壓縮傳輸)時prog停在100, loaded與total照實回報; fetch與XMLHttpRequest皆同', async function() {
            let want = [[50, 100, 50], [100, 100, 100], [250, 100, 100]]

            globalThis.fetch = async() => new Response(new ReadableStream({
                start: (c) => {
                    [50, 50, 150].forEach((n) => c.enqueue(new Uint8Array(n)))
                    c.close()
                },
            }), { headers: { 'Content-Length': '100', 'Content-Encoding': 'gzip' } })
            let msgs = []
            let buffer = await loadArrayBuffer('u7', { onProgress: (msg) => msgs.push(msg) })
            assert.equal(buffer.byteLength, 250)
            assert.deepEqual(msgs, want.map(([loaded, total, prog]) => ({ url: 'u7', loaded, total, prog })))

            globalThis.XMLHttpRequest = FakeXhr
            msgs = []
            let pm = loadArrayBuffer('u8', { useXhr: true, onProgress: (msg) => msgs.push(msg) })
            for (let [loaded, total] of [...want, [-1, 100], [250, 0], [1, 1]]) {
                FakeXhr.last.onprogress({ loaded, total })
            }
            FakeXhr.last.response = new ArrayBuffer(250)
            FakeXhr.last.onload()
            await pm
            assert.deepEqual(msgs, [...want, [-1, 100, 0], [250, 0, null], [1, 1, 100]].map(([loaded, total, prog]) => ({ url: 'u8', loaded, total, prog })))
        })

    })

})
