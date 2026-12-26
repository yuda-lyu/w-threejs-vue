import createVtpDecoder, { genErrCount, genErrPart, typesBin } from './decodeVtpArray.mjs'
import { genErrIndex, hasRef, isBlank, readFloats, readInts, toText } from './parseVtpText.mjs'


//getCount, Piece宣告之個數, 未給或不為正整數者為0
let getCount = (piece, key) => {
    let n = Number(piece.attrs.get(key))
    return Number.isInteger(n) && n > 0 ? n : 0
}


//getPieces, 取各Piece及其Points與Polys內之DataArray(皆為標籤之序號)
let getPieces = (tags) => {
    let rs = []
    tags.forEach((t, k) => {
        if (t.kind === 'close') {
            return
        }
        if (t.name === 'Piece' && t.path === 'VTKFile/PolyData') {
            rs.push({ tag: t, Points: [], Polys: [] })
        }
        for (let section of ['Points', 'Polys']) {
            if (t.name === 'DataArray' && t.path === `VTKFile/PolyData/Piece/${section}`) {
                rs.at(-1)[section].push(k)
            }
        }
    })
    return rs
}


//getContent, 取第k個標籤之文字內容, 至首個子元素或結尾標籤為止: 註解略去, CDATA取其內容, 數字之字元參照還原(具名者皆非數值所用之字元, 不處理)
//回傳{ u8, start, end }; 內容只有一段且無須還原者直接指向原檔, 不複製
let getContent = (u8, tags, k) => {
    let parts = []
    if (tags[k].kind === 'open') {
        let start = tags[k].end
        for (let i = k + 1; ; i++) {
            let t = tags[i]
            parts.push({ start, end: t ? t.start : u8.length, isRaw: false })
            if (!t || (t.kind !== 'other' && t.kind !== 'cdata')) {
                break
            }
            if (t.kind === 'cdata') {
                parts.push({ start: t.start + 9, end: t.end - 3, isRaw: true })
            }
            start = t.end
        }
    }
    parts = parts.filter((v) => v.end > v.start)
    if (parts.length === 1 && (parts[0].isRaw || !hasRef(u8, parts[0].start, parts[0].end))) {
        return { u8, start: parts[0].start, end: parts[0].end }
    }
    let s = parts.map((v) => {
        let text = toText(u8, v.start, v.end)
        if (v.isRaw) {
            return text
        }
        return text.replace(/&#(?:(\d+)|x([\da-fA-F]+));/g, (ref, dec, hex) => {
            let c = dec ? Number(dec) : parseInt(hex, 16)
            return c < 128 ? String.fromCharCode(c) : ref
        })
    }).join('')
    let r = new TextEncoder().encode(s)
    return { u8: r, start: 0, end: r.length }
}


