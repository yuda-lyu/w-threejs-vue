<template>
    <div>

        <div class="bkh">
            <div style="font-size:1.5rem;">sliceClip</div>
            <a href="//yuda-lyu.github.io/w-threejs-vue/examples/ex-AppSlSliceClip.html" target="_blank" class="item-link">example</a>
            <a href="//github.com/yuda-lyu/w-threejs-vue/blob/master/docs/examples/ex-AppSlSliceClip.html" target="_blank" class="item-link">code</a>
        </div>

        <div class="bkp">

            <div v-if="!loading">
                <button style="margin:0px 3px 3px 0px;" @click="setSlices([{type:'x',clip:'none'}])">clip: 'none'</button>
                <button style="margin:0px 3px 3px 0px;" @click="setSlices([{type:'x',clip:'positive'}])">clip: 'positive'</button>
                <button style="margin:0px 3px 3px 0px;" @click="setSlices([{type:'x',clip:'negative'}])">clip: 'negative'</button>
                <button style="margin:0px 3px 3px 0px;" @click="setSlices([{type:'x',clip:'positive'},{type:'y',clip:'negative'}])">clip by 2 slices</button>
            </div>


            <div style="display:flex; padding-bottom:40px; overflow-x:auto;">

                <div style="position:relative;">
                    <WThreejsVue
                        ref="thr"
                        :opt="opt"
                        @init="loading=false"
                    ></WThreejsVue>
                </div>

                <div style="padding:0px 20px;">

                    <div :style="`border:1px solid #ddd; width:590px; min-width:590px; height:${opt.height}px; overflow-y:auto;`">
                        <div style="padding-left:5px;">
                            <div id="optjson" style="font-size:10pt;"></div>
                        </div>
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
            'loading': true,
            'opt': {
                width: 800,
                height: 600,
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
                slices: [
                    { type: 'x', clip: 'positive' },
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
        setSlices: function(v) {
            let vo = this
            vo.$set(vo.opt, 'slices', v)
        },
    },
}
</script>

<style>
</style>
