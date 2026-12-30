import assert from 'assert/strict'
import oc from 'wsemi/src/color.mjs'
import { normPlot3dOpt, normCompOpt } from '../src/js/plot3dOpts.mjs'
import * as calc from '../src/js/slicePanelCalc.mjs'
import { fillText, getColorTexts, sliceTexts } from '../src/js/sliceTexts.mjs'
import { getSliceColors, sliceThemes } from '../src/js/sliceThemes.mjs'
import { wantTexts } from './tools/sliceWants.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R19(剖面面板)
//規格: 剖面面板之文字(附錄A)、主題色與對比(附錄B)、步進與刻度(畫-7、畫-21)、標記(畫-12、畫-25)、新增位置(畫-11)、排序(畫-18)、版面(畫-3、畫-4)之純計算


let near = (got, want, tol, msg = '') => assert.ok(Number.isFinite(got) && Math.abs(got - want) <= tol, `${msg} got ${got} want ${want} tol ${tol}`)
let nears = (got, want, tol, msg = '') => {
    assert.equal(got.length, want.length, msg)
    got.forEach((v, i) => near(v, want[i], tol, `${msg}[${i}]`))
}


//b100, x為0～100、y為0～60、z為0～40; 對角線之半為√(100²+60²+40²)/2
let b100 = { x: [0, 100], y: [0, 60], z: [0, 40] }
let half = Math.sqrt(100 ** 2 + 60 ** 2 + 40 ** 2) / 2
let flat = { x: [5, 5], y: [0, 0], z: [0, 9] } //水平範圍為0
let line = (v = {}) => ({ type: 'line', a: [25, 30], b: [75, 30], z: 20, dip: 90, ...v }) //走向+x, 法向為-y


