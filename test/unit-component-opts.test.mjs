import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { loadComp, createComp } from './tools/compHarness.mjs'
import { cube, until, urlPlot3dHarness } from './tools/plot3dHarness.mjs'
import { genDoc, daPts } from './tools/cmpVtpLoad.mjs'
import createFileServer from './tools/fileServer.mjs'


//元件層之設定: 數值與顏色設定直接呼叫computed與method; 選單開關等流程以真Vue實例執行(見test/tools/compHarness.mjs)
//規則帳本對應: sgud/rule/rulebook.md 之 R10(設定鍵)、R11(選單開關)、R12(重繪出口)、R13(載入)


describe('WThreejsVue 之數值設定', function() {

    let C = null
    before(async function() {
        C = await loadComp()
    })

    //genThis, 直接呼叫computed與method時之this, optNow由元件自己之計算屬性產生
    let genThis = (opt, o = {}) => ({ opt, optNow: C.computed.optNow.call({ opt }), ...o })

    let invalid = [undefined, null, NaN, Infinity, -Infinity, 'Infinity', '0x10', '12abc', '', ' ', '1e400', true, {}, [], [5]]

    it('width、height: 大於等於0之數(數字字串照收), 其餘與未給皆為0', function() {
        for (let [key, computed] of [['width', 'widthInp'], ['height', 'heightInp']]) {
            let get = (v) => C.computed[computed].call(genThis({ [key]: v }))
            for (let v of [...invalid, -1, -0.001, '-5']) {
                assert.strictEqual(get(v), 0, `${key}(${String(v)})`)
            }
            for (let [v, want] of [[0, 0], [800, 800], ['600', 600], [12.5, 12.5], [' 7 ', 7]]) {
                assert.strictEqual(get(v), want, `${key}(${v})`)
            }
            assert.strictEqual(C.computed[computed].call(genThis({})), 0)
        }
    })

    it('[介-11] opt不為物件或無法讀取者視為{}: 計算屬性optNow回傳空物件, 每次為新者', function() {
        let revoked = Proxy.revocable({}, {})
        revoked.revoke()
        for (let opt of [null, undefined, 0, 5, '', 'a', true, () => {}, Symbol('a'), revoked.proxy]) {
            let got = C.computed.optNow.call({ opt })
            assert.deepStrictEqual(got, {}, typeof opt)
            assert.ok(got !== C.computed.optNow.call({ opt }))
        }
        assert.deepStrictEqual(C.computed.optNow.call({ opt: { width: 5 } }), { width: 5 })
    })

    it('menuYShift: 有限數(可為負), 其餘為0', function() {
        let get = (v) => C.computed.menuYShiftInp.call(genThis({ menuYShift: v }))
        for (let v of invalid) {
            assert.strictEqual(get(v), 0, String(v))
        }
        for (let [v, want] of [[-20, -20], ['15', 15], [0, 0], [3.5, 3.5]]) {
            assert.strictEqual(get(v), want, String(v))
        }
    })

    it('legendHeight、legendHeightMax: 大於0之數才套用樣式', function() {
        let style = (opt) => {
            let vm = genThis(opt, { useLegendBackgroundColor: '', useLegendHeight: 'x' })
            C.methods.refreshLegend.call(vm)
            return vm.useLegendHeight
        }
        assert.strictEqual(style({}), '')
        assert.strictEqual(style({ legendHeight: 200 }), 'height:200px;overflow-y:auto;')
        assert.strictEqual(style({ legendHeightMax: '300' }), 'max-height:300px;overflow-y:auto;')
        assert.strictEqual(style({ legendHeight: 200, legendHeightMax: 300 }), 'height:200px;max-height:300px;overflow-y:auto;')
        for (let v of [...invalid, 0, -0, -1, '0']) {
            assert.strictEqual(style({ legendHeight: v, legendHeightMax: v }), '', String(v))
        }
        assert.strictEqual(style({ legendHeight: 0.5 }), 'height:0.5px;overflow-y:auto;')
    })

    it('[介-11] legendBackgroundColor: 可解析者照給, 未給或無法解析者取預設且不拋錯', function() {
        let bg = (opt) => {
            let vm = genThis(opt, { useLegendBackgroundColor: '', useLegendHeight: '' })
            C.methods.refreshLegend.call(vm)
            return vm.useLegendBackgroundColor
        }
        let def = 'rgba(90, 90, 90, 0.5)'
        for (let v of [...invalid, 'not-a-color', '#ggg', 'var(--c)']) {
            assert.strictEqual(bg({ legendBackgroundColor: v }), def, String(v))
        }
        assert.strictEqual(bg({}), def)
        assert.strictEqual(bg({ legendBackgroundColor: '#ff0000' }), 'rgba(255, 0, 0, 1)')
    })

})


//trackTimers, 期間內經全域函數建立而未結束之計時器數; Node內建之fetch於首次連線時自建者不計
let trackTimers = () => {
    let o = {}
    let on = new Set()
    for (let [set, clear, once] of [['setTimeout', 'clearTimeout', true], ['setInterval', 'clearInterval', false]]) {
        o[set] = globalThis[set]
        o[clear] = globalThis[clear]
        globalThis[set] = (fun, ...a) => {
            let t = o[set]((...m) => {
                if (once) {
                    on.delete(t)
                }
                return fun(...m)
            }, ...a)
            if (!new Error().stack.split('\n')[2].includes('node:internal/deps/')) {
                on.add(t)
            }
            return t
        }
        globalThis[clear] = (t) => {
            on.delete(t)
            return o[clear](t)
        }
    }
    return {
        count: () => on.size,
        restore: () => Object.assign(globalThis, o),
    }
}


