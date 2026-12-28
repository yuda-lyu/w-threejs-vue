<template>
    <input
        class="w-threejs-slice-input w-threejs-slice-input-name"
        type="text"
        :aria-label="name"
        :value="draft===null?value:draft"
        @input="onInput"
        @blur="commit"
        @keydown="onKeydown"
    />
</template>

<script>
//剖面名稱之輸入欄: Enter或失焦確定(input), Esc取消; 空白或與現值相同者不發出. Enter與Esc之後另發done, 供呼叫端移動焦點
let numMax = 60 //至多字數


let cut = (v) => [...v].slice(0, numMax).join('')


export default {
    props: {
        value: {
            type: String,
            required: true,
        },
        name: { //讀屏名稱
            type: String,
            required: true,
        },
    },
    data: function() {
        return {
            draft: null, //輸入中之文字, null為無
        }
    },
    methods: {

        onInput: function(e) {
            let vo = this
            let v = e.target.value
            if (!e.isComposing && cut(v) !== v) { //組字中不截, 確定時再截
                v = cut(v)
                e.target.value = v
            }
            vo.draft = v
        },

        commit: function() {
            let vo = this
            let v = vo.draft === null ? '' : cut(vo.draft.trim())
            vo.draft = null
            if (v !== '' && v !== vo.value) {
                vo.$emit('input', v)
            }
        },

        onKeydown: function(e) {
            let vo = this
            if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) {
                return
            }
            if (e.key === 'Escape' && !vo.$listeners.done && vo.draft === null) { //沒有可取消者, 交由上層
                return
            }
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Enter') {
                vo.commit()
            }
            vo.draft = null
            vo.$emit('done')
        },

    },
}
</script>
