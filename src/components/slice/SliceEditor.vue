<template>
    <div class="w-threejs-slice-editor">

        <div class="w-threejs-slice-field">
            <div class="w-threejs-slice-field-name">{{texts.name}}</div>
            <SliceText
                :value="slice.name"
                :name="texts.name"
                @input="(name)=>set({name})"
            ></SliceText>
        </div>

        <!-- 位置 -->
        <div class="w-threejs-slice-sect">{{texts.sectPosition}}</div>

        <template v-if="isMulti">

            <div class="w-threejs-slice-field">
                <div class="w-threejs-slice-field-name">{{texts.splitNum}}</div>
                <SliceNum
                    :value="slice.num"
                    :name="texts.splitNum"
                    :step="1"
                    :limits="{min:1,max:100}"
                    :isInt="true"
                    :range="[1,30]"
                    v-on="ons((num)=>({num}))"
                ></SliceNum>
            </div>

            <div class="w-threejs-slice-field">
                <div class="w-threejs-slice-field-name">{{texts.splitRange}}</div>
                <div class="w-threejs-slice-pair">
                    <div class="w-threejs-slice-pair-item">
                        <span class="w-threejs-slice-pair-name">{{texts.splitFrom}}</span>
                        <SliceNum
                            :value="slice.from"
                            :name="texts.splitFrom"
                            :step="step"
                            @input="(from)=>set({from})"
                        ></SliceNum>
                    </div>
                    <div class="w-threejs-slice-pair-item">
                        <span class="w-threejs-slice-pair-name">{{texts.splitTo}}</span>
                        <SliceNum
                            :value="slice.to"
                            :name="texts.splitTo"
                            :step="step"
                            @input="(to)=>set({to})"
                        ></SliceNum>
                    </div>
                </div>
            </div>

            <div class="w-threejs-slice-field">
                <div class="w-threejs-slice-field-name"></div>
                <div class="w-threejs-slice-hint">{{summary}}</div>
            </div>

        </template>

        <div class="w-threejs-slice-field" v-if="!isMulti&&!isLine">
            <div class="w-threejs-slice-field-name">{{texts.pos}}</div>
            <SliceNum
                :value="slice.pos"
                :name="texts.pos"
                :step="step"
                @input="(pos)=>set({pos})"
            ></SliceNum>
        </div>

        <template v-if="!isMulti&&isLine">

            <div class="w-threejs-slice-field" v-if="shift!==null">
                <div class="w-threejs-slice-field-name" :title="texts.shiftTip">{{texts.shift}}</div>
                <SliceNum
                    :value="shift"
                    :name="texts.shift"
                    :step="step"
                    @input="setShift"
                ></SliceNum>
            </div>

            <div
                class="w-threejs-slice-field"
                :key="p.key"
                v-for="p in points"
            >
                <div class="w-threejs-slice-field-name">{{p.name}}</div>
                <div class="w-threejs-slice-pair">
                    <div
                        class="w-threejs-slice-pair-item"
                        :key="i"
                        v-for="(name,i) in [texts.coordX,texts.coordY]"
                    >
                        <span class="w-threejs-slice-pair-name">{{name}}</span>
                        <SliceNum
                            :value="p.value===null?null:p.value[i]"
                            :name="`${p.name} ${name}`"
                            :step="step"
                            @input="(v)=>setPoint(p,i,v)"
                        ></SliceNum>
                    </div>
                </div>
            </div>

        </template>

        <template v-if="isLine">

            <div class="w-threejs-slice-field" v-if="isMulti">
                <div class="w-threejs-slice-field-name">{{texts.azimuth}}</div>
                <SliceNum
                    :value="slice.azimuth"
                    :name="texts.azimuth"
                    :step="1"
                    unit="°"
                    @input="(azimuth)=>set({azimuth})"
                ></SliceNum>
            </div>

            <div class="w-threejs-slice-field">
                <div class="w-threejs-slice-field-name">{{texts.dip}}</div>
                <SliceNum
                    :value="slice.dip"
                    :name="texts.dip"
                    :step="1"
                    :limits="{min:1,max:179}"
                    :range="[20,160]"
                    unit="°"
                    v-on="ons((dip)=>({dip}))"
                ></SliceNum>
            </div>

            <div class="w-threejs-slice-field">
                <div class="w-threejs-slice-field-name">{{texts.elevation}}</div>
                <SliceNum
                    :value="slice.z"
                    :name="texts.elevation"
                    :step="step"
                    @input="(z)=>set({z})"
                ></SliceNum>
            </div>

        </template>

        <div class="w-threejs-slice-field" v-if="!isMulti">
            <div class="w-threejs-slice-field-name">{{texts.clip}}</div>
            <SliceMenu
                :items="itemsClip"
                :value="slice.clip"
                :name="texts.clip"
                :label="itemsClip.find((item)=>item.value===slice.clip).text"
                placement="bottom-start"
                @input="(clip)=>set({clip})"
            ></SliceMenu>
        </div>

        <div class="w-threejs-slice-field" v-if="isMulti">
            <div class="w-threejs-slice-field-name"></div>
            <button
                type="button"
                class="w-threejs-slice-btn w-threejs-slice-btn-label"
                @click="panel.explode(slice)"
            >{{texts.explode}}</button>
        </div>

        <!-- 外觀 -->
        <div class="w-threejs-slice-sect">{{texts.sectStyle}}</div>

        <div class="w-threejs-slice-field">
            <div class="w-threejs-slice-field-name">{{texts.opacity}}</div>
            <SliceNum
                :value="toPercent(slice.opacity)"
                :name="texts.opacity"
                :step="1"
                :limits="{min:0,max:100}"
                :range="[0,100]"
                unit="%"
                v-on="ons((v)=>({opacity:clean(v/100)}))"
            ></SliceNum>
        </div>
        <div class="w-threejs-slice-field">
            <div class="w-threejs-slice-field-name"></div>
            <div class="w-threejs-slice-hint">{{texts.opacityHint}}</div>
        </div>

        <template v-for="line in lines">

            <div class="w-threejs-slice-subsect" :key="`${line.key}:name`">
                <span class="w-threejs-slice-subsect-name">{{line.name}}</span>
                <span class="w-threejs-slice-hint">{{line.hint}}</span>
            </div>

            <div class="w-threejs-slice-field" :key="`${line.key}:width`">
                <div class="w-threejs-slice-field-name">{{texts.lineWidth}}</div>
                <SliceNum
                    :value="slice[line.keyWidth]"
                    :name="`${line.name} ${texts.lineWidth}`"
                    :step="0.5"
                    :limits="{min:0,max:20}"
                    :range="[0,10]"
                    unit="px"
                    v-on="ons((v)=>({[line.keyWidth]:v}))"
                ></SliceNum>
            </div>

            <div class="w-threejs-slice-field" :key="`${line.key}:color`">
                <div class="w-threejs-slice-field-name">{{texts.lineColor}}</div>
                <div role="group" :aria-label="`${line.name} ${texts.lineColor}`" :data-key="line.keyColor">
                    <WColorSelect
                        panelMode="flat"
                        :theme="panel.theme"
                        :showColorText="false"
                        :colorBlockBorderColor="panel.colors.border"
                        :outlineColorFocus="panel.colors.focus"
                        :labelContent="panel.labelPopup"
                        :value="slice[line.keyColor]"
                        v-bind="panel.textsColor"
                        @input="(v)=>setColor(line.keyColor,v)"
                    ></WColorSelect>
                </div>
            </div>

        </template>

        <div class="w-threejs-slice-field">
            <div class="w-threejs-slice-field-name"></div>
            <button
                type="button"
                class="w-threejs-slice-btn w-threejs-slice-btn-label"
                @click="panel.applyAll(slice)"
            >{{texts.applyAll}}</button>
        </div>

    </div>
