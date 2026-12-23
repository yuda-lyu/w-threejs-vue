import assert from 'assert'
import fs from 'fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'url'


//元件層之數值設定(寬高、選單位移、圖例高度): 只取WThreejsVue.vue之<script>, 直接呼叫computed與method
//規則帳本對應: sgud/rule/rulebook.md 之 R10

let urlVue = new URL('../src/components/WThreejsVue.vue', import.meta.url).href

registerHooks({
    load(url, context, nextLoad) {
        if (url.endsWith('.vue')) {
            let source = 'export default {}' //子元件以空物件代替
            if (url === urlVue) {
                let s = fs.readFileSync(fileURLToPath(url), 'utf8')
                source = s.slice(s.indexOf('<script>') + '<script>'.length, s.lastIndexOf('</script>'))
            }
            return { format: 'module', source, shortCircuit: true }
        }
        return nextLoad(url, context)
    },
})


describe('WThreejsVue 之數值設定', function() {

    let C = null
    before(async function() {
        C = (await import(urlVue)).default
    })

    let invalid = [undefined, null, NaN, Infinity, -Infinity, 'Infinity', '0x10', '12abc', '', ' ', '1e400', true, {}, [], [5]]

    it('width、height: 大於等於0之數(數字字串照收), 其餘與未給皆為0', function() {
        for (let [key, computed] of [['width', 'widthInp'], ['height', 'heightInp']]) {
            let get = (v) => C.computed[computed].call({ opt: { [key]: v } })
            for (let v of [...invalid, -1, -0.001, '-5']) {
                assert.strictEqual(get(v), 0, `${key}(${String(v)})`)
            }
            for (let [v, want] of [[0, 0], [800, 800], ['600', 600], [12.5, 12.5], [' 7 ', 7]]) {
                assert.strictEqual(get(v), want, `${key}(${v})`)
            }
            assert.strictEqual(C.computed[computed].call({ opt: {} }), 0)
        }
    })

    it('menuYShift: 有限數(可為負), 其餘為0', function() {
        let get = (v) => C.computed.menuYShiftInp.call({ opt: { menuYShift: v } })
        for (let v of invalid) {
            assert.strictEqual(get(v), 0, String(v))
        }
        for (let [v, want] of [[-20, -20], ['15', 15], [0, 0], [3.5, 3.5]]) {
            assert.strictEqual(get(v), want, String(v))
        }
    })

    it('legendHeight、legendHeightMax: 大於0之數才套用樣式', function() {
        let style = (opt) => {
            let vm = { opt, useLegendBackgroundColor: '', useLegendHeight: 'x' }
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

})
