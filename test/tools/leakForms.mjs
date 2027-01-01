import util from 'util'


//leakForms, 值以各種輸出形式呈現時是否帶出指定之字串: util.inspect(深層, 含不可列舉)、JSON.stringify(含自有屬性)、message、stack
//找原字串與百分比編碼(一次、兩次)各形; 回傳命中之[形式, 字串]陣列, 沒有者為空陣列
let leakForms = (v, marks) => {
    let forms = {
        inspect: util.inspect(v, { depth: 8, showHidden: true, maxStringLength: null, maxArrayLength: null }),
        json: JSON.stringify(v) || '',
        message: String(v?.message ?? ''),
        stack: String(v?.stack ?? ''),
    }
    let out = []
    for (let m of marks) {
        let once = encodeURIComponent(m)
        for (let s of new Set([m, once, once.toLowerCase(), encodeURIComponent(once)])) {
            for (let [k, t] of Object.entries(forms)) {
                if (t.includes(s)) {
                    out.push([k, s])
                }
            }
        }
    }
    return out
}


export default leakForms
