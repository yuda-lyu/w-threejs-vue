import vtkXMLPolyDataReader from '@kitware/vtk.js/IO/XML/XMLPolyDataReader.js'
import { isBlank, toText } from './parseVtpText.mjs'


let genErrPart = () => new Error('invalid vtp: must have complete Points and Polys')
let genErrCount = () => new Error('invalid vtp: must have as many values as declared')


//typesBin, 二進位資料各型別所用之陣列; 64位元整數以兩個32位元(低位在前)表示, 供呼叫端以原值檢查
let typesBin = {
    Int8: Int8Array,
    UInt8: Uint8Array,
    Int16: Int16Array,
    UInt16: Uint16Array,
    Int32: Int32Array,
    UInt32: Uint32Array,
    Int64: Uint32Array,
    UInt64: Uint32Array,
    Float32: Float32Array,
    Float64: Float64Array,
}


//fromBase64, 標頭與資料可各自編碼後相接, 故依結尾之等號分段解碼再合併
let fromBase64 = (text) => {
    let ss
    try {
        ss = (text.match(/[^=]+=*/g) || []).map((s) => atob(s))
    }
    catch (err) { //非base64內容或中途截斷
        throw genErrCount()
    }
    let r = new Uint8Array(ss.reduce((n, s) => n + s.length, 0))
    let n = 0
    for (let s of ss) {
        for (let i = 0; i < s.length; i++) {
            r[n++] = s.charCodeAt(i)
        }
    }
    return r
}


//mark, 只含4個位元組之zlib區塊與其內容, 附於各區塊之後
let mark = {
    zip: [0x78, 0x01, 0x01, 0x04, 0x00, 0xfb, 0xff, 0x9d, 0x3a, 0xc5, 0x71, 0x05, 0x21, 0x02, 0x0e],
    raw: [0x9d, 0x3a, 0xc5, 0x71],
}


//inflate, 以vtk.js之讀取器解壓各zlib區塊(sizes為各區塊壓縮後大小), 解得長度須為n
//vtk.js對解得不足者留0而不報錯, 故於末端附加mark: 解得後mark不在預期位置即為長度不符
let inflate = (blocks, sizes, n) => {
    let head = new TextEncoder().encode('<VTKFile type="PolyData" compressor="vtkZLibDataCompressor"><PolyData><Piece NumberOfPoints="1"><Points><DataArray type="UInt8" format="appended" offset="0"/></Points></Piece></PolyData>\n<AppendedData encoding="raw">_')
    let tail = new TextEncoder().encode('\0\n</AppendedData></VTKFile>')
    let words = new Uint8Array(new Uint32Array([sizes.length + 1, 0, n + mark.raw.length, ...sizes, mark.zip.length]).buffer)
    let input = new Uint8Array(head.length + words.length + blocks.length + mark.zip.length + tail.length)
    let k = 0
    for (let v of [head, words, blocks, mark.zip, tail]) {
        input.set(v, k)
        k += v.length
    }
    let reader = vtkXMLPolyDataReader.newInstance()
    try {
        reader.parseAsArrayBuffer(input.buffer)
    }
    catch (err) {
        if (err instanceof RangeError) { //解得者多於所宣告
            throw genErrCount()
        }
        throw err
    }
    let r = reader.getOutputData(0).getPoints().getData()
    if (!mark.raw.every((v, i) => v === r[n + i])) {
        throw genErrCount()
    }
    return r.slice(0, n)
}


