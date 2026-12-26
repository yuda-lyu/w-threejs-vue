import assert from 'assert/strict'
import cloneDeep from 'lodash-es/cloneDeep.js'
import copyOpt from '../src/js/copyOpt.mjs'


//規格: 元件複製opt時, 讀取拋錯之鍵視為未給, 其餘照常(介-1)


//withThrow, 以讀取即拋錯之存取器給各鍵
let withThrow = (v, ...keys) => {
    for (let key of keys) {
        Object.defineProperty(v, key, {
            get: () => {
                throw new Error('boom')
            },
            enumerable: true,
            configurable: true,
        })
    }
    return v
}

let revoked = (target) => {
    let p = Proxy.revocable(target, {})
    p.revoke()
    return p.proxy
}


describe('copyOpt', function() {

    it('一般內容: 結果同lodash之cloneDeep, 不與輸入共用物件與陣列', function() {
        let fun = () => 1
        let opt = { a: 1, b: null, c: undefined, d: 'x', e: [1, [2, { f: 3 }], null], g: { h: { i: [] } }, fun, date: new Date(5), map: new Map([['k', { v: 1 }]]), u8: new Uint8Array([1, 2]) }
        let r = copyOpt(opt)
        assert.deepEqual(r, cloneDeep(opt))
        assert.equal(r.fun, fun)
        for (let get of [(v) => v, (v) => v.e, (v) => v.e[1], (v) => v.e[1][1], (v) => v.g, (v) => v.g.h, (v) => v.g.h.i, (v) => v.date, (v) => v.map, (v) => v.map.get('k'), (v) => v.u8]) {
            assert.notEqual(get(r), get(opt))
        }
        for (let v of [undefined, null, 0, '', 'x', true, fun]) {
            assert.equal(copyOpt(v), v)
        }
    })

    it('讀取拋錯之鍵視為未給, 其餘照常: 第一層、巢狀物件、陣列內之物件; 陣列之元素為undefined', function() {
        let opt = withThrow({
            width: 5,
            slices: [withThrow({ type: 'x' }, 'pos'), { type: 'y', pos: 1 }],
            sliceStyle: withThrow({ lineWidth: 2 }, 'opacity'),
            items: withThrow([{ url: 'a' }, null, { url: 'c' }], 1),
        }, 'height')
        let want = { width: 5, slices: [{ type: 'x' }, { type: 'y', pos: 1 }], sliceStyle: { lineWidth: 2 }, items: [{ url: 'a' }, undefined, { url: 'c' }] }
        assert.deepEqual(copyOpt(opt), want)
        assert.deepEqual(copyOpt(Object.freeze(opt)), want)
        assert.equal('height' in copyOpt(opt), false)
    })

    it('整個無法讀取者為undefined, 不拋錯: 已撤銷之Proxy、length拋錯之陣列、內部讀取拋錯之其他型別', function() {
        let noLength = new Proxy([1], {
            get: (vs, key) => {
                if (key === 'length') {
                    throw new Error('boom')
                }
                return vs[key]
            },
        })
        let map = new Map([['k', withThrow({}, 'a')]])
        assert.deepEqual(copyOpt({ a: revoked({}), b: revoked([]), c: noLength, d: map, e: 1 }), { a: undefined, b: undefined, c: undefined, d: undefined, e: 1 })
        assert.equal(copyOpt(revoked({})), undefined)
    })

    it('循環參照與共用之物件照原結構; 類別實例保留原型; 鍵可為__proto__', function() {
        let opt = { list: [] }
        opt.self = opt
        opt.list.push(opt.list, opt)
        let r = copyOpt(opt)
        assert.ok(r !== opt && r.self === r && r.list[0] === r.list && r.list[1] === r)

        class Opt {
            constructor() {
                this.width = 5
            }

            get height() {
                return this.width * 2
            }
        }
        let t = copyOpt(new Opt())
        assert.ok(t instanceof Opt)
        assert.deepEqual([Object.keys(t), t.height], [['width'], 10])

        let v = copyOpt(JSON.parse('{ "__proto__": { "a": 1 } }'))
        assert.deepEqual([Object.keys(v), Object.getPrototypeOf(v) === Object.prototype, v.a], [['__proto__'], true, undefined])
    })

    it('無法複製之物件(如函數以外之特殊型別)照用原物件, 不成為空物件', function() {
        let signal = new AbortController().signal
        assert.equal(copyOpt({ signal }).signal, signal)
    })

})
