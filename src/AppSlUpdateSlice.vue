<template>
    <div>

        <div class="bkh">
            <div style="font-size:1.5rem;">updateSlice</div>
            <a href="//yuda-lyu.github.io/w-threejs-vue/examples/ex-AppSlUpdateSlice.html" target="_blank" class="item-link">example</a>
            <a href="//github.com/yuda-lyu/w-threejs-vue/blob/master/docs/examples/ex-AppSlUpdateSlice.html" target="_blank" class="item-link">code</a>
        </div>

        <div class="bkp">

            <div v-if="!loading">
                <button style="margin:0px 3px 3px 0px;" @click="move(-5)">move -5</button>
                <button style="margin:0px 3px 3px 0px;" @click="move(5)">move +5</button>
                <button style="margin:0px 3px 3px 0px;" @click="call('updateSlice','main',{pos:null})">back to center</button>
                <button style="margin:0px 3px 3px 0px;" @click="call('addSlice',{type:'y'})">add y slice</button>
                <button style="margin:0px 3px 3px 0px;" @click="removeLast()">remove last slice</button>
            </div>


            <div style="display:flex; padding-bottom:40px; overflow-x:auto;">

                <div style="position:relative;">
                    <WThreejsVue
                        ref="thr"
                        :opt="opt"
                        @init="loading=false"
                        @change-slices="changeSlices"
                    ></WThreejsVue>
                </div>

                <div style="padding:0px 20px;">

                    <div :style="`border:1px solid #ddd; width:590px; min-width:590px; height:${opt.height}px; overflow-y:auto;`">
                        <div style="padding-left:5px;">
                            <div id="optjson" style="font-size:10pt;"></div>
                        </div>
                    </div>

                    <div style="width:590px; min-width:590px; font-size:10pt;">
                        <div v-for="(v,k) in action" :key="k">change-slices: {{v}}</div>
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
                    { id: 'main', type: 'x' },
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
        call: function(name, ...args) {
            let vo = this
            let inst = vo.$refs.thr.getInst()
            return inst[name](...args)
        },
        move: function(d) {
            let vo = this
            let slice = vo.call('getSlices').find((v) => v.id === 'main')
            if (slice) {
                vo.call('updateSlice', 'main', { pos: slice.pos + d })
            }
        },
        removeLast: function() {
            let vo = this
            let slices = vo.call('getSlices')
            if (slices.length > 0) {
                vo.call('removeSlice', slices[slices.length - 1].id)
            }
        },
        changeSlices: function(slices) {
            let vo = this
            vo.action.push(slices.map((v) => `${v.name}: ${v.pos}`).join(', '))
        },
    },
}
</script>

<style>
</style>
