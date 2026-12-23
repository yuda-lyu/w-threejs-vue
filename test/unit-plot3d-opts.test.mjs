import assert from 'assert'
import { isDeepStrictEqual } from 'util'
import { rowsPlot3d, rowsComp, keysPlot3dAxis, normPlot3dOpt, normCompOpt, readPlot3dOpts } from '../src/js/plot3dOpts.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R10(設定鍵只在設定表定義一次)
//預期表於此獨立寫出(不自設定表匯入), 為各鍵之規格: [種類, 預設值, 範圍]
let want = {
    backgroundColor: ['str', '#222'],
    useHelperAxes: ['bol', true],
    helperAxesLengthRatio: ['num', 1, { min: 0 }],
    useHelperGrid: ['bol', true],
    helperGridLengthRatio: ['num', 5, { min: 0 }],
    helperGridDensity: ['num', 50, { min: 0, max: 100000 }],
    helperGridPositionRatioZ: ['num', -1, {}],
    useLightAmbient: ['bol', true],
    lightAmbientColor: ['str', '#999'],
    useLightPoint: ['bol', false],
    lightPointPoss: ['poss', [[5, 5, 5], [-5, 5, 5], [5, -5, 5]]],
    lightPointColor: ['str', '#fff'],
    lightPointIntensity: ['num', 100, { min: 0 }],
    lightPointDistance: ['num', 0, { min: 0 }],
    lightPointDecay: ['num', 2, { min: 0 }],
    useLightDirection: ['bol', true],
    lightDirectionColor: ['str', '#fff'],
    lightDirectionIntensity: ['num', 3, { min: 0 }],
    lightDirectionPos: ['pos', [10, 10, 10]],
    cameraType: ['enum', 'perspective'],
    cameraFov: ['num', 35, { gt: 0, lt: 180 }],
    cameraNear: ['num', 0.1, { gt: 0 }],
    cameraFar: ['num', 1000, { gt: 0 }],
    cameraOrthographicRatio: ['num', 0.5, { gt: 0 }],
    cameraPos: ['pos', [1, 1, 1]],
    cameraAzimuthAngle: ['num', 130, {}],
    cameraPolarAngle: ['num', 50, {}],
    labelTextColor: ['str', '#fff'],
    labelTextFontFamily: ['str', 'Microsoft JhengHei'],
    labelTextFontSize: ['str', '0.8rem'],
    useAutoRotate: ['bol', false],
    autoRotateDeg: ['num', 20, {}],
    useAxis: ['bol', false],
}
for (let A of ['X', 'Y', 'Z']) {
    Object.assign(want, {
        [`axis${A}Title`]: ['str', A],
        [`axis${A}TitleColor`]: ['str', '#fff'],
        [`axis${A}TitleFontSize`]: ['str', '1.0rem'],
        [`axis${A}TitleFontFamily`]: ['str', 'Microsoft JhengHei'],
        [`axis${A}TitleDistance`]: ['num', 0.22, {}],
        [`axis${A}LineColor`]: ['str', '#fff'],
        [`axis${A}LineWidth`]: ['num', 1, { min: 0 }],
        [`axis${A}TickLineColor`]: ['str', '#fff'],
        [`axis${A}TickLineWidth`]: ['num', 1, { min: 0 }],
        [`axis${A}TickLineLength`]: ['num', 0.03, { min: 0 }],
        [`axis${A}TickNum`]: ['int', 11, { min: 1, max: 1000 }],
        [`axis${A}TickLabelDistance`]: ['num', 0.11, {}],
        [`axis${A}TickLabelDig`]: ['int', 0, { min: 0, max: 100 }],
        [`axis${A}TickLabelColor`]: ['str', '#fff'],
        [`axis${A}TickLabelFontSize`]: ['str', '0.7rem'],
        [`axis${A}TickLabelFontFamily`]: ['str', 'Microsoft JhengHei'],
        [`axis${A}GridLineColor`]: ['str', 'transparent'],
        [`axis${A}GridLineWidth`]: ['num', 1, { min: 0 }],
    })
}
let wantComp = {
    width: ['num', 0, { min: 0 }],
    height: ['num', 0, { min: 0 }],
    menuYShift: ['num', 0, {}],
    legendHeight: ['num', null, { gt: 0 }],
    legendHeightMax: ['num', null, { gt: 0 }],
}


//讀取即拋錯之值
let revoked = (target) => {
    let p = Proxy.revocable(target, {})
    p.revoke()
    return p.proxy
}


