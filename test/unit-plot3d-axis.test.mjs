import assert from 'assert/strict'
import { createPlot } from './tools/plot3dHarness.mjs'
import { genDoc, genPolys, daPts } from './tools/cmpVtpLoad.mjs'
import { toOriginalText } from '../src/js/atTransform.mjs'


//規則帳本R17: 座標軸刻度之標籤為該刻度位置所對應之原始座標, 三軸同一算式
//預期值不經程式之範圍與倍率: 已知座標之極小模型(point)與刻度處於同一場景, 由其正規化後之位置得知各刻度所在之原始座標


let ks = ['x', 'y', 'z']
let colors = { x: 'rgb(1, 0, 0)', y: 'rgb(0, 1, 0)', z: 'rgb(0, 0, 1)' }


//optAxis, 顯示座標軸, 以標籤顏色辨別所屬之軸
let optAxis = (num, dig) => ({
    useAxis: true,
    ...Object.fromEntries(ks.flatMap((k) => {
        let pre = `axis${k.toUpperCase()}Tick`
        return [[`${pre}Num`, num], [`${pre}LabelDig`, dig], [`${pre}LabelColor`, colors[k]]]
    })),
})


let genItem = (name, ps, fs) => {
    let s = genDoc({ np: ps.length, npo: fs.length, pts: daPts(ps.flat().join(' ')), ...genPolys(fs.flat().join(' '), fs.map((f, i) => (i + 1) * 3).join(' ')) })
    return { type: 'vtp', name, url: `data:application/xml;base64,${Buffer.from(s).toString('base64')}` }
}

//octa, 中心c、半徑r之正八面體, 其範圍球恰為中心c、半徑r
let octa = (name, [x, y, z], r) => {
    let ps = [[x + r, y, z], [x - r, y, z], [x, y + r, z], [x, y - r, z], [x, y, z + r], [x, y, z - r]]
    let fs = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]
    return genItem(name, ps, fs)
}

//slab, 由p起、三向長度為size之長方體(只以兩個三角形取其對角)
let slab = (name, [x, y, z], [a, b, c]) => {
    return genItem(name, [[x, y, z], [x + a, y + b, z + c], [x + a, y, z], [x, y + b, z + c]], [[0, 2, 1], [0, 1, 3]])
}

//point, 位於p之極小模型(三點重合), 範圍球之半徑為0
let point = (p, name = `point ${p}`) => genItem(name, [p, p, p], [[0, 1, 2]])


//readTicks, 某軸之各刻度, 由小至大為[正規化位置, 標籤文字]; 每軸有四側, 各側須相同
let readTicks = (p, k) => {
    let m = new Map()
    let n = 0
    p.renderer.scene.traverse((o) => {
        if (o.isCSS2DObject && o.element.style.color === colors[k]) {
            n++
            let key = o.position[k].toFixed(9)
            m.set(key, new Set([...m.get(key) || [], o.element.textContent]))
        }
    })
    let r = [...m].map(([key, texts]) => [Number(key), [...texts]]).sort((a, b) => a[0] - b[0])
    assert.equal(n, r.length * 4)
    assert.ok(r.every(([, texts]) => texts.length === 1), `${k} ${JSON.stringify(r)}`)
    return r.map(([v, [text]]) => [v, text])
}
let readTexts = (p) => ks.map((k) => readTicks(p, k).map(([, text]) => text))


//placeOf, 名稱為name之模型於場景之位置
let placeOf = (p, name) => p.meshs().find((m) => m.name === name).geometry.boundingSphere.center.toArray()


//checkTicks, 由兩個已知座標之極小模型a、b於場景之位置, 以比例推得各刻度所在之原始座標, 與標籤相差不超過其小數位之半與單精度之誤差
let checkTicks = (p, a, b, dig, label) => {
    let [sa, sb] = [a, b].map((q) => placeOf(p, `point ${q}`))
    ks.forEach((k, i) => {
        for (let [s, text] of readTicks(p, k)) {
            let want = a[i] + (s - sa[i]) / (sb[i] - sa[i]) * (b[i] - a[i])
            let tol = 0.5 * 10 ** -dig + Math.abs(b[i] - a[i]) * 1e-5
            assert.ok(Math.abs(Number(text) - want) <= tol, `${label} ${k} at ${s}: got ${text} want ${want} tol ${tol}`)
            assert.equal((text.split('.')[1] || '').length, dig)
        }
    })
}


