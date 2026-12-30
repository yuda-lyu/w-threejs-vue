import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js'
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


//calcAdler32, zlib之校驗值; 每3800個位元組取一次餘數, 使累加值不逾32位元整數
let calcAdler32 = (u8) => {
    let a = 1
    let b = 0
    for (let i = 0; i < u8.length;) {
        for (let end = Math.min(i + 3800, u8.length); i < end; i++) {
            a += u8[i]
            b += a
        }
        a %= 65521
        b %= 65521
    }
    return b * 65536 + a
}


//inflate, 依序解壓各zlib區塊, sizes為各區塊壓縮後大小, genSize(i)為第i個區塊解得後應有之大小, 合計為n; 任一區塊毀損、解得較多或較少者拋錯
let inflate = (blocks, sizes, genSize, n) => {
    try {
        let r = new Uint8Array(n + 1) //各區塊多給1個位元組: 解得較多者會用到, 據以判別
        let at = 0
        let k = 0
        sizes.forEach((z, i) => {
            let size = genSize(i)
            let v = unzlibSync(blocks.subarray(at, at + z), { out: r.subarray(k, k + size + 1) })
            at += z
            let sum = new DataView(blocks.buffer, blocks.byteOffset + at - 4).getUint32(0)
            if (v.length !== size || calcAdler32(v) !== sum) { //解壓函數不核對區塊結尾之校驗值
                throw genErrCount()
            }
            k += size
        })
        return r
    }
    catch (err) { //解壓函數之訊息不交給使用端
        throw genErrCount()
    }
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
    let genSize = (i) => i === nb - 1 ? word(2) || word(1) : word(1)
    let n = (nb - 1) * word(1) + genSize(nb - 1)
    let start = (3 + nb) * w
    if (start + nz > bytes.length || n > nz * 1032) { //1032為deflate之最大壓縮倍率, 宣告超過者不配置記憶體
        throw genErrCount()
    }
    return toArray(inflate(bytes.subarray(start, start + nz), sizes, genSize, n).buffer, n)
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

    //nexts, 各附加資料之起點對其後最近之另一起點, 不論該元素是否使用, 使每段皆止於下一段之前; 最末者為Infinity, 起點不為數值者不計
    let appended = null
    let offsets = tags.filter((t) => t.attrs !== null && t.attrs.get('format') === 'appended').map((t) => Number(t.attrs.get('offset')))
    let starts = [...new Set(offsets)].filter((v) => !Number.isNaN(v)).sort((a, b) => a - b)
    let nexts = new Map(starts.map((v, i) => [v, i + 1 < starts.length ? starts[i + 1] : Infinity]))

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
            let next = Math.min(nexts.get(s), end - start)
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
