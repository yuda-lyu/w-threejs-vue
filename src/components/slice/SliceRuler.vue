<template>
    <div
        class="w-threejs-slice-ruler"
        :title="tip"
        @dblclick="onDblclick"
    >
        <div
            ref="box"
            class="w-threejs-slice-axis"
            v-domresize="{event:'resize',sync:true}"
            @domresize="resize"
        >
            <template v-for="tick in ticks">
                <div
                    class="w-threejs-slice-tick"
                    :key="`t:${tick.text}`"
                    :style="`left:${tick.x}px;`"
                    :data-value="tick.value"
                ></div>
                <div
                    class="w-threejs-slice-tick-text"
                    :key="`s:${tick.text}`"
                    :style="`left:${tick.xText}px;`"
                >{{tick.text}}</div>
            </template>
        </div>
        <span
            ref="probe"
            style="position:absolute; visibility:hidden; white-space:nowrap;"
            aria-hidden="true"
        ></span>
    </div>
</template>

<script>
import domResize from 'w-component-vue/src/js/domResize.mjs'
import { clamp, getStep, snapTo, getTrackRange, getPlaceAt, pickTicks } from '../../js/slicePanelCalc.mjs'


//群組之共用刻度: 與各列之位置軌道對齊, 雙擊處新增單一剖面
export default {
    directives: {
        domresize: domResize(),
    },
    inject: ['panel'],
    props: {
        type: {
            type: String,
            required: true,
        },
    },
    data: function() {
        return {
            width: 0,
        }
    },
    mounted: function() {
        this.resize()
    },
    computed: {

        range: function() {
            return getTrackRange(this.type, this.panel.bounds)
        },

        ticks: function() {
            let vo = this
            return pickTicks(vo.range, vo.width, vo.measure, 8) //8為軌道兩端之留白, 見樣式w-threejs-slice-axis
        },

        tip: function() {
            let { texts } = this.panel
            return this.type === 'line' ? `${texts.shiftTip}\n${texts.rulerTip}` : texts.rulerTip
        },

    },
    methods: {

        resize: function() {
            let vo = this
            vo.width = vo.$refs.box.clientWidth
        },

        //measure, 文字寬度, 取整避免與畫面差不到1px; 由元素量得: 頁面未指定字型時, 瀏覽器依語系選用之字型與其所報之字型名稱不同, 以畫布量得者偏小
        measure: function(text) {
            let { probe } = this.$refs
            probe.textContent = text
            let { width } = probe.getBoundingClientRect()
            probe.textContent = ''
            return Math.ceil(width)
        },

        onDblclick: function(e) {
            let vo = this
            if (vo.range === null) {
                return
            }
            let [lo, hi] = vo.range
            let { left, width } = vo.$refs.box.getBoundingClientRect()
            let v = lo + clamp((e.clientX - left) / width, [0, 1]) * (hi - lo)
            v = clamp(snapTo(v, getStep(vo.panel.bounds)), vo.range)
            vo.panel.add({ type: vo.type, ...getPlaceAt(vo.type, v, vo.panel.bounds) })
        },

    },
}
</script>
