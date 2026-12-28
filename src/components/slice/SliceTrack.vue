<template>
    <div class="w-threejs-slice-track">
        <div class="w-threejs-slice-axis">

            <div class="w-threejs-slice-track-line"></div>

            <template v-if="slice.num>0&&marks.length===2">
                <div
                    class="w-threejs-slice-track-range"
                    :style="`left:${Math.min(marks[0].left,marks[1].left)}%; width:${Math.abs(marks[1].left-marks[0].left)}%;`"
                ></div>
                <div
                    class="w-threejs-slice-track-part"
                    :key="`part:${i}`"
                    :style="`left:${left}%;`"
                    v-for="(left,i) in parts"
                ></div>
            </template>

            <div
                :class="['w-threejs-slice-mark',`w-threejs-slice-mark-${mark.key}`]"
                role="slider"
                :key="mark.key"
                :style="`left:${mark.left}%;`"
                :tabindex="tabindex"
                :aria-label="mark.name"
                :aria-valuemin="mark.limits[0]"
                :aria-valuemax="mark.limits[1]"
                :aria-valuenow="mark.value"
                data-w-threejs-slice-drag="mark"
                :data-key="mark.key"
                v-for="mark in marks"
                @keydown="(e)=>onKeydown(e,mark)"
            ></div>

        </div>
    </div>
</template>

<script>
import { clamp, clean, getStep, getTrackRange, getRatio, getMarks, getLimits, getMovePatch } from '../../js/slicePanelCalc.mjs'


//位置軌道: 單一剖面有1個標記, 等分剖面有起點與終點2個標記; 以指標拖曳者由SlicePanel處理
export default {
    inject: ['panel'],
    props: {
        slice: {
            type: Object,
            required: true,
        },
        tabindex: {
            type: Number,
            required: true,
        },
    },
    computed: {

        infor: function() {
            let vo = this
            return getMarks(vo.slice, vo.panel.bounds)
        },

        marks: function() {
            let vo = this
            let { slice, panel } = vo
            let names = { from: ` ${panel.texts.splitFrom}`, to: ` ${panel.texts.splitTo}` }
            return vo.infor.marks.map(({ key, value }) => ({
                key,
                value,
                left: vo.toLeft(value),
                limits: getLimits(slice, key, panel.bounds),
                name: `${slice.name}${names[key] || ''}`,
            }))
        },

        parts: function() {
            return this.infor.parts.map(this.toLeft)
        },

    },
    methods: {

        toLeft: function(v) {
            return getRatio(v, getTrackRange(this.slice.type, this.panel.bounds)) * 100
        },

        onKeydown: function(e, mark) {
            let vo = this
            let { slice, panel } = vo
            if (e.altKey || e.ctrlKey || e.metaKey) {
                return
            }
            let step = getStep(panel.bounds)
            let d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]
            let v
            if (d) {
                v = clean(mark.value + d * (e.shiftKey && Math.abs(d) === 1 ? 10 : 1) * step)
            }
            else if (e.key === 'Home' || e.key === 'End') {
                v = mark.limits[e.key === 'Home' ? 0 : 1]
            }
            else {
                return
            }
            e.preventDefault()
            e.stopPropagation()
            v = clamp(v, mark.limits)
            if (v !== mark.value) {
                panel.act((ctl) => ctl.updateSlice(slice.id, getMovePatch(slice, mark.key, v, panel.bounds)))
            }
        },

    },
}
</script>
