import cloneDeep from 'lodash-es/cloneDeep.js'


/**
 * 複製設定物件, 讀取即拋錯之鍵視為未給
 *
 * 一般物件(含類別實例, 保留其原型)與陣列逐層逐鍵複製: 物件略過讀取拋錯之鍵, 陣列之該元素為undefined, 其餘各鍵照常; 循環參照照原結構
 * 其他型別同lodash之cloneDeep, 其內部讀取拋錯者整個視為未給
 *
 * @param {*} v 輸入任意值
 * @returns {*} 回傳副本, 與輸入不共用物件與陣列; 本身即無法讀取者(如已撤銷之Proxy)回傳undefined
 * @example
 *
 * let opt = {
 *     width: 800,
 *     slices: [{ type: 'x', get pos() { throw new Error('pos') } }],
 * }
 * console.log(copyOpt(opt))
 * // => { width: 800, slices: [ { type: 'x' } ] }
 *
 */
let copyOpt = (v) => {
    let copied = new Map()

    let copyArray = (vs) => {
        let r = []
        copied.set(vs, r)
        let n = vs.length
        for (let i = 0; i < n; i++) {
            let e
            try {
                e = vs[i]
            }
            catch (err) {}
            r.push(copy(e))
        }
        return r
    }

    let copyObject = (o) => {
        let r = Object.create(Object.getPrototypeOf(o))
        copied.set(o, r)
        for (let key of Object.keys(o)) {
            let e
            try {
                e = o[key]
            }
            catch (err) {
                continue
            }
            Object.defineProperty(r, key, { value: copy(e), enumerable: true, writable: true, configurable: true }) //以賦值寫入者, 鍵為__proto__時會改到原型
        }
        return r
    }

    let copy = (v) => {
        if (v === null || typeof v !== 'object') { //原始值與函數照用
            return v
        }
        if (copied.has(v)) {
            return copied.get(v)
        }
        try {
            if (Array.isArray(v)) {
                return copyArray(v)
            }
            if (Object.prototype.toString.call(v) === '[object Object]') {
                return copyObject(v)
            }
            return cloneDeep([v])[0] //置於陣列內, 使無法複製者(如DOM元素)照用而不成為空物件
        }
        catch (err) {
            return undefined
        }
    }

    return copy(v)
}


export default copyOpt