//casesOf, 依種類與範圍產出[輸入, 預期]; 預期為undefined代表回到預設值
let casesOf = (kind, range = {}) => {
    let bad = (vs) => vs.map((v) => [v, undefined])
    let same = (vs) => vs.map((v) => [v, v])
    let commonBad = [null, undefined, NaN, Infinity, -Infinity, {}, () => {}, Symbol('s'), revoked({}), revoked([])]
    if (kind === 'str') {
        return [
            ...same(['abc', ' ', '0x10', 'Infinity', '12abc', 'null', 'rgba(1, 2, 3, 0.5)']),
            ...bad([...commonBad, '', 0, 1, true, false, [], ['a']]),
        ]
    }
    if (kind === 'bol') {
        return [
            ...same([true, false]),
            ...bad([...commonBad, 0, 1, '', 'true', 'false', [], [true]]),
        ]
    }
    if (kind === 'num' || kind === 'int') {
        let r = [
            ...bad([...commonBad, 'Infinity', '-Infinity', 'NaN', '0x10', '12abc', '', ' ', '1e400', true, false, [], [1]]),
        ]
        //範圍兩端與其外一格
        let lo = range.min !== undefined ? range.min : range.gt
        let hi = range.max !== undefined ? range.max : range.lt
        let step = kind === 'int' ? 1 : 0.001
        if (range.min !== undefined) {
            r.push([range.min, range.min], [String(range.min), range.min], ...bad([range.min - step, String(range.min - step)]))
        }
        if (range.gt !== undefined) {
            r.push(...bad([range.gt, String(range.gt), range.gt - step]), [range.gt + step, range.gt + step])
        }
        if (range.max !== undefined) {
            r.push([range.max, range.max], [String(range.max), range.max], ...bad([range.max + step, String(range.max + step)]))
        }
        if (range.lt !== undefined) {
            r.push(...bad([range.lt, String(range.lt), range.lt + step]), [range.lt - step, range.lt - step])
        }
        if (lo === undefined && hi === undefined) {
            r.push(...same([-1e9, 1e9, -3.5, -1, 0]), [-0, 0], ['-0', 0], ['-1', -1])
        }
        if (range.min === 0) {
            r.push([-0, 0])
        }
        if (kind === 'int') {
            r.push([7, 7], ['7', 7], [' 7 ', 7], ['1e1', 10], ...bad([1.5, '1.5', 1e21, '1e21']))
        }
        else {
            r.push([2.5, 2.5], ['2.5', 2.5], [' 2.5 ', 2.5], ['2.5e0', 2.5], ['+2.5', 2.5])
        }
        return r
    }
    if (kind === 'enum') {
        return [
            ...same(['perspective', 'orthographic']),
            ...bad([...commonBad, '', 'x', 'Perspective', 'perspective ', 1, true, ['perspective']]),
        ]
    }
    if (kind === 'pos') {
        return [
            ...same([[1, 2, 3], [-1.5, 0, 9], [1], [0], [1, 2]]),
            [['1', '2', '3'], [1, 2, 3]],
            [[1, null, 3], [1, 0, 3]],
            [[1, undefined, 3], [1, 0, 3]],
            [[1, 2, 3, 4], [1, 2, 3]],
            [[-0, 1, 2], [0, 1, 2]],
            ...bad([...commonBad, [], [''], [null], [1, NaN, 3], [1, Infinity, 3], [1, '0x10', 3], [1, {}, 3], [1, true, 3], [1, '', 3], '1,2,3', 5, [1, revoked([]), 3]]),
        ]
    }
    if (kind === 'poss') {
        return [
            ...same([[[1, 2, 3]], [[1, 2, 3], [4, 5, 6]], [[1]], [[], [1, 2, 3]]]),
            [[['1', '2', '3'], [4, '5', 6]], [[1, 2, 3], [4, 5, 6]]],
            [[[1, null]], [[1, 0]]],
            ...bad([...commonBad, [], [[]], [null], [5], [[1, 2, 3], 5], [[1, 'x', 3]], [[1, 2, 3], [1, NaN, 3]], [{ x: 1 }], [[1, 2, 3], null], 'abc', 5, new Array(3)]),
        ]
    }
    throw new Error(`unknown kind ${kind}`)
}


//eq, 嚴格比對(區分-0與0; 不以assert輸出可能不可讀之輸入值)
let eq = (got, expect, msg) => {
    assert.ok(isDeepStrictEqual(got, expect), `${msg}: got ${JSON.stringify(got)} want ${JSON.stringify(expect)}`)
}


