<template>
    <WTooltip
        :editable="tooltip!==''"
        :triggerTabindex="null"
        :outlineColorFocus="panel.colors.focus"
    >

        <template v-slot:trigger>
            <button
                type="button"
                :class="['w-threejs-slice-btn',active?'w-threejs-slice-btn-active':'',label!==''?'w-threejs-slice-btn-label':'']"
                :tabindex="tabindex"
                :aria-label="name"
                :title="title===''?null:title"
                v-bind="aria"
                @click="$emit('click')"
            >
                <WIcon
                    :icon="icon"
                    :size="18"
                    color="currentColor"
                    colorHover="currentColor"
                ></WIcon>
                <span v-if="label!==''">{{label}}</span>
            </button>
        </template>

        <template v-slot:content>
            <div class="w-threejs-slice-tooltip">{{tooltip}}</div>
        </template>

    </WTooltip>
</template>

<script>
import WIcon from 'w-component-vue/src/components/WIcon.vue'
import WTooltip from 'w-component-vue/src/components/WTooltip.vue'


//剖面面板之圖示按鈕: 提示擇一以tooltip(提示窗)或title(瀏覽器提示)給; name為讀屏名稱
export default {
    components: {
        WIcon,
        WTooltip,
    },
    inject: ['panel'],
    props: {
        icon: {
            type: String,
            required: true,
        },
        name: {
            type: String,
            required: true,
        },
        tooltip: {
            type: String,
            default: '',
        },
        title: {
            type: String,
            default: '',
        },
        label: { //圖示右側之文字
            type: String,
            default: '',
        },
        active: {
            type: Boolean,
            default: false,
        },
        tabindex: {
            type: Number,
            default: 0,
        },
        aria: { //其他屬性, 例如{ 'aria-pressed': 'true' }
            type: Object,
            default: () => ({}),
        },
    },
}
</script>
