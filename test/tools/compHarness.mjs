//於Node內執行真WThreejsVue元件之harness: 真Vue與元件之<script>, 內部之plot3d為plot3dHarness載入者(只換WebGL等替身); 不編譯template, 子元件以空物件代替
import fs from 'fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'url'
import { loadPlot3d, until, urlPlot3dHarness } from './plot3dHarness.mjs'
import { FakeElement } from './plot3dFakeDom.mjs'


let urlVue = new URL('../../src/components/WThreejsVue.vue', import.meta.url).href

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (context.parentURL === urlVue && specifier === '../js/plot3d.mjs') {
            return { url: urlPlot3dHarness, shortCircuit: true }
        }
        return nextResolve(specifier, context)
    },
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


//loadComp, 取元件之選項物件
let loadComp = async () => {
    await loadPlot3d()
    return (await import(urlVue)).default
}


//createComp, 建立元件實例並給圖台之替身元素; events依序記錄元件發出之事件
let createComp = async (opt = {}) => {
    let C = await loadComp()
    let Vue = (await import('vue')).default
    Vue.config.productionTip = false
    Vue.config.devtools = false
    let panel = new FakeElement('div')
    panel.clientWidth = 800
    panel.clientHeight = 600
    let events = []
    let vm = new Vue({
        ...C,
        directives: {},
        render: (h) => h('div'),
        propsData: { opt: Vue.observable(opt) },
        beforeCreate() {
            let emit = this.$emit
            this.$emit = function(name, ...args) {
                events.push([name, ...args])
                return emit.call(this, name, ...args)
            }
        },
    })
    vm.$refs.panel = panel
    let count = (name) => events.filter((e) => e[0] === name).length

    //idle, 等元件之更新流程全部結束(去抖佇列已執行且無進行中者)
    let idle = async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
        await until(() => !vm.syncRunning && !vm.syncPending, 'syncRunning')
    }

    //change, 執行改opt之函數並等元件套用完成(以optTemp與現值相同為準)
    let change = async (fun) => {
        fun(vm.opt)
        await until(() => !vm.syncRunning && !vm.syncPending && JSON.stringify(vm.optTemp) === JSON.stringify(vm.opt), 'change')
    }

    //tick, 越過全部微任務(含Vue之更新與微任務重繪)
    let tick = () => new Promise((resolve) => setTimeout(resolve, 0))

    return { C, Vue, vm, panel, events, count, idle, change, tick }
}


export {
    loadComp,
    createComp
}