//readPiece, 讀取一個Piece, 回傳{ points, offs, conn }: points為依檔內型別之座標, offs為各面於conn之結束位置, conn為頂點索引
let readPiece = (u8, tags, piece, decode) => {
    let attr = (k, key) => tags[k].attrs.get(key)

    //isText, 是否為純文字, 不為可讀之格式或型別者視為不完整
    let isText = (k) => {
        let format = k === undefined ? '' : attr(k, 'format')
        if (!['ascii', 'binary', 'appended'].includes(format) || !Object.hasOwn(typesBin, attr(k, 'type'))) {
            throw genErrPart()
        }
        return format === 'ascii'
    }

    //getNumbers, 取純文字之內容與其所能容納之個數nmax(每個數值至少1字元加1分隔), 配置記憶體以此為限
    let getNumbers = (k) => {
        let c = getContent(u8, tags, k)
        if (c.u8.subarray(c.start, c.end).every(isBlank)) {
            throw genErrPart()
        }
        return { ...c, nmax: Math.floor((c.end - c.start + 1) / 2) }
    }

    //checkCount, 純文字所宣告之個數超過整個檔案之位元組數者, 不可能屬實
    let checkCount = (n) => {
        if (n > u8.length) {
            throw genErrCount()
        }
    }

    //getBinary, 解碼, is64為各值佔兩個元素之64位元整數
    let getBinary = (k) => {
        let values = decode(tags[k], () => {
            let c = getContent(u8, tags, k)
            return toText(c.u8, c.start, c.end)
        })
        return { values, is64: attr(k, 'type').endsWith('Int64') }
    }

    //readPoints, 讀取n個座標值; 純文字不足n個者只取現有者, 其後之點視為不存在
    let readPoints = (k, n) => {
        if (isText(k)) {
            checkCount(n)
            let c = getNumbers(k)
            let Type = attr(k, 'type').endsWith('Int64') ? Float64Array : typesBin[attr(k, 'type')]
            let out = new Type(Math.min(n, c.nmax))
            return out.subarray(0, readFloats(c.u8, c.start, c.end, out))
        }
        let { values, is64 } = getBinary(k)
        if (is64) {
            let bs = attr(k, 'type') === 'Int64' ? new BigInt64Array(values.buffer, 0, values.length / 2) : new BigUint64Array(values.buffer, 0, values.length / 2)
            values = Float64Array.from(bs, Number)
        }
        if (values.length !== n) {
            throw genErrCount()
        }
        return values
    }

    //readIndexs, 讀取n個須小於limit之非負整數, 於轉型前以原值檢查; 不足n個, 或有不符者拋索引錯誤; isDeclared為n是否為檔內所宣告之個數
    let readIndexs = (k, n, limit, isDeclared) => {
        if (isText(k)) {
            if (isDeclared) {
                checkCount(n)
            }
            let c = getNumbers(k)
            let out = new Uint32Array(Math.min(n, c.nmax))
            if (readInts(c.u8, c.start, c.end, out, limit) < n) {
                throw genErrIndex()
            }
            return out
        }
        let { values, is64 } = getBinary(k)
        let step = is64 ? 2 : 1
        let nv = values.length / step
        if (isDeclared && nv !== n) {
            throw genErrCount()
        }
        if (nv < n) {
            throw genErrIndex()
        }
        let out = new Uint32Array(n)
        for (let i = 0; i < n; i++) {
            let v = values[i * step]
            if (!(Number.isInteger(v) && v >= 0 && v < limit) || (is64 && values[i * 2 + 1] !== 0)) {
                throw genErrIndex()
            }
            out[i] = v
        }
        return out
    }

    //points, 各點為3個值, 不足3個者捨去
    let np = getCount(piece.tag, 'NumberOfPoints')
    let points = new Float32Array(0)
    if (np > 0) {
        let k = piece.Points[0]
        let nc = k === undefined ? 0 : Number(attr(k, 'NumberOfComponents') || '1')
        if (!(Number.isInteger(nc) && nc > 0)) {
            throw genErrPart()
        }
        points = readPoints(k, np * nc)
        np = Math.floor(points.length / 3)
        points = points.subarray(0, np * 3)
    }

    //offs, conn, 同名者以後者為準; 各面之結束位置須遞增
    let nt = getCount(piece.tag, 'NumberOfPolys')
    let offs = new Uint32Array(0)
    let conn = new Uint32Array(0)
    if (nt > 0) {
        let find = (name) => piece.Polys.filter((k) => attr(k, 'Name') === name).at(-1)
        offs = readIndexs(find('offsets'), nt, 4294967296, true)
        if (offs.some((v, i) => i > 0 && v < offs[i - 1])) {
            throw genErrIndex()
        }
        conn = readIndexs(find('connectivity'), offs.at(-1), np, false)
    }

    return { points, offs, conn }
}


//readVtpPieces, 讀取全部Piece之點與面, 只讀Points與Polys, 其他區段(FieldData、PointData、CellData、Verts、Lines、Strips)一律不解析; info為readVtpTags之結果
let readVtpPieces = (u8, info) => {
    let { tags, complete } = info
    if (!complete) {
        throw new Error('Missing closing element tag end symbol `>`')
    }
    let decode = createVtpDecoder(u8, tags)
    return getPieces(tags).map((piece) => readPiece(u8, tags, piece, decode))
}


export default readVtpPieces