describe('plot3dOpts 設定表', function() {

    describe('表之內容', function() {

        it('plot3d之設定鍵集合、種類、預設值、範圍與規格一致, 三軸同名鍵由同一組列產生', function() {
            assert.strictEqual(rowsPlot3d.length, Object.keys(want).length) //無重複鍵
            assert.strictEqual(rowsPlot3d.length, 87)
            assert.deepStrictEqual(rowsPlot3d.map((r) => r[0]).sort(), Object.keys(want).sort())
            for (let [key, kind, def, range] of rowsPlot3d) {
                let [k2, d2, r2] = want[key]
                assert.strictEqual(kind, k2, `${key} kind`)
                assert.deepStrictEqual(def, d2, `${key} default`)
                if (kind === 'num') {
                    assert.deepStrictEqual(range || {}, r2, `${key} range`)
                }
                if (kind === 'int') {
                    assert.deepStrictEqual(range.use === 'digits' ? { min: 0, max: 100 } : range, r2, `${key} range`)
                }
                if (kind === 'enum') {
                    assert.deepStrictEqual(range, ['perspective', 'orthographic'])
                }
            }
        })

        it('元件層數值鍵之種類、預設值、範圍與規格一致', function() {
            assert.deepStrictEqual(rowsComp.map((r) => r[0]).sort(), Object.keys(wantComp).sort())
            for (let [key, kind, def, range] of rowsComp) {
                assert.deepStrictEqual([kind, def, range || {}], [wantComp[key][0], wantComp[key][1], wantComp[key][2]], key)
            }
        })

        it('keysPlot3dAxis為三軸各18個座標軸鍵', function() {
            assert.strictEqual(keysPlot3dAxis.length, 54)
            assert.deepStrictEqual([...keysPlot3dAxis].sort(), Object.keys(want).filter((k) => /^axis[XYZ]/.test(k)).sort())
        })

    })

    describe('每鍵之初始化結果 = 更新結果 = 預期值', function() {

        for (let [key, [kind, def, range]] of Object.entries(want)) {
            it(`${key}`, function() {
                for (let [input, expect] of casesOf(kind, range)) {
                    let w = expect === undefined ? def : expect
                    let label = `${key}(${typeof input === 'symbol' ? 'symbol' : typeof input})`
                    let init = readPlot3dOpts({ [key]: input })[key]
                    let update = normPlot3dOpt(key, input)
                    eq(init, w, `init ${label}`)
                    eq(update, w, `update ${label}`)
                }
            })
        }

        for (let [key, [kind, def, range]] of Object.entries(wantComp)) {
            it(`元件層 ${key}`, function() {
                for (let [input, expect] of casesOf(kind, range)) {
                    let w = expect === undefined ? def : expect
                    eq(normCompOpt(key, input), w, `${key}(${typeof input})`)
                }
            })
        }

    })

    describe('opt之讀取方式', function() {

        it('讀取即拋錯之存取器視為未給, 取預設值', function() {
            for (let [key, [, def]] of Object.entries(want)) {
                let opt = {}
                let get = () => {
                    throw new Error('boom')
                }
                Object.defineProperty(opt, key, { get, enumerable: true })
                eq(readPlot3dOpts(opt)[key], def, key)
            }
        })

        it('每鍵只讀一次', function() {
            let n = {}
            let opt = {}
            for (let key of Object.keys(want)) {
                n[key] = 0
                let get = () => {
                    n[key]++
                    return undefined
                }
                Object.defineProperty(opt, key, { get, enumerable: true })
            }
            readPlot3dOpts(opt)
            for (let key of Object.keys(want)) {
                assert.strictEqual(n[key], 1, key)
            }
        })

        it('不讀繼承鍵(Object.prototype被寫入同名屬性亦然)', function() {
            Object.prototype.backgroundColor = '#f00' // eslint-disable-line no-extend-native
            Object.prototype.axisXTickNum = 3 // eslint-disable-line no-extend-native
            try {
                let r = readPlot3dOpts({})
                assert.strictEqual(r.backgroundColor, '#222')
                assert.strictEqual(r.axisXTickNum, 11)
            }
            finally {
                delete Object.prototype.backgroundColor
                delete Object.prototype.axisXTickNum
            }
            assert.strictEqual(readPlot3dOpts(Object.create({ backgroundColor: '#f00' })).backgroundColor, '#222')
        })

        it('opt非一般物件時全部取預設值', function() {
            class C {
                constructor() {
                    this.backgroundColor = '#f00'
                }
            }
            for (let opt of [undefined, null, 'abc', 5, [1], () => {}, new C(), revoked({})]) {
                let r = readPlot3dOpts(opt)
                for (let [key, [, def]] of Object.entries(want)) {
                    eq(r[key], def, key)
                }
            }
        })

        it('回傳值涵蓋全部87鍵且不含其他鍵', function() {
            assert.deepStrictEqual(Object.keys(readPlot3dOpts({ items: [], domPanel: {}, zzz: 1 })).sort(), Object.keys(want).sort())
        })

        it('陣列型預設值每次給新副本, 呼叫端改寫不影響下次', function() {
            let a = readPlot3dOpts({}).lightPointPoss
            a[0][0] = 999
            a.push([0, 0, 0])
            assert.deepStrictEqual(readPlot3dOpts({}).lightPointPoss, [[5, 5, 5], [-5, 5, 5], [5, -5, 5]])
            let b = normPlot3dOpt('cameraPos', null)
            b[0] = 999
            assert.deepStrictEqual(normPlot3dOpt('cameraPos', null), [1, 1, 1])
        })

        it('陣列型之有效輸入回傳副本, 不沿用呼叫端之陣列', function() {
            let src = [[1, 2, 3]]
            let r = normPlot3dOpt('lightPointPoss', src)
            src[0][0] = 999
            assert.deepStrictEqual(r, [[1, 2, 3]])
        })

    })

})