describe('WThreejsVue 之更新流程(真Vue實例)', function() {

    let k = null
    afterEach(function() {
        if (k) {
            k.vm.$destroy()
            k = null
        }
    })

    let open = async(opt) => {
        k = await createComp({ width: 800, height: 600, items: [cube()], ...opt })
        await until(() => k.count('init') === 1 || k.count('error') > 0, 'init')
        await k.idle()
        assert.deepStrictEqual(k.events.filter((e) => e[0] === 'error'), [])
        return k
    }

    it('[態-1] useSetting、useLegend為起始值: true、false、未給與無效(取true)', async function() {
        for (let [v, want] of [[true, true], [false, false], [undefined, true], [null, true], ['no', true]]) {
            await open({ useSetting: v, useLegend: v })
            assert.deepStrictEqual([k.vm.useSetting, k.vm.useLegend], [want, want], String(v))
            k.vm.$destroy()
        }
    })

    it('[態-1] 其他選單設定改變時, 使用者手動切換之現況不變; 該鍵本身改變時才寫入', async function() {
        for (let key of ['useSetting', 'useLegend']) {
            for (let given of [{ [key]: true }, {}]) {
                let { vm, change } = await open(given)
                assert.strictEqual(vm[key], true)

                //使用者以選單關閉
                vm.ckItem({ id: key === 'useLegend' ? 'legend' : 'setting' })
                assert.strictEqual(vm[key], false)

                //更新圖示、提示、其他選單項: 現況不變, 所改者有生效
                await change((opt) => k.Vue.set(opt, 'menuAxisTooltip', 'Axis-b'))
                assert.strictEqual(vm.menuAxisTooltip, 'Axis-b')
                assert.strictEqual(vm[key], false, `${key}: tooltip`)
                await change((opt) => k.Vue.set(opt, 'menuLegendIcon', 'M0 0'))
                assert.strictEqual(vm.menuLegendIcon, 'M0 0')
                assert.strictEqual(vm[key], false, `${key}: icon`)
                await change((opt) => k.Vue.set(opt, 'useMenuItemAxis', false))
                assert.strictEqual(vm[key], false, `${key}: menu item`)

                //該鍵本身改變: false(與現況相同)、再true(寫入)、再刪鍵(回到預設true)
                await change((opt) => k.Vue.set(opt, key, false))
                assert.strictEqual(vm[key], false)
                await change((opt) => k.Vue.set(opt, key, true))
                assert.strictEqual(vm[key], true, `${key}: false -> true`)
                vm.ckItem({ id: key === 'useLegend' ? 'legend' : 'setting' })
                assert.strictEqual(vm[key], false)
                await change((opt) => k.Vue.delete(opt, key))
                assert.strictEqual(vm[key], true, `${key}: 刪鍵`)
                vm.$destroy()
            }
        }
    })

    it('[態-1] 刪鍵、undefined與null皆為未給: 三者互換不視為該鍵改變, 手動切換之現況不變', async function() {
        for (let key of ['useSetting', 'useLegend']) {
            let { vm, change } = await open({})
            vm.ckItem({ id: key === 'useLegend' ? 'legend' : 'setting' })
            assert.strictEqual(vm[key], false)
            for (let v of [null, undefined, null, '刪鍵']) { //同時改變另一選單鍵, 使選單必定更新
                await change((opt) => {
                    v === '刪鍵' ? k.Vue.delete(opt, key) : k.Vue.set(opt, key, v)
                    k.Vue.set(opt, 'menuAxisTooltip', `${vm.menuAxisTooltip}+`)
                })
                assert.strictEqual(vm[key], false, `${key}: ${v}`)
            }
            assert.strictEqual(vm.menuAxisTooltip, 'Axis++++')
            vm.$destroy()
        }
    })

    it('[態-1] 兩鍵各自獨立: 改useSetting時不動使用者切換過之useLegend', async function() {
        let { vm, change } = await open({ useSetting: true, useLegend: true })
        vm.ckItem({ id: 'legend' })
        await change((opt) => k.Vue.set(opt, 'useSetting', false))
        assert.deepStrictEqual([vm.useSetting, vm.useLegend], [false, false])
        await change((opt) => k.Vue.set(opt, 'useSetting', true))
        assert.deepStrictEqual([vm.useSetting, vm.useLegend], [true, false])
    })

    it('[介-11] 每個會被解析之顏色鍵各給無法解析之值, 元件皆能初始化, 圖例可取得模型顏色', async function() {
        let axis = ['X', 'Y', 'Z'].flatMap((A) => ['LineColor', 'TickLineColor', 'GridLineColor'].map((s) => `axis${A}${s}`))
        let keys = ['backgroundColor', 'lightAmbientColor', 'lightPointColor', 'lightDirectionColor', ...axis, 'legendBackgroundColor']
        for (let key of keys) {
            let { vm } = await open({ useAxis: true, useLightPoint: true, [key]: 'not-a-color' })
            assert.strictEqual(vm.meshs.length, 1, key)
            vm.$destroy()
        }
        for (let color of [undefined, 'not-a-color']) {
            let { vm } = await open({ items: [{ ...cube(), color }] })
            assert.deepStrictEqual(vm.meshs.map((m) => vm.getMeshColor(m)), ['rgba(255, 255, 255, 1)'], String(color))
            vm.$destroy()
        }
    })

    //選單項: id, 設定鍵所用之名稱, 預設提示
    let menus = [
        ['setting', 'Setting', 'Settings'],
        ['helperAxes', 'HelperAxes', 'Help axes'],
        ['helperGrid', 'HelperGrid', 'Help grid'],
        ['perspective', 'Perspective', 'Perspective'],
        ['axis', 'Axis', 'Axis'],
        ['viewxy', 'ViewXY', 'XY plane'],
        ['viewxz', 'ViewXZ', 'XZ plane'],
        ['viewyz', 'ViewYZ', 'YZ plane'],
        ['autoRotate', 'AutoRotate', 'Auto rotate'],
        ['legend', 'Legend', 'Legend'],
        ['slice', 'Slice', 'Slice'],
    ]
    let ids = menus.map((m) => m[0])

    it('選單項之圖示與提示: 未給與無效取預設, 有效者照給; 給false之項目不列出, 其餘次序不變', async function() {
        let { vm } = await open({})
        let def = vm.items
        assert.deepStrictEqual(def.map((m) => [m.id, m.tooltip]), menus.map((m) => [m[0], m[2]]))
        assert.strictEqual(new Set(def.map((m) => m.icon)).size, menus.length) //預設圖示各不相同
        assert.ok(def.every((m) => /^M/i.test(m.icon)))
        vm.$destroy()

        let gen = (fun) => Object.fromEntries(menus.flatMap(([id, name]) => [[`menu${name}Icon`, fun(id, 'icon')], [`menu${name}Tooltip`, fun(id, 'tooltip')]]))
        for (let bad of ['', null, 1]) {
            vm = (await open(gen(() => bad))).vm
            assert.deepStrictEqual(vm.items, def, String(bad))
            vm.$destroy()
        }
        vm = (await open(gen((id, k) => `${k}-${id}`))).vm
        assert.deepStrictEqual(vm.items, ids.map((id) => ({ id, icon: `icon-${id}`, tooltip: `tooltip-${id}` })))

        for (let [id, name] of menus.slice(1)) {
            let key = `useMenuItem${name}`
            await k.change((opt) => k.Vue.set(opt, key, false))
            assert.deepStrictEqual(vm.items.map((m) => m.id), ids.filter((v) => v !== id), key)
            await k.change((opt) => k.Vue.set(opt, key, 'no')) //無效者視為true
            assert.deepStrictEqual(vm.items.map((m) => m.id), ids, key)
        }
    })

    it('選單之收合與高度: 收合時只列第一項; 高度為各項之合計, 不超過圖台高度扣除上下間距', async function() {
        let { vm } = await open({})
        assert.deepStrictEqual(vm.useItems, vm.items)
        assert.deepStrictEqual(vm.panelItemsHeights, { start: 10, heightMax: 11 * 30 + 10 })
        await k.change((opt) => {
            opt.height = 200
        })
        assert.deepStrictEqual(vm.panelItemsHeights, { start: 10, heightMax: 180 })
        vm.ckItem({ id: 'setting' })
        assert.deepStrictEqual(vm.useItems.map((m) => m.id), ['setting'])
        assert.deepStrictEqual(vm.panelItemsHeights, { start: 10, heightMax: 30 })
    })

    it('[畫-8] 選單隨menuYShift移動, 高度扣除位移量; 位移為負或過大者仍不超出圖台上下緣, 上緣與停駐上緣之剖面面板相同', async function() {
        let { vm } = await open({ height: 350, slicePanelPosition: 'top-left' })
        for (let [menuYShift, start, heightMax] of [[0, 10, 330], [40, 50, 290], [5, 15, 325], [-5, 5, 335], [-40, 0, 340], [2000, 274, 66], ['a', 10, 330]]) {
            await k.change((opt) => k.Vue.set(opt, 'menuYShift', menuYShift))
            assert.deepStrictEqual(vm.panelItemsHeights, { start, heightMax }, String(menuYShift))
            assert.strictEqual(vm.slicePanelHeights.start, start, String(menuYShift))
        }
    })

    it('點選選單項: 圖台之設定隨之切換, 選取狀態依現況更新; 視角項取各自之方位角與極角', async function() {
        let { vm } = await open({})
        let on = new Set(['setting', 'helperAxes', 'helperGrid', 'perspective', 'legend']) //預設開啟者
        let check = (msg) => {
            let want = ids.filter((id) => on.has(id))
            assert.deepStrictEqual([...vm.itemsSelectIds].sort(), [...want].sort(), msg)
            assert.deepStrictEqual(vm.itemsSelects.map((m) => m.id), vm.itemsSelectIds, msg)
        }
        check('預設')
        let state = {
            helperAxes: () => vm.ev.getUseHelperAxes(),
            helperGrid: () => vm.ev.getUseHelperGrid(),
            perspective: () => vm.ev.getCameraType() === 'perspective',
            axis: () => vm.ev.getUseAxis(),
            autoRotate: () => vm.ev.getUseAutoRotate(),
            setting: () => vm.useSetting,
            legend: () => vm.useLegend,
            slice: () => vm.useSlice,
        }
        for (let [id, get] of Object.entries(state)) {
            for (let i = 0; i < 2; i++) { //切換兩次回到原狀
                let b = !on.has(id)
                vm.ckItem({ id })
                assert.strictEqual(get(), b, id)
                on[b ? 'add' : 'delete'](id)
                check(id) //同一次操作內即更新, 不等計時器
            }
        }
        for (let [id, az, polar] of [['viewxy', 0, 0], ['viewxz', 0, 90], ['viewyz', 90, 90]]) {
            vm.ckItem({ id })
            let c = globalThis.__plot3dFakes.controls.at(-1)
            assert.deepStrictEqual([c.azimuthAngle, c.polarAngle].map((v) => Math.round(v * 180 / Math.PI * 1e6) / 1e6), [az, polar], id)
        }
    })

    it('圖台之事件由元件照原內容轉發, 模型與設定之變更即時反映; 元件銷毀後不再轉發', async function() {
        let { vm, events } = await open({})
        let { ev } = vm
        let names = ['prog', 'warn', 'error', 'change-view-angle', 'click-mesh']
        let emit = () => names.forEach((name) => ev.emit(name, { name }))
        events.length = 0
        emit()
        assert.deepStrictEqual(events, names.map((name) => [name, { name }])) //init後之error只轉發, 不發loading
        ev.emit('dispose')
        assert.deepStrictEqual(events.at(-1), ['dispose'])
        ev.setMeshLabelText(0, 'x')
        assert.deepStrictEqual(vm.meshs.map((m) => m.labelText), ['x'])
        ev.setUseAxis(true)
        assert.strictEqual(vm.useAxis, true)

        vm.$destroy()
        events.length = 0
        let { meshs, useAxis } = vm
        emit()
        ev.emit('dispose')
        ev.emit('init')
        ev.emit('mesh-change')
        ev.emit('config-change')
        assert.deepStrictEqual(events, [])
        assert.ok(vm.meshs === meshs && vm.useAxis === useAxis)
        assert.strictEqual(ev.listenerCount('click-mesh') > 0, true) //監聽仍在, 不轉發是因元件已銷毀
    })

    it('由opt改變useSetting、useLegend、useSlice與選單項者, 選取狀態於同一次更新內即相符', async function() {
        let { vm, change } = await open({})
        let same = (msg) => {
            let want = ['setting', 'legend', 'slice'].filter((id) => ({ setting: vm.useSetting, legend: vm.useLegend, slice: vm.useSlice })[id])
            assert.deepStrictEqual(vm.itemsSelectIds.filter((id) => ['setting', 'legend', 'slice'].includes(id)).sort(), want.sort(), msg)
            assert.deepStrictEqual(vm.itemsSelects.map((m) => m.id), vm.itemsSelectIds.filter((id) => vm.items.some((m) => m.id === id)), msg)
        }
        for (let [key, v] of [['useLegend', false], ['useSlice', true], ['useSetting', false], ['useSetting', true], ['useLegend', true], ['useMenuItemAxis', false], ['menuLegendTooltip', 'x']]) {
            await change((opt) => k.Vue.set(opt, key, v))
            same(`${key} ${v}`)
        }
    })

    it('[介-11] opt為null或不為物件者以預設設定建立圖台: 發init而不發error, 銷毀無殘留; 執行期改為null者同刪去全部設定', async function() {
        for (let opt of [null, undefined, 5, 'a']) {
            k = await createComp(opt)
            await until(() => k.count('init') + k.count('error') > 0, String(opt))
            await k.idle()
            assert.deepStrictEqual([k.count('init'), k.count('error')], [1, 0], String(opt))
            assert.strictEqual(k.vm.ev.getCameraType(), 'perspective')
            k.vm.$destroy()
            assert.deepStrictEqual([k.vm.ev, k.panel.children.length], [null, 0])
        }
        k = await createComp({ width: 800, height: 600, items: [cube()], backgroundColor: '#ff0000' })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        let bg = () => globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString()
        assert.strictEqual(bg(), 'ff0000')
        k.vm._props.opt = null
        await until(() => bg() === '222222' && k.vm.meshs.length === 0, 'null')
        await k.idle()
        assert.deepStrictEqual([k.count('error'), k.vm.widthInp], [0, 0])
    })

    it('[R12] dispose: 元件銷毀時發出一次, 此時尚可由getInst()讀取; 使用端先銷毀圖台者不重複; 重新初始化、尚未建立圖台者不發', async function() {
        let opt = () => ({ width: 800, height: 600, items: [cube()] })
        let start = async() => {
            k = await createComp(opt())
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
        }

        //元件銷毀
        await start()
        let got = null
        k.vm.$on('dispose', (...args) => {
            got = [args.length, k.vm.getInst().getMeshsInfor().length]
        })
        k.vm.$destroy()
        await k.tick()
        assert.deepStrictEqual([k.count('dispose'), got, k.events.at(-1)], [1, [0, 1], ['dispose']])

        //使用端先銷毀圖台, 其後元件銷毀
        await start()
        k.vm.getInst().dispose()
        assert.strictEqual(k.count('dispose'), 1)
        k.vm.$destroy()
        await k.tick()
        assert.strictEqual(k.count('dispose'), 1)

        //重新初始化者不發, 其後銷毀者發一次
        await start()
        await k.vm.init()
        assert.deepStrictEqual([k.count('dispose'), k.count('init')], [0, 2])
        k.vm.$destroy()
        await k.tick()
        assert.strictEqual(k.count('dispose'), 1)

        //尚未建立圖台
        k = await createComp(opt())
        k.vm.$destroy()
        await k.tick()
        await k.tick()
        assert.deepStrictEqual([k.count('dispose'), k.count('init')], [0, 0])
    })

    it('更新設定: 刪鍵者回預設, 圖例樣式與圖台尺寸隨之更新; 未知之鍵只記於主控台, 不影響同批其他鍵', async function() {
        let { vm, change } = await open({})
        let renderer = globalThis.__plot3dFakes.webgl.at(-1)
        let bg = () => renderer.scene.background.getHexString()
        let bgDef = bg()
        assert.notStrictEqual(bgDef, 'ff0000')
        await change((opt) => {
            k.Vue.set(opt, 'backgroundColor', '#ff0000')
            k.Vue.set(opt, 'legendHeight', 100)
        })
        assert.strictEqual(bg(), 'ff0000')
        assert.strictEqual(vm.useLegendHeight, 'height:100px;overflow-y:auto;')
        assert.strictEqual(k.count('resize'), 0)
        await change((opt) => k.Vue.delete(opt, 'backgroundColor'))
        assert.strictEqual(bg(), bgDef)

        await change((opt) => {
            opt.width = 700
        })
        assert.strictEqual(k.count('resize'), 1)

        let logs = []
        let log = console.log
        console.log = (...a) => logs.push(a)
        try {
            await change((opt) => {
                k.Vue.set(opt, 'abc', 1)
                k.Vue.set(opt, 'backgroundColor', '#00ff00')
            })
        }
        finally {
            console.log = log
        }
        assert.deepStrictEqual(logs, [['尚未建置 abc 之 set 函數']])
        assert.strictEqual(bg(), '00ff00')
    })

    it('[LW14] 更新設定: useMoveLod改變者套用於圖台; useLiteRender只於初始化時採用, 其後改變者不套用亦不列為未知之鍵', async function() {
        let { vm, change } = await open({ useLiteRender: true })
        assert.strictEqual(vm.getInst().getRenderStats().lite, true)
        let gots = []
        let { setUseMoveLod } = vm.ev
        vm.ev.setUseMoveLod = (v) => {
            gots.push(v)
            setUseMoveLod(v)
        }
        let logs = []
        let log = console.log
        console.log = (...a) => logs.push(a)
        try {
            await change((opt) => {
                k.Vue.set(opt, 'useMoveLod', false)
                k.Vue.set(opt, 'useLiteRender', false)
            })
            await change((opt) => k.Vue.set(opt, 'useMoveLod', true))
        }
        finally {
            console.log = log
        }
        assert.deepStrictEqual(gots, [false, true])
        assert.deepStrictEqual(logs, [])
        assert.strictEqual(vm.getInst().getRenderStats().lite, true)
    })

    it('[繪-1] 更新items時批次只包同步套用之設定: 下載期間所改之設定已畫出, 旋轉視角照常重繪', async function() {
        let fs = await createFileServer()
        try {
            let { vm, change } = await open({})
            let renderer = globalThis.__plot3dFakes.webgl.at(-1)
            let bin = Buffer.from(cube().url.split(',')[1], 'base64')
            let url = fs.set('b.stl', bin, { hold: true })
            let done = change((opt) => {
                opt.items = [{ url, name: 'b' }]
                k.Vue.set(opt, 'backgroundColor', '#ff0000')
            })
            await until(() => fs.count('b.stl') === 1, 'request')
            await k.tick()
            assert.strictEqual(renderer.scene.background.getHexString(), 'ff0000')
            let n = renderer.nRender
            vm.ev.setCameraViewAngle(10, 20)
            await k.tick()
            assert.strictEqual(renderer.nRender, n + 1)
            assert.deepStrictEqual(vm.meshs.map((m) => m.labelText), ['cube-a'])
            fs.release('b.stl')
            await done
            assert.deepStrictEqual(vm.meshs.map((m) => m.labelText), ['b'])
        }
        finally {
            await fs.close()
        }
    })

    it('[敗-4] WebGL內容遺失之warn由元件轉發', async function() {
        await open({})
        globalThis.__plot3dFakes.webgl.at(-1).domElement.dispatch('webglcontextlost')
        assert.deepStrictEqual(k.events.filter((e) => e[0] === 'warn'), [['warn', { code: 'context-lost' }]])
    })

    it('[敗-5] 無法建立WebGL時發出error並結束loading, 沒有未接之例外', async function() {
        let errs = []
        let onErr = (err) => errs.push(err)
        process.on('unhandledRejection', onErr)
        globalThis.__plot3dFakes.errWebgl = new Error('Error creating WebGL context.')
        let log = console.log
        let logs = []
        console.log = (...args) => logs.push(args)
        try {
            k = await createComp({ width: 800, height: 600, items: [cube()] })
            await until(() => k.count('error') > 0, 'error')
            await k.idle()
            await k.tick()
        }
        finally {
            console.log = log
            globalThis.__plot3dFakes.errWebgl = null
            process.off('unhandledRejection', onErr)
        }
        assert.deepStrictEqual(logs, [['w-threejs-vue: failed to initialize, see the error event', { errType: 'Error' }]]) //只有固定文字與錯誤類型, 不重複錯誤內容
        assert.deepStrictEqual(k.events.map((e) => [e[0], e[0] === 'error' ? e[1].message : e[1]]), [['loading', true], ['loading', false], ['error', 'Error creating WebGL context.']])
        assert.strictEqual(k.vm.loading, false)
        assert.deepStrictEqual(errs, [])
    })

    it('[敗-5] 初始化失敗之提示: 有opt.funLog者只交給它, 不論opt.debug, 不帶錯誤內容; 其拋錯者不影響元件', async function() {
        for (let isThrow of [false, true]) {
            globalThis.__plot3dFakes.errWebgl = new Error('Error creating WebGL context.')
            let log = console.log
            let logs = []
            let tips = []
            console.log = (...args) => logs.push(args)
            try {
                k = await createComp({
                    width: 800,
                    height: 600,
                    items: [cube()],
                    funLog: (...args) => {
                        tips.push(args)
                        if (isThrow) {
                            throw new Error('bad listener')
                        }
                    },
                })
                await until(() => k.count('error') > 0, 'error')
                await k.idle()
                await k.tick()
            }
            finally {
                console.log = log
                globalThis.__plot3dFakes.errWebgl = null
            }
            assert.deepStrictEqual(tips, [['w-threejs-vue: failed to initialize, see the error event', { errType: 'Error' }]])
            assert.deepStrictEqual(logs, [])
            assert.strictEqual(k.count('error'), 1)
            assert.strictEqual(k.vm.loading, false)
        }
    })

    it('[敗-5] 模型已載入而於init前失敗者, 結束loading並發出error一次, 不發init', async function() {
        let item = cube()
        k = await createComp({ width: 800, height: 600, items: [item] })
        let { document } = globalThis
        let org = document.createElement
        k.vm.$watch('ev', () => { //圖台已建立而尚未完成初始化之時, 使建立標註失敗
            document.createElement = () => {
                throw new Error('no label')
            }
        })
        try {
            await until(() => k.count('error') > 0, 'error')
        }
        finally {
            document.createElement = org
        }
        await k.idle()
        await k.tick()
        assert.deepStrictEqual(k.events.map((e) => [e[0], e[0] === 'error' ? e[1].message : e[1]]), [['loading', true], ['prog', { url: item.url, prog: null, loaded: Buffer.from(item.url.split(',')[1], 'base64').length, total: 0 }], ['loading', false], ['error', 'no label']])
        assert.strictEqual(k.vm.loading, false)
    })

    it('[繪-3] 元件銷毀後無殘留: 監聽、計時器、待畫之要求皆為0', async function() {
        let timers = trackTimers()
        try {
            let { C, vm } = await open({})
            C.mounted.call(vm)
            let reg = globalThis.__plot3dFakes
            let renderer = reg.webgl.at(-1)
            let els = [renderer.domElement, reg.css2d.at(-1).domElement]
            assert.ok(els.every((e) => e.countListeners() > 0))

            //銷毀當下有未執行之更新(去抖計時器)與待畫之要求
            k.Vue.set(vm.opt, 'backgroundColor', '#ff0000')
            await k.tick()
            vm.ev.setMeshColor(0, '#00ff00')
            assert.ok(timers.count() >= 2, `計時器應有狀態輪詢與去抖: ${timers.count()}`)
            let n = renderer.nRender
            vm.$destroy()
            assert.strictEqual(timers.count(), 0)
            assert.deepStrictEqual(els.map((e) => e.countListeners()), [0, 0])
            await k.tick()
            assert.strictEqual(renderer.nRender, n)
            assert.strictEqual(k.count('error'), 0)
        }
        finally {
            timers.restore()
        }
    })

})


