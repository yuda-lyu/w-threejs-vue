<template>
    <div class="w-threejs-slice-num">

        <input
            ref="range"
            type="range"
            :aria-label="name"
            :min="range[0]"
            :max="range[1]"
            :step="step"
            :value="value===null?range[0]:value"
            @input="onRange"
            v-if="range!==null"
        />

        <input
            ref="text"
            class="w-threejs-slice-input"
            type="number"
            step="any"
            :aria-label="name"
            :value="draft===null?text:draft"
            @input="(e)=>{draft=e.target.value}"
            @blur="commit"
            @keydown="onKeydown"
        />

        <span class="w-threejs-slice-unit" v-if="unit!==''">{{unit}}</span>

    </div>
</template>

<script>
import isenum from 'wsemi/src/isenum.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import domDragPointer from 'wsemi/src/domDragPointer.mjs'
import { clamp, clean } from '../../js/slicePanelCalc.mjs'
import watchEsc from '../../js/watchEsc.mjs'


//數字欄, 可附滑桿. 輸入有效者於Enter或失焦時以input發出; 無效者還原為現值, 不留下與實際不同之文字
//滑桿以指標拖曳者, 過程發drag, 放開時發drag-end, 中途按Esc或被系統取消者發drag-cancel
export default {
    props: {
        value: { //現值, 未定者為null
            type: Number,
            default: null,
        },
        name: { //讀屏名稱
            type: String,
            required: true,
        },
        step: {
            type: Number,
            required: true,
        },
        limits: { //有效範圍, 鍵同isenum(min、max)
            type: Object,
            default: () => ({}),
        },
        isInt: {
            type: Boolean,
            default: false,
        },
        range: { //滑桿範圍[小,大], null為不顯示滑桿
            type: Array,
            default: null,
        },
        unit: {
            type: String,
            default: '',
        },
    },
    data: function() {
        return {
            draft: null, //輸入中之文字, null為無
            drag: '', //滑桿之拖曳狀態: ''為指標未按住, 'press'為已按下, 'move'為已移動, 'cancel'為已取消而尚未放開
        }
    },
    computed: {

        text: function() {
            return this.value === null ? '' : String(this.value)
        },

    },
    created: function() {
        this.unwatchEsc = () => {}
    },
    mounted: function() {
        let vo = this
        vo.dp = domDragPointer(vo.$el, { canPress: (e) => e.target === vo.$refs.range, cancelTouchMove: false }) //只用以辨識按下至結束, 滑桿之移動由瀏覽器處理
        vo.dp.on('press', () => {
            vo.drag = 'press'
            vo.unwatchEsc = watchEsc(vo.cancelRange)
        })
        vo.dp.on('free', ({ reason }) => {
            if (reason === 'cancel') {
                vo.cancelRange()
            }
            vo.endRange()
        })
    },
    beforeDestroy: function() {
        this.dp.clear()
        this.endRange()
    },
    methods: {

        onRange: function(e) {
            let vo = this
            let v = Number(e.target.value)
            if (vo.drag === '') { //鍵盤, 每次即為一次完整之更改
                vo.$emit('input', v)
            }
            else if (vo.drag !== 'cancel') {
                vo.drag = 'move'
                vo.$emit('drag', v)
            }
        },

        endRange: function() {
            let vo = this
            let isMove = vo.drag === 'move'
            vo.unwatchEsc()
            vo.drag = ''
            if (isMove) {
                vo.$emit('drag-end')
            }
            vo.resetRange()
        },

        //cancelRange, 取消拖曳, 至放開前不再作用
        cancelRange: function() {
            let vo = this
            let isMove = vo.drag === 'move'
            vo.drag = 'cancel'
            if (isMove) {
                vo.$emit('drag-cancel')
            }
            vo.resetRange()
        },

        //resetRange, 滑桿回到現值; 現值未變時Vue不改寫, 故直接給
        resetRange: function() {
            let vo = this
            vo.$nextTick(() => {
                if (vo.$refs.range) {
                    vo.$refs.range.value = vo.value === null ? vo.range[0] : vo.value
                }
            })
        },

        //commit, 確認輸入中之文字
        commit: function() {
            let vo = this
            if (vo.draft === null) {
                return
            }
            let v = vo.draft
            let isValid = vo.isInt ? iseint(v, vo.limits) : isenum(v, vo.limits)
            if (isValid && Number(v) !== vo.value) {
                vo.$emit('input', Number(v))
            }
            vo.resetText()
        },

        //resetText, 結束輸入並使欄位文字回到現值; 瀏覽器認為不是數字之輸入讀得空字串, Vue比對不出差異, 故直接改寫
        resetText: function() {
            let vo = this
            vo.draft = null
            vo.$nextTick(() => {
                if (vo.$refs.text && vo.draft === null) {
                    vo.$refs.text.value = ''
                    vo.$refs.text.value = vo.text
                }
            })
        },

        onKeydown: function(e) {
            let vo = this
            if (e.isComposing) {
                return
            }
            if (e.key === 'Enter') {
                vo.commit()
                vo.resetText()
            }
            else if (e.key === 'Escape' && vo.draft !== null) { //只取消輸入, 上層不再處理
                e.stopPropagation()
                e.preventDefault()
                vo.resetText()
            }
            else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                let from = vo.draft !== null && isenum(vo.draft) ? Number(vo.draft) : vo.value
                if (from !== null) {
                    let { min = -Infinity, max = Infinity } = vo.limits
                    vo.draft = String(clamp(clean(from + (e.key === 'ArrowUp' ? vo.step : -vo.step)), [min, max]))
                    vo.commit()
                }
            }
        },

    },
}
</script>
