import assert from 'assert/strict'
import { createPlot, until, urlPlot3dHarness } from './tools/plot3dHarness.mjs'
import { createComp } from './tools/compHarness.mjs'
import createFileServer from './tools/fileServer.mjs'
import { box } from './tools/sliceCases.mjs'
import { genConv, genStlUrl, getBox, readSlices } from './tools/sliceScene.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R19(剖面面板)、R13(opt之更新)
//規格: 面板與剖面清單間之通道(態-2、畫-12、畫-13、畫-16～畫-18、畫-20)、文字表與名稱(態-4、態-10)、元件層之面板現況(態-1、介-10)、下載期間之設定(TH20). 於Node內執行真plot3d與真元件


let cube = (x0 = 0, x1 = 100) => box(x0, x1, 0, 40, 0, 20)
let open6 = cube().slice(9) //缺一個三角形, 不封閉
let item = (soup, name = 'm') => ({ type: 'stl', url: genStlUrl(soup), name, color: '#f00' })
let tick = () => new Promise((resolve) => setTimeout(resolve, 0)) //越過全部微任務


//open, 建立plot3d並取得面板所用之通道; evs記錄各次change-slices之[清單, done]
let open = async(slices = [], opt = {}, soups = [cube()]) => {
    let evs = []
    let p = await createPlot({ ...opt, slices }, {
        items: soups.map((s, i) => item(s, `m${i}`)),
        on: { 'change-slices': (vs, { done }) => evs.push([vs, done]) },
    })
    let { getSlicePanel } = await import(urlPlot3dHarness)
    let ctl = getSlicePanel(p.ev)
    let ids = () => p.ev.getSlices().map((s) => s.id)
    let dones = () => evs.map((e) => e[1])
    return { ...p, evs, ctl, ids, dones }
}


