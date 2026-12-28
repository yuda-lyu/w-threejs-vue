import assert from 'assert/strict'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { normPlot3dOpt, readPlot3dOpts } from '../src/js/plot3dOpts.mjs'
import * as ns from '../src/js/normSlices.mjs'
import { sliceTexts } from '../src/js/sliceTexts.mjs'


//名稱類函數一律給預設文字表; 更換文字表者見unit-slice-panel
let { normSlice, normSlices, patchSlice, fillId, getSliceStyle } = ns
let nameSlices = (vs) => ns.nameSlices(vs, sliceTexts)
let getSliceName = (slice) => ns.getSliceName(slice, sliceTexts)
let outSlice = (slice, style, place) => ns.outSlice(slice, style, place, sliceTexts)


//規格: 剖面設定鍵與元素之正規化(介-1～介-8、介-13、介-14, 4.2、4.3). 預期值於此獨立寫出, 不自設定表匯入
let styleDef = { opacity: 1, frameWidth: 1, frameColor: 'rgba(255,255,255,0.45)', lineWidth: 1, lineColor: 'rgba(26,26,26,1)' }
let styleNone = { opacity: null, frameWidth: null, frameColor: null, lineWidth: null, lineColor: null }


let revoked = (target) => {
    let p = Proxy.revocable(target, {})
    p.revoke()
    return p.proxy
}


//以讀取即拋錯之存取器給key
let withThrow = (obj, key) => Object.defineProperty({ ...obj }, key, {
    get: () => {
        throw new Error('boom')
    },
    enumerable: true,
})


//各種類之有效[輸入, 預期]與無效輸入
let badCommon = [NaN, Infinity, {}, () => {}, Symbol('s'), revoked({}), revoked([])]
let badNum = [...badCommon, 'Infinity', '0x10', '', ' ', '12abc', true, false, [], [1]]
let badColor = [...badCommon, '', ' ', 'abc', '#12345', 'rgb(999, 0, 0)', 5, true, [], ['#fff']]
let badBol = [...badCommon, 0, 1, '', 'true', 'false', [], [true]]
let badStr = [...badCommon, '', 0, 1, true, [], ['a']]
let badPoint = [...badCommon, [], [1], ['1', 'x'], [1, null], [undefined, 1], [1, Infinity], '1,2', 5, { x: 1, y: 2 }, [1, revoked([])]]


//元素各鍵: [鍵, 適用之元素, 預設, 有效, 無效]
let line = { type: 'line' }
let rows = [
    ['visible', { type: 'x' }, true, [[true, true], [false, false]], badBol],
    ['clip', { type: 'x' }, 'none', [['none', 'none'], ['positive', 'positive'], ['negative', 'negative']], [...badStr, 'Positive', 'x']],
    ['pos', { type: 'x' }, null, [[0, 0], [-5.5, -5.5], ['12', 12], [' 2.5 ', 2.5], [-0, 0], [2540000.25, 2540000.25]], badNum],
    ['pos', { type: 'y' }, null, [[7, 7]], badNum],
    ['a', line, null, [[[1, 2], [1, 2]], [['1', '-2.5'], [1, -2.5]], [[1, 2, 3], [1, 2]], [[-0, 0], [0, 0]]], badPoint],
    ['b', line, null, [[[1, 2], [1, 2]]], badPoint],
    ['z', line, null, [[0, 0], [1300, 1300], ['-5', -5]], badNum],
    ['dip', line, 90, [[1, 1], [179, 179], ['60', 60], [90.5, 90.5]], [...badNum, 0, 0.999, 179.001, 180, -60]],
    ['azimuth', { type: 'line', num: 3 }, 45, [[0, 0], [-90, -90], [720, 720], ['30', 30]], badNum],
    ['from', { type: 'x', num: 3 }, null, [[0, 0], ['-5', -5]], badNum],
    ['to', { type: 'line', num: 3 }, null, [[0, 0], [9.5, 9.5]], badNum],
]
let rowsStyle = [
    ['opacity', [[0, 0], [1, 1], ['0.5', 0.5]], [...badNum, -1, -0.001, 1.001, 2]],
    ['frameWidth', [[0, 0], [20, 20], ['2.5', 2.5]], [...badNum, -1, 20.001, 25]],
    ['frameColor', [['#fff', '#fff'], ['rgba(1, 2, 3, 0.5)', 'rgba(1, 2, 3, 0.5)']], badColor],
    ['lineWidth', [[0, 0], [20, 20], [5, 5]], [...badNum, -1, 20.001, 25]],
    ['lineColor', [['red', 'red'], ['transparent', 'transparent']], badColor],
]


