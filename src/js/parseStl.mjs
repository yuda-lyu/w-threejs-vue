import { isBlank, readFloats, toText } from './parseVtpText.mjs'


let genErrStl = () => new Error('invalid stl: must be a complete binary or ASCII STL with triangles')
let genErrFacet = () => new Error('invalid stl.facet: must have 3 vertices')


//getWord, 取[start, end)之關鍵字, 不為關鍵字者回傳''; 逐位元組比對, 不為每個字產生字串
let words = ['facet', 'vertex', 'endfacet', 'solid', 'endsolid'].map((name) => ({ name, codes: Array.from(name, (c) => c.charCodeAt(0)) }))
let getWord = (u8, start, end) => {
    if (u8[start] < 97) { //數值
        return ''
    }
    let r = words.find(({ codes }) => codes.length === end - start && codes.every((c, i) => c === u8[start + i]))
    return r ? r.name : ''
}


//parseBinary, 二進位: 80位元組標頭, 面數n, 每面50位元組(法線、3個頂點、屬性); 檔尾多出者不讀
let parseBinary = (u8, n) => {
    let view = new DataView(u8.buffer, u8.byteOffset, u8.length)
    let position = new Float32Array(n * 9)
    let k = 0
    for (let i = 0; i < n; i++) {
        let pos = 84 + i * 50 + 12
        for (let j = 0; j < 9; j++) {
            position[k++] = view.getFloat32(pos + j * 4, true)
        }
    }
    return position
}


//parseText, 純文字: solid與endsolid之間為各面, 每面於facet與endfacet之間須恰有3個vertex; 其他文字略過
let parseText = (u8) => {
    let position = new Float32Array(9000) //不足時加倍
    let vs = new Float32Array(3)
    let n = 0 //已讀之座標值個數
    let nv = -1 //目前之面已讀之頂點數, -1為不在面內
    let isInSolid = false
    let i = u8[0] === 239 && u8[1] === 187 && u8[2] === 191 ? 3 : 0 //略過BOM

    let isEol = (c) => c === 10 || c === 13
    let skipWord = () => {
        while (i < u8.length && !isBlank(u8[i])) {
            i++
        }
    }

    //skipName, 略過solid與endsolid後之名稱(至行末), 名稱內可有任意文字; 同一行內其後另有面者不略過
    let eol = -1 //所在行之行末, 每行只找一次
    let last = -1 //該行內最後一個endfacet之位置
    let skipName = () => {
        if (i > eol) {
            eol = i
            while (eol < u8.length && !isEol(u8[eol])) {
                eol++
            }
            last = i + toText(u8, i, eol).lastIndexOf('endfacet')
        }
        if (last < i) {
            i = eol
        }
    }

    for (;;) {
        while (isBlank(u8[i])) {
            i++
        }
        if (i >= u8.length) {
            break
        }
        let start = i
        skipWord()
        let word = getWord(u8, start, i)
        if (word === 'vertex') {
            if (nv < 0) {
                throw genErrStl()
            }

            //同一行內其後之3個值
            let from = i
            for (let j = 0; j < 3; j++) {
                while (isBlank(u8[i]) && !isEol(u8[i])) {
                    i++
                }
                skipWord()
            }
            if (readFloats(u8, from, i, vs) !== 3) {
                throw genErrStl()
            }

            if (n === position.length) {
                let t = new Float32Array(n * 2)
                t.set(position)
                position = t
            }
            position[n++] = vs[0]
            position[n++] = vs[1]
            position[n++] = vs[2]
            nv++
        }
        else if (word === 'facet') {
            if (!isInSolid || nv >= 0) {
                throw genErrStl()
            }
            nv = 0
        }
        else if (word === 'endfacet') {
            if (nv !== 3) {
                throw genErrFacet()
            }
            nv = -1
        }
        else if (word === 'solid') {
            isInSolid = true
            skipName()
        }
        else if (word === 'endsolid') {
            if (nv >= 0) {
                throw genErrStl()
            }
            isInSolid = false
            skipName()
        }
    }

    //中途截斷者
    if (isInSolid) {
        throw genErrStl()
    }
    return position.slice(0, n)
}


//parseStl, 解析STL為各面依序之頂點座標(每3個頂點為一面), 檔內之法線與顏色不讀取; 不完整或沒有面者拋錯
//檔長足以容納所宣告之面數者為二進位(純文字之第81至84位元組換算為面數必超出檔長), 故以solid開頭之二進位檔亦可讀取
let parseStl = (u8) => {
    let nf = u8.length < 84 ? Infinity : new DataView(u8.buffer, u8.byteOffset).getUint32(80, true)
    let position = u8.length >= 84 + nf * 50 ? parseBinary(u8, nf) : parseText(u8)
    if (position.length === 0) {
        throw genErrStl()
    }
    return position
}


export default parseStl