</template>

<script>
import WColorSelect from 'w-component-vue/src/components/WColorSelect.vue'
import { fillText } from '../../js/sliceTexts.mjs'
import { clean, getStep, getShift, getMovePatch } from '../../js/slicePanelCalc.mjs'
import SliceNum from './SliceNum.vue'
import SliceText from './SliceText.vue'
import SliceMenu from './SliceMenu.vue'


//一個剖面之編輯區: 只送出所改之鍵, 未改者不視為明確給過
export default {
    components: {
        WColorSelect,
        SliceNum,
        SliceText,
        SliceMenu,
    },
    inject: ['panel'],
    props: {
        slice: {
            type: Object,
            required: true,
        },
    },
    data: function() {
        return {
            clean,
        }
    },
    computed: {

        texts: function() {
            return this.panel.texts
        },

        step: function() {
            return getStep(this.panel.bounds)
        },

        isMulti: function() {
            return this.slice.num > 0
        },

        isLine: function() {
            return this.slice.type === 'line'
        },

        shift: function() {
            let { slice, panel } = this
            return panel.bounds === null ? null : getShift(slice, panel.bounds)
        },

        points: function() {
            let { slice, texts } = this
            return [{ key: 'a', name: texts.pointA, value: slice.a }, { key: 'b', name: texts.pointB, value: slice.b }]
        },

        itemsClip: function() {
            return this.panel.getItemsClip(this.slice.type)
        },

        lines: function() {
            let { texts } = this
            return [
                { key: 'frame', name: texts.frame, hint: texts.frameHint, keyWidth: 'frameWidth', keyColor: 'frameColor' },
                { key: 'line', name: texts.line, hint: texts.lineHint, keyWidth: 'lineWidth', keyColor: 'lineColor' },
            ]
        },

        //summary, 片數、塊數與每塊之寬度(取6位有效數字)
        summary: function() {
            let { slice, texts } = this
            let blocks = slice.num + 1
            let r = fillText(texts.splitSummary, { num: slice.num, blocks })
            if (slice.from === null || slice.to === null) {
                return r
            }
            return `${r}, ${fillText(texts.splitSize, { size: Number((Math.abs(slice.to - slice.from) / blocks).toPrecision(6)) })}`
        },

    },
    methods: {

        toPercent: function(v) {
            return clean(v * 100)
        },

        set: function(patch) {
            let vo = this
            vo.panel.act((ctl) => ctl.updateSlice(vo.slice.id, patch))
        },

        //ons, 附滑桿之數字欄之事件, 滑桿拖曳過程為連續更改
        ons: function(toPatch) {
            let { panel, slice, set } = this
            return {
                'input': (v) => set(toPatch(v)),
                'drag': (v) => panel.slide(slice.id, toPatch(v)),
                'drag-end': () => panel.endSlide('end'),
                'drag-cancel': () => panel.endSlide('cancel'),
            }
        },

        setShift: function(v) {
            let vo = this
            vo.set(getMovePatch(vo.slice, 'shift', v, vo.panel.bounds))
        },

        setPoint: function(p, i, v) {
            let r = p.value === null ? [0, 0] : [...p.value]
            r[i] = v
            this.set({ [p.key]: r })
        },

        setColor: function(key, v) {
            let vo = this
            let { panel } = vo
            let { type, id } = vo.slice
            let index = panel.lists[type].findIndex((slice) => slice.id === id)
            vo.set({ [key]: v })
            vo.$nextTick(() => { //以滑鼠按確認者, 該鈕隨彈窗移除, 焦點交回色塊; 使用端於告知中移除本剖面者, 移至同一位置之列
                if (document.activeElement !== document.body) {
                    return
                }
                let ele = vo.$el.querySelector(`[data-key="${key}"] [tabindex="0"]`)
                if (ele.isConnected) {
                    ele.focus()
                }
                else {
                    panel.focusAt(type, index)
                }
            })
        },

    },
}
</script>
