let isBlank = (c) => c === 32 || (c >= 9 && c <= 13)
let isDigit = (c) => c >= 48 && c <= 57
let toText = (u8, start, end) => new TextDecoder('latin1').decode(u8.subarray(start, end))
let toToken = (u8, start, end) => end - start > 1000 ? toText(u8, start, end) : String.fromCharCode.apply(null, u8.subarray(start, end)) //短者較快, 過長者會超出引數個數之上限
let genErrIndex = () => new Error('invalid vtp.connectivity: must be an index of a point')


//readAttrs, 由起始標籤之文字取得屬性; 值以引號界定, 值內可含大於符號
//先切成名稱、等號、引號值再配對: 損毀之檔可使標籤文字含整段資料, 直接以一個樣式比對[名稱=值]者耗時隨長度之平方增加
let readAttrs = (text) => {
    let attrs = new Map()
    let ts = text.match(/"[^"]*"|'[^']*'|[^\s=/<>"']+|=/g) || []
    for (let i = 1; i < ts.length - 1; i++) {
        if (ts[i] === '=' && /^["']/.test(ts[i + 1])) {
            attrs.set(ts[i - 1], ts[i + 1].slice(1, -1))
        }
    }
    return attrs
}


//findTagEnd, 由標籤起點找出其結尾之大於符號後一位置, 引號內者不計, 找不到回傳-1
let findTagEnd = (u8, start) => {
    let quote = 0
    for (let i = start + 1; i < u8.length; i++) {
        let c = u8[i]
        if (quote !== 0) {
            quote = c === quote ? 0 : quote
        }
        else if (c === 34 || c === 39) {
            quote = c
        }
        else if (c === 62) {
            return i + 1
        }
    }
    return -1
}


//findMarkEnd, 自start起找出緊接於兩個mark字元後之大於符號, 回傳其後一位置, 找不到回傳-1; 供註解(mark為減號)與CDATA(mark為右中括號)尋找結尾
let findMarkEnd = (u8, start, mark) => {
    let i = u8.indexOf(62, start)
    while (i >= 0 && !(u8[i - 1] === mark && u8[i - 2] === mark)) {
        i = u8.indexOf(62, i + 1)
    }
    return i < 0 ? -1 : i + 1
}


//readVtpTags, 依序取出檔內各標籤; 根元素不為PolyData之VTKFile者拋錯, 遇AppendedData即止(其後為資料, 可為二進位)
//回傳{ tags, complete }: tags各為{ name, attrs, kind, start, end, path }, kind為open、close、self、cdata或other(註解與宣告), start與end為位元組起訖, path為由外而內之上層元素名稱, 至多5層(所用者皆在4層以內, 更深者不致誤認)
//complete為false代表末端有未結束之標籤
let readVtpTags = (u8) => {
    let errRoot = () => new Error('invalid vtp: must be a VTKFile of type PolyData')
    let tags = []
    let names = [] //目前所在之各層元素名稱
    let hasRoot = false
    let start = u8[0] === 239 && u8[1] === 187 && u8[2] === 191 ? 3 : 0 //略過BOM
    for (;;) {
        let pos = u8.indexOf(60, start)

        //根元素之前只能有空白、註解與宣告
        if (!hasRoot && (pos < 0 || !u8.subarray(start, pos).every(isBlank))) {
            throw errRoot()
        }
        if (pos < 0) {
            return { tags, complete: true }
        }

        let c = u8[pos + 1]
        let isComment = c === 33 && u8[pos + 2] === 45 && u8[pos + 3] === 45
        let isCdata = c === 33 && u8[pos + 2] === 91
        let end
        if (isComment) {
            end = findMarkEnd(u8, pos + 6, 45)
        }
        else if (isCdata) {
            end = findMarkEnd(u8, pos + 11, 93)
        }
        else {
            end = findTagEnd(u8, pos)
        }
        if (end < 0) {
            if (!hasRoot) {
                throw errRoot()
            }
            return { tags, complete: false }
        }
        start = end

        //註解、宣告與CDATA
        if (c === 33 || c === 63) {
            tags.push({ name: '', attrs: null, kind: isCdata ? 'cdata' : 'other', start: pos, end, path: '' })
            continue
        }

        let text = toText(u8, pos, end)
        let isClose = c === 47
        let isSelf = !isClose && u8[end - 2] === 47
        let name = text.slice(isClose ? 2 : 1).match(/^[^\s/>]*/)[0]
        let attrs = isClose ? null : readAttrs(text.slice(1 + name.length))
        if (!hasRoot) {
            if (name !== 'VTKFile' || attrs === null || attrs.get('type') !== 'PolyData') {
                throw errRoot()
            }
            hasRoot = true
        }
        if (isClose) {
            names.pop()
        }
        tags.push({ name, attrs, kind: isClose ? 'close' : (isSelf ? 'self' : 'open'), start: pos, end, path: names.slice(0, 5).join('/') })
        if (name === 'AppendedData') {
            return { tags, complete: true }
        }
        if (!isClose && !isSelf) {
            names.push(name)
        }
    }
}


//p10, 10之0至22次方, 皆可由倍精度精確表示
let p10 = Array.from({ length: 23 }, (v, i) => Number(`1e${i}`))


//readFloats, 讀取[start, end)內以空白分隔之數值寫入out, 各值與Number()之結果相同; 回傳讀得之個數, 多於out.length者只讀至out.length並回傳out.length+1
//end處須為小於符號(標籤起點)或已無內容, 使逐字元讀取必於區段內停止
let readFloats = (u8, start, end, out) => {
    let n = 0
    let i = start
    for (;;) {
        while (isBlank(u8[i])) {
            i++
        }
        if (i >= end) {
            return n
        }
        if (n === out.length) {
            return n + 1
        }
        let s = i
        let c = u8[i]

        //sign
        let neg = c === 45
        if (neg || c === 43) {
            c = u8[++i]
        }

        //m為不計小數點之有效數字, e為10之次方: 先合併小數位數與指數, 只做一次乘或除
        let m = 0
        let e = 0
        let ok = false //有效數字或指數須有數字
        while (isDigit(c)) {
            m = m * 10 + (c - 48)
            ok = true
            c = u8[++i]
        }
        if (c === 46) {
            c = u8[++i]
            while (isDigit(c)) {
                m = m * 10 + (c - 48)
                ok = true
                e--
                c = u8[++i]
            }
        }
        if (ok && (c === 101 || c === 69)) {
            c = u8[++i]
            let eneg = c === 45
            if (eneg || c === 43) {
                c = u8[++i]
            }
            let ev = 0
            ok = false
            while (isDigit(c)) {
                ev = ev * 10 + (c - 48)
                ok = true
                c = u8[++i]
            }
            e += eneg ? -ev : ev
        }

        //m與10之次方皆可精確表示時, 單次乘除之結果即為正確捨入; 其餘(位數過多、nan等)交由Number()
        if (ok && (i >= end || isBlank(c)) && m <= 9007199254740992 && e >= -22 && e <= 22) {
            let v = e < 0 ? m / p10[-e] : m * p10[e]
            out[n++] = neg ? -v : v
        }
        else {
            while (i < end && !isBlank(u8[i])) {
                i++
            }
            out[n++] = Number(toToken(u8, s, i))
        }
    }
}


//readInts, 讀取[start, end)內以空白分隔之非負整數寫入out, 於存入前以原值檢查; 有不為非負整數或不小於limit者回傳-1, 其餘同readFloats回傳讀得之個數
let readInts = (u8, start, end, out, limit) => {
    let n = 0
    let i = start
    for (;;) {
        while (isBlank(u8[i])) {
            i++
        }
        if (i >= end) {
            return n
        }
        if (n === out.length) {
            return n + 1
        }
        let s = i
        let v = 0
        while (isDigit(u8[i])) {
            v = v * 10 + (u8[i] - 48)
            i++
        }
        if (i < end && !isBlank(u8[i])) { //含數字以外之字元者, 例如正負號、小數點
            while (i < end && !isBlank(u8[i])) {
                i++
            }
            v = Number(toToken(u8, s, i))
        }
        if (!Number.isInteger(v) || v < 0 || v >= limit) {
            return -1
        }
        out[n++] = v
    }
}


//dropFolded, 去除首尾為同一頂點之三角形(vtk.js視末點為重複之起點而不成面), 直接修改index並回傳有效部分
let dropFolded = (index) => {
    let n = 0
    for (let i = 0; i < index.length; i += 3) {
        if (index[i] === index[i + 2]) {
            continue
        }
        index[n] = index[i]
        index[n + 1] = index[i + 1]
        index[n + 2] = index[i + 2]
        n += 3
    }
    return n === index.length ? index : index.slice(0, n)
}


//genGetCount, 產生讀取Piece宣告個數之函數, 未給為0, 不為非負整數者為NaN
let genGetCount = (piece) => (key) => {
    let v = piece.attrs.get(key)
    if (v === undefined) {
        return 0
    }
    return /^\d+$/.test(v) ? Number(v) : NaN
}


//hasRef, [start, end)內是否有字元參照(&)
let hasRef = (u8, start, end) => u8.subarray(start, end).includes(38)


//getArrays, 取Piece內某區段之各DataArray及其文字起訖; ok為純文字且文字後緊接結尾標籤或附加資訊
let getArrays = (tags, section) => {
    let rs = []
    tags.forEach((t, k) => {
        if (t.name !== 'DataArray' || t.kind === 'close' || t.path !== `VTKFile/PolyData/Piece/${section}`) {
            return
        }
        let next = tags[k + 1]
        let ok = t.kind === 'open' && t.attrs.get('format') === 'ascii' && next !== undefined && (next.name === 'InformationKey' || (next.name === 'DataArray' && next.kind === 'close'))
        rs.push({
            name: t.attrs.get('Name'),
            type: t.attrs.get('type'),
            nc: t.attrs.get('NumberOfComponents'),
            ok,
            start: t.end,
            end: ok ? next.start : t.end,
        })
    })
    return rs
}


let typesFloat = ['Float32', 'Float64']
let typesIndex = ['Int32', 'UInt32', 'Int64', 'UInt64']


//parseVtpText, 直接由位元組解析[單一Piece、純文字、面全為三角形且無點線帶]之檔, 回傳{ position, index }; 不符者回傳null, 由呼叫端改以readVtpPieces讀取
//info為readVtpTags之結果
let parseVtpText = (u8, info) => {
    let { tags, complete } = info

    //piece
    let pieces = tags.filter((t) => t.name === 'Piece' && t.kind !== 'close')
    if (!complete || pieces.length !== 1) {
        return null
    }
    let getCount = genGetCount(pieces[0])
    let np = getCount('NumberOfPoints')
    let nt = getCount('NumberOfPolys')
    if (!(np > 0 && nt > 0) || getCount('NumberOfVerts') !== 0 || getCount('NumberOfLines') !== 0 || getCount('NumberOfStrips') !== 0) {
        return null
    }

    //pts, conn, offs
    let pts = getArrays(tags, 'Points')
    let polys = getArrays(tags, 'Polys')
    let conn = polys.find((v) => v.name === 'connectivity')
    let offs = polys.find((v) => v.name === 'offsets')
    if (pts.length !== 1 || polys.length !== 2 || !conn || !offs || ![...pts, ...polys].every((v) => v.ok)) {
        return null
    }
    if (pts[0].nc !== '3' || !typesFloat.includes(pts[0].type) || !typesIndex.includes(conn.type) || !typesIndex.includes(offs.type)) {
        return null
    }

    //宣告個數超出文字所能容納者(每個數值至少1字元加1分隔)不配置記憶體
    let isShort = (v, n) => n * 2 - 1 > v.end - v.start
    if (isShort(pts[0], np * 3) || isShort(conn, nt * 3) || isShort(offs, nt)) {
        return null
    }

    //offsets須每次加3
    let ends = new Uint32Array(nt)
    if (readInts(u8, offs.start, offs.end, ends, nt * 3 + 1) !== nt || !ends.every((v, i) => v === i * 3 + 3)) {
        return null
    }

    //position; 字元參照必讀為非數值, 故有非數值時才須查, 有者由呼叫端還原後讀取
    let position = new Float32Array(np * 3)
    if (readFloats(u8, pts[0].start, pts[0].end, position) !== position.length || (position.includes(NaN) && hasRef(u8, pts[0].start, pts[0].end))) {
        return null
    }

    //index
    let index = new Uint32Array(nt * 3)
    let r = readInts(u8, conn.start, conn.end, index, np)
    if (r < 0 && !hasRef(u8, conn.start, conn.end)) {
        throw genErrIndex()
    }
    if (r !== index.length) {
        return null
    }

    return { position, index: dropFolded(index) }
}


export {
    isBlank,
    toText,
    hasRef,
    readVtpTags,
    readFloats,
    readInts,
    dropFolded,
    genErrIndex
}

export default parseVtpText
