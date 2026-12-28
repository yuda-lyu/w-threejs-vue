<template>
    <div
        :class="['w-threejs-slice-item',isMoving?'w-threejs-slice-item-moving':'']"
        role="rowgroup"
        :style="shift===0?null:`transform:translateY(${shift}px);`"
        :data-w-threejs-slice-id="slice.id"
        @focusin="onFocusin"
        @focusout="onFocusout"
        @keydown="onKeydown"
    >

        <div
            ref="row"
            :class="['w-threejs-slice-row',panel.isWide?'w-threejs-slice-row-wide':'',slice.visible?'':'w-threejs-slice-row-hidden']"
            role="row"
            :tabindex="isCurrent?0:-1"
            :aria-label="slice.name"
            data-part="row"
        >

            <div
                class="w-threejs-slice-cell w-threejs-slice-cell-grip"
                role="gridcell"
            >
                <div
                    ref="grip"
                    class="w-threejs-slice-grip"
                    role="button"
                    :tabindex="tabindex"
                    :title="texts.move"
                    :aria-label="texts.move"
                    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                    data-w-threejs-slice-drag="grip"
                    data-part="grip"
                >
                    <WIcon
                        :icon="mdiDragVertical"
                        :size="18"
                        color="currentColor"
                        colorHover="currentColor"
                    ></WIcon>
                </div>
            </div>

            <div
                class="w-threejs-slice-cell w-threejs-slice-cell-name"
                role="gridcell"
            >

                <SliceText
                    ref="rename"
                    :value="slice.name"
                    :name="texts.name"
                    v-if="isRenaming"
                    @input="rename"
                    @done="endRename"
                    @blur.native="isRenaming=false"
                ></SliceText>

                <div
                    ref="name"
                    class="w-threejs-slice-name"
                    role="button"
                    :tabindex="tabindex"
                    :title="slice.name"
                    :aria-description="texts.rename"
                    data-part="name"
                    v-else
                    @dblclick="startRename"
                    @keydown.enter.prevent="startRename"
                >{{slice.name}}</div>

                <span class="w-threejs-slice-count" v-if="isMulti">×{{slice.num}}</span>

                <span
                    class="w-threejs-slice-warn"
                    role="img"
                    :title="warn"
                    :aria-label="warn"
                    v-if="warn!==''"
                >
                    <WIcon
                        :icon="mdiAlertOutline"
                        :size="16"
                        color="currentColor"
                        colorHover="currentColor"
                    ></WIcon>
                </span>

            </div>

            <div
                class="w-threejs-slice-cell w-threejs-slice-cell-btns"
                role="gridcell"
            >

                <SliceBtn
                    data-part="visible"
                    :icon="slice.visible?mdiEyeOutline:mdiEyeOffOutline"
                    :name="slice.visible?texts.hide:texts.show"
                    :tooltip="slice.visible?texts.hide:texts.show"
                    :tabindex="tabindex"
                    @click="set({visible:!slice.visible})"
                ></SliceBtn>

                <SliceBtn
                    data-part="clip"
                    :icon="iconsClip[slice.clip]"
                    :name="textClip"
                    :title="textClip"
                    :active="slice.clip!=='none'"
                    :tabindex="tabindex"
                    v-if="!isMulti"
                    @click="set({clip:{none:'positive',positive:'negative',negative:'none'}[slice.clip]})"
                ></SliceBtn>
                <div class="w-threejs-slice-btn-blank" v-else></div>

                <SliceBtn
                    data-part="edit"
                    :icon="mdiPencilOutline"
                    :name="texts.edit"
                    :tooltip="texts.edit"
                    :active="isEditing"
                    :aria="{'aria-expanded':String(isEditing)}"
                    :tabindex="tabindex"
                    @click="panel.toggleEdit(slice.id)"
                ></SliceBtn>

                <SliceBtn
                    data-part="remove"
                    :icon="mdiTrashCanOutline"
                    :name="texts.remove"
                    :tooltip="texts.remove"
                    :tabindex="tabindex"
                    @click="panel.remove(slice)"
                ></SliceBtn>

            </div>

            <div
                class="w-threejs-slice-cell w-threejs-slice-cell-track"
                role="gridcell"
            >
                <SliceTrack
                    :slice="slice"
                    :tabindex="tabindex"
                ></SliceTrack>
            </div>

        </div>

        <div
            role="row"
            v-if="isEditing"
        >
            <div role="gridcell">
                <SliceEditor :slice="slice"></SliceEditor>
            </div>
        </div>

    </div>
</template>

<script>
import { mdiDragVertical, mdiAlertOutline, mdiEyeOutline, mdiEyeOffOutline, mdiPencilOutline, mdiTrashCanOutline } from '@mdi/js/mdi.js'
import WIcon from 'w-component-vue/src/components/WIcon.vue'
import SliceBtn from './SliceBtn.vue'
import SliceEditor from './SliceEditor.vue'
import SliceText from './SliceText.vue'
import SliceTrack from './SliceTrack.vue'