//genText, 以有理數求第i個刻度(共n個)之座標, 取dig位小數之文字; 中心c與半徑r須為1/1024之整數倍; 恰在兩值正中者往大者進位; 回傳[文字, 是否恰在正中]
let genText = (c, r, i, n, dig) => {
    let q = 1024
    assert.ok(Number.isSafeInteger(c * q) && Number.isSafeInteger(r * q))
    let den = BigInt(q) * BigInt(Math.max(n - 1, 1))
    let num = BigInt((c - r) * q) * BigInt(Math.max(n - 1, 1)) + BigInt(2 * r * q) * BigInt(i) //座標 = num / den
    let a = 2n * num * 10n ** BigInt(dig) + den //(座標 * 10^dig + 1/2) = a / (2 * den)
    let b = 2n * den
    let isTie = a % b === 0n
    let v = a / b - (a % b < 0n ? 1n : 0n) //BigInt之除法向0捨去, 改為向下取整
    let s = String(v < 0n ? -v : v).padStart(dig + 1, '0')
    return [(v < 0n ? '-' : '') + s.slice(0, s.length - dig) + (dig > 0 ? '.' + s.slice(-dig) : ''), isTie]
}


describe('座標軸刻度之標籤', function() {

    it('[R17] 已知位置之極小模型: 位於該位置之刻度, 標籤即為其座標', async function() {
        let [c, r] = [[40, -300, 7], 100]
        for (let num of [2, 3, 5, 11]) {
            let vs = Array.from({ length: num }, (v, i) => c.map((q) => q - r + i * 2 * r / (num - 1))) //刻度由最小至最大等分, 全在範圍盒內故不改變範圍
            let p = await createPlot(optAxis(num, 2), { items: [octa('m', c, r), ...vs.map((v) => point(v))] })
            let ticks = ks.map((k) => readTicks(p, k))
            for (let v of vs) {
                let at = placeOf(p, `point ${v}`)
                ks.forEach((k, i) => {
                    let [s, text] = ticks[i].reduce((t, u) => Math.abs(u[0] - at[i]) < Math.abs(t[0] - at[i]) ? u : t)
                    assert.ok(Math.abs(s - at[i]) < 1e-6, `${num} ${k} ${v}`)
                    assert.equal(text, v[i].toFixed(2), `${num} ${k} ${v}`)
                })
            }
            assert.deepEqual(ticks.map((t) => t.length), [num, num, num])
            p.ev.dispose()
        }
    })

    it('[R17] 首尾刻度之標籤為外框兩端之座標, 只有1個刻度者為最小端', async function() {
        for (let [num, want] of [[1, ['-90']], [2, ['-90', '110']], [3, ['-90', '10', '110']], [5, ['-90', '-40', '10', '60', '110']]]) {
            let p = await createPlot(optAxis(num, 0), { items: [octa('m', [10, 10, 10], 100)] })
            assert.deepEqual(readTexts(p), [want, want, want])
            p.ev.dispose()
        }
    })

    it('[R17] 三軸範圍不同時外框為正立方體: 各軸之標籤為自己方向之座標, 不超出或不足外框', async function() {
        let p = await createPlot(optAxis(11, 0), { items: [octa('a', [0, 0, 1000], 100), octa('b', [800, 0, 1000], 100)] })
        let row = (v) => Array.from({ length: 11 }, (q, i) => String(v + i * 100))
        assert.deepEqual(readTexts(p), [row(-100), row(-500), row(500)])
        p.ev.dispose()
    })

    it('[R17] 各種範圍與刻度數: 每個刻度之標籤皆等於由已知座標之模型推得者', async function() {
        let cases = [
            ['一般', [octa('m', [50, 60, 70], 80)], [20, 30, 40], [90, 95, 100]],
            ['負座標', [octa('m', [-5000, -600, -70], 50)], [-5030, -630, -100], [-4970, -570, -40]],
            ['極大之偏移', [octa('m', [1e6, 2.5e6, -1e6], 512)], [1e6 - 256, 2.5e6 - 256, -1e6 - 256], [1e6 + 256, 2.5e6 + 256, -1e6 + 256]],
            ['極小之尺寸', [octa('m', [0.5, -0.25, 0], 0.125)], [0.4375, -0.3125, -0.0625], [0.5625, -0.1875, 0.0625]],
            ['三軸長短不同', [slab('m', [0, 100, -20], [800, 100, 20])], [100, 110, -15], [700, 190, -5]],
            ['多個模型', [slab('m', [0, 0, 0], [30, 500, 4]), octa('n', [2000, 10, 0], 5)], [10, 100, 1], [1900, 400, 3]],
        ]
        for (let [name, items, a, b] of cases) {
            for (let num of [2, 3, 5, 11]) {
                for (let dig of [0, 3]) {
                    let p = await createPlot(optAxis(num, dig), { items: [...items, point(a), point(b)] })
                    checkTicks(p, a, b, dig, `${name} ${num}`)
                    p.ev.dispose()
                }
            }
        }
    })

    it('[R17] 只有一個點之模型(範圍為0): 中央刻度為該點之座標, 其餘依相同之尺度', async function() {
        let p = await createPlot(optAxis(11, 1), { items: [point([12.5, -3, 7])] })
        let row = (v) => Array.from({ length: 11 }, (q, i) => ((v * 10 - 5 + i) / 10).toFixed(1))
        assert.deepEqual(readTexts(p), [row(12.5), row(-3), row(7)])
        p.ev.dispose()
    })

    it('[R17] 隱藏部分模型並重設視角後範圍改變, 標籤隨新範圍; 只隱藏而未重設者範圍與標籤皆不變', async function() {
        let [a, b] = [[-20, 10, 30], [40, 60, 70]]
        let p = await createPlot(optAxis(5, 1), { items: [octa('m', [10, 20, 50], 60), octa('far', [5000, -900, 0], 300), point(a), point(b)] })
        checkTicks(p, a, b, 1, '全部顯示')
        let before = readTexts(p)
        p.ev.setMeshVisible(1, false)
        assert.deepEqual(readTexts(p), before)
        p.ev.resetView()
        checkTicks(p, a, b, 1, '隱藏遠處者')
        assert.deepEqual(readTexts(p), [['-50.0', '-20.0', '10.0', '40.0', '70.0'], ['-40.0', '-10.0', '20.0', '50.0', '80.0'], ['-10.0', '20.0', '50.0', '80.0', '110.0']])
        p.ev.resetView({ onlyVisible: false })
        assert.deepEqual(readTexts(p), before)
        p.ev.dispose()
    })

    it('[R17] 加入模型、改變刻度數或小數位、批次更新後, 標籤仍為各刻度之座標', async function() {
        let [a, b] = [[-20, 10, 30], [40, 60, 70]]
        let p = await createPlot(optAxis(5, 0), { items: [octa('m', [10, 20, 50], 60), point(a), point(b)] })
        await p.ev.addMesh(octa('n', [400, 0, 0], 30))
        checkTicks(p, a, b, 0, '加入模型')
        ks.forEach((k) => {
            let pre = `setAxis${k.toUpperCase()}Tick`
            p.ev[`${pre}Num`](7)
            p.ev[`${pre}LabelDig`](2)
        })
        checkTicks(p, a, b, 2, '改變刻度數與小數位')
        p.ev.beginBatchUpdate()
        ks.forEach((k) => p.ev[`setAxis${k.toUpperCase()}TickNum`](4))
        p.ev.endBatchUpdate()
        checkTicks(p, a, b, 2, '批次更新')
        assert.deepEqual(ks.map((k) => readTicks(p, k).length), [4, 4, 4])
        p.ev.dispose()
    })

    it('[R17] 刻度數2～200: 各刻度之位置由序號直接算出而首尾恰為外框兩端; 標籤與以有理數求得者逐一相同', async function() {
        let [c, r, digs] = [[2.5, -0.75, 1234.5], 4.5, [0, 1, 2]]
        let p = await createPlot(optAxis(2, 0), { items: [octa('m', c, r)] })
        let nTie = 0
        ks.forEach((k, j) => p.ev[`setAxis${k.toUpperCase()}TickLabelDig`](digs[j]))
        for (let num = 2; num <= 200; num++) {
            p.ev.beginBatchUpdate()
            ks.forEach((k) => p.ev[`setAxis${k.toUpperCase()}TickNum`](num))
            p.ev.endBatchUpdate()
            let gets = { x: [], y: [], z: [] }
            p.renderer.scene.traverse((o) => {
                let k = o.isCSS2DObject && ks.find((q) => o.element.style.color === colors[q])
                if (k) {
                    gets[k].push([o.position[k], o.element.textContent])
                }
            })
            ks.forEach((k, j) => {
                let wants = Array.from({ length: num }, (v, i) => {
                    let [text, isTie] = genText(c[j], r, i, num, digs[j])
                    nTie += isTie ? 1 : 0
                    return [i === num - 1 ? 0.5 : -0.5 + i / (num - 1), text]
                })
                assert.deepEqual(gets[k], [wants, wants, wants, wants].flat(), `${k} ${num}`) //四側相同
            })
        }
        assert.ok(nTie > 500, `恰在進位界線上者 ${nTie}`)
        p.ev.dispose()
    })

    it('[R17] 外框六個面之格線逐條位於刻度處而貫穿該面; 刻度線起於外框之稜而向外, 標籤位於其延長線上, 三軸刻度數不同時亦同', async function() {
        let nums = { x: 3, y: 4, z: 5 }
        let tickColors = { x: '200000', y: '002000', z: '000020' }
        let opt = optAxis(2, 1)
        ks.forEach((k) => {
            let pre = `axis${k.toUpperCase()}`
            Object.assign(opt, { [`${pre}TickNum`]: nums[k], [`${pre}GridLineColor`]: '#102030', [`${pre}TickLineColor`]: `#${tickColors[k]}`, [`${pre}TickLineLength`]: 0.04, [`${pre}TickLabelDistance`]: 0.1 })
        })
        let p = await createPlot(opt, { items: [octa('m', [1, 2, 3], 4)] })
        let readLines = (color) => {
            let r = []
            p.renderer.scene.traverse((o) => {
                if (o.isLine && o.material.color.getHexString() === color) {
                    r.push([...o.geometry.attributes.position.array])
                }
            })
            return r
        }
        let place = (k) => Array.from({ length: nums[k] }, (v, i) => Math.fround(-0.5 + i / (nums[k] - 1)))
        let sort = (vs) => vs.map((v) => JSON.stringify(v)).sort()

        //格線: 與面之法向na垂直之兩軸, 各於一軸u之每個刻度處, 沿另一軸v由-0.5至0.5
        let wants = ks.flatMap((na) => [-0.5, 0.5].flatMap((side) => ks.filter((k) => k !== na).flatMap((u, i, uv) => place(u).map((at) => {
            let end = (v) => ks.map((k) => k === na ? side : k === u ? at : v)
            assert.equal(uv.length, 2)
            return [...end(-0.5), ...end(0.5)]
        }))))
        assert.equal(wants.length, 4 * (3 + 4 + 5))
        assert.deepEqual(sort(readLines('102030')), sort(wants))

        ks.forEach((k, ik) => {
            let round = (vs) => vs.map((v) => Math.round(v * 1e5) / 1e5 + 0)
            let lines = readLines(tickColors[k]).map((vs) => [vs.slice(0, 3), vs.slice(3)])
            let sides = new Map()
            for (let [a, b] of lines) {
                let d = b.map((v, i) => v - a[i])
                assert.ok(Math.abs(Math.hypot(...d) - 0.04) < 1e-4, `${k} 長度 ${d}`)
                assert.ok(a.every((v, i) => i === ik ? d[i] === 0 : Math.abs(v) === 0.5 && d[i] * v >= 0), `${k} 起於稜而向外 ${a} ${b}`)
                let key = JSON.stringify([a, d].map((vs) => round(vs.filter((v, i) => i !== ik))))
                sides.set(key, [...sides.get(key) || [], a[ik]])
            }
            assert.deepEqual([...sides.values()], [place(k), place(k), place(k), place(k)], `${k} 四側`)

            let labels = []
            p.renderer.scene.traverse((o) => {
                if (o.isCSS2DObject && o.element.style.color === colors[k]) {
                    labels.push(o.position.toArray())
                }
            })
            assert.deepEqual(sort(labels.map(round)), sort(lines.map(([a, b]) => round(a.map((v, i) => v + (b[i] - v) * 2.5)))), `${k} 標籤`)
        })
        p.ev.dispose()
    })

    it('[R17] 各種中心、範圍與小數位 × 刻度數2～200: 標籤與以有理數求得者逐一相同', function() {
        let nTie = 0
        for (let [c, r] of [[0, 0.5], [0, 512], [50, 50], [-2.5, 1.5], [0.125, 0.375], [-1000.25, 0.75], [250000.5, 4.5], [2650000, 1234.5], [1e6, 3e6]]) {
            for (let dig of [0, 1, 2, 4]) {
                for (let num = 2; num <= 200; num++) {
                    for (let i = 0; i < num; i++) {
                        let [text, isTie] = genText(c, r, i, num, dig)
                        nTie += isTie ? 1 : 0
                        let get = toOriginalText({ xc: c, rx: 1 / (2 * r) }, 'x', -0.5 + i / (num - 1), dig)
                        if (get !== text) { //逐一斷言耗時, 不同者才組訊息
                            assert.equal(get, text, `${[c, r, dig, num, i]}`)
                        }
                    }
                }
            }
        }
        assert.ok(nTie > 1000, `恰在進位界線上者 ${nTie}`)
    })

    it('[R17] 不在進位界線上者不因接近界線而多進一位: 與界線只差1e-12者依實際大小', function() {
        for (let [c, dig, want] of [[2.5, 0, '3'], [2.5 - 1e-12, 0, '2'], [2.5 + 1e-12, 0, '3'], [-2.5, 0, '-2'], [-2.5 - 1e-12, 0, '-3'], [0.125, 2, '0.13'], [0.125 - 1e-12, 2, '0.12'], [1 / 3, 12, '0.333333333333']]) {
            assert.equal(toOriginalText({ yc: c, ry: 1 }, 'y', 0, dig), want, String(c))
        }
    })

    it('[R17] 模型之中心恰在進位界線上而範圍為無理數者, 中央刻度依該中心之座標進位', async function() {
        for (let [size, wants] of [[5, ['3', '3', '3']], [45, ['23', '23', '23']], [-7, ['-3', '-3', '-3']], [1001, ['501', '501', '501']]]) {
            let p = await createPlot(optAxis(11, 0), { items: [slab('m', [0, 0, 0], [size, size, size])] })
            assert.deepEqual(readTexts(p).map((texts) => texts[5]), wants, String(size))
            p.ev.dispose()
        }
    })

    it('[R17] 為0之座標不出現負號', async function() {
        for (let num of [3, 5, 7, 11, 21]) {
            let p = await createPlot(optAxis(num, 2), { items: [octa('m', [0, 0, 0], 0.7)] })
            for (let texts of readTexts(p)) {
                assert.equal(texts[(num - 1) / 2], '0.00')
                assert.ok(!texts.includes('-0.00'))
            }
            p.ev.dispose()
        }
    })

})