describe('slices 正規化', function() {

    describe('設定鍵 slices、sliceStyle', function() {

        it('[介-1] slices: 未給、null、非陣列、讀取拋錯皆為空陣列, 陣列照收', function() {
            for (let v of [undefined, null, 'abc', 5, {}, () => {}, { length: 1, 0: { type: 'x' } }, revoked([]), revoked({})]) {
                assert.deepEqual(normPlot3dOpt('slices', v), [])
                assert.deepEqual(readPlot3dOpts({ slices: v }).slices, [])
            }
            assert.deepEqual(readPlot3dOpts(withThrow({}, 'slices')).slices, [])
            assert.deepEqual(readPlot3dOpts({}).slices, [])
            let vs = [{ type: 'x' }]
            assert.equal(normPlot3dOpt('slices', vs), vs)
        })

        it('[介-1] sliceStyle: 未給、null、非一般物件、讀取拋錯皆為固定預設', function() {
            for (let v of [undefined, null, 'abc', 5, [], [1], () => {}, revoked({}), new Map(), Object.create({ opacity: 0.5 })]) {
                assert.deepEqual(normPlot3dOpt('sliceStyle', v), styleDef)
                assert.deepEqual(readPlot3dOpts({ sliceStyle: v }).sliceStyle, styleDef)
            }
            assert.deepEqual(readPlot3dOpts(withThrow({}, 'sliceStyle')).sliceStyle, styleDef)
        })

        for (let [key, goods, bads] of rowsStyle) {
            it(`[介-1][介-2] sliceStyle.${key}: 有效照收, 無效只使該子鍵取預設(不夾到邊界)`, function() {
                let other = key === 'opacity' ? { lineWidth: 3 } : { opacity: 0.25 }
                for (let [input, expect] of goods) {
                    assert.deepEqual(normPlot3dOpt('sliceStyle', { ...other, [key]: input }), { ...styleDef, ...other, [key]: expect })
                }
                for (let input of [undefined, null, ...bads]) {
                    assert.deepEqual(normPlot3dOpt('sliceStyle', { ...other, [key]: input }), { ...styleDef, ...other }, typeof input)
                }
                assert.deepEqual(normPlot3dOpt('sliceStyle', withThrow(other, key)), { ...styleDef, ...other })
            })
        }

        it('[介-4] sliceStyle每次以固定預設為底, 不以前一次之結果為底', function() {
            assert.equal(normPlot3dOpt('sliceStyle', { lineWidth: 5 }).lineWidth, 5)
            assert.equal(normPlot3dOpt('sliceStyle', {}).lineWidth, 1)
        })

    })

    describe('元素各鍵', function() {

        for (let [key, base, def, goods, bads] of rows) {
            it(`[介-1][介-2] ${base.type}${base.num ? '等分' : ''}之${key}: 有效照收, 未給、null、無效、讀取拋錯取預設`, function() {
                for (let [input, expect] of goods) {
                    assert.deepEqual(normSlice({ ...base, [key]: input })[key], expect)
                }
                for (let input of [undefined, null, ...bads]) {
                    assert.deepEqual(normSlice({ ...base, [key]: input })[key], def, typeof input)
                }
                assert.deepEqual(normSlice(withThrow(base, key))[key], def)
                assert.deepEqual(normSlice(base)[key], def)
            })
        }

        for (let [key, goods, bads] of rowsStyle) {
            it(`[介-1][介-4] 樣式鍵${key}: 只記住明確給過之有效值, 其餘隨sliceStyle`, function() {
                for (let [input, expect] of goods) {
                    let slice = normSlice({ type: 'x', [key]: input })
                    assert.deepEqual(slice.style, { ...styleNone, [key]: expect })
                    assert.deepEqual(getSliceStyle(slice, styleDef), { ...styleDef, [key]: expect })
                }
                for (let input of [undefined, null, ...bads]) {
                    assert.deepEqual(normSlice({ type: 'x', [key]: input }).style, styleNone, typeof input)
                }
                assert.deepEqual(normSlice(withThrow({ type: 'x' }, key)).style, styleNone)
            })
        }

        it('[介-4] 未明確給過者隨sliceStyle現值, 給過者不變', function() {
            let a = normSlice({ type: 'x' })
            let b = normSlice({ type: 'x', lineWidth: 2 })
            let style = { ...styleDef, lineWidth: 5 }
            assert.equal(getSliceStyle(a, styleDef).lineWidth, 1)
            assert.equal(getSliceStyle(a, style).lineWidth, 5)
            assert.equal(getSliceStyle(b, style).lineWidth, 2)
        })

        it('[介-3] type須為x、y、line, 其餘(含z)、未給、讀取拋錯者整筆略過', function() {
            for (let type of ['x', 'y', 'line']) {
                assert.equal(normSlice({ type }).type, type)
            }
            for (let type of [undefined, null, 'z', 'X', ' x', '', 1, true, {}, ['x'], revoked({})]) {
                assert.equal(normSlice({ type }), null)
            }
            assert.equal(normSlice(withThrow({}, 'type')), null)
            for (let v of [undefined, null, 'x', 5, [], ['x'], () => {}, revoked({}), Object.create({ type: 'x' })]) {
                assert.equal(normSlice(v), null)
            }
        })

        it('[介-1] num: 未給、null為單一; 1～100之整數為等分; 給了而無效或讀取拋錯者整筆略過, 不退為單一', function() {
            assert.equal(normSlice({ type: 'x' }).num, null)
            assert.equal(normSlice({ type: 'x', num: null }).num, null)
            assert.equal(normSlice({ type: 'x', num: undefined }).num, null)
            for (let [input, expect] of [[1, 1], [100, 100], ['3', 3], [7, 7]]) {
                assert.equal(normSlice({ type: 'x', num: input }).num, expect)
            }
            for (let num of [...badNum, 0, 101, -1, 1.5, '2.5', 1e21]) {
                assert.equal(normSlice({ type: 'x', num }), null, typeof num)
            }
            assert.equal(normSlice(withThrow({ type: 'x' }, 'num')), null)
        })

        it('name: 非空字串且至多60字照收(以字元計), 其餘為自動名稱', function() {
            let emoji = '\u{1F600}'
            for (let name of ['a', ' ', 'x'.repeat(60), emoji.repeat(60)]) {
                assert.equal(normSlice({ type: 'x', name }).name, name)
            }
            for (let name of [undefined, null, ...badStr, 'x'.repeat(61), emoji.repeat(61), 'x'.repeat(1e6)]) {
                assert.equal(normSlice({ type: 'x', name }).name, null)
            }
        })

        it('[介-5] 等分之clip固定為none; 不適用於該種類之鍵不讀', function() {
            assert.equal(normSlice({ type: 'x', num: 3, clip: 'positive' }).clip, 'none')
            assert.equal(normSlice({ type: 'line', num: 3, clip: 'negative' }).clip, 'none')
            let el = { type: 'x', a: [1, 2], b: [3, 4], z: 5, dip: 30, azimuth: 10, from: 1, to: 2 }
            let slice = normSlice(el)
            for (let [key, def] of [['a', null], ['b', null], ['z', null], ['dip', 90], ['azimuth', 45], ['from', null], ['to', null]]) {
                assert.equal(slice[key], def, key)
            }
            assert.equal(normSlice({ type: 'line', pos: 5 }).pos, null)
        })

        it('a、b: 任一給了而無效或兩點相同者兩點皆未定; 只給一點者另一點未定', function() {
            let ab = (a, b) => {
                let r = normSlice({ type: 'line', a, b })
                return [r.a, r.b]
            }
            assert.deepEqual(ab([1, 2], [3, 4]), [[1, 2], [3, 4]])
            assert.deepEqual(ab([1, 2], [1, 'x']), [null, null])
            assert.deepEqual(ab('x', [3, 4]), [null, null])
            assert.deepEqual(ab([1, 2], [1, 2]), [null, null])
            assert.deepEqual(ab(['1', 2], [1, '2']), [null, null])
            assert.deepEqual(ab([1, 2], [1, 3]), [[1, 2], [1, 3]])
            assert.deepEqual(ab([1, 2], [3, 2]), [[1, 2], [3, 2]])
            assert.deepEqual(ab([1, 2], undefined), [[1, 2], null])
            assert.deepEqual(ab(null, [1, 2]), [null, [1, 2]])
            let r = normSlice(withThrow({ type: 'line', a: [1, 2] }, 'b'))
            assert.deepEqual([r.a, r.b], [null, null])
        })

        it('每鍵只讀一次, 只讀適用之鍵與自有屬性', function() {
            let n = {}
            let el = {}
            let vs = { type: 'line', num: 3 }
            for (let key of ['type', 'num', 'id', 'name', 'visible', 'opacity', 'frameWidth', 'frameColor', 'lineWidth', 'lineColor', 'clip', 'pos', 'a', 'b', 'z', 'dip', 'azimuth', 'from', 'to']) {
                n[key] = 0
                Object.defineProperty(el, key, {
                    get: () => {
                        n[key]++
                        return vs[key]
                    },
                    enumerable: true,
                })
            }
            normSlice(el)
            assert.deepEqual(n, { type: 1, num: 1, id: 1, name: 1, visible: 1, opacity: 1, frameWidth: 1, frameColor: 1, lineWidth: 1, lineColor: 1, clip: 0, pos: 0, a: 0, b: 0, z: 1, dip: 1, azimuth: 1, from: 1, to: 1 })
        })

        it('座標為新陣列, 不沿用呼叫端之陣列', function() {
            let a = [1, 2]
            let r = normSlice({ type: 'line', a, b: [3, 4] })
            a[0] = 999
            assert.deepEqual(r.a, [1, 2])
        })

    })

    describe('清單', function() {

        it('整筆無效者略過, 其餘照常且次序不變; 讀取元素拋錯者略過', function() {
            let vs = [{ type: 'x', pos: 1 }, null, { type: 'z' }, { type: 'y', num: 0 }, { type: 'y', pos: 2 }, 'x', { type: 'line' }]
            Object.defineProperty(vs, 7, {
                get: () => {
                    throw new Error('boom')
                },
                enumerable: true,
            })
            assert.deepEqual(normSlices(vs).map((r) => [r.type, r.pos]), [['x', 1], ['y', 2], ['line', null]])
            assert.deepEqual(normSlices([]), [])
        })

        it('非陣列, 或容器本身讀取拋錯(已撤銷之Proxy、length拋錯)者為空清單, 不拋錯', function() {
            let noLength = new Proxy([{ type: 'x' }], {
                get: (vs, key) => {
                    if (key === 'length') {
                        throw new Error('boom')
                    }
                    return vs[key]
                },
            })
            for (let vs of [undefined, null, 5, 'x', {}, { length: 1, 0: { type: 'x' } }, revoked([{ type: 'x' }]), noLength]) {
                assert.deepEqual(normSlices(vs), [])
            }
        })

        it('id: 非空字串照收, 未給或無效者產生, 同一清單內重複之後者重新產生', function() {
            let rs = normSlices([{ type: 'x', id: 'a' }, { type: 'x', id: 'a' }, { type: 'x' }, { type: 'x', id: '' }, { type: 'x', id: 5 }, { type: 'x', id: 'b' }])
            assert.equal(rs[0].id, 'a')
            assert.equal(rs[5].id, 'b')
            assert.equal(new Set(rs.map((r) => r.id)).size, 6)
            for (let r of rs) {
                assert.ok(typeof r.id === 'string' && r.id !== '')
            }
        })

        it('[介-6] id可為constructor、__proto__等字串', function() {
            let ids = ['constructor', '__proto__', 'toString', 'hasOwnProperty', '__ob__']
            assert.deepEqual(normSlices(ids.map((id) => ({ type: 'x', id }))).map((r) => r.id), ids)
            assert.equal(fillId({ id: '__proto__' }, (id) => new Map().has(id)).id, '__proto__')
        })

        it('[介-13] 給了而無效者提示, 只含鍵名、索引與說明, 不含輸入值', function() {
            let msgs = []
            normSlices([{ type: 'x', opacity: 'secret-1' }, { type: 'secret-2' }, { type: 'line', dip: 999777, a: ['secret-3', 1] }, { type: 'x', num: 'secret-4' }, {}, { type: 'x', name: 'x'.repeat(61) }], (key, desc) => msgs.push(`${key}: ${desc}`))
            assert.deepEqual(msgs, [
                'slices[0].opacity: a number from 0 to 1',
                'slices[1].type: one of \'x\', \'y\', \'line\'',
                'slices[2].a: an array of 2 numbers',
                'slices[2].dip: a number from 1 to 179',
                'slices[3].num: an integer from 1 to 100',
                'slices[4].type: one of \'x\', \'y\', \'line\'',
                'slices[5].name: a non-empty string of at most 60 characters',
            ])
        })

        it('[介-13] opt.debug為true時才提示, 有效值與未給者不提示; 既有鍵不提示', function() {
            let run = (opt) => {
                getOptReader.resetWarned()
                let msgs = []
                readPlot3dOpts({ ...opt, funLog: (msg) => msgs.push(msg) })
                return msgs
            }
            let bad = { slices: 'secret', sliceStyle: { opacity: 5, lineColor: 'secret' }, backgroundColor: 'secret' }
            assert.deepEqual(run(bad), [])
            let msgs = run({ ...bad, debug: true })
            assert.deepEqual(msgs, [
                '[w-threejs-vue plot3d] invalid opt.slices: must be an array, ignored',
                '[w-threejs-vue plot3d] invalid opt.sliceStyle.opacity: must be a number from 0 to 1, ignored',
                '[w-threejs-vue plot3d] invalid opt.sliceStyle.lineColor: must be a color string, ignored',
            ])
            assert.deepEqual(run({ debug: true, sliceStyle: 'secret' }), ['[w-threejs-vue plot3d] invalid opt.sliceStyle: must be an object, ignored'])
            assert.deepEqual(run({ debug: true, slices: [], sliceStyle: { opacity: 0.5, lineWidth: null } }), [])
            getOptReader.resetWarned()
        })

    })

    describe('自動名稱', function() {

        let names = (vs) => nameSlices(normSlices(vs)).map(getSliceName)

        it('依種類各自編號, 由1起', function() {
            assert.deepEqual(names([
                { type: 'x' }, { type: 'x' }, { type: 'y' }, { type: 'line' }, { type: 'line' },
                { type: 'x', num: 2 }, { type: 'y', num: 2 }, { type: 'line', num: 2 }, { type: 'x' },
            ]), ['X1', 'X2', 'Y1', 'Oblique 1', 'Oblique 2', 'X multi 1', 'Y multi 1', 'Oblique multi 1', 'X3'])
        })

        it('取同種類未使用之最小數, 已有流水號者保留, 並避開明確給過之同名', function() {
            let rs = nameSlices(normSlices([{ type: 'x' }, { type: 'x' }, { type: 'x' }]))
            rs.splice(1, 1)
            rs.push(...normSlices([{ type: 'x' }]))
            assert.deepEqual(nameSlices(rs).map(getSliceName), ['X1', 'X3', 'X2'])
            assert.deepEqual(names([{ type: 'x' }, { type: 'x', name: 'X1' }, { type: 'x', name: 'abc' }]), ['X2', 'X1', 'abc'])
        })

        it('更換文字表後兩種類之名稱範本相同者, 在前者保留原號, 在後者改取未使用之數', function() {
            let texts = { ...sliceTexts, nameX: 'S{n}', nameY: 'S{n}' }
            let slices = nameSlices(normSlices([{ type: 'x' }, { type: 'y' }, { type: 'x' }]))
            assert.deepEqual(ns.renameSlices(slices, texts).map((slice) => ns.getSliceName(slice, texts)), ['S1', 'S3', 'S2'])
        })

    })

    describe('[介-14] updateSlice之patch', function() {

        let full = { type: 'line', id: 'p', name: 'n', visible: false, opacity: 0.5, frameWidth: 2, frameColor: '#111', lineWidth: 3, lineColor: '#222', clip: 'positive', a: [1, 2], b: [3, 4], z: 5, dip: 60 }

        it('undefined為不改, null為重設為預設, 有效者改為新值, 無效者保留原值; 不改動傳入者', function() {
            let slice = normSlice(full)
            let copy = structuredClone(slice)
            let news = { name: 'm', visible: true, opacity: 0.25, frameWidth: 4, frameColor: '#333', lineWidth: 5, lineColor: '#444', clip: 'negative', a: [7, 8], b: [9, 10], z: 6, dip: 30 }
            let defs = { name: null, visible: true, opacity: null, frameWidth: null, frameColor: null, lineWidth: null, lineColor: null, clip: 'none', a: null, b: null, z: null, dip: 90 }
            let isStyle = (key) => key in styleNone
            let read = (r, key) => isStyle(key) ? r.style[key] : r[key]
            for (let key of Object.keys(news)) {
                assert.deepEqual(read(patchSlice(slice, { [key]: undefined }), key), full[key], `${key} undefined`)
                assert.deepEqual(read(patchSlice(slice, { [key]: null }), key), defs[key], `${key} null`)
                assert.deepEqual(read(patchSlice(slice, { [key]: news[key] }), key), news[key], `${key} valid`)
                for (let bad of [{}, Symbol('s'), revoked([])]) {
                    assert.deepEqual(read(patchSlice(slice, { [key]: bad }), key), full[key], `${key} invalid`)
                }
                assert.deepEqual(read(patchSlice(slice, withThrow({}, key)), key), full[key], `${key} throw`)
                //其他鍵不受影響
                let r = patchSlice(slice, { [key]: news[key] })
                for (let k of Object.keys(news)) {
                    if (k !== key) {
                        assert.deepEqual(read(r, k), full[k], `${key} -> ${k}`)
                    }
                }
            }
            assert.deepEqual(slice, copy)
        })

        it('id、type不可改, patch非一般物件者不改', function() {
            let slice = normSlice(full)
            for (let patch of [{ id: 'q', type: 'x' }, { id: null, type: null }, null, undefined, 'abc', 5, [], revoked({})]) {
                assert.deepEqual(patchSlice(slice, patch), slice)
            }
        })

        it('num使單一與等分互換時, id、name、visible、樣式保留, 位置鍵與clip回到預設, 再套用patch內適用之鍵', function() {
            let slice = normSlice(full)
            let r = patchSlice(slice, { num: 3, azimuth: 10, clip: 'positive' })
            assert.deepEqual([r.id, r.name, r.visible, r.style], [slice.id, 'n', false, slice.style])
            assert.deepEqual([r.num, r.a, r.b, r.z, r.dip, r.azimuth, r.clip, r.from, r.to], [3, null, null, null, 90, 10, 'none', null, null])
            let s = patchSlice(r, { num: null, dip: 45, clip: 'negative' })
            assert.deepEqual([s.num, s.dip, s.clip, s.azimuth], [null, 45, 'negative', 45])
            let t = patchSlice(patchSlice(normSlice({ type: 'x', pos: 5, clip: 'positive' }), { num: 4, from: 1 }), {})
            assert.deepEqual([t.num, t.pos, t.clip, t.from, t.to], [4, null, 'none', 1, null])
        })

        it('num仍為等分者位置鍵保留, 無效之num保留原值而不改種類', function() {
            let slice = normSlice({ type: 'x', num: 3, from: 1, to: 9 })
            assert.deepEqual([patchSlice(slice, { num: 5 }).num, patchSlice(slice, { num: 5 }).from], [5, 1])
            for (let num of [0, 101, 'x', undefined]) {
                assert.deepEqual(patchSlice(slice, { num }), slice)
            }
            assert.equal(patchSlice(normSlice({ type: 'x', pos: 5 }), { num: 0 }).pos, 5)
        })

        it('a、b: 改後兩點相同或經判定不可用者兩點皆保留原值', function() {
            let slice = normSlice(full)
            assert.deepEqual(patchSlice(slice, { a: [3, 4] }).a, [1, 2])
            let r = patchSlice(slice, { a: [5, 5], b: [5, 5], z: 9 })
            assert.deepEqual([r.a, r.b, r.z], [[1, 2], [3, 4], 9])
            let seen = []
            let isValidLine = (s) => {
                seen.push([s.a, s.b])
                return false
            }
            assert.deepEqual(patchSlice(slice, { b: [1, 2.5] }, { isValidLine }).b, [3, 4])
            assert.deepEqual(seen, [[[1, 2], [1, 2.5]]])
            assert.deepEqual(patchSlice(slice, { z: 9 }, { isValidLine }).b, [3, 4])
            assert.equal(seen.length, 1) //未改兩點者不檢測
            let r2 = patchSlice(slice, { a: null, b: null }, { isValidLine })
            assert.deepEqual([r2.a, r2.b, seen.length], [null, null, 1]) //兩點皆改為未定者一律接受, 不檢測
        })

        it('[介-13] 給了而無效之鍵逐一提示; 有效、null、未給與不適用之鍵不提示', function() {
            let run = (el, patch) => {
                let keys = []
                patchSlice(normSlice(el), patch, { warn: (key) => keys.push(key) })
                return keys.sort()
            }
            let common = { name: '', visible: 1, opacity: 5, frameWidth: -1, frameColor: 'bad', lineWidth: 21, lineColor: 'bad' }
            for (let [el, own] of [
                [{ type: 'x' }, { num: 'bad', clip: 'bad', pos: 'bad' }],
                [{ type: 'line' }, { num: 0, clip: 'bad', a: [1], b: 'bad', z: 'bad', dip: 0 }],
                [{ type: 'line', num: 2 }, { num: 101, z: 'bad', dip: 180, azimuth: 'bad', from: 'bad', to: 'bad' }],
            ]) {
                let bad = { ...common, ...own }
                assert.deepEqual(run(el, bad), Object.keys(bad).sort())
                assert.deepEqual(run(el, Object.fromEntries(Object.keys(bad).filter((key) => key !== 'num').map((key) => [key, null]))), [])
            }
            assert.deepEqual(run({ type: 'x' }, { opacity: 0.5, pos: 3, a: 'bad', from: 'bad' }), [])
        })

        it('自動名稱: 種類改變時重編, 改為明確名稱後不再占用流水號, 重設後取未使用者', function() {
            let [a, b] = nameSlices(normSlices([{ type: 'x' }, { type: 'x' }]))
            let a2 = patchSlice(a, { num: 3 })
            assert.deepEqual(nameSlices([a2, b]).map(getSliceName), ['X multi 1', 'X2'])
            let b2 = patchSlice(b, { name: 'abc' })
            assert.equal(b2.no, null)
            let c = nameSlices([a, b2, ...normSlices([{ type: 'x' }])])
            assert.deepEqual(c.map(getSliceName), ['X1', 'abc', 'X2'])
            assert.deepEqual(nameSlices([c[0], patchSlice(b2, { name: null }), c[2]]).map(getSliceName), ['X1', 'X3', 'X2'])
        })

    })

    describe('[介-8] 對外之有效值', function() {

        it('只含該種類適用之鍵, 樣式隨sliceStyle, 位置取已決定者; 結果為副本', function() {
            let style = { ...styleDef, lineWidth: 7 }
            let [x, xs, l, ls] = nameSlices(normSlices([
                { type: 'x', id: '1', clip: 'positive' }, { type: 'x', id: '2', num: 3 }, { type: 'line', id: '3', a: [1, 2], b: [3, 4], opacity: 0.5 }, { type: 'line', id: '4', num: 2 },
            ]))
            assert.deepEqual(outSlice(x, style, { pos: 50 }), { id: '1', type: 'x', name: 'X1', visible: true, ...style, clip: 'positive', pos: 50 })
            assert.deepEqual(outSlice(x, style, {}).pos, null)
            assert.deepEqual(outSlice(xs, style, { from: 0, to: 9 }), { id: '2', type: 'x', name: 'X multi 1', visible: true, ...style, num: 3, from: 0, to: 9 })
            let r = outSlice(l, style, { z: 5 })
            assert.deepEqual(r, { id: '3', type: 'line', name: 'Oblique 1', visible: true, ...style, opacity: 0.5, clip: 'none', a: [1, 2], b: [3, 4], z: 5, dip: 90 })
            r.a[0] = 999
            assert.deepEqual(l.a, [1, 2])
            assert.deepEqual(outSlice(ls, style, { from: -1, to: 1, z: 0 }), { id: '4', type: 'line', name: 'Oblique multi 1', visible: true, ...style, num: 2, z: 0, dip: 90, azimuth: 45, from: -1, to: 1 })
        })

        it('結果再正規化時各鍵即為明確給過', function() {
            let [x] = nameSlices(normSlices([{ type: 'x' }]))
            let r = normSlice(outSlice(x, styleDef, { pos: 50 }))
            assert.deepEqual([r.name, r.pos, r.style], ['X1', 50, styleDef])
        })

    })

})