describe('unit-slice-panel', function() {

    describe('面板與剖面清單之通道(態-2)', function() {

        it('每個圖台各有其通道, 不出現在getInst()回傳之物件上; 不為圖台者為null', async function() {
            let [p, q] = [await open([{ type: 'x' }]), await open([])]
            let { getSlicePanel } = await import(urlPlot3dHarness)
            assert.notEqual(p.ctl, q.ctl)
            assert.deepStrictEqual([p, q].map((v) => v.ctl.getState().slices.length), [1, 0])
            assert.ok(Object.values(p.ev).every((v) => v !== p.ctl))
            for (let v of [{}, null, undefined, 5]) {
                assert.equal(getSlicePanel(v), null)
            }
            p.ev.dispose()
            q.ev.dispose()
        })

        it('[態-2] 經公開方法、opt.slices、樣式與模型之變更皆告知監看者, 取回者與getSlices()、getSliceBounds()相同; 取消監看後不再告知', async function() {
            let p = await open([{ id: 'a', type: 'x' }])
            let n = 0
            let unwatch = p.ctl.watch(() => {
                n++
            })
            let check = async(msg, fun) => {
                n = 0
                await fun()
                await tick()
                assert.ok(n > 0, msg)
                let { slices, bounds } = p.ctl.getState()
                assert.deepStrictEqual([slices, bounds], [p.ev.getSlices(), p.ev.getSliceBounds()], msg)
            }
            await check('updateSlice', () => p.ev.updateSlice('a', { pos: 7 }))
            await check('addSlice', () => p.ev.addSlice({ type: 'y' }))
            await check('setOptSlices', () => p.ev.setOptSlices([{ id: 'b', type: 'line' }]))
            await check('setSliceStyle', () => p.ev.setSliceStyle({ lineWidth: 5 }))
            await check('setSliceTexts', () => p.ev.setSliceTexts({ nameLine: '斜{n}' }))
            await check('addMesh', () => p.ev.addMesh(item(cube(100, 300))))
            assert.deepStrictEqual(p.ctl.getState().bounds.x, [0, 300])
            n = 0
            unwatch()
            p.ev.addSlice({ type: 'x' })
            await tick()
            assert.equal(n, 0)
            p.ev.dispose()
        })

        it('[態-2] 清單改變者於方法返回前即告知; 警告於繪製後才得知者另行告知', async function() {
            let p = await open([{ id: 'a', type: 'y' }])
            p.ev.render()
            let got = []
            p.ctl.watch(() => {
                let { slices, codes } = p.ctl.getState()
                got.push([slices.map((s) => s.pos), codes])
            })
            p.ev.updateSlice('a', { pos: 7 })
            assert.deepStrictEqual(got.at(-1)?.[0], [7])
            assert.deepStrictEqual(got.at(-1)[1], { 's:a': [] })
            await p.ev.setMeshs([item(open6)])
            p.ev.render()
            assert.deepStrictEqual(got.at(-1)[1]['s:a'], ['slice-open-mesh'])
            p.ev.dispose()
        })

        it('[介-13] debug為true時, updateSlice與setSliceTexts之無效值皆提示鍵名而不含輸入值', async function() {
            let msgs = []
            let warnOld = console.warn
            console.warn = (...a) => msgs.push(a.join(' '))
            try {
                let p = await open([{ id: 'a', type: 'x' }], { debug: true })
                p.ev.updateSlice('a', { opacity: 'secret-1' })
                p.ev.setSliceTexts({ nameX: 5678 })
                p.ev.dispose()
            }
            finally {
                console.warn = warnOld
            }
            assert.deepStrictEqual(['opacity', 'sliceTexts.nameX'].map((k) => msgs.filter((m) => m.includes(k)).length), [1, 1], msgs.join('\n'))
            assert.ok(!/secret|5678/.test(msgs.join()))
        })

        it('清單之版本: 只於內容有變時改變, 顯示中之樣式改變不算', async function() {
            let p = await open([{ id: 'a', type: 'x' }])
            let rev = () => p.ctl.getState().rev
            let r = rev()
            p.ev.updateSlice('a', { visible: true })
            p.ev.setSliceStyle({ lineWidth: 5 })
            assert.equal(rev(), r)
            for (let fun of [() => p.ev.updateSlice('a', { visible: false }), () => p.ev.setOptSlices([{ id: 'a', type: 'x' }]), () => p.ev.setSliceTexts({ nameX: 'V{n}' })]) {
                fun()
                assert.notEqual(rev(), r)
                r = rev()
            }
            p.ev.dispose()
        })

        it('[畫-17][態-10] 更換文字表而各剖面之名稱皆不變者, 清單之版本不變(仍可復原); 名稱有變者才改變', async function() {
            let p = await open([{ id: 'a', type: 'x' }, { id: 'b', type: 'y', name: 'mine' }])
            let rev = () => p.ctl.getState().rev
            let r = rev()
            p.ev.setSliceTexts({ head: '剖面', nameLine: '斜{n}', nameXSplit: 'S{n}' })
            assert.equal(rev(), r)
            p.ev.setSliceTexts({ head: '剖面', nameY: '南北{n}' }) //b為明確給過之名稱
            assert.equal(rev(), r)
            p.ev.setSliceTexts({ nameX: '東西{n}' })
            assert.notEqual(rev(), r)
            assert.deepStrictEqual(p.ev.getSlices().map((s) => s.name), ['東西1', 'mine'])
            p.ev.dispose()
        })

        it('[畫-20] 隱藏之剖面於更換、增加或清空模型後不留舊模型之警告; 重新顯示時依現有模型再判', async function() {
            let changes = {
                setMeshs: (p) => p.ev.setMeshs([item(cube())]),
                addMesh: (p) => p.ev.addMesh(item(cube(100, 300))),
                cleanMeshs: (p) => p.ev.cleanMeshs(),
            }
            for (let [name, fun] of Object.entries(changes)) {
                let p = await open([{ id: 'a', type: 'y' }], {}, [open6])
                p.ev.render()
                assert.deepStrictEqual(p.ctl.getState().codes['s:a'], ['slice-open-mesh'], name)
                p.ev.updateSlice('a', { visible: false })
                p.ev.render()
                assert.deepStrictEqual(p.ctl.getState().codes['s:a'], ['slice-open-mesh'], name) //只隱藏者不變
                await fun(p)
                p.ev.render()
                assert.deepStrictEqual(p.ctl.getState().codes['s:a'], [], name)
                p.ev.updateSlice('a', { visible: true })
                p.ev.render()
                assert.deepStrictEqual(p.ctl.getState().codes['s:a'], name === 'addMesh' ? ['slice-open-mesh'] : [], name)
                p.ev.dispose()
            }
        })

        it('[畫-20] 隱藏之剖面由程式改變位置者, 不留原位置之警告; 只改外觀或名稱者不變; 重新顯示時依新位置再判', async function() {
            let moves = {
                pos: [{ id: 'a', type: 'y' }, { pos: 10 }],
                num: [{ id: 'a', type: 'y', num: 3 }, { num: 2 }],
                numSamePlace: [{ id: 'a', type: 'y', num: 3, from: 20, to: 20 }, { num: 2 }],
                type: [{ id: 'a', type: 'y' }, { num: 3 }],
            }
            for (let [name, [slice, patch]] of Object.entries(moves)) {
                let p = await open([slice], {}, [open6])
                let codes = () => p.ctl.getState().codes['s:a']
                p.ev.render()
                assert.deepStrictEqual(codes(), ['slice-open-mesh'], name)
                p.ev.updateSlice('a', { visible: false })
                p.ev.updateSlice('a', { name: 'n1', style: { opacity: 0.5 } })
                p.ev.render()
                assert.deepStrictEqual(codes(), ['slice-open-mesh'], name)
                p.ev.updateSlice('a', patch)
                p.ev.render()
                assert.deepStrictEqual(codes(), [], name)
                p.ev.updateSlice('a', { visible: true })
                p.ev.render()
                assert.deepStrictEqual(codes(), ['slice-open-mesh'], name)
                p.ev.updateSlice('a', patch.pos ? { pos: 20 } : { num: 5 }) //改變位置後未繪製即隱藏者亦同
                p.ev.updateSlice('a', { visible: false })
                p.ev.render()
                assert.deepStrictEqual(codes(), [], name)
                p.ev.dispose()
            }
        })

        it('[畫-20] 各剖面現有之警告以加前綴之id查得, id為__proto__者亦同; 消失後為空', async function() {
            let p = await open([{ id: '__proto__', type: 'y' }, { id: 'b', type: 'y', visible: false }], {}, [open6]) //缺口於x方向之端面, 垂直y軸者才經過
            p.ev.render()
            assert.deepStrictEqual(p.ctl.getState().codes, { 's:__proto__': ['slice-open-mesh'] })
            await p.ev.setMeshs([item(cube())])
            p.ev.render()
            assert.deepStrictEqual(p.ctl.getState().codes, { 's:__proto__': [] })
            p.ev.dispose()
        })

        it('[畫-13] 一次改多個只告知一次, 只動所列者; 無變更者不告知', async function() {
            let p = await open([{ id: 'a', type: 'x' }, { id: 'b', type: 'y' }, { id: 'c', type: 'x' }])
            p.ctl.updateSlices(['a', 'c'], { visible: false })
            assert.deepStrictEqual(p.ev.getSlices().map((s) => s.visible), [false, true, false])
            p.ctl.updateSlices(['a', 'c'], { visible: false })
            p.ctl.updateSlices([], { visible: false })
            assert.deepStrictEqual(p.dones(), [true])
            assert.deepStrictEqual(p.evs[0][0], p.ev.getSlices())
            p.ev.dispose()
        })

        it('[畫-18] 改變順序: 只於同種類內移動, 其他種類之位置不變, 各剖面內容不變; 位置未變者不告知, 查無者不動作', async function() {
            let p = await open([{ id: 'x1', type: 'x' }, { id: 'y1', type: 'y' }, { id: 'x2', type: 'x', pos: 5 }, { id: 'l1', type: 'line' }, { id: 'x3', type: 'x' }])
            let old = new Map(p.ev.getSlices().map((s) => [s.id, s]))
            p.ctl.moveSlice('x1', 2)
            assert.deepStrictEqual(p.ids(), ['x2', 'y1', 'x3', 'l1', 'x1'])
            p.ctl.moveSlice('x3', 0)
            assert.deepStrictEqual(p.ids(), ['x3', 'y1', 'x2', 'l1', 'x1'])
            p.ev.getSlices().forEach((s) => assert.deepStrictEqual(s, old.get(s.id)))
            p.ctl.moveSlice('x3', 0)
            p.ctl.moveSlice('zzz', 0)
            assert.deepStrictEqual(p.dones(), [true, true])
            p.ev.dispose()
        })

        it('[畫-16][畫-17] 拆開與還原: 拆出者接在原處; 還原者之id、順序、未定之位置與未明確給過之樣式皆同操作前', async function() {
            let p = await open([{ id: 'a', type: 'x' }, { id: 'b', type: 'x', num: 3 }, { id: 'c', type: 'x', pos: 5, lineWidth: 2 }])
            let before = p.ev.getSlices()
            let snap = p.ctl.snapshot()
            assert.equal(p.ctl.explode('b'), true)
            let after = p.ev.getSlices()
            assert.deepStrictEqual(after.map((s) => s.pos), [50, 25, 50, 75, 5])
            assert.deepStrictEqual([after[0].id, after[4].id], ['a', 'c'])
            p.ctl.restore(snap)
            assert.deepStrictEqual(p.ev.getSlices(), before)
            assert.deepStrictEqual(p.dones(), [true, true])
            p.ctl.restore(snap) //內容相同, 不告知
            assert.equal(p.evs.length, 2)

            //快照不隨其後之修改改變, 可再次還原
            p.ev.updateSlice('c', { pos: 9 })
            p.ctl.restore(snap)
            assert.deepStrictEqual(p.ev.getSlices(), before)

            await p.ev.addMesh(item(cube(100, 300)))
            p.ev.setSliceStyle({ lineWidth: 7 })
            assert.deepStrictEqual(p.ev.getSlices().map((s) => [s.pos, s.from, s.to, s.lineWidth]), [[150, undefined, undefined, 7], [undefined, 0, 300, 7], [5, undefined, undefined, 2]])
            p.ev.dispose()
        })

        it('[畫-12] 拖曳: 過程每次變更告知done為false, 結束告知一次done為true, 內容為結束時之清單', async function() {
            let p = await open([{ id: 'a', type: 'x' }, { id: 'b', type: 'x', num: 2 }])
            let op = p.ctl.drag('a')
            op.update({ pos: 10 })
            op.update({ pos: 10 }) //未變, 不告知
            op.update({ pos: 20 })
            op.end()
            assert.deepStrictEqual(p.evs.map(([vs, done]) => [vs[0].pos, done]), [[10, false], [20, false], [20, true]])
            op.end() //已結束者不再告知
            assert.equal(p.evs.length, 3)

            //未曾變更者不告知
            p.evs.length = 0
            p.ctl.drag('a').end()
            p.ctl.drag('a').cancel()
            let same = p.ctl.drag('a')
            same.update({ pos: 20 })
            same.end()
            assert.deepStrictEqual(p.evs, [])
            p.ev.dispose()
        })

        it('[畫-12] 取消拖曳: 還原為開始時之內容並告知一次done為true; 原未定之位置與未明確給過之樣式恢復為未定', async function() {
            let p = await open([{ id: 'a', type: 'x' }])
            let before = p.ev.getSlices()
            for (let patch of [{ pos: 10 }, { lineWidth: 9 }, { opacity: 0.5 }]) {
                p.evs.length = 0
                let op = p.ctl.drag('a')
                op.update(patch)
                let { rev } = p.ctl.getState()
                op.cancel()
                assert.notEqual(p.ctl.getState().rev, rev) //還原亦為內容之改變
                assert.deepStrictEqual(p.ev.getSlices(), before)
                assert.deepStrictEqual(p.evs.at(-1), [before, true])
                assert.equal(p.dones().filter((v) => v).length, 1)
            }
            await p.ev.addMesh(item(cube(100, 300)))
            p.ev.setSliceStyle({ lineWidth: 7, opacity: 0.2 })
            let [a] = p.ev.getSlices()
            assert.deepStrictEqual([a.pos, a.lineWidth, a.opacity], [150, 7, 0.2])
            p.ev.dispose()
        })

        it('[畫-12] 取消拖曳只告知一次, 不另送一次done為false; 放開時以拖曳所得取代程式所改者亦同', async function() {
            let p = await open([{ id: 'a', type: 'x' }])
            let op = p.ctl.drag('a')
            op.update({ pos: 10 })
            op.cancel()
            assert.deepStrictEqual(p.evs.map(([vs, done]) => [vs[0].pos, done]), [[10, false], [50, true]])

            op = p.ctl.drag('a')
            op.update({ pos: 10 })
            p.ev.updateSlice('a', { pos: 77 })
            p.evs.length = 0
            op.end()
            assert.deepStrictEqual(p.evs.map(([vs, done]) => [vs[0].pos, done]), [[10, true]])

            //拖曳本身未曾改變內容, 而取消時還原了程式於期間所改者, 亦告知一次
            op = p.ctl.drag('a')
            op.update({ pos: 10 })
            p.ev.updateSlice('a', { pos: 77 })
            p.evs.length = 0
            op.cancel()
            assert.deepStrictEqual(p.evs.map(([vs, done]) => [vs[0].pos, done]), [[10, true]])
            p.ev.dispose()
        })

        it('[態-2] 拖曳期間程式改動清單: 其他剖面之改動保留, 被拖曳者放開後以拖曳所得為準, 取消者只還原所拖曳之鍵; 被移除者仍告知結束', async function() {
            let p = await open([{ id: 'a', type: 'x', pos: 1 }, { id: 'b', type: 'y', pos: 1 }])
            let op = p.ctl.drag('a')
            op.update({ pos: 10 })
            p.ev.setSlices([{ id: 'a', type: 'x', pos: 99, name: 'new' }, { id: 'b', type: 'y', pos: 2 }])
            op.end()
            assert.deepStrictEqual(p.ev.getSlices().map((s) => [s.name, s.pos]), [['new', 10], ['Y1', 2]])
            assert.equal(p.dones().at(-1), true)

            op = p.ctl.drag('a')
            op.update({ pos: 20 })
            p.ev.updateSlice('a', { name: 'n2' })
            op.cancel()
            assert.deepStrictEqual([p.ev.getSlices()[0].name, p.ev.getSlices()[0].pos], ['n2', 10])

            for (let way of ['end', 'cancel']) {
                p.ev.setSlices([{ id: 'a', type: 'x', pos: 1 }])
                op = p.ctl.drag('a')
                op.update({ pos: 30 })
                p.ev.removeSlice('a')
                p.evs.length = 0
                op.update({ pos: 40 })
                op[way]()
                assert.deepStrictEqual(p.evs, [[[], true]], way)
            }

            //所拖曳之各鍵皆以最後所得者為準; 被移除期間之移動不採計
            p.ev.setSlices([{ id: 'a', type: 'x', pos: 1 }])
            op = p.ctl.drag('a')
            op.update({ pos: 10 })
            op.update({ lineWidth: 3 })
            p.ev.removeSlice('a')
            op.update({ pos: 40 })
            p.ev.setSlices([{ id: 'a', type: 'x', pos: 99, lineWidth: 8 }])
            op.end()
            assert.deepStrictEqual(p.ev.getSlices().map((s) => [s.pos, s.lineWidth]), [[10, 3]])

            //程式已改回開始時之內容者, 取消時清單不變, 仍告知結束
            p.ev.setSlices([{ id: 'a', type: 'x', pos: 1 }])
            op = p.ctl.drag('a')
            op.update({ pos: 30 })
            p.ev.updateSlice('a', { pos: 1 })
            p.evs.length = 0
            op.cancel()
            assert.deepStrictEqual(p.dones(), [true])

            //期間改為等分者, 單一之位置不再適用, 取消時不還原
            p.ev.setSlices([{ id: 'a', type: 'x', pos: 1 }])
            op = p.ctl.drag('a')
            op.update({ pos: 30 })
            p.ev.updateSlice('a', { num: 3 })
            op.cancel()
            assert.equal(p.ev.getSlices()[0].num, 3)
            p.ev.dispose()
        })

        it('[態-8] 圖台釋放後呼叫任一操作不拋錯、不動作、不告知', async function() {
            let p = await open([{ id: 'a', type: 'x' }, { id: 'b', type: 'x', num: 2 }])
            let snap = p.ctl.snapshot()
            let ops = [p.ctl.drag('a'), p.ctl.drag('a')]
            ops.forEach((op) => op.update({ pos: 3 }))
            let n = 0
            p.ctl.watch(() => {
                n++
            })
            p.ev.dispose()
            p.evs.length = 0
            n = 0
            ops[0].end()
            ops[1].update({ pos: 5 })
            ops[1].cancel()
            p.ctl.updateSlices(['a'], { visible: false })
            p.ctl.moveSlice('a', 0)
            p.ctl.restore(snap)
            assert.deepStrictEqual([p.ctl.explode('b'), p.ctl.addSlice({ type: 'x' }), p.ctl.updateSlice('a', { pos: 1 }), p.ctl.removeSlice('a')], [false, null, false, false])
            p.ev.setSliceTexts({ nameX: 'Q{n}' })
            p.ev.setSliceStyle({ lineWidth: 3 })
            await tick()
            assert.deepStrictEqual([p.evs, n], [[], 0])
            assert.deepStrictEqual([p.ctl.getState().slices, p.ctl.getState().bounds], [[], null])
        })

    })

    describe('告知之次序: 監聽者內再改動清單(4.5、態-2)', function() {

        //ways, 會告知之各途徑: 每列為[名稱, 該途徑自身之各次done, 執行], 執行前之清單為a(x)、m(x等分)、z(y)
        let ways = [
            ['setSlices', [true], (p) => p.ev.setSlices([{ id: 'z', type: 'y', pos: 1 }])],
            ['addSlice', [true], (p) => p.ev.addSlice({ id: 'n', type: 'x', pos: 3 })],
            ['updateSlice', [true], (p) => p.ev.updateSlice('a', { pos: 3 })],
            ['removeSlice', [true], (p) => p.ev.removeSlice('a')],
            ['面板之一次改多個', [true], (p) => p.ctl.updateSlices(['a', 'm'], { visible: false })],
            ['面板之改變順序', [true], (p) => p.ctl.moveSlice('a', 1)],
            ['面板之拆開', [true], (p) => p.ctl.explode('m')],
            ['面板之復原', [true], (p) => p.ctl.restore(p.snap)],
            ['面板之拖曳與放開', [false, true], (p) => {
                let op = p.ctl.drag('a')
                op.update({ pos: 3 })
                op.end()
            }],
            ['面板之拖曳與取消', [false, true], (p) => {
                let op = p.ctl.drag('a')
                op.update({ pos: 3 })
                op.cancel()
            }],
        ]
        let base = () => [{ id: 'a', type: 'x', pos: 1 }, { id: 'm', type: 'x', num: 2 }, { id: 'z', type: 'y', pos: 1 }]
        let toKey = ([vs, done]) => JSON.stringify([vs, done])
        let dedup = (vs) => vs.filter((v, i) => v !== vs[i - 1])

        for (let [name, dones, run] of ways) {
            it(`${name}: 每個監聽者依清單改變之次序各收到一次, 最後一次即現況; 方法返回前全部送完`, async function() {
                let p = await open(base())
                p.snap = p.ctl.snapshot()
                if (name === '面板之復原') {
                    p.ev.updateSlice('a', { pos: 9 })
                }
                p.evs.length = 0 //第一個監聽者
                let got = [[], []]
                let truth = [] //每次改變當下之清單
                p.ctl.watch(() => {
                    let v = JSON.stringify(p.ev.getSlices())
                    if (v !== truth.at(-1)) {
                        truth.push(v)
                    }
                })
                let n = 0
                p.ev.on('change-slices', (vs, { done }) => {
                    got[0].push([vs, done])
                    n++
                    if (n === 1) { //於第一次告知內連改兩次, 其中一次於再下一次告知內又改
                        p.ev.updateSlice('z', { pos: 11 })
                        p.ev.updateSlice('z', { pos: 12 })
                    }
                    else if (n === 2) {
                        p.ev.updateSlice('z', { pos: 13 })
                    }
                })
                p.ev.on('change-slices', (vs, { done }) => got[1].push([vs, done]))
                run(p)
                let want = p.evs.map(toKey)
                assert.equal(want.length, dones.length + 3)
                assert.deepStrictEqual(got[0].map(toKey), want)
                assert.deepStrictEqual(got[1].map(toKey), want)
                assert.deepStrictEqual(p.evs.at(-1)[0], p.ev.getSlices())
                assert.deepStrictEqual(dedup(p.evs.map(([vs]) => vs.find((s) => s.id === 'z').pos)), [1, 11, 12, 13])
                assert.deepStrictEqual(dedup(p.evs.map(([vs]) => JSON.stringify(vs))), truth) //內容為該次改變當下者
                assert.deepStrictEqual(p.dones().filter((v) => !v), dones.filter((v) => !v))
                p.ev.dispose()
            })
        }

        it('監聽者拋錯: 其餘監聽者與其後之告知照送, 全部送完後由最外層之呼叫拋出第一個錯誤; 其後照常', async function() {
            let p = await open(base())
            let got = []
            let n = 0
            p.ev.on('change-slices', () => {
                n++
                if (n === 1) {
                    assert.equal(p.ev.updateSlice('z', { pos: 11 }), true) //其告知於本次之後才送, 錯誤亦不在此拋出
                }
                throw new Error(`listener ${n}`)
            })
            p.ev.on('change-slices', (vs) => got.push(vs.find((s) => s.id === 'z').pos))
            assert.throws(() => p.ev.updateSlice('z', { pos: 10 }), { message: 'listener 1' })
            assert.deepStrictEqual([got, n], [[10, 11], 2])
            assert.throws(() => p.ev.updateSlice('z', { pos: 20 }), { message: 'listener 3' })
            assert.deepStrictEqual(got, [10, 11, 20])
            p.ev.dispose()
        })

        it('監聽者彼此互改而不收斂: 至多告知100次即拋出說明原因之錯誤, 不成無窮迴圈亦不溢位; 100次以內者不受限; 其後照常', async function() {
            let p = await open(base())
            let n = 0
            let max = Infinity
            p.ev.on('change-slices', () => {
                n++
                if (n < max) {
                    p.ev.updateSlice('z', { pos: 1000 + n })
                }
            })
            let last = 0
            p.ev.on('change-slices', () => last++)
            assert.throws(() => p.ev.updateSlice('z', { pos: 10 }), /^Error: change-slices.*100/)
            assert.deepStrictEqual([n, last], [100, 100])

            n = 0
            last = 0
            max = 100
            p.ev.updateSlice('z', { pos: 10 })
            assert.deepStrictEqual([n, last, p.evs.at(-1)[0]], [100, 100, p.ev.getSlices()])

            //一次告知內即改逾100次者亦同, 捨棄者不於其後之呼叫補送
            n = 0
            last = 0
            max = 0
            let isMany = true
            p.ev.on('change-slices', () => {
                if (isMany) {
                    isMany = false
                    for (let i = 0; i < 300; i++) {
                        p.ev.updateSlice('z', { pos: 2000 + i })
                    }
                }
            })
            assert.throws(() => p.ev.updateSlice('z', { pos: 11 }), /^Error: change-slices.*100/)
            assert.deepStrictEqual([n, last, p.ev.getSlices()[2].pos], [1, 1, 2299])
            p.ev.updateSlice('z', { pos: 12 })
            assert.deepStrictEqual([n, last, p.evs.at(-1)[0][2].pos], [2, 2, 12])
            p.ev.dispose()
        })

        it('監聽者內銷毀圖台: 待送之告知不再送, 不拋錯', async function() {
            let p = await open(base())
            let got = []
            p.ev.on('change-slices', () => {
                p.ev.updateSlice('z', { pos: 11 })
                p.ev.dispose()
            })
            p.ev.on('change-slices', (vs) => got.push(vs.find((s) => s.id === 'z').pos))
            p.ev.updateSlice('z', { pos: 10 })
            assert.deepStrictEqual(got, [10])
        })

        it('once者只收到一次, 以指定之this登記者其this不變; 於監聽者內取消監聽者, 其後之告知不再收到', async function() {
            let p = await open(base())
            let got = []
            let self = { tag: 'self' }
            let off = () => got.push('off')
            p.ev.on('change-slices', () => {
                if (got.length === 0) {
                    p.ev.updateSlice('z', { pos: 11 })
                    p.ev.off('change-slices', off)
                }
            })
            p.ev.once('change-slices', () => got.push('once'))
            p.ev.on('change-slices', function() {
                got.push(this.tag)
            }, self)
            p.ev.on('change-slices', off)
            p.ev.updateSlice('z', { pos: 10 })
            assert.deepStrictEqual(got, ['once', 'self', 'off', 'self'])
            p.ev.dispose()
        })

        it('非同步之監聽者被拒絕者仍為未處理之拒絕, 不被吞掉, 不影響其他監聽者', async function() {
            let p = await open(base())
            let olds = process.listeners('unhandledRejection')
            process.removeAllListeners('unhandledRejection')
            let errs = []
            process.on('unhandledRejection', (err) => errs.push(err.message))
            try {
                p.ev.on('change-slices', async() => {
                    throw new Error('later')
                })
                p.ev.updateSlice('z', { pos: 10 })
                await until(() => errs.length > 0, 'unhandledRejection')
                await tick()
            }
            finally {
                process.removeAllListeners('unhandledRejection')
                olds.forEach((fun) => process.on('unhandledRejection', fun))
            }
            assert.deepStrictEqual([errs, p.evs.length], [['later'], 1])
            p.ev.dispose()
        })

        it('元件之@change-slices與getInst().on同一次序, 其處理函數內再改動者亦同', async function() {
            let k = await createComp({ items: [item(cube())], slices: base() })
            await until(() => k.count('init') === 1)
            await k.idle()
            let ev = k.vm.getInst()
            let got = { vue1: [], vue2: [], on: [] }
            let pos = (vs) => vs.find((s) => s.id === 'z').pos
            k.vm.$on('change-slices', (vs) => {
                got.vue1.push(pos(vs))
                if (pos(vs) === 10) {
                    ev.updateSlice('z', { pos: 11 })
                }
            })
            k.vm.$on('change-slices', (vs) => got.vue2.push(pos(vs)))
            ev.on('change-slices', (vs) => {
                got.on.push(pos(vs))
                if (pos(vs) === 11) {
                    ev.updateSlice('z', { pos: 12 })
                }
            })
            ev.updateSlice('z', { pos: 10 })
            assert.deepStrictEqual(got, { vue1: [10, 11, 12], vue2: [10, 11, 12], on: [10, 11, 12] })
            k.vm.$destroy()
        })

    })

    describe('文字表與名稱(態-10、附錄A)', function() {

        it('自動名稱依文字表組成, 更換文字表後隨之改變而流水號不變; 明確給過者不變', async function() {
            let p = await open([{ type: 'x' }, { type: 'x' }, { type: 'x', num: 2 }, { type: 'y' }, { type: 'y', num: 2 }, { type: 'line' }, { type: 'line', num: 2 }, { type: 'x', name: 'mine' }], { sliceTexts: { nameX: 'EW{n}' } })
            let names = () => p.ev.getSlices().map((s) => s.name)
            assert.deepStrictEqual(names(), ['EW1', 'EW2', 'X multi 1', 'Y1', 'Y multi 1', 'Oblique 1', 'Oblique multi 1', 'mine'])
            p.ev.removeSlice(p.ev.getSlices()[0].id)
            p.evs.length = 0
            p.ev.setSliceTexts({ nameX: '東西{n}', nameXSplit: '東西等分{n}', nameY: '南北{n}', nameYSplit: '南北等分{n}', nameLine: '斜{n}', nameLineSplit: '斜等分{n}' })
            assert.deepStrictEqual(names(), ['東西2', '東西等分1', '南北1', '南北等分1', '斜1', '斜等分1', 'mine'])
            p.ev.render()
            let labels = readSlices(p.renderer.scene, genConv(p.meshs()[0], getBox(cube()))).flat().map((s) => s.text)
            assert.deepStrictEqual([...new Set(labels)].sort(), [...names()].sort()) //場景內之標註同名
            assert.deepStrictEqual(p.evs, []) //由設定引起, 不告知
            p.ev.dispose()
        })

        it('更換文字表後與明確名稱相撞者重編, 文字不含{n}者照用而不停頓', async function() {
            let p = await open([{ type: 'x' }, { type: 'x', name: 'A1' }, { type: 'x' }])
            p.ev.setSliceTexts({ nameX: 'A{n}' })
            let names = p.ev.getSlices().map((s) => s.name)
            assert.equal(new Set(names).size, 3)
            assert.ok(names.every((s) => /^A\d$/.test(s)), names.join())
            p.ev.setSliceTexts({ nameX: 'same' })
            assert.deepStrictEqual(p.ev.getSlices().map((s) => s.name), ['same', 'A1', 'same'])
            p.ev.addSlice({ type: 'x' })
            assert.equal(p.ev.getSlices().at(-1).name, 'same')
            p.ev.dispose()
        })

        it('拆開者以現行文字表之名稱命名', async function() {
            let p = await open([{ id: 'a', type: 'x', num: 2 }], { sliceTexts: { nameXSplit: '等分{n}' } })
            p.ctl.explode('a')
            assert.deepStrictEqual(p.ev.getSlices().map((s) => s.name), ['等分1 1', '等分1 2'])
            p.ev.dispose()
        })

    })

    describe('元件層(真Vue實例)', function() {

        let k = null
        let fs = null
        afterEach(async function() {
            if (k) {
                k.vm.$destroy()
                k = null
            }
            if (fs) {
                await fs.close()
                fs = null
            }
        })
        let start = async(opt = {}) => {
            k = await createComp({ width: 800, height: 600, items: [item(cube())], ...opt })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            k.events.length = 0
            return k.vm
        }
        let panels = () => k.events.filter((e) => e[0] === 'change-slice-panel').map((e) => e[1])

        //states, 面板之現況[變數, 預設, 有效值, 另一有效值, 無效值]
        let states = [
            ['useSlice', false, true, false, 'true'],
            ['slicePanelPosition', 'top-left', 'bottom-right', 'top-right', 'center'],
            ['slicePanelWidth', null, 350, 500, 299],
            ['sliceGroupsFold', [], ['x', 'line'], ['y'], 'x'],
        ]

        it('[態-1] 面板之顯示、角落、寬度、收合為起始值: 未給與無效者取預設', async function() {
            for (let mode of ['none', 'good', 'bad']) {
                let vm = await start(mode === 'none' ? {} : Object.fromEntries(states.map(([key, , good, , bad]) => [key, mode === 'good' ? good : bad])))
                assert.deepStrictEqual(states.map(([key]) => vm[key]), states.map(([, def, good]) => mode === 'good' ? good : def), mode)
                vm.$destroy()
            }
        })

        it('[態-1][介-10] 使用者之操作發change-slice-panel而不改opt; 其他設定改變時現況不變, 該鍵本身改變時才寫入且不發事件', async function() {
            let vm = await start({ useSlice: false })
            let opt = JSON.stringify(vm.opt)
            vm.ckItem({ id: 'slice' })
            vm.onPanelChange({ position: 'bottom-left' })
            vm.onPanelChange({ width: 480 })
            vm.onPanelChange({ folds: ['y'] })
            vm.onPanelChange({ folds: ['y'] }) //未變, 不告知
            let now = { show: true, position: 'bottom-left', width: 480, folds: ['y'] }
            assert.deepStrictEqual(panels(), [
                { show: true, position: 'top-left', width: null, folds: [] },
                { show: true, position: 'bottom-left', width: null, folds: [] },
                { show: true, position: 'bottom-left', width: 480, folds: [] },
                now,
            ])
            assert.equal(JSON.stringify(vm.opt), opt)
            assert.ok(vm.itemsSelects.some((m) => m.id === 'slice')) //選單即時顯示為作用中

            await k.change((opt) => {
                k.Vue.set(opt, 'menuSliceTooltip', 'zzz')
                k.Vue.set(opt, 'sliceTheme', 'light')
            })
            assert.deepStrictEqual(states.map(([key]) => vm[key]), [true, 'bottom-left', 480, ['y']])
            for (let [i, [key, def, good, other]] of states.entries()) {
                for (let v of [good, other, null]) {
                    let keep = states.map(([key]) => vm[key])
                    await k.change((opt) => k.Vue.set(opt, key, v))
                    assert.deepStrictEqual(states.map(([key]) => vm[key]), keep.map((u, j) => j === i ? (v === null ? def : v) : u), key)
                }
            }
            assert.equal(panels().length, 4)
            vm.ckItem({ id: 'slice' })
            assert.equal(panels().at(-1).show, true)
            vm.ckItem({ id: 'slice' })
            assert.equal(panels().at(-1).show, false)
            assert.ok(!vm.itemsSelects.some((m) => m.id === 'slice'))
        })

        it('[畫-24] 更換主題或自訂顏色時面板之顏色隨之改變; 內容相同者沿用原物件', async function() {
            let vm = await start({})
            assert.equal(vm.sliceColors.text, '#e8e8ea')
            await k.change((opt) => k.Vue.set(opt, 'sliceTheme', 'light'))
            assert.equal(vm.sliceColors.text, '#24262a')
            await k.change((opt) => k.Vue.set(opt, 'sliceColors', { text: '#123456', mark: 'no' }))
            assert.deepStrictEqual([vm.sliceColors.text, vm.sliceColors.mark], ['#123456', '#0f1114'])
            let old = vm.sliceColors
            await k.change((opt) => k.Vue.set(opt, 'menuSliceTooltip', 'zzz'))
            assert.ok(vm.sliceColors === old)
        })

        it('[態-4] 同一次更新含items、sliceStyle、sliceTexts、slices: 不論鍵之次序, 結果相同且只畫出最後之名稱', async function() {
            for (let keys of [['slices', 'sliceTexts', 'items', 'sliceStyle'], ['sliceTexts', 'items', 'sliceStyle', 'slices']]) {
                let vm = await start({ slices: [{ id: 'a', type: 'x' }] })
                let next = {
                    items: [item(cube(1000, 1100))],
                    sliceStyle: { lineWidth: 4 },
                    sliceTexts: { nameY: '南北{n}', dock: '位置' },
                    slices: [{ id: 'b', type: 'y' }, { id: 'c', type: 'x' }],
                }
                await k.change((opt) => keys.forEach((key) => k.Vue.set(opt, key, next[key])))
                assert.deepStrictEqual(vm.getInst().getSlices().map((s) => [s.id, s.name, s.pos, s.lineWidth]), [['b', '南北1', 20, 4], ['c', 'X1', 1050, 4]])
                assert.deepStrictEqual([vm.sliceTexts.dock, vm.sliceTexts.head], ['位置', 'Slice tool'])
                assert.equal(k.count('change-slices'), 0)
                vm.$destroy()
            }
        })

        it('[R13] 模型下載期間某設定改為中間值又改回: 完成後為最後之值, 模型不重複下載; 期間其他設定之變更於完成後套用', async function() {
            fs = await createFileServer()
            let bin = Buffer.from(genStlUrl(cube(0, 7)).split(',')[1], 'base64')
            let vm = await start({ backgroundColor: '#111111', useLegend: true, slices: [] })
            let bg = () => `#${globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString()}`
            vm.opt.items = [{ type: 'stl', url: fs.set('b.stl', bin, { hold: true }), name: 'b' }]
            vm.opt.backgroundColor = '#222222' //與items同一次更新, 於下載前即套用
            await until(() => fs.count('b.stl') === 1, 'request')
            assert.equal(bg(), '#222222')
            vm.opt.backgroundColor = '#111111' //改回更新前之值
            vm.opt.useLegend = false
            await until(() => vm.syncPending, 'syncPending') //下載期間之更新排隊等候, 不與進行中者並行
            await k.change(() => fs.release('b.stl'))
            assert.equal(bg(), '#111111')
            assert.equal(vm.useLegend, false)
            assert.deepStrictEqual(vm.meshs.map((m) => m.labelText), ['b'])
            assert.equal(fs.count('b.stl'), 1)
        })

        it('[態-1] 執行期改任一剖面設定鍵: 選單項與面板隨之更新, 主控台無尚未建置之提示', async function() {
            let vm = await start({})
            let menu = () => vm.items.find((m) => m.id === 'slice')
            //rows, [鍵, 新值, 讀取現況]
            let rows = [
                ['menuSliceIcon', 'icon-a', () => menu().icon],
                ['menuSliceTooltip', '剖面', () => menu().tooltip],
                ['slicePanelHeightMax', 321, () => vm.slicePanelHeights.heightMax],
                ['sliceTexts', { head: 'A' }, () => ({ head: vm.sliceTexts.head })],
                ['useMenuItemSlice', false, () => !!menu()],
            ]
            let logs = []
            let log = console.log
            console.log = (...a) => logs.push(a.join(' '))
            try {
                for (let [key, v, read] of rows) {
                    assert.notDeepEqual(read(), v, key)
                    await k.change((opt) => k.Vue.set(opt, key, v))
                    assert.deepStrictEqual(read(), v, key)
                }
            }
            finally {
                console.log = log
            }
            assert.deepStrictEqual(logs, [])
        })

        it('[態-4] 同一次更新含items者, 樣式與文字於下載前即套用, 不等新模型', async function() {
            fs = await createFileServer()
            let bin = Buffer.from(genStlUrl(cube(0, 7)).split(',')[1], 'base64')
            let vm = await start({ slices: [{ id: 'a', type: 'x' }] })
            vm.opt.items = [{ type: 'stl', url: fs.set('c.stl', bin, { hold: true }), name: 'c' }]
            k.Vue.set(vm.opt, 'sliceStyle', { lineWidth: 5 })
            k.Vue.set(vm.opt, 'sliceTexts', { nameX: '橫{n}' })
            let read = () => vm.getInst().getSlices().map((s) => [s.name, s.lineWidth, s.pos])
            await until(() => fs.count('c.stl') === 1, 'request')
            assert.deepStrictEqual(read(), [['橫1', 5, 50]])
            await k.change(() => fs.release('c.stl'))
            assert.deepStrictEqual(read(), [['橫1', 5, 3.5]])
        })

        it('[R13] 模型下載期間刪除items與同次所改之鍵: 模型清空, 該鍵回預設; 原無items者不再另行處理', async function() {
            fs = await createFileServer()
            let bin = Buffer.from(genStlUrl(cube(0, 7)).split(',')[1], 'base64')
            let vm = await start({})
            let bg = () => globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString()
            let bgDef = bg()
            assert.notEqual(bgDef, 'ff0000')
            let n = 0
            let { setMeshs } = vm.ev
            vm.ev.setMeshs = (...a) => {
                n++
                return setMeshs(...a)
            }
            for (let [name, want] of [['d.stl', 2], ['e.stl', 1]]) { //第二輪開始時已無items
                n = 0
                k.Vue.set(vm.opt, 'items', [{ type: 'stl', url: fs.set(name, bin, { hold: true }), name }])
                k.Vue.set(vm.opt, 'backgroundColor', '#ff0000')
                await until(() => fs.count(name) === 1, name)
                assert.equal(bg(), 'ff0000')
                await k.change((opt) => {
                    k.Vue.delete(opt, 'items')
                    k.Vue.delete(opt, 'backgroundColor')
                })
                assert.deepStrictEqual([vm.getInst().getMeshsInfor().length, bg(), n], [0, bgDef, want], name)
            }
        })

        it('[R13] 刪除items鍵者清空模型, 只處理一次', async function() {
            let vm = await start({})
            let n = 0
            let { setMeshs } = vm.ev
            vm.ev.setMeshs = (...a) => {
                n++
                return setMeshs(...a)
            }
            await k.change((opt) => k.Vue.delete(opt, 'items'))
            assert.deepStrictEqual([vm.getInst().getMeshsInfor().length, n], [0, 1])
            await k.change((opt) => k.Vue.set(opt, 'backgroundColor', '#333333'))
            assert.equal(n, 1)
        })

    })

})