//切除之圖示: 以中線分為兩半, 實心為保留側, 虛線為被切側, 皆不切者兩半為空心
let iconsClip = {
    none: 'M3 3H21V21H3ZM5 5V19H11V5ZM13 5V19H19V5Z',
    positive: 'M3 3H13V21H3ZM15 3H17V5H15ZM19 3H21V5H19ZM19 7H21V9H19ZM19 11H21V13H19ZM19 15H21V17H19ZM19 19H21V21H19ZM15 19H17V21H15Z',
    negative: 'M11 3H21V21H11ZM7 3H9V5H7ZM3 3H5V5H3ZM3 7H5V9H3ZM3 11H5V13H3ZM3 15H5V17H3ZM3 19H5V21H3ZM7 19H9V21H7Z',
}


//warn之code所對應之文字鍵
let keysWarn = {
    'slice-open-mesh': 'warnOpenMesh',
    'slice-repeated-face': 'warnRepeatedFace',
    'slice-fill-mismatch': 'warnFillMismatch',
}


//一個剖面之列與其編輯區. 鍵盤分兩層: 焦點在整列(列層), 或在列內之控制項(列內層); 未進入之列其控制項之tabindex為-1
export default {
    components: {
        WIcon,
        SliceBtn,
        SliceEditor,
        SliceText,
        SliceTrack,
    },
    inject: ['panel'],
    props: {
        slice: {
            type: Object,
            required: true,
        },
        codes: { //現有之警告
            type: Array,
            default: null,
        },
        isCurrent: { //是否為其清單之Tab停點
            type: Boolean,
            required: true,
        },
        isEditing: {
            type: Boolean,
            required: true,
        },
        isMoving: { //是否為拖曳中之列
            type: Boolean,
            required: true,
        },
        shift: { //拖曳排序期間之位移, 單位px
            type: Number,
            required: true,
        },
    },
    data: function() {
        return {
            mdiDragVertical,
            mdiAlertOutline,
            mdiEyeOutline,
            mdiEyeOffOutline,
            mdiPencilOutline,
            mdiTrashCanOutline,
            iconsClip,
            isInner: false, //焦點是否在列內之控制項
            isRenaming: false,
        }
    },
    computed: {

        texts: function() {
            return this.panel.texts
        },

        isMulti: function() {
            return this.slice.num > 0
        },

        tabindex: function() {
            return this.isInner ? 0 : -1
        },

        textClip: function() {
            let { slice, texts, panel } = this
            return `${texts.clip}: ${panel.getItemsClip(slice.type).find((item) => item.value === slice.clip).text}`
        },

        warn: function() {
            let { codes, texts } = this
            return (codes || []).map((code) => texts[keysWarn[code]]).join('\n')
        },

    },
    methods: {

        set: function(patch) {
            let vo = this
            vo.panel.act((ctl) => ctl.updateSlice(vo.slice.id, patch))
        },

        startRename: function() {
            let vo = this
            vo.isRenaming = true
            vo.$nextTick(() => {
                vo.$refs.rename.$el.focus()
                vo.$refs.rename.$el.select()
            })
        },

        rename: function(name) {
            this.set({ name })
        },

        endRename: function() {
            let vo = this
            vo.isRenaming = false
            vo.$nextTick(() => {
                if (vo.$refs.name) { //使用端於改名之告知中可能移除本列
                    vo.$refs.name.focus()
                }
            })
        },

        onFocusin: function(e) {
            let vo = this
            vo.isInner = e.target !== vo.$refs.row
            vo.$emit('current')
        },

        onFocusout: function(e) {
            let vo = this
            if (!vo.$el.contains(e.relatedTarget)) {
                vo.isInner = false
            }
        },

        onKeydown: function(e) {
            let vo = this
            if (e.isComposing) { //組字中之按鍵由輸入法處理, 不換焦點
                return
            }
            let isRow = e.target === vo.$refs.row
            let d = { ArrowUp: -1, ArrowDown: 1 }[e.key]
            let fun = null
            if (d && e.altKey && (isRow || e.target === vo.$refs.grip)) {
                fun = () => vo.$emit('move', d, isRow ? 'row' : 'grip')
            }
            else if (d && isRow && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                fun = () => vo.$emit('go', d)
            }
            else if (isRow && (e.key === 'Enter' || e.key === 'F2')) {
                fun = () => vo.$refs.grip.focus()
            }
            else if (!isRow && e.key === 'Escape' && !vo.panel.hasPopup()) {
                fun = () => vo.$refs.row.focus()
            }
            if (fun) {
                e.preventDefault()
                e.stopPropagation()
                fun()
            }
        },

    },
}
</script>
