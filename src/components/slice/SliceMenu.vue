<template>
    <WPopup
        v-model="show"
        displayType="line"
        :placement="placement"
        :borderRadius="4"
        :textColor="panel.colors.text"
        :backgroundColor="panel.colors.headBackground"
        :outlineColorFocus="panel.colors.focus"
        :triggerTabindex="null"
        :labelContent="panel.labelPopup"
    >

        <template v-slot:trigger>
            <button
                ref="btn"
                type="button"
                class="w-threejs-slice-btn w-threejs-slice-btn-label"
                aria-haspopup="menu"
                :aria-expanded="String(show)"
                :aria-label="name===label?name:`${name}: ${label}`"
            >
                <span>{{label}}</span>
                <WIcon
                    :icon="mdiMenuDown"
                    :size="18"
                    color="currentColor"
                    colorHover="currentColor"
                ></WIcon>
            </button>
        </template>

        <template v-slot:content>
            <div
                class="w-threejs-slice-menu"
                role="menu"
                :aria-label="name"
                :style="panel.vars"
                @keydown="onKeydown"
            >
                <button
                    type="button"
                    role="menuitemradio"
                    :class="['w-threejs-slice-menu-item',item.value===value?'w-threejs-slice-menu-item-active':'']"
                    :aria-checked="String(item.value===value)"
                    :key="item.value"
                    v-for="item in items"
                    @click="pick(item)"
                >{{item.text}}</button>
            </div>
        </template>

    </WPopup>
</template>

<script>
import { mdiMenuDown } from '@mdi/js/mdi.js'
import WIcon from 'w-component-vue/src/components/WIcon.vue'
import WPopup from 'w-component-vue/src/components/WPopup.vue'


//剖面面板之單選選單(停駐角落、切除側)
export default {
    components: {
        WIcon,
        WPopup,
    },
    inject: ['panel'],
    props: {
        items: { //各選項{ value, text }
            type: Array,
            required: true,
        },
        value: {
            type: String,
            required: true,
        },
        name: { //選單名稱
            type: String,
            required: true,
        },
        label: { //按鈕文字
            type: String,
            required: true,
        },
        placement: {
            type: String,
            default: 'bottom-end',
        },
    },
    data: function() {
        return {
            mdiMenuDown,
            show: false,
        }
    },
    methods: {

        pick: function(item) {
            let vo = this
            vo.show = false //開合只由show決定, 不另用插槽所給之收起函數(兩者作用相同)
            vo.$refs.btn.focus() //所按之選項隨彈窗移除, 焦點交回按鈕
            if (item.value !== vo.value) {
                vo.$emit('input', item.value)
            }
        },

        onKeydown: function(e) {
            let d = { ArrowDown: 1, ArrowUp: -1 }[e.key]
            if (d) {
                e.preventDefault()
                let eles = [...e.currentTarget.children]
                let i = eles.indexOf(document.activeElement)
                eles[(i + d + eles.length) % eles.length].focus()
            }
        },

    },
}
</script>