describe('WThreejsVue 之載入(真Vue實例)', function() {

    let bin = Buffer.from(cube().url.split(',')[1], 'base64')
    let urlOf = (s) => `data:application/xml;base64,${Buffer.from(s).toString('base64')}`
    let good = (name) => ({ ...cube(), name })
    let bad = (name) => ({ type: 'vtp', url: urlOf('<html></html>'), name })
    let part = (name) => ({ type: 'vtp', url: urlOf(genDoc({ pts: daPts('0 0 0 1 0 0 1 1 0 0 nan 0') })), name })

    let fs = null
    let k = null
    beforeEach(async function() {
        fs = await createFileServer()
    })
    afterEach(async function() {
        if (k) {
            k.vm.$destroy()
            k = null
        }
        await fs.close()
    })

    let hold = (name) => ({ url: fs.set(name, bin, { hold: true }), name })
    let labels = () => k.vm.meshs.map((m) => m.labelText)
    //sum, 事件摘要, 略去進度與視角
    let sum = () => k.events.filter((e) => ['loading', 'init', 'error', 'warn'].includes(e[0])).map((e) => {
        return e[0] === 'error' ? [e[0], e[1].itemIndex, e[1].itemName] : e
    })

    it('[敗-6][介-12] 起始載入部分失敗與剔除三角形: init後補發error與warn, loading只起訖一次, 其餘模型照常顯示', async function() {
        k = await createComp({ width: 800, height: 600, items: [good('a'), bad('b'), part('c'), bad('d')] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        let evs = sum()
        assert.deepStrictEqual(evs.slice(0, 3), [['loading', true], ['init'], ['loading', false]])
        assert.deepStrictEqual(evs.slice(3), [['error', 1, 'b'], ['warn', { code: 'non-finite-vertex', index: 1, count: 1 }], ['error', 3, 'd']])
        assert.deepStrictEqual(labels(), ['a', 'c'])
        assert.strictEqual(k.vm.loading, false)
    })

    it('[敗-6] 更新items時部分失敗與全部失敗: 每個失敗者發一次error而不發loading(不經初始化失敗之路徑), 圖例只列已載入者, 其後之更新照常', async function() {
        k = await createComp({ width: 800, height: 600, items: [good('a')] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        for (let [items, errors, want] of [
            [[bad('b'), good('c')], [['error', 0, 'b']], ['c']],
            [[bad('d'), bad('e')], [['error', 0, 'd'], ['error', 1, 'e']], []],
            [[good('f')], [], ['f']],
        ]) {
            k.events.length = 0
            await k.change((opt) => {
                opt.items = items
            })
            let evs = sum()
            assert.deepStrictEqual(evs.filter((e) => e[0] === 'error'), errors)
            assert.deepStrictEqual(evs.filter((e) => e[0] === 'loading'), [])
            assert.strictEqual(k.vm.loading, false)
            assert.deepStrictEqual(labels(), want)
        }
        assert.strictEqual(k.count('init'), 0)
    })

    it('[R13] 首次載入期間之進度即時送達使用端: 內容與次序同初始化後載入者, 全在loading之起與init之間', async function() {
        let names = ['a', 'b', 'c']
        let load = async(pre) => {
            let progs = () => k.events.filter((e) => e[0] === 'prog').map((e) => e[1])
            let r = []
            for (let name of names) { //逐檔送出一段, 再送出其餘, 使進度之次序固定
                await until(() => fs.count(`${pre}${name}.stl`, 'open') === 1, `request ${name}`)
                fs.drip(`${pre}${name}.stl`, 100)
                await until(() => progs().length === r.length + 1, `prog 1 ${name}`)
                assert.strictEqual(k.count('init'), 0) //首次載入者尚未載完即已送達
                r.push(progs().at(-1))
                fs.release(`${pre}${name}.stl`)
                await until(() => progs().length > r.length && progs().at(-1).loaded === bin.length, `prog 2 ${name}`)
                r = progs()
            }
            return r
        }
        k = await createComp({ width: 800, height: 600, items: names.map((name) => hold(`1${name}.stl`)) })
        let first = await load('1')
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        assert.deepStrictEqual(k.events[0], ['loading', true])
        assert.ok(k.events.findLastIndex((e) => e[0] === 'prog') < k.events.findIndex((e) => e[0] === 'init'))
        assert.ok(first.length >= names.length * 2, String(first.length))
        assert.deepStrictEqual(first.slice(0, 2).map((v) => [v.loaded, v.total]), [[100, bin.length], [bin.length, bin.length]])

        k.events.length = 0
        let done = k.change((opt) => {
            opt.items = names.map((name) => hold(`2${name}.stl`))
        })
        let second = await load('2')
        await done
        let cut = (rs, pre) => rs.map(({ url, ...msg }) => {
            let name = new URL(url).pathname.slice(1)
            assert.strictEqual(name[0], pre)
            return { ...msg, name: name.slice(1) }
        })
        assert.deepStrictEqual(cut(first, '1'), cut(second, '2'))
    })

    it('[R13] 首次載入途中銷毀元件、再次初始化或變更items者, 前一批之進度、錯誤、提示皆不再送出, 新一批照常', async function() {
        for (let end of ['destroy', 'init', 'items']) {
            k = await createComp({ width: 800, height: 600, items: [hold(`${end}.stl`), bad('b'), part('c')] })
            await until(() => fs.count(`${end}.stl`) === 1, 'request')
            fs.drip(`${end}.stl`, 100)
            await until(() => k.events.some((e) => e[0] === 'prog' && e[1].loaded === 100), 'prog')
            let n = k.events.length
            let pm = null
            if (end === 'destroy') {
                k.vm.$destroy()
            }
            else if (end === 'init') {
                pm = k.vm.init()
                await until(() => fs.count(`${end}.stl`) === 2, 'request 2')
            }
            else {
                k.vm.opt.items = [hold('new.stl')]
                await until(() => fs.count('new.stl') === 1, 'request 2')
            }
            await until(() => fs.count(`${end}.stl`, 'aborted') === 1, 'aborted')
            await k.tick()
            assert.deepStrictEqual(k.events.slice(n).filter((e) => e[0] === 'prog' && e[1].loaded === bin.length), [], end)
            if (end === 'destroy') {
                assert.deepStrictEqual(k.events.slice(n), [])
                k = null
                continue
            }
            fs.release(end === 'init' ? `${end}.stl` : 'new.stl')
            await pm
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            assert.ok(k.events.slice(n).some((e) => e[0] === 'prog' && e[1].loaded === bin.length), end)
            assert.deepStrictEqual(sum().filter((e) => e[0] === 'error' || e[0] === 'warn').map((e) => e[0]), end === 'init' ? ['error', 'warn'] : [], end)
            k.vm.$destroy()
            k = null
        }
    })

    it('[R11] 圖例各列之鍵為模型之識別: 更換為同名同網址之模型者全部不同; 加入模型者沿用既有者; 改顏色、文字、顯隱與重設視角者不變', async function() {
        let { getMeshKeys } = await import(urlPlot3dHarness)
        k = await createComp({ width: 800, height: 600, items: [good('a'), good('b')] })
        assert.deepStrictEqual(k.vm.meshKeys, [])
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        let { ev } = k.vm
        let check = () => {
            assert.strictEqual(k.vm.meshKeys.length, k.vm.meshs.length)
            assert.strictEqual(new Set(k.vm.meshKeys).size, k.vm.meshs.length)
            assert.ok(k.vm.meshKeys.every((key) => typeof key === 'string' && key.length > 0))
            assert.deepStrictEqual(getMeshKeys(ev), k.vm.meshKeys)
            return [...k.vm.meshKeys]
        }
        let first = check()
        let keys = k.vm.meshKeys
        ev.setMeshColor(0, '#00ff00')
        ev.setMeshLabelText(0, 'T')
        ev.setMeshVisible(1, false)
        ev.resetView()
        assert.deepStrictEqual(check(), first)
        assert.ok(k.vm.meshKeys === keys, '識別未變者沿用同一個陣列, 圖例不因此重繪')
        await ev.addMesh(good('c'))
        let second = check()
        assert.deepStrictEqual([second.length, second.slice(0, 2)], [3, first])
        await ev.setMeshs([good('a'), good('b'), good('c')])
        let third = check()
        assert.deepStrictEqual(third.filter((key) => second.includes(key)), [])
        await k.change((opt) => {
            opt.items = [good('a')]
        })
        assert.deepStrictEqual(check().filter((key) => third.includes(key)), [])
        ev.cleanMeshs()
        assert.deepStrictEqual(check(), [])
        for (let v of [null, undefined, {}, 'x']) { //不為圖台者
            assert.deepStrictEqual(getMeshKeys(v), [])
        }
    })

    it('[R10] 執行期改變opt.debug與opt.funLog者, 其後之提示依新值; 同一次更新所帶之無效值亦提示; 首次載入期間所改者亦同', async function() {
        let msgs = []
        let msgs2 = []
        let pre = '[w-threejs-vue plot3d] '
        let set = (key, v) => k.change((opt) => k.Vue.set(opt, key, v))
        let touch = () => {
            getOptReader.resetWarned()
            k.vm.ev.setMeshVisible(0, 'x')
            return [msgs, msgs2].map((vs) => vs.splice(0))
        }
        let want = [`${pre}invalid opt.setMeshVisible.visible: must be a boolean, ignored`]
        try {
            k = await createComp({ width: 800, height: 600, items: [good('a')], debug: false, funLog: (msg) => msgs.push(msg) })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            assert.deepStrictEqual(touch(), [[], []])
            let logs = []
            let log = console.log
            console.log = (...a) => logs.push(a)
            try {
                await set('debug', true)
                assert.deepStrictEqual(touch(), [want, []])
                await set('debug', false)
                assert.deepStrictEqual(touch(), [[], []])

                //同一次更新: 剖面之無效值
                getOptReader.resetWarned()
                await k.change((opt) => {
                    k.Vue.set(opt, 'debug', true)
                    k.Vue.set(opt, 'slices', [{ type: 'secret' }])
                    k.Vue.set(opt, 'sliceStyle', { lineWidth: 'secret' })
                })
                let got = msgs.splice(0)
                assert.ok(got.length === 2 && got[0].startsWith(`${pre}invalid opt.sliceStyle.lineWidth`) && got[1].startsWith(`${pre}invalid opt.slices[0]`) && !got.join().includes('secret'), JSON.stringify(got))

                await k.change((opt) => {
                    k.Vue.set(opt, 'funLog', (msg) => msgs2.push(msg))
                    k.Vue.set(opt, 'backgroundColor', '#ff0000') //函數不計入change之比對, 以另一鍵等更新完成
                })
                assert.deepStrictEqual(touch(), [[], want])
                await k.change((opt) => {
                    k.Vue.delete(opt, 'debug')
                })
                assert.deepStrictEqual(touch(), [[], []])
            }
            finally {
                console.log = log
            }
            assert.deepStrictEqual(logs, []) //debug與funLog為已知之鍵
            k.vm.$destroy()

            //首次載入期間
            k = await createComp({ width: 800, height: 600, items: [hold('d.stl')], funLog: (msg) => msgs.push(msg) })
            await until(() => fs.count('d.stl') === 1, 'request')
            k.Vue.set(k.vm.opt, 'debug', true)
            fs.release('d.stl')
            await until(() => k.count('init') === 1, 'init')
            assert.deepStrictEqual(touch(), [want, []])
        }
        finally {
            getOptReader.resetWarned()
        }
    })

    it('[載-12] 起始下載中銷毀元件: 下載中斷, 其後不發事件; 監聽、計時器、未完成之下載皆為0', async function() {
        let timers = trackTimers()
        try {
            k = await createComp({ width: 800, height: 600, items: [hold('a.stl'), hold('b.stl'), hold('c.stl')] })
            await until(() => fs.count('a.stl') === 1 && fs.count('b.stl') === 1, 'request')
            let reg = globalThis.__plot3dFakes
            let els = [reg.webgl.at(-1).domElement, reg.css2d.at(-1).domElement]
            k.vm.$destroy()
            let n = k.events.length
            await until(() => fs.count('a.stl', 'aborted') === 1 && fs.count('b.stl', 'aborted') === 1, 'aborted')
            await k.tick()
            await k.tick()
            assert.strictEqual(fs.count('c.stl'), 0) //尚未開始者不再開始
            assert.strictEqual(fs.count(null, 'open'), 0)
            assert.deepStrictEqual(k.events.slice(n), [])
            assert.deepStrictEqual(els.map((e) => e.countListeners()), [0, 0])
            assert.strictEqual(timers.count(), 0)
        }
        finally {
            timers.restore()
        }
    })

    it('[載-12] 更新items之下載中銷毀元件: 下載中斷, 無殘留', async function() {
        let timers = trackTimers()
        try {
            k = await createComp({ width: 800, height: 600, items: [good('a')] })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            k.vm.opt.items = [hold('a.stl')]
            await until(() => fs.count('a.stl') === 1, 'request')
            let n = k.events.length
            k.vm.$destroy()
            await until(() => fs.count('a.stl', 'aborted') === 1, 'aborted')
            await k.tick()
            assert.deepStrictEqual(k.events.slice(n), [['dispose']])
            assert.strictEqual(fs.count(null, 'open'), 0)
            assert.strictEqual(timers.count(), 0)
        }
        finally {
            timers.restore()
        }
    })

    it('[載-12] 起始下載中連續更改items兩次: 前二次於變更當下即中止, 只出現最後一次之結果, init與loading各一次, 不發error', async function() {
        k = await createComp({ width: 800, height: 600, items: [hold('a.stl')] })
        await until(() => fs.count('a.stl') === 1, 'request a')
        k.vm.opt.items = [hold('b.stl')]
        await until(() => fs.count('b.stl') === 1, 'request b')
        assert.strictEqual(fs.count('a.stl', 'done'), 0)
        k.vm.opt.items = [good('c')]
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        await until(() => fs.count('a.stl', 'aborted') === 1 && fs.count('b.stl', 'aborted') === 1, 'aborted')
        assert.deepStrictEqual(labels(), ['c'])
        assert.deepStrictEqual(sum(), [['loading', true], ['init'], ['loading', false]])
        assert.strictEqual(k.count('dispose'), 0)
        assert.deepStrictEqual(globalThis.__plot3dFakes.webgl.slice(-3).map((v) => v.disposed), [true, true, false]) //前二次之圖台已釋放
    })

    it('[載-12] 更新items之下載中連續更改items兩次: 前二次中止, 只出現最後一次之結果, 不發error', async function() {
        k = await createComp({ width: 800, height: 600, items: [good('a')] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        k.events.length = 0
        k.vm.opt.items = [hold('a.stl')]
        await until(() => fs.count('a.stl') === 1, 'request a')
        k.vm.opt.items = [hold('b.stl')]
        await until(() => fs.count('b.stl') === 1, 'request b')
        await k.change((opt) => {
            opt.items = [good('c')]
        })
        await until(() => fs.count('a.stl', 'aborted') === 1 && fs.count('b.stl', 'aborted') === 1, 'aborted')
        assert.deepStrictEqual(labels(), ['c'])
        assert.strictEqual(k.count('error'), 0)
        assert.strictEqual(k.vm.loading, false)
    })

    it('[載-12] 更新items之下載中更改其他設定時不中止', async function() {
        k = await createComp({ width: 800, height: 600, items: [good('a')] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        k.vm.opt.items = [hold('b.stl')]
        await until(() => fs.count('b.stl') === 1, 'request')
        let { signal } = k.vm.loadItems.ac
        k.Vue.set(k.vm.opt, 'backgroundColor', '#ff0000')
        await k.tick()
        assert.strictEqual(signal.aborted, false)
        await k.change(() => fs.release('b.stl'))
        assert.strictEqual(signal.aborted, false)
        assert.deepStrictEqual(labels(), ['b.stl'])
        assert.strictEqual(k.count('error'), 0)
        assert.strictEqual(k.vm.loadItems, null)
        assert.strictEqual(globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString(), 'ff0000')
    })

    it('[載-12] 起始下載中再次呼叫init: 只有最後一次生效, 前一次之圖台已釋放而不發事件', async function() {
        k = await createComp({ width: 800, height: 600, items: [hold('a.stl')] })
        await until(() => fs.count('a.stl') === 1, 'request 1')
        let reg = globalThis.__plot3dFakes
        let first = reg.webgl.at(-1)
        let pm = k.vm.init()
        await until(() => fs.count('a.stl') === 2, 'request 2')
        assert.ok(first !== reg.webgl.at(-1))
        fs.release('a.stl')
        await pm
        await k.idle()
        assert.deepStrictEqual([k.count('init'), k.count('error')], [1, 0])
        assert.deepStrictEqual([first.disposed, reg.webgl.at(-1).disposed], [true, false])
        assert.deepStrictEqual(labels(), ['a.stl'])
    })

    //watchPlots, 記錄各圖台; most為任一時刻未釋放之圖台數之最大值
    let watchPlots = () => {
        let reg = globalThis.__plot3dFakes
        let n0 = { webgl: reg.webgl.length, css2d: reg.css2d.length, raf: reg.raf.length }
        let live = () => reg.webgl.slice(n0.webgl).filter((v) => !v.disposed).length
        let most = 0
        reg.webgl.push = function(...a) {
            let n = Array.prototype.push.apply(this, a)
            most = Math.max(most, live())
            return n
        }
        return {
            most: () => most,
            size: () => reg.webgl.length - n0.webgl,
            live,
            restore: () => {
                delete reg.webgl.push
            },

            //residue, 殘留: 畫布與標註層之DOM、其監聽、仍會登記下一幀之動畫迴圈、進行中之下載
            residue: () => {
                let els = [...reg.webgl.slice(n0.webgl), ...reg.css2d.slice(n0.css2d)].map((v) => v.domElement)
                let raf = 0
                for (let fun of new Set(reg.raf.slice(n0.raf))) {
                    let n = reg.raf.length
                    fun()
                    raf += reg.raf.length - n
                }
                return { panel: k.vm.$refs.panel ? k.vm.$refs.panel.children.length : k.panel.children.length, live: live(), listeners: els.reduce((s, e) => s + e.countListeners(), 0), raf, open: fs.count(null, 'open') }
            },
        }
    }
    let none = { panel: 0, live: 0, listeners: 0, raf: 0, open: 0 }

    it('[載-12] 載入中再次初始化(連續3次): 前一次之下載於呼叫當下即中止, 前一個圖台釋放後才建立下一個, 銷毀後無殘留', async function() {
        k = await createComp({ items: [] }) //先載入模組, 使下列起始之時機一致
        await until(() => k.count('init') === 1, 'init')
        k.vm.$destroy()
        let w = watchPlots()
        try {
            k = await createComp({ width: 800, height: 600, items: [hold('a.stl')] })
            await until(() => fs.count('a.stl') === 1, 'request 1')
            let pms = []
            for (let i = 2; i <= 4; i++) {
                let { signal } = k.vm.loadItems.ac
                assert.strictEqual(signal.aborted, false)
                pms.push(k.vm.init())
                assert.strictEqual(signal.aborted, true)
                await until(() => fs.count('a.stl') === i, `request ${i}`)
                await until(() => fs.count('a.stl', 'aborted') === i - 1, 'aborted')
                assert.deepStrictEqual([w.live(), k.panel.children.length], [1, 2])
            }

            //同一輪內連續呼叫者只有最後一次建立圖台
            let n = w.size()
            pms.push(k.vm.init(), k.vm.init(), k.vm.init())
            await until(() => fs.count('a.stl') === 5, 'request 5')
            assert.strictEqual(w.size(), n + 1)
            fs.release('a.stl')
            await Promise.all(pms) //被取代者亦須了結
            await k.idle()
            assert.deepStrictEqual([w.most(), w.live()], [1, 1])
            assert.deepStrictEqual([k.count('init'), k.count('error'), k.count('dispose'), k.vm.loading], [1, 0, 0, false])
            assert.deepStrictEqual(labels(), ['a.stl'])
            k.vm.$destroy()
            assert.deepStrictEqual(w.residue(), none)
        }
        finally {
            w.restore()
        }
    })

    it('[載-12] 載入後再次初始化: 前一個圖台於呼叫當下即釋放, 模型只有一份, 銷毀後無殘留', async function() {
        let w = watchPlots()
        try {
            k = await createComp({ width: 800, height: 600, items: [good('a')] })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            for (let i = 2; i <= 4; i++) {
                let first = k.vm.ev
                let pm = k.vm.init()
                assert.deepStrictEqual([w.live(), k.panel.children.length, k.vm.ev], [0, 0, null])
                await pm
                assert.ok(k.vm.ev !== null && k.vm.ev !== first)
                assert.deepStrictEqual([w.most(), w.live(), k.panel.children.length], [1, 1, 2])
                assert.deepStrictEqual([k.count('init'), k.count('error'), k.count('dispose'), k.vm.loading], [i, 0, 0, false]) //被取代者不發事件
                assert.deepStrictEqual(labels(), ['a'])
            }

            //給予之編號已不是現行者, 視為已被取代而不動作
            let ev = k.vm.ev
            await k.vm.init(-1)
            assert.ok(k.vm.ev === ev)
            assert.deepStrictEqual([w.size(), w.live()], [4, 1])

            //其後之設定照常套用於現有之圖台
            await k.change((opt) => k.Vue.set(opt, 'backgroundColor', '#ff0000'))
            k.vm.ev.render()
            assert.strictEqual(globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString(), 'ff0000')
            assert.strictEqual(w.size(), 4)
            k.vm.$destroy()
            assert.deepStrictEqual(w.residue(), none)
        }
        finally {
            w.restore()
        }
    })

    it('[載-12] 銷毀後再次初始化: 圖台釋放(dispose)後可重新建立; 元件銷毀後不再建立, 載入中銷毀者亦同', async function() {
        let w = watchPlots()
        try {
            k = await createComp({ width: 800, height: 600, items: [good('a')] })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()

            //dispose()後隨即初始化, 與釋放完成後才初始化
            k.vm.dispose()
            await k.vm.init()
            assert.deepStrictEqual([w.most(), w.live(), w.size(), k.count('init')], [1, 1, 2, 2])
            k.vm.dispose()
            await until(() => k.vm.ev === null, 'dispose')
            assert.deepStrictEqual(w.residue(), none)
            await k.vm.init()
            await new Promise((resolve) => setTimeout(resolve, 5)) //越過dispose()之延後釋放, 新圖台不受影響
            assert.deepStrictEqual([w.most(), w.live(), w.size(), k.count('init')], [1, 1, 3, 3])
            assert.deepStrictEqual(labels(), ['a'])

            //元件銷毀後
            k.vm.$destroy()
            await k.vm.init()
            assert.deepStrictEqual([w.size(), w.residue()], [3, none])

            //載入中呼叫init後隨即銷毀元件
            k = await createComp({ width: 800, height: 600, items: [hold('b.stl')] })
            await until(() => fs.count('b.stl') === 1, 'request')
            let pm = k.vm.init()
            k.vm.$destroy()
            await pm
            await until(() => fs.count('b.stl', 'aborted') === 1, 'aborted')
            await k.tick()
            assert.deepStrictEqual([w.size(), w.most(), w.residue()], [4, 1, none])
            assert.strictEqual(fs.count('b.stl'), 1)
        }
        finally {
            w.restore()
        }
    })

    it('[載-12] 於loading事件內再次初始化或銷毀元件者, 被取代之該次不建立圖台', async function() {
        let w = watchPlots()
        let onceLoading = (fun) => {
            let h = (b) => {
                if (b) {
                    k.vm.$off('loading', h)
                    fun()
                }
            }
            k.vm.$on('loading', h)
        }
        try {
            k = await createComp({ width: 800, height: 600, items: [good('a')] })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()

            //再次初始化: 只多建立一個圖台
            let pm = null
            onceLoading(() => {
                pm = k.vm.init()
            })
            await k.vm.init()
            await pm
            assert.deepStrictEqual([w.size(), w.most(), w.live(), k.count('init'), k.vm.loading], [2, 1, 1, 2, false])
            assert.deepStrictEqual(labels(), ['a'])

            //銷毀元件: 不再建立
            onceLoading(() => {
                k.vm.$destroy()
            })
            await k.vm.init()
            assert.deepStrictEqual([w.size(), w.most(), w.residue()], [2, 1, none])
        }
        finally {
            w.restore()
        }
    })

    it('[載-12][敗-5] 前一次建立失敗者不影響再次初始化', async function() {
        let reg = globalThis.__plot3dFakes
        let log = console.log
        console.log = () => {}
        try {
            reg.errWebgl = new Error('no webgl')
            k = await createComp({ width: 800, height: 600, items: [good('a')] })
            await until(() => k.count('error') === 1, 'error')
            reg.errWebgl = null
            await k.vm.init()
            assert.deepStrictEqual([k.count('init'), k.count('error'), k.vm.loading], [1, 1, false])
            assert.deepStrictEqual(labels(), ['a'])
        }
        finally {
            reg.errWebgl = null
            console.log = log
        }
    })

    it('[載-12] 下載中更改其他設定時不中止', async function() {
        k = await createComp({ width: 800, height: 600, items: [hold('a.stl')] })
        await until(() => fs.count('a.stl') === 1, 'request')
        k.Vue.set(k.vm.opt, 'backgroundColor', '#ff0000')
        await k.tick()
        fs.release('a.stl')
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        assert.deepStrictEqual(labels(), ['a.stl'])
        assert.strictEqual(fs.count('a.stl', 'aborted'), 0)
        assert.strictEqual(globalThis.__plot3dFakes.webgl.at(-1).scene.background.getHexString(), 'ff0000')
    })

})