//decode, 將標頭與資料相接之位元組解碼為Type陣列; w為標頭各值之位元組數(4或8)
let decode = (bytes, Type, w, isZip) => {
    let view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
    let word = (i) => { //標頭之第i個值
        if ((i + 1) * w > bytes.length) {
            throw genErrCount()
        }
        return view.getUint32(i * w, true) + (w === 8 ? view.getUint32(i * w + 4, true) * 4294967296 : 0)
    }

    //toArray, 位元組數須為整數個元素, 且不超過現有者(中途截斷)
    let toArray = (buffer, size) => {
        if (size % Type.BYTES_PER_ELEMENT !== 0 || size > buffer.byteLength) {
            throw genErrCount()
        }
        return new Type(buffer, 0, size / Type.BYTES_PER_ELEMENT)
    }

    //未壓縮者標頭為[位元組數]
    if (!isZip) {
        return toArray(bytes.slice(w).buffer, word(0))
    }

    //壓縮者標頭為[區塊數, 區塊大小, 末區塊大小(0代表同區塊大小), 各區塊壓縮後大小]
    let nb = word(0)
    if (nb === 0) {
        return new Type(0)
    }
    word(2 + nb) //標頭須完整
    let sizes = Array.from({ length: nb }, (v, i) => word(3 + i))
    let nz = sizes.reduce((s, v) => s + v, 0)
    let n = (nb - 1) * word(1) + (word(2) || word(1))
    let start = (3 + nb) * w
    if (start + nz > bytes.length || n > nz * 1032) { //1032為deflate之最大壓縮倍率, 宣告超過者不配置記憶體
        throw genErrCount()
    }
    return toArray(inflate(bytes.subarray(start, start + nz), sizes, n).buffer, n)
}


//getAppended, 取附加資料之起訖與是否為base64; 起點為底線之後
let getAppended = (u8, tags) => {
    let t = tags.at(-1) //readVtpTags遇附加資料即止, 故有者必為最末
    let start = t.name === 'AppendedData' && t.kind === 'open' ? u8.indexOf(95, t.end) : -1
    if (start < 0 || !u8.subarray(t.end, start).every(isBlank)) {
        throw genErrPart()
    }
    start++
    let end = u8.length
    for (let i = u8.lastIndexOf(60); i >= start; i = u8.lastIndexOf(60, i - 1)) { //資料內可有小於符號, 故自檔尾往前找結尾標籤
        if (u8[i + 1] === 47 && toText(u8, i, i + 14) === '</AppendedData') {
            end = i
            break
        }
    }
    return { start, end, isBase64: t.attrs.get('encoding') === 'base64' }
}


//createVtpDecoder, 產生解碼函數(t, getText), t為二進位(binary或appended)之DataArray標籤, getText為取其行內文字之函數; 回傳typesBin所列型別之陣列
let createVtpDecoder = (u8, tags) => {
    let root = tags.find((t) => t.name === 'VTKFile')
    let compressor = root.attrs.get('compressor')
    let byteOrder = root.attrs.get('byte_order')
    let headerType = root.attrs.get('header_type') || 'UInt32'

    //各附加資料之起點, 不論該元素是否使用, 使每段皆止於下一段之前
    let appended = null
    let offsets = tags.filter((t) => t.attrs !== null && t.attrs.get('format') === 'appended').map((t) => Number(t.attrs.get('offset')))

    return (t, getText) => {
        if (compressor && compressor !== 'vtkZLibDataCompressor') {
            throw new Error('invalid vtp.compressor: must be vtkZLibDataCompressor')
        }
        if (byteOrder && byteOrder !== 'LittleEndian') {
            throw new Error('invalid vtp.byte_order: must be LittleEndian')
        }
        if (headerType !== 'UInt32' && headerType !== 'UInt64') {
            throw new Error('invalid vtp.header_type: must be UInt32 or UInt64')
        }

        //bytes
        let bytes
        if (t.attrs.get('format') === 'binary') {
            bytes = fromBase64(getText())
        }
        else {
            appended = appended || getAppended(u8, tags)
            let { start, end, isBase64 } = appended
            let s = t.attrs.get('offset')
            if (!/^\d+$/.test(s)) {
                throw genErrPart()
            }
            s = Number(s)
            let next = offsets.reduce((r, v) => v > s && v < r ? v : r, end - start)
            bytes = u8.subarray(Math.min(start + s, end), start + next)
            if (isBase64) {
                bytes = fromBase64(toText(bytes, 0, bytes.length))
            }
        }

        return decode(bytes, typesBin[t.attrs.get('type')], headerType === 'UInt64' ? 8 : 4, Boolean(compressor))
    }
}


export {
    typesBin,
    genErrPart,
    genErrCount
}

export default createVtpDecoder
