<template>
    <div>

        <div class="bkh">
            <div style="font-size:1.5rem;">slicePanel</div>
            <a href="//yuda-lyu.github.io/w-threejs-vue/examples/ex-AppSlSlicePanel.html" target="_blank" class="item-link">example</a>
            <a href="//github.com/yuda-lyu/w-threejs-vue/blob/master/docs/examples/ex-AppSlSlicePanel.html" target="_blank" class="item-link">code</a>
        </div>

        <div class="bkp">

            <div>
                <button style="margin:0px 3px 3px 0px;" @click="opt.useSlice=true">show panel</button>
                <button style="margin:0px 3px 3px 0px;" @click="opt.useSlice=false">hide panel</button>
                <button style="margin:0px 3px 3px 0px;" @click="opt.sliceTheme='dark'">dark theme</button>
                <button style="margin:0px 3px 3px 0px;" @click="opt.sliceTheme='light'">light theme</button>
            </div>


            <div style="display:flex; padding-bottom:40px; overflow-x:auto;">

                <div style="position:relative;">
                    <WThreejsVue
                        :opt="opt"
                        @change-slices="changeSlices"
                        @change-slice-panel="changeSlicePanel"
                    ></WThreejsVue>
                </div>

                <div style="padding:0px 20px;">

                    <div :style="`border:1px solid #ddd; width:590px; min-width:590px; height:${opt.height}px; overflow-y:auto;`">
                        <div style="padding-left:5px;">
                            <div id="optjson" style="font-size:10pt;"></div>
                        </div>
                    </div>

                    <div style="width:590px; min-width:590px; font-size:10pt;">
                        <div v-for="(v,k) in action" :key="k">{{v}}</div>
                    </div>

                </div>

            </div>

        </div>

    </div>
</template>

<script>
import WThreejsVue from './components/WThreejsVue.vue'
import jv from 'w-jsonview-tree'

export default {
    components: {
        WThreejsVue,
    },
    data: function() {
        return {
            'opt': {
                width: 1000,
                height: 700,
                items: [
                    {
                        url: 'https://cdn.jsdelivr.net/npm/w-demores/res/model/stl/3d_wheel-hub.stl',
                        name: 'Wheel Hub',
                        color: 'rgba(214, 92, 92, 0.9)',
                    },
                    {
                        url: 'https://cdn.jsdelivr.net/npm/w-demores/res/model/stl/3d_ushape-connector.stl',
                        name: 'Ushape Connector',
                        color: 'rgba(214, 214, 92, 0.9)',
                    },
                ],
                useSlice: true,
                sliceTheme: 'dark',
                slices: [
                    { id: 'x', type: 'x' },
                    { id: 'y', type: 'y', num: 3 },
                    { id: 'line', type: 'line', visible: false },
                ],
            },
            'action': [
            ],
        }
    },
    mounted: function() {
        let vo = this
        vo.showOptJson()
    },
    watch: {
        opt: {
            handler: function() {
                let vo = this
                vo.showOptJson()
            },
            deep: true,
        },
    },
    methods: {
        showOptJson: function() {
            let vo = this
            jv(vo.opt, document.querySelector('#optjson'), { expanded: true })
        },
        changeSlices: function(slices, msg) {
            let vo = this
            if (msg.done) { //拖曳過程者為false, 可只於放開時存檔
                vo.action.push(`change-slices: ${slices.map((v) => v.name).join(', ')}`)
            }
        },
        changeSlicePanel: function(msg) {
            let vo = this
            vo.opt.useSlice = msg.show //面板狀態不寫回opt, 要以opt再次切換者自行同步
            vo.action.push(`change-slice-panel: ${JSON.stringify(msg)}`)
        },
    },
}
</script>

<style>
</style>