describe('unit-slice-panel-calc', function() {

    describe('文字(附錄A)', function() {

        it('每個子鍵之預設與規格相同, 給有效文字者照用, 給了無效者該鍵取預設而其餘照用', function() {
            assert.deepStrictEqual(normPlot3dOpt('sliceTexts', undefined), wantTexts)
            assert.deepStrictEqual(sliceTexts, wantTexts)
            let given = Object.fromEntries(Object.keys(wantTexts).map((key) => [key, `文字-${key}`]))
            assert.deepStrictEqual(normPlot3dOpt('sliceTexts', { ...given, zzz: 'x' }), given)
            for (let key of Object.keys(wantTexts)) {
                for (let bad of ['', null, 5, ['a']]) {
                    assert.deepStrictEqual(normPlot3dOpt('sliceTexts', { ...given, [key]: bad }), { ...given, [key]: wantTexts[key] }, key)
                }
            }
        })

        it('代入: 有給值之{鍵名}換為該值(值內之$不作特殊解讀), 自訂文字未含者不代入, 未給值者維持原文', function() {
            assert.equal(fillText(wantTexts.splitSummary, { num: 5, blocks: 6 }), '5 slices, 6 blocks')
            assert.equal(fillText('共{blocks}塊{blocks}', { num: 5, blocks: 6 }), '共6塊6')
            assert.equal(fillText('固定文字', { num: 5 }), '固定文字')
            assert.equal(fillText('{size} {toString}', { size: '$&$1' }), '$&$1 {toString}')
        })

        it('選色器之8個文字屬性取自各自之鍵', function() {
            let t = Object.fromEntries(Object.keys(wantTexts).map((key) => [key, `t-${key}`]))
            assert.deepStrictEqual(getColorTexts(t), {
                btnText: 't-colorConfirm',
                menuIconHsvaTooltip: 't-colorField',
                menuIconLumpTooltip: 't-colorPalette',
                menuIconEyeDropperTooltip: 't-colorPick',
                hueTooltip: 't-colorHue',
                alphaTooltip: 't-colorAlpha',
                colorBlockOriTooltip: 't-colorOri',
                colorBlockNewTooltip: 't-colorNew',
            })
        })

    })

    describe('主題色(附錄B、畫-23、畫-24)', function() {

        //want, 各子鍵[深, 淺]
        let want = {
            panelBackground: ['rgba(32,33,36,0.94)', 'rgba(255,255,255,0.96)'],
            headBackground: ['#2b2d31', '#f0f1f3'],
            groupBackground: ['#45484f', '#e2e4e8'],
            inputBackground: ['#141518', '#ffffff'],
            text: ['#e8e8ea', '#24262a'],
            subText: ['#b4b6bb', '#54575d'],
            hiddenText: ['#a0a2a7', '#62656b'],
            tickText: ['#d0d2d6', '#54575d'],
            icon: ['#c3c5c9', '#4a4d53'],
            border: ['#85888f', '#7c8087'],
            track: ['#7a7d84', '#868a91'],
            range: ['#e4e6ea', '#33363b'],
            mark: ['#ffffff', '#0f1114'],
            focus: ['#5cc8e6', '#0b6f8c'],
            warn: ['#ffc861', '#8a5200'],
        }
        let none = normCompOpt('sliceColors', undefined)

        //over, 前景色(可含透明度)疊在不透明底色上, 皆為[r,g,b]; 畫面之色階為整數, 故取整
        let toArr = (color) => {
            let { r, g, b, a } = oc.toRgba(color)
            return [r, g, b, a]
        }
        let over = (color, bg) => {
            let [r, g, b, a] = toArr(color)
            return [r, g, b].map((v, i) => Math.round(v * a + bg[i] * (1 - a)))
        }

        //contrast, WCAG 2.x之對比
        let lum = (c) => c.map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((r, v, i) => r + v * [0.2126, 0.7152, 0.0722][i], 0)
        let contrast = (a, b) => {
            let [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
            return (hi + 0.05) / (lo + 0.05)
        }

        it('對比算式之自驗: 黑白為21, 同色為1, #767676對白為4.54', function() {
            near(contrast([0, 0, 0], [255, 255, 255]), 21, 1e-9)
            near(contrast([9, 9, 9], [9, 9, 9]), 1, 1e-9)
            near(contrast([118, 118, 118], [255, 255, 255]), 4.54, 0.005)
        })

        it('兩主題之各色與規格相同', function() {
            for (let [i, theme] of ['dark', 'light'].entries()) {
                assert.deepStrictEqual(sliceThemes[theme], Object.fromEntries(Object.entries(want).map(([key, vs]) => [key, vs[i]])))
            }
        })

        it('每組對比皆達下限: 半透明之面板底色分別疊在白底與黑底場景各算一次, 滑過與按下之底色一併計入; 最低者與規格所載相同', function() {
            //mins, 規格所載各子鍵之最低對比[深, 淺]
            let mins = {
                text: [5.00, 8.86],
                subText: [6.69, 6.65],
                hiddenText: [5.32, 5.36],
                tickText: [6.05, 5.69],
                icon: [3.54, 4.96],
                border: [3.82, 3.64],
                track: [3.29, 3.18],
                range: [3.30, 3.50],
                mark: [16.10, 18.91],
                focus: [4.44, 3.87],
                warn: [8.85, 5.86],
            }
            let limits = { text: 4.5, subText: 4.5, hiddenText: 4.5, tickText: 4.5 } //其餘為3
            for (let [i, theme] of ['dark', 'light'].entries()) {
                let c = getSliceColors(theme, none)
                let panels = [[255, 255, 255], [0, 0, 0]].map((scene) => over(c.panelBackground, scene))
                let [head, group, input, track, outline] = [c.headBackground, c.groupBackground, c.inputBackground, c.track, c.markOutline].map((v) => over(v, [0, 0, 0]))
                let states = (bgs) => bgs.flatMap((bg) => [bg, over(c.hover, bg), over(c.press, bg)]) //一般、滑過、按下
                let bgs = {
                    text: [...states([...panels, head, group]), input],
                    subText: panels,
                    hiddenText: panels,
                    tickText: [...panels, group],
                    icon: states([...panels, head, group]),
                    border: [...panels, input],
                    track: panels,
                    range: [track, ...panels],
                    mark: [outline], //標記恆有外框線, 不直接接觸面板底色
                    focus: [...states(panels), head, group, input],
                    warn: panels,
                }
                for (let [key, list] of Object.entries(bgs)) {
                    let min = Math.min(...list.map((bg) => contrast(over(c[key], bg), bg)))
                    assert.ok(min >= (limits[key] || 3), `${theme} ${key} ${min}`)
                    near(min, mins[key][i], 0.02, `${theme} ${key}`)
                }

                //例外: 標記疊在範圍上者不靠顏色分辨, 由外框線(不透明色)辨識
                let range = over(c.range, [0, 0, 0])
                near(contrast(over(c.mark, [0, 0, 0]), range), [1.25, 1.56][i], 0.02, `${theme} mark on range`)
                near(contrast(outline, range), [12.88, 12.13][i], 0.02, `${theme} outline on range`)
            }
        })

        it('滑過與按下為主要文字色之10%與16%, 標記之外框線為面板底色之不透明值', function() {
            let c = getSliceColors('dark', none)
            assert.deepStrictEqual([c.hover, c.press].map(toArr), [[232, 232, 234, 0.1], [232, 232, 234, 0.16]])
            assert.deepStrictEqual(toArr(c.markOutline), [32, 33, 36, 1])
        })

        it('自訂顏色只覆寫所給之子鍵, 衍生色隨之; 自訂文字色含透明度者按比例', function() {
            for (let theme of ['dark', 'light']) {
                let base = getSliceColors(theme, none)
                for (let key of Object.keys(want)) {
                    let c = getSliceColors(theme, { ...none, [key]: 'rgba(10,20,30,0.5)' })
                    let changed = Object.keys(c).filter((k) => c[k] !== base[k]).sort()
                    assert.deepStrictEqual(changed, { text: ['hover', 'press', 'text'], panelBackground: ['markOutline', 'panelBackground'] }[key] || [key], `${theme} ${key}`)
                    assert.equal(c[key], 'rgba(10,20,30,0.5)')
                }
            }
            let c = getSliceColors('dark', { ...none, text: 'rgba(10,20,30,0.5)', panelBackground: 'rgba(1,2,3,0.2)' })
            nears([c.hover, c.press].map((v) => toArr(v)[3]), [0.05, 0.08], 1e-9)
            assert.deepStrictEqual(toArr(c.markOutline), [1, 2, 3, 1])
        })

    })

    describe('步進與刻度(畫-7、畫-21)', function() {

        it('步進為10^(floor(log10(水平最大範圍))-3); 只看水平; 範圍為0或無模型時為1', function() {
            let box = (dx, dy, dz = 1e9) => ({ x: [5, 5 + dx], y: [-dy, 0], z: [0, dz] })
            for (let [bounds, want] of [
                [b100, 0.1], [box(99.9, 1), 0.01], [box(1, 100), 0.1], [box(999, 1000), 1], [box(2700000, 5), 1000],
                [box(1e-6, 0), 1e-9], [box(0, 0.05), 1e-5], [box(0, 0), 1], [flat, 1], [null, 1],
            ]) {
                assert.equal(calc.getStep(bounds), want, JSON.stringify(bounds))
            }
        })

        it('取至步進之倍數, 不留浮點數尾差', function() {
            assert.equal(calc.snapTo(0.30000000004, 0.1), 0.3)
            assert.equal(calc.snapTo(-12.34, 0.1), -12.3)
            assert.equal(calc.snapTo(2700499, 1000), 2700000)
            assert.equal(calc.clean(0.1 + 0.2), 0.3)
            assert.equal(calc.clean(123456789.123456), 123456789.12346)
        })

        it('軌道範圍: X、Y為剖面範圍, 斜向為±範圍盒對角線之半; 無模型為null', function() {
            assert.deepStrictEqual(calc.getTrackRange('x', b100), [0, 100])
            assert.deepStrictEqual(calc.getTrackRange('y', b100), [0, 60])
            nears(calc.getTrackRange('line', b100), [-half, half], 1e-9)
            for (let type of ['x', 'y', 'line']) {
                assert.equal(calc.getTrackRange(type, null), null)
            }
        })

        it('比例: 超出者取端點, 範圍為0者取中央', function() {
            assert.deepStrictEqual([-5, 0, 25, 100, 101].map((v) => calc.getRatio(v, [0, 100])), [0, 0, 0.25, 1, 1])
            assert.equal(calc.getRatio(5, [5, 5]), 0.5)
        })

        it('刻度皆落在範圍內而位置與比例相符, 文字間距不小於6px, 取可放下之最多者; 兩端文字不超出容許外伸', function() {
            let measure = (text) => text.length * 6
            let pad = 8
            for (let range of [[0, 100], [0, 60], [-half, half], [2700000, 2700350], [-1e-6, 1e-6], [1000, 1000.4]]) {
                let pre = 0
                for (let width of [60, 150, 354, 900]) {
                    let ticks = calc.pickTicks(range, width, measure, pad)
                    assert.ok(ticks.length >= 1 && ticks.length >= pre, `${range} ${width}: ${ticks.length}`)
                    pre = ticks.length
                    ticks.forEach((t, i) => {
                        assert.ok(t.value >= range[0] && t.value <= range[1], `${range} ${t.value}`)
                        near(t.x, (t.value - range[0]) / (range[1] - range[0]) * width, 1e-6)
                        near(Number(t.text), t.value, (range[1] - range[0]) * 1e-3)
                        let w = measure(t.text)
                        if (w <= width + pad * 2) {
                            assert.ok(t.xText - w / 2 >= -pad - 1e-9 && t.xText + w / 2 <= width + pad + 1e-9, `${range} ${width} ${t.text}`)
                        }
                        if (i > 0) {
                            let p = ticks[i - 1]
                            assert.ok(t.xText - w / 2 - p.xText - measure(p.text) / 2 >= 6 - 1e-9, `${range} ${width} gap`)
                        }
                    })
                }
                assert.ok(pre >= 5, `${range}: ${pre}`) //寬度充足時不會只留少數
            }
            assert.deepStrictEqual(calc.pickTicks([0, 100], 600, measure, pad).map((t) => t.text), ['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100'])
        })

        it('無模型或寬度未知者無刻度; 範圍為0者一個刻度於中央; 文字比軌道寬者仍留一個', function() {
            assert.deepStrictEqual(calc.pickTicks(null, 300, () => 10), [])
            assert.deepStrictEqual(calc.pickTicks([0, 1], 0, () => 10), [])
            let one = calc.pickTicks([5, 5], 300, () => 10)
            assert.deepStrictEqual(one.map((t) => [t.value, t.x, t.xText]), [[5, 150, 150]])
            assert.deepStrictEqual(calc.pickTicks([0, 100], 50, () => 500, 8).map((t) => t.xText), [242]) //左緣對齊容許外伸處
            assert.deepStrictEqual(calc.pickTicks([6, 10], 50, () => 70, 8).map((t) => [t.value, t.x, t.xText]), [[10, 50, 27]]) //刻度於右端者亦同
            assert.equal(calc.pickTicks([0, 1], 1, () => 10).length, 1)
        })

        it('文字間距之下限為6px: 恰為6與6.5者全留, 5.9者減少個數; 至多11個; 未給外伸者兩端文字不超出軌道', function() {
            assert.equal(calc.pickTicks([0, 100], 165, () => 10, 5).length, 11)
            assert.equal(calc.pickTicks([0, 8], 128, () => 10, 5).length, 9)
            assert.ok(calc.pickTicks([0, 100], 159, () => 10, 5).length < 11)
            assert.ok(calc.pickTicks([0, 1.1], 1000, () => 10).length <= 11)
            let ticks = calc.pickTicks([0, 100], 600, () => 20)
            assert.deepStrictEqual([ticks[0].xText, ticks[10].xText], [10, 590])
        })

        it('範圍極小而小數位數逾100者取100位, 不拋錯', function() {
            let ticks = calc.pickTicks([0, 1e-100], 900, () => 20)
            assert.ok(ticks.length > 1)
            assert.deepStrictEqual([...new Set(ticks.map((t) => t.text.length))], [102]) //'0.'加100位
        })

    })

    describe('標記(畫-12、畫-25)', function() {

        it('單一X、Y為其位置; 單一斜向為平面距範圍中心之距離; 無模型時沒有標記', function() {
            assert.deepStrictEqual(calc.getMarks({ type: 'x', pos: 33 }, b100), { marks: [{ key: 'pos', value: 33 }], parts: [] })
            assert.deepStrictEqual(calc.getMarks({ type: 'y', pos: -5 }, b100).marks, [{ key: 'pos', value: -5 }])
            assert.deepStrictEqual(calc.getMarks(line(), b100).marks, [{ key: 'shift', value: 0 }])
            assert.deepStrictEqual(calc.getMarks(line({ a: [25, 18], b: [75, 18] }), b100).marks, [{ key: 'shift', value: 12 }]) //走向+x之右側為-y
            assert.deepStrictEqual(calc.getMarks({ type: 'x', pos: null }, null), { marks: [], parts: [] })
        })

        it('兩點距離溢位而無平面者沒有標記, 不拋錯', function() {
            let slice = line({ a: [-1e308, 0], b: [1e308, 0] })
            assert.equal(calc.getShift(slice, b100), null)
            assert.deepStrictEqual(calc.getMarks(slice, b100), { marks: [], parts: [] })
        })

        it('等分為起點、終點, 與兩端不取之各片位置', function() {
            assert.deepStrictEqual(calc.getMarks({ type: 'x', num: 4, from: 0, to: 100 }, b100), {
                marks: [{ key: 'from', value: 0 }, { key: 'to', value: 100 }],
                parts: [20, 40, 60, 80],
            })
            //斜向: 基準點之高程為z而非範圍中心時, 軌道值含其沿法向之差
            let slice = { type: 'line', num: 1, azimuth: 90, dip: 60, z: 30, from: -5, to: 5 }
            let d = calc.getShift(slice, b100)
            near(Math.abs(d), 10 * Math.cos(Math.PI / 3), 1e-9) //z高出中心10
            let { marks, parts } = calc.getMarks(slice, b100)
            nears([...marks.map((m) => m.value), ...parts], [d - 5, d + 5, d], 1e-9)
        })

        it('起點與終點不得交錯, 最小間距為1個步進; 反向(起點在後)者亦同; 已貼住者不動', function() {
            let slice = { type: 'x', num: 2, from: 20, to: 50 }
            assert.deepStrictEqual(calc.getLimits(slice, 'from', b100), [0, 49.9])
            assert.deepStrictEqual(calc.getLimits(slice, 'to', b100), [20.1, 100])
            let back = { type: 'x', num: 2, from: 50, to: 20 }
            assert.deepStrictEqual(calc.getLimits(back, 'from', b100), [20.1, 100])
            assert.deepStrictEqual(calc.getLimits(back, 'to', b100), [0, 49.9])
            assert.deepStrictEqual(calc.getLimits({ type: 'x', num: 2, from: 0, to: 0 }, 'from', b100), [0, 0]) //另一端已在邊界
            assert.deepStrictEqual(calc.getLimits({ type: 'x', num: 2, from: 0, to: 0.05 }, 'from', b100), [0, 0]) //相距不足1個步進而無處可移者, 停在自己之位置
            assert.deepStrictEqual(calc.getLimits({ type: 'x', num: 2, from: 0.05, to: 0.1 }, 'from', b100), [0, 0]) //只能移至邊界
            let multi = { type: 'line', num: 1, azimuth: 90, dip: 60, z: 30, from: -5, to: 5 }
            nears(calc.getLimits(multi, 'from', b100), [-half, calc.getShift(multi, b100) + 5 - 0.1], 1e-9)
            assert.deepStrictEqual(calc.getLimits({ type: 'x', pos: 5 }, 'pos', b100), [0, 100])
            nears(calc.getLimits(line(), 'shift', b100), [-half, half], 1e-9)
        })

        it('移動標記: 只含所改之鍵; 斜向單一者兩點沿法向平移而走向不變, 位移除以sin(傾角); 斜向等分者換回距基準點之距離', function() {
            assert.deepStrictEqual(calc.getMovePatch({ type: 'x', pos: 5 }, 'pos', 7.5, b100), { pos: 7.5 })
            assert.deepStrictEqual(calc.getMovePatch({ type: 'x', num: 2, from: 0, to: 9 }, 'to', 12, b100), { to: 12 })
            assert.deepStrictEqual(calc.getMovePatch(line(), 'shift', 12, b100), { a: [25, 18], b: [75, 18] })
            for (let slice of [line({ dip: 60 }), line({ a: [10, 10], b: [40, 50], dip: 130, z: 5 })]) {
                for (let v of [-20, 3.3]) {
                    let patch = calc.getMovePatch(slice, 'shift', v, b100)
                    assert.deepStrictEqual(Object.keys(patch), ['a', 'b'])
                    near(calc.getShift({ ...slice, ...patch }, b100), v, 1e-9)
                    nears([0, 1].map((i) => patch.b[i] - patch.a[i]), [0, 1].map((i) => slice.b[i] - slice.a[i]), 1e-9)
                }
            }
            let multi = { type: 'line', num: 1, azimuth: 90, dip: 60, z: 30, from: -5, to: 5 }
            let d = calc.getShift(multi, b100)
            nears([calc.getMovePatch(multi, 'from', d - 8, b100).from], [-8], 1e-9)
        })

    })

    describe('新增之位置(畫-11)', function() {

        it('無模型或中點尚無同型剖面者位置未定', function() {
            assert.deepStrictEqual(calc.getNewPlace('x', [{ type: 'x', pos: 50 }], null), {})
            assert.deepStrictEqual(calc.getNewPlace('x', [], b100), {})
            assert.deepStrictEqual(calc.getNewPlace('x', [{ type: 'x', pos: 49 }, { type: 'y', pos: 50 }], b100), {})
            assert.deepStrictEqual(calc.getNewPlace('line', [{ type: 'x', pos: 50 }, line({ dip: 60 })], b100), {}) //傾角不同者非同型
        })

        it('中點已有者取最大空隙之中點, 相同者取前者; 等分之各片亦計; 位於範圍外者不計', function() {
            let at = (...ps) => calc.getNewPlace('x', ps.map((pos) => ({ type: 'x', pos })), b100).pos
            assert.equal(at(50), 25)
            assert.equal(at(50, 25), 75)
            assert.equal(at(50, 25, 75), 12.5)
            assert.equal(at(50, 10), 75)
            assert.equal(at(50, 500, -500), 25)
            assert.equal(at(50, 25, 55, 90), 72.5) //依數值排序
            let one = { x: [-1, 1], y: [-1, 1], z: [-1, 1] }
            near(calc.getNewPlace('x', [{ type: 'x', pos: 2e-6 }], one).pos, -0.499999, 1e-9) //距中點恰為容許值者視為同一位置
            assert.equal(calc.getNewPlace('x', [{ type: 'x', num: 3, from: 0, to: 100 }], b100).pos, 12.5)
            assert.equal(calc.getNewPlace('y', [{ type: 'y', pos: 30 }], b100).pos, 15)
        })

        it('斜向: 與預設走向平行之直立剖面(含方向相反者)佔住中心時, 於最大空隙之中點以預設走向新增', function() {
            for (let slice of [line(), line({ a: [75, 30], b: [25, 30] })]) {
                let r = calc.getNewPlace('line', [slice], b100)
                assert.deepStrictEqual(Object.keys(r), ['a', 'b'])
                near(calc.getShift(line(r), b100), -15, 1e-9)
                assert.ok(r.b[0] > r.a[0] && r.b[1] === r.a[1])
            }
            near(calc.getShift(line(calc.getNewPlace('line', [line(), line({ a: [0, 45], b: [9, 45] })], b100)), b100), 15, 1e-9)
        })

        it('於刻度雙擊: X、Y為該座標; 斜向為預設走向而偏移為該值', function() {
            assert.deepStrictEqual(calc.getPlaceAt('y', 12.5, b100), { pos: 12.5 })
            let r = calc.getPlaceAt('line', 20, b100)
            near(calc.getShift(line(r), b100), 20, 1e-9)
            assert.equal(r.a[1], r.b[1])
        })

    })

    describe('拖曳排序(畫-18)', function() {

        let boxes = [{ top: 0, height: 50 }, { top: 50, height: 50 }, { top: 100, height: 300 }, { top: 400, height: 50 }]

        it('越過鄰列中線才換位, 其他列以被拖曳列之高度讓位; 高低不一者亦同', function() {
            assert.deepStrictEqual(calc.calcReorder(boxes, 0, 0), { index: 0, shifts: [0, 0, 0, 0] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 0, 25), { index: 0, shifts: [25, 0, 0, 0] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 0, 26), { index: 1, shifts: [26, -50, 0, 0] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 0, 201), { index: 2, shifts: [201, -50, -50, 0] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 3, -25), { index: 3, shifts: [0, 0, 0, -25] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 3, -150), { index: 3, shifts: [0, 0, 0, -150] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 3, -151), { index: 2, shifts: [0, 0, 50, -151] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 2, -26), { index: 1, shifts: [0, 300, -26, 0] })
        })

        it('被拖曳列不移出清單, 拖過頭者為第一或最後', function() {
            assert.deepStrictEqual(calc.calcReorder(boxes, 1, -999), { index: 0, shifts: [50, -50, 0, 0] })
            assert.deepStrictEqual(calc.calcReorder(boxes, 1, 999), { index: 3, shifts: [0, 350, -50, -50] })
            assert.deepStrictEqual(calc.calcReorder([boxes[0]], 0, 99), { index: 0, shifts: [0] })
        })

    })

    describe('面板之版面(畫-3、畫-4)', function() {

        let layout = (v) => calc.calcPanelLayout({ width: 1000, menu: 40, legend: 74, space: 10, want: null, ...v })

        it('預設寬420, 左側停駐者位於選單與圖例右方並各距10', function() {
            assert.deepStrictEqual(layout(), { isLegend: true, width: 420, widthMax: 856, left: 134 })
            assert.deepStrictEqual(layout({ legend: 0 }), { isLegend: true, width: 420, widthMax: 940, left: 50 })
        })

        it('指定寬度者照用, 不超過圖台扣除選單、圖例與間距', function() {
            assert.equal(layout({ want: 600 }).width, 600)
            assert.equal(layout({ want: 9999 }).width, 856)
            assert.equal(layout({ width: 500 }).width, 356)
        })

        it('扣除後不足300者不顯示圖例, 寬度取圖台扣除選單與間距; 恰為300者仍顯示', function() {
            assert.deepStrictEqual(layout({ width: 444 }), { isLegend: true, width: 300, widthMax: 300, left: 134 })
            assert.deepStrictEqual(layout({ width: 443 }), { isLegend: false, width: 383, widthMax: 383, left: 50 })
            assert.deepStrictEqual(layout({ width: 443, want: 320 }), { isLegend: false, width: 320, widthMax: 383, left: 50 })
            assert.deepStrictEqual(layout({ width: 360, legend: 0 }), { isLegend: true, width: 300, widthMax: 300, left: 50 })
            assert.deepStrictEqual(layout({ width: 300, legend: 0 }), { isLegend: true, width: 240, widthMax: 240, left: 50 }) //沒有圖例可隱藏
            assert.deepStrictEqual(layout({ width: 300, legend: 1 }), { isLegend: false, width: 240, widthMax: 240, left: 50 })
            assert.equal(layout({ legend: 1 }).left, 61)
        })

        it('上下位置與最大高度: 停駐側讓出其間距, 另一側留間距, 指定者另限制之; 停駐側之間距為負或過大者皆不超出圖台', function() {
            let bars = 2 * calc.heightPanelBar //清單高為0時之面板高
            assert.equal(bars, 76)
            //rows, [圖台高, 停駐側間距, 指定之最大高度, 結果]
            let rows = [
                [480, 10, null, [10, 460]],
                [480, 110, null, [110, 360]],
                [480, 110, 300, [110, 300]],
                [480, 110, 400, [110, 360]],
                [480, -90, null, [0, 470]],
                [480, -90, 200, [0, 200]],
                [480, 404, null, [404, 66]],
                [480, 405, null, [404, 66]],
                [480, 5000, null, [404, 66]],
                [90, 10, null, [10, 70]],
                [60, 10, null, [0, 50]],
                [0, 10, null, [0, 0]],
            ]
            for (let [height, start, want, wants] of rows) {
                let r = calc.calcPanelHeight({ height, start, space: 10, want })
                assert.deepEqual([r.start, r.heightMax], wants, `${height} ${start} ${want}`)
                if (height >= bars) {
                    assert.ok(r.start >= 0 && r.start + Math.max(r.heightMax, bars) <= height, `${height} ${start} ${want}`)
                }
            }
        })

        it('圖台極窄或尺寸為0者寬度不為負', function() {
            assert.deepStrictEqual(layout({ width: 0 }), { isLegend: false, width: 0, widthMax: 0, left: 50 })
            assert.deepStrictEqual(layout({ width: 0, legend: 0, want: 300 }), { isLegend: true, width: 0, widthMax: 0, left: 50 })
        })

    })

})
