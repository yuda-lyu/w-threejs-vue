<template>
    <div
        class="w-threejs-slice-group"
        role="group"
        :aria-label="name"
        :data-w-threejs-slice-group="type"
    >

        <div class="w-threejs-slice-group-head">

            <button
                type="button"
                class="w-threejs-slice-group-name"
                :title="isFold?texts.unfold:texts.fold"
                :aria-expanded="String(!isFold)"
                data-part="fold"
                @click="panel.setFold(type,!isFold)"
            >
                <WIcon
                    :icon="isFold?mdiChevronRight:mdiChevronDown"
                    :size="18"
                    color="currentColor"
                    colorHover="currentColor"
                ></WIcon>
                <span class="w-threejs-slice-group-text">{{name}} ({{slices.length}})</span>
            </button>

            <SliceBtn
                data-part="visible-all"
                :icon="isShow?mdiEyeOutline:mdiEyeOffOutline"
                :name="isShow?texts.hideAll:texts.showAll"
                :tooltip="isShow?texts.hideAll:texts.showAll"
                @click="toggleVisible"
            ></SliceBtn>

            <SliceBtn
                data-part="add"
                :icon="mdiPlus"
                :name="texts.add"
                :tooltip="texts.add"
                @click="panel.addSingle(type)"
            ></SliceBtn>

            <SliceBtn
                data-part="split"
                :icon="mdiPlusBoxMultipleOutline"
                :name="texts.split"
                :tooltip="texts.split"
                @click="panel.add({type,num:5})"
            ></SliceBtn>

        </div>

        <template v-if="!isFold">

            <div :class="['w-threejs-slice-ruler-box',panel.isWide?'w-threejs-slice-ruler-box-wide':'']">
                <SliceRuler :type="type"></SliceRuler>
            </div>

            <div
                class="w-threejs-slice-empty"
                v-if="slices.length===0"
            >{{texts.empty}}</div>

            <div
                role="grid"
                :aria-label="name"
                v-else
            >
                <SliceRow
                    :key="`s:${slice.id}`"
                    :slice="slice"
                    :codes="panel.codes[`s:${slice.id}`]"
                    :isCurrent="slice.id===idCurrent"
                    :isEditing="panel.idEdit===slice.id"
                    :isMoving="reorder!==null&&reorder.from===i"
                    :shift="reorder===null?0:reorder.shifts[i]"
                    v-for="(slice,i) in slices"
                    @current="idFocus=slice.id"
                    @go="(d)=>go(i+d)"
                    @move="(d,part)=>move(slice,i+d,part)"
                ></SliceRow>
            </div>

        </template>

    </div>
</template>

<script>
import { mdiChevronDown, mdiChevronRight, mdiEyeOutline, mdiEyeOffOutline, mdiPlus, mdiPlusBoxMultipleOutline } from '@mdi/js/mdi.js'
import WIcon from 'w-component-vue/src/components/WIcon.vue'
import SliceBtn from './SliceBtn.vue'
import SliceRow from './SliceRow.vue'
import SliceRuler from './SliceRuler.vue'


//一個種類之群組: 標題列、共用刻度與各列; 各列共用一個Tab停點
export default {
    components: {
        WIcon,
        SliceBtn,
        SliceRow,
        SliceRuler,
    },
    inject: ['panel'],
    props: {
        type: {
            type: String,
            required: true,
        },
        name: {
            type: String,
            required: true,
        },
        slices: { //本群組之剖面
            type: Array,
            required: true,
        },
        isFold: {
            type: Boolean,
            required: true,
        },
    },
    data: function() {
        return {
            mdiChevronDown,
            mdiChevronRight,
            mdiEyeOutline,
            mdiEyeOffOutline,
            mdiPlus,
            mdiPlusBoxMultipleOutline,
            idFocus: null, //最近取得焦點之列
        }
    },
    computed: {

        texts: function() {
            return this.panel.texts
        },

        //isShow, 是否有顯示中者; 群組之顯示鈕於有顯示中者時為全部隱藏, 否則為全部顯示
        isShow: function() {
            return this.slices.some((slice) => slice.visible)
        },

        idCurrent: function() {
            let { slices, idFocus } = this
            return slices.some((slice) => slice.id === idFocus) ? idFocus : (slices.length > 0 ? slices[0].id : null)
        },

        //reorder, 本群組進行中之拖曳排序
        reorder: function() {
            let { reorder } = this.panel
            return reorder !== null && reorder.type === this.type ? reorder : null
        },

    },
    methods: {

        toggleVisible: function() {
            let vo = this
            let visible = !vo.isShow
            vo.panel.act((ctl) => ctl.updateSlices(vo.slices.map((slice) => slice.id), { visible }))
        },

        go: function(i) {
            let vo = this
            if (i >= 0 && i < vo.slices.length) {
                vo.panel.focusItem(vo.slices[i].id, 'row')
            }
        },

        move: function(slice, index, part) {
            let vo = this
            if (index >= 0 && index < vo.slices.length) {
                vo.panel.move(slice, index, part)
            }
        },

    },
}
</script>
