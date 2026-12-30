<template>
    <div
        :class="['w-threejs-slice-panel',isLeft?'w-threejs-slice-panel-left':'w-threejs-slice-panel-right']"
        role="region"
        :aria-label="texts.head"
        :style="`${vars} width:${width}px;`"
        @focusin="onFocusin"
        @focusout="onFocusout"
        @keydown="onKeydown"
    >

        <!-- 標題列, 不隨清單捲動 -->
        <div
            class="w-threejs-slice-head"
            :style="`height:${heightBar}px;`"
        >

            <div class="w-threejs-slice-head-text">{{texts.head}}</div>

            <SliceMenu
                :items="itemsDock"
                :value="position"
                :name="texts.dock"
                :label="texts.dock"
                @input="(position)=>$emit('change',{position})"
            ></SliceMenu>

            <!-- 關閉後焦點交給選單, 而選單於放開Enter時觸發: 故Enter須於放開時才關閉, 否則同一次按鍵會再開啟面板 -->
            <SliceBtn
                data-part="close"
                :icon="mdiClose"
                :name="texts.close"
                :tooltip="texts.close"
                @click="$emit('close')"
                @keydown.native.enter.prevent
                @keyup.native.enter="$emit('close')"
            ></SliceBtn>

        </div>

        <!-- 清單; 停駐左側者讓出右緣之寬度把手, 使捲軸不被其蓋住 -->
        <WPanelScrolly
            ref="scroll"
            :style="`height:${heightList}px; margin-right:${gapHandle}px;`"
            :barColor="colors.track"
            :barColorHover="colors.icon"
        >
            <!-- 直接給寬度: 捲動面板量得原生捲軸寬度之前, 其內容區會暫時較寬 -->
            <div
                ref="content"
                class="w-threejs-slice-list"
                :style="`width:${width-gapHandle}px;`"
                v-domresize="{event:'resize',sync:true}"
                @domresize="resize"
            >
                <SliceGroup
                    :key="type"
                    :type="type"
                    :name="texts[keysGroup[type]]"
                    :slices="lists[type]"
                    :isFold="folds.includes(type)"
                    v-for="type in types"
                ></SliceGroup>
            </div>
        </WPanelScrolly>

        <!-- 復原 -->
        <div
            class="w-threejs-slice-undo"
            :style="`height:${heightBar}px;`"
            v-if="undo!==null"
        >
            <SliceBtn
                data-part="undo"
                :icon="mdiUndoVariant"
                :name="texts.undo"
                :label="texts.undo"
                @click="runUndo"
            ></SliceBtn>
        </div>

        <!-- 讀屏報告 -->
        <div
            class="w-threejs-slice-live"
            aria-live="polite"
        >{{live}}</div>

        <!-- 寬度把手, 位於面板朝圖台中央之一側 -->
        <div
            class="w-threejs-slice-width"
            role="separator"
            aria-orientation="vertical"
            tabindex="0"
            :title="texts.dragWidth"
            :aria-label="texts.dragWidth"
            :aria-valuenow="Math.round(width)"
            :aria-valuemin="widthMin"
            :aria-valuemax="Math.round(widthMax)"
            data-w-threejs-slice-drag="width"
            @dblclick="$emit('change',{width:null})"
            @keydown="onKeydownWidth"
            @wheel="onWheelWidth"
        ></div>

    </div>
</template>

<script>
import { mdiClose, mdiUndoVariant } from '@mdi/js/mdi.js'
import isEqual from 'lodash-es/isEqual.js'
import kebabCase from 'lodash-es/kebabCase.js'
import pick from 'lodash-es/pick.js'
import upperFirst from 'lodash-es/upperFirst.js'
import genID from 'wsemi/src/genID.mjs'
import domDragPointer from 'wsemi/src/domDragPointer.mjs'
import domGetScrollableParent from 'wsemi/src/domGetScrollableParent.mjs'
import domResize from 'w-component-vue/src/js/domResize.mjs'
import WPanelScrolly from 'w-component-vue/src/components/WPanelScrolly.vue'
import { getColorTexts } from '../../js/sliceTexts.mjs'
import watchEsc from '../../js/watchEsc.mjs'
import { widthPanelMin, heightPanelBar, clamp, getStep, snapTo, getTrackRange, getMarks, getLimits, getMovePatch, getNewPlace, calcReorder } from '../../js/slicePanelCalc.mjs'
import SliceBtn from './SliceBtn.vue'
import SliceGroup from './SliceGroup.vue'
import SliceMenu from './SliceMenu.vue'


let types = ['x', 'y', 'line']


//寬度達此值者每列一行, 單位px
let widthWide = 560


//寬度把手之命中寬, 單位px, 同樣式之.w-threejs-slice-width
let widthHandle = 12


//拖曳排序時, 指標距清單上下緣小於此值即捲動, 與每幀之捲動量, 單位px
let edgeScroll = 24
let stepScroll = 8


//取消後至放開前之拖曳, 不再作用
let dragNone = { move: () => {}, end: () => {}, cancel: () => {} }


//vs各元素皆同者沿用原陣列, 使未變之群組不重繪
let keepArray = (old, vs) => old.length === vs.length && vs.every((v, i) => v === old[i]) ? old : vs


/**
 * 剖面面板. 清單之真理源在ctl(見plot3d.mjs之getSlicePanel), 本元件只持有副本, 一切修改皆經ctl後重取;
 * 停駐角落、寬度、收合之群組由上層持有, 使用者更改時以change告知
 *
 * @vue-event close 按關閉鈕時發出
 * @vue-event {Object} change 使用者更改停駐角落(position)、寬度(width, 還原預設者為null)、收合之群組(folds)時發出, 只含所改之鍵
 * @vue-event {Number|null} drag-width 拖曳寬度把手期間發出暫時之寬度, 結束時為null
 */
export default {
    directives: {
        domresize: domResize(),
    },
    components: {
        WPanelScrolly,
        SliceBtn,
        SliceGroup,
        SliceMenu,
    },
    provide: function() {
        return {
            panel: this,
        }
    },
    props: {
        ctl: { //剖面之內部通道
            type: Object,
            required: true,
        },
        texts: {
            type: Object,
            required: true,
        },
        colors: { //見sliceThemes.mjs之getSliceColors
            type: Object,
            required: true,
        },
        theme: {
            type: String,
            required: true,
        },
        position: {
            type: String,
            required: true,
        },
        folds: { //收合之群組
            type: Array,
            required: true,
        },
        width: {
            type: Number,
            required: true,
        },
        widthMax: {
            type: Number,
            required: true,
        },
        heightMax: {
            type: Number,
            required: true,
        },
    },
    data: function() {
        return {
            mdiClose,
            mdiUndoVariant,
            types,
            keysGroup: { x: 'groupX', y: 'groupY', line: 'groupLine' },
            heightBar: heightPanelBar,
            labelPopup: `w-threejs-slice-${genID()}`, //本面板所開彈窗之識別

            lists: { x: [], y: [], line: [] }, //各群組之剖面, 未變者沿用原物件
            bounds: null,
            codes: {},

            idEdit: null, //編輯中之剖面
            undo: null, //可復原之操作{ snap, id, type }
            reorder: null, //進行中之拖曳排序{ type, from, index, shifts }
            live: '',
            heightContent: 0,
        }
    },
    created: function() {
        let vo = this
        vo.rev = null //清單之版本, 任何修改後皆不同
        vo.drag = null //進行中之指標拖曳{ move, end, cancel }
        vo.slider = null //進行中之滑桿拖曳{ update, end, cancel }
        vo.focused = null //面板內最近取得焦點者{ ele, type, index }
        vo.unwatchEsc = () => {}
        vo.listen()
    },
    mounted: function() {
        let vo = this
        vo.dp = domDragPointer(vo.$el, { canPress: (e) => vo.findDrag(e) !== null })
        vo.dp.on('press', vo.onPress)
        vo.dp.on('drag', ({ clientX, clientY }) => vo.drag.move(clientX, clientY))
        vo.dp.on('free', ({ reason }) => vo.endDrag(reason === 'cancel' ? 'cancel' : 'end'))
    },
    beforeDestroy: function() {
        let vo = this
        vo.dp.clear()
        vo.endDrag('end') //拖曳中移除者視同放開, 使用端仍收到完成之告知
        vo.unwatch()
    },
    watch: {

        ctl: function() {
            let vo = this
            vo.unwatch()
            vo.listen()
        },

        folds: function() {
            this.keepFocus()
        },

        idEdit: function() {
            this.keepFocus()
        },

    },
    computed: {

        isLeft: function() {
            return this.position.endsWith('left')
        },

        isWide: function() {
            return this.width >= widthWide
        },

        //gapHandle, 清單右緣讓給寬度把手之寬
        gapHandle: function() {
            return this.isLeft ? widthHandle : 0
        },

        widthMin: function() {
            return Math.min(widthPanelMin, this.widthMax)
        },

        heightList: function() {
            let { heightContent, heightMax, heightBar, undo } = this
            return Math.max(Math.min(heightContent, heightMax - heightBar * (undo === null ? 1 : 2)), 0)
        },

        //vars, 各主題色之CSS變數; 彈窗內容傳送至body, 故亦須各自帶入
        vars: function() {
            return Object.entries(this.colors).map(([key, color]) => `--w-threejs-slice-${kebabCase(key)}:${color};`).join(' ')
        },

        textsColor: function() {
            return getColorTexts(this.texts)
        },

        itemsDock: function() {
            let { texts } = this
            return [
                { value: 'top-left', text: texts.dockTopLeft },
                { value: 'top-right', text: texts.dockTopRight },
                { value: 'bottom-left', text: texts.dockBottomLeft },
                { value: 'bottom-right', text: texts.dockBottomRight },
            ]
        },

    },
    methods: {

        resize: function() {
            let vo = this
            vo.heightContent = vo.$refs.content.offsetHeight
        },

        //----- 資料 -----

        //listen, 取得清單並監看其後之變更; 一次操作與其後之繪製可能告知多次, 合併為一次
        listen: function() {
            let vo = this
            let alive = true
            let wait = false
            let unwatch = vo.ctl.watch(() => {
                if (wait) {
                    return
                }
                wait = true
                Promise.resolve()
                    .then(() => {
                        wait = false
                        if (alive) {
                            vo.sync()
                        }
                    })
            })
            vo.unwatch = () => {
                alive = false
                unwatch()
            }
            vo.sync()
        },

        //sync, 重取清單; 內容未變之剖面沿用原物件
        sync: function() {
            let vo = this
            let { slices, bounds, codes, rev } = vo.ctl.getState()
            let olds = new Map(types.flatMap((type) => vo.lists[type]).map((slice) => [slice.id, slice]))
            let news = slices.map((slice) => isEqual(slice, olds.get(slice.id)) ? olds.get(slice.id) : Object.freeze(slice))
            for (let type of types) {
                let vs = keepArray(vo.lists[type], news.filter((slice) => slice.type === type))
                if (vs !== vo.lists[type]) {
                    vo.lists[type] = vs
                    if (vo.reorder !== null && vo.reorder.type === type) { //排序途中清單已變, 按下時所記之各列位置不再適用
                        vo.cancelDrag()
                    }
                }
            }
            if (!isEqual(vo.bounds, bounds)) {
                vo.bounds = Object.freeze(bounds)
            }
            if (!isEqual(vo.codes, codes)) {
                vo.codes = Object.freeze(codes)
            }
            if (vo.rev !== rev) {
                vo.rev = rev
                vo.undo = null
            }
            if (vo.idEdit !== null && !news.some((slice) => slice.id === vo.idEdit)) {
                vo.idEdit = null
            }
            vo.keepFocus()
        },

        find: function(id) {
            return types.flatMap((type) => this.lists[type]).find((slice) => slice.id === id)
        },

        //act, 執行對清單之操作並立即重取
        act: function(fun) {
            let vo = this
            fun(vo.ctl)
            vo.sync()
        },

        //actUndo, 執行可復原之操作; 使用端於告知中另有改動者不提供復原, 否則該改動會一併被還原
        actUndo: function(slice, fun) {
            let vo = this
            let { rev } = vo
            let snap = vo.ctl.snapshot()
            vo.act(fun)
            if (vo.rev === rev + 1) { //該操作本身恰使版次加1
                vo.undo = Object.freeze({ snap, id: slice.id, type: slice.type })
            }
        },

        runUndo: function() {
            let vo = this
            let { snap, id, type } = vo.undo
            vo.act((ctl) => ctl.restore(snap))
            vo.focusItem(id, 'row', type)
        },

        //----- 各操作 -----

        getItemsClip: function(type) {
            let { texts } = this
            let key = `clip${upperFirst(type)}`
            return [
                { value: 'none', text: texts.clipNone },
                { value: 'positive', text: texts[`${key}Positive`] },
                { value: 'negative', text: texts[`${key}Negative`] },
            ]
        },

        setFold: function(type, isFold) {
            let vo = this
            vo.$emit('change', { folds: types.filter((t) => t === type ? isFold : vo.folds.includes(t)) })
        },

        add: function(slice) {
            let vo = this
            let id
            vo.act((ctl) => {
                id = ctl.addSlice(slice)
            })
            if (vo.folds.includes(slice.type)) {
                vo.setFold(slice.type, false)
            }
            vo.focusItem(id, 'name', slice.type)
        },

        addSingle: function(type) {
            let vo = this
            vo.add({ type, ...getNewPlace(type, vo.lists[type], vo.bounds) })
        },

        remove: function(slice) {
            let vo = this
            let { id, type } = slice
            let list = vo.lists[type]
            let i = list.indexOf(slice)
            let next = list[i + 1] || list[i - 1] || { id: null }
            vo.actUndo(slice, (ctl) => ctl.removeSlice(id))
            vo.focusItem(next.id, 'row', type)
        },

        explode: function(slice) {
            let vo = this
            let { id, type } = slice
            let i = vo.lists[type].indexOf(slice)
            vo.actUndo(slice, (ctl) => ctl.explode(id))
            let first = vo.lists[type][i] || { id: null } //使用端於告知中可能又改動清單
            if (first !== slice) {
                vo.focusItem(first.id, 'row', type)
            }
        },

        applyAll: function(slice) {
            let vo = this
            let ids = types.flatMap((type) => vo.lists[type]).map(({ id }) => id)
            vo.actUndo(slice, (ctl) => ctl.updateSlices(ids, pick(slice, ['frameWidth', 'frameColor', 'lineWidth', 'lineColor'])))
        },

        move: function(slice, index, part) {
            let vo = this
            let { id, type, name } = slice
            vo.act((ctl) => ctl.moveSlice(id, index))
            vo.live = `${name} ${index + 1} / ${vo.lists[type].length}`
            vo.focusItem(id, part, type)
        },

        toggleEdit: function(id) {
            let vo = this
            vo.idEdit = vo.idEdit === id ? null : id
            vo.$nextTick(() => {
                vo.scrollTo(vo.findItem(vo.idEdit))
            })
        },

        //slide, 滑桿拖曳中之連續更改
        slide: function(id, patch) {
            let vo = this
            if (vo.slider === null) {
                vo.slider = vo.ctl.drag(id)
            }
            vo.slider.update(patch)
            vo.sync()
        },

        endSlide: function(way) {
            let vo = this
            vo.slider[way]()
            vo.slider = null
            vo.sync()
        },

        //----- 焦點 -----

        findItem: function(id) {
            let vo = this
            return [...vo.$el.querySelectorAll('[data-w-threejs-slice-id]')].find((ele) => ele.getAttribute('data-w-threejs-slice-id') === id)
        },

        scrollTo: function(ele) {
            let vo = this
            if (ele) {
                vo.$refs.scroll.scrollToElement(ele)
            }
        },

        //focusItem, 畫面更新後將焦點移至某剖面之某部分, 無該剖面者移至其群組之新增鈕
        focusItem: function(id, part, type) {
            let vo = this
            vo.$nextTick(() => {
                if (!vo.$refs.scroll) { //面板已移除: 使用端於告知中關閉面板, 或拖曳排序途中關閉
                    return
                }
                let item = vo.findItem(id)
                let ele = item ? item.querySelector(`[data-part="${part}"]`) : vo.$el.querySelector(`[data-w-threejs-slice-group="${type}"] [data-part="add"] button`)
                ele.focus({ preventScroll: true })
                vo.scrollTo(item ? item.firstElementChild : ele)
            })
        },

        //focusAt, 將焦點移至某群組之第index列, 超出者為最後一列, 無列或index為-1者移至其新增鈕
        focusAt: function(type, index) {
            let vo = this
            let list = vo.folds.includes(type) ? [] : vo.lists[type]
            let slice = index >= 0 ? list[Math.min(index, list.length - 1)] : null
            vo.focusItem(slice ? slice.id : null, 'row', type)
        },

        onFocusin: function(e) {
            let vo = this
            let item = e.target.closest('[data-w-threejs-slice-id]')
            let group = e.target.closest('[data-w-threejs-slice-group]')
            let type = group ? group.getAttribute('data-w-threejs-slice-group') : types[0]
            vo.focused = { ele: e.target, type, index: item ? [...item.parentElement.children].indexOf(item) : -1 }
        },

        onFocusout: function(e) {
            let vo = this
            let ele = e.target
            Promise.resolve()
                .then(() => {
                    if (ele.isConnected && !vo.$el.contains(document.activeElement)) { //使用者移至面板外, 其後該元素被移除亦不取回焦點
                        vo.focused = null
                    }
                })
        },

        //keepFocus, 有焦點之元素因程式改動清單等而被移除時, 焦點移至同一位置之列, 不落在body
        keepFocus: function() {
            let vo = this
            let check = () => {
                if (vo.focused === null || vo.focused.ele.isConnected || document.activeElement !== document.body || !vo.$el.isConnected) {
                    return
                }
                vo.focusAt(vo.focused.type, vo.focused.index)
            }
            vo.$nextTick(() => {
                vo.$nextTick(check) //該次操作自行移動焦點者(刪除、復原、改名)於前一輪執行, 以其為準
            })
        },

        //hasPopup, 本面板是否有開啟中之彈窗
        hasPopup: function() {
            return document.querySelector(`.WPopperFix[wtlp="${this.labelPopup}"]:not([state="hidden"])`) !== null
        },

        //onKeydown, Esc依序為: 取消拖曳或輸入(各自先行攔截)、關閉彈窗(由彈窗處理)、由列內回到列(SliceRow)、收起編輯區; 不關閉面板
        onKeydown: function(e) {
            let vo = this
            if (e.key === 'Escape' && !e.isComposing && vo.idEdit !== null && !vo.hasPopup()) {
                e.preventDefault()
                e.stopPropagation()
                vo.idEdit = null
            }
        },

        onKeydownWidth: function(e) {
            let vo = this
            let d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]
            if (d) {
                e.preventDefault()
                let width = clamp(vo.width + (vo.isLeft ? d : -d), [vo.widthMin, vo.widthMax])
                if (width !== vo.width) {
                    vo.$emit('change', { width })
                }
            }
        },

        //onWheelWidth, 把手不在清單之捲動區內, 其上之滾輪代為捲動清單; 已達盡頭者交由頁面
        onWheelWidth: function(e) {
            let vo = this
            let scroller = domGetScrollableParent(vo.$refs.content)
            let before = scroller.scrollTop
            if (!e.ctrlKey) { //Ctrl加滾輪為頁面縮放
                scroller.scrollTop += e.deltaY
            }
            if (scroller.scrollTop !== before) {
                e.preventDefault()
            }
        },

        //----- 指標拖曳 -----

        //findDrag, 按下處之可拖曳元素
        findDrag: function(e) {
            return e.target.closest('[data-w-threejs-slice-drag]')
        },

        onPress: function({ clientX, clientY, event }) {
            let vo = this
            let ele = vo.findDrag(event)
            let gens = { mark: vo.dragMark, grip: vo.dragGrip, width: vo.dragWidth }
            vo.drag = gens[ele.getAttribute('data-w-threejs-slice-drag')](ele, clientX, clientY)
            vo.unwatchEsc = watchEsc(vo.cancelDrag)
        },

        endDrag: function(way) {
            let vo = this
            let { drag } = vo
            if (drag !== null) {
                vo.drag = null
                vo.unwatchEsc()
                drag[way]()
            }
        },

        //cancelDrag, 取消進行中之拖曳, 至放開前不再作用
        cancelDrag: function() {
            let vo = this
            let { drag } = vo
            vo.drag = dragNone
            vo.unwatchEsc()
            drag.cancel()
        },

        //dragMark, 拖曳位置標記: 以按下時之位置計算, 維持按下處與標記之偏移; 範圍與等分之另一端取移動當下者, 期間由程式改動亦不交錯
        dragMark: function(ele, x0) {
            let vo = this
            let { bounds } = vo
            let slice = vo.find(ele.closest('[data-w-threejs-slice-id]').getAttribute('data-w-threejs-slice-id'))
            let key = ele.getAttribute('data-key')
            let [lo, hi] = getTrackRange(slice.type, bounds)
            if (hi <= lo) { //範圍為0, 無處可移
                return dragNone
            }
            let { width } = ele.parentElement.getBoundingClientRect()
            let from = getMarks(slice, bounds).marks.find((mark) => mark.key === key).value
            let last = from
            let xLast = x0
            let op = vo.ctl.drag(slice.id)
            let finish = (way) => {
                op[way]()
                vo.sync()
            }
            let move = (x) => {
                xLast = x
                let { bounds } = vo
                let now = vo.find(slice.id)
                if (!now || !getMarks(now, bounds).marks.some((mark) => mark.key === key)) { //期間已移除、改為另一種剖面或沒有模型
                    return
                }
                let [lo, hi] = getTrackRange(now.type, bounds)
                let v = x === x0 ? from : clamp(snapTo(clamp(from, [lo, hi]) + (x - x0) / width * (hi - lo), getStep(bounds)), getLimits(now, key, bounds))
                if (v !== last) {
                    last = v
                    op.update(getMovePatch(key === 'shift' ? slice : now, key, v, bounds)) //整條移動者以按下時之兩點計算, 連續拖曳不累積誤差
                    vo.sync()
                }
            }
            return {
                move,
                end: () => {
                    move(xLast) //最後一次移動之後由程式改過者, 仍以現況為界
                    finish('end')
                },
                cancel: () => finish('cancel'),
            }
        },

        //dragGrip, 拖曳排序: 其他列以位移讓位, 放開後才改變順序
        dragGrip: function(ele, x0, y0) {
            let vo = this
            let item = ele.closest('[data-w-threejs-slice-id]')
            let slice = vo.find(item.getAttribute('data-w-threejs-slice-id'))
            let items = [...item.parentElement.children]
            let from = items.indexOf(item)
            let boxes = items.map((v) => {
                let { top, height } = v.getBoundingClientRect()
                return { top, height }
            })
            let scroller = domGetScrollableParent(item)
            let top0 = scroller.scrollTop
            let y = y0
            let frame = null
            let update = () => {
                vo.reorder = { type: slice.type, from, ...calcReorder(boxes, from, y - y0 + scroller.scrollTop - top0) }
            }
            let scroll = () => {
                frame = null
                let { top, bottom } = scroller.getBoundingClientRect()
                let d = y < top + edgeScroll ? -stepScroll : y > bottom - edgeScroll ? stepScroll : 0
                let before = scroller.scrollTop
                scroller.scrollTop += d
                if (scroller.scrollTop !== before) {
                    update()
                    frame = requestAnimationFrame(scroll)
                }
            }
            let clear = () => {
                cancelAnimationFrame(frame)
                vo.reorder = null
            }
            return {
                move: (x, v) => {
                    y = v
                    update()
                    if (frame === null) {
                        frame = requestAnimationFrame(scroll)
                    }
                },
                end: () => {
                    let index = vo.reorder === null ? from : vo.reorder.index
                    clear()
                    if (index !== from) {
                        vo.move(slice, index, 'grip')
                    }
                },
                cancel: clear,
            }
        },

        dragWidth: function(ele, x0) {
            let vo = this
            let { width: from, isLeft } = vo
            let width = from
            return {
                move: (x) => {
                    width = clamp(from + (isLeft ? x - x0 : x0 - x), [vo.widthMin, vo.widthMax])
                    vo.$emit('drag-width', width)
                },
                end: () => {
                    if (width !== from) {
                        vo.$emit('change', { width })
                    }
                    vo.$emit('drag-width', null)
                },
                cancel: () => vo.$emit('drag-width', null),
            }
        },

    },
}
</script>

<style>
.w-threejs-slice-panel {
    position: absolute;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: 6px;
    font-size: 13px;
    line-height: 18px;
    text-align: left;
    color: var(--w-threejs-slice-text);
    background: var(--w-threejs-slice-panel-background);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
}
.w-threejs-slice-panel *, .w-threejs-slice-menu * {
    box-sizing: border-box;
}
.w-threejs-slice-panel :focus-visible, .w-threejs-slice-menu :focus-visible {
    outline: 2px solid var(--w-threejs-slice-focus);
    outline-offset: -2px;
}

/* 標題列、復原列; 靠寬度把手之一側留白, 使按鈕不與把手重疊 */
.w-threejs-slice-head, .w-threejs-slice-undo {
    display: flex;
    align-items: center;
    padding: 0 10px;
    background: var(--w-threejs-slice-head-background);
}
.w-threejs-slice-head {
    gap: 4px;
}
.w-threejs-slice-undo {
    justify-content: flex-end;
}
.w-threejs-slice-head-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: bold;
}
.w-threejs-slice-list {
    padding: 8px 10px 10px 10px;
}
.w-threejs-slice-panel-left .w-threejs-slice-head, .w-threejs-slice-panel-left .w-threejs-slice-undo {
    padding-right: 16px;
}
.w-threejs-slice-panel-left .w-threejs-slice-list { /* 右緣已讓出寬度把手, 左側相應減少, 使列寬與停駐右側者相同 */
    padding-left: 4px;
}
.w-threejs-slice-panel-right .w-threejs-slice-head, .w-threejs-slice-panel-right .w-threejs-slice-undo, .w-threejs-slice-panel-right .w-threejs-slice-list {
    padding-left: 16px;
}
.w-threejs-slice-live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}
.w-threejs-slice-width {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 12px;
    cursor: ew-resize;
    user-select: none;
    touch-action: none;
}
.w-threejs-slice-width::before {
    content: '';
    position: absolute;
    top: 50%;
    width: 4px;
    height: 48px;
    margin-top: -24px;
    border-radius: 2px;
    background: var(--w-threejs-slice-track);
}
.w-threejs-slice-panel-left .w-threejs-slice-width {
    right: 0;
}
.w-threejs-slice-panel-right .w-threejs-slice-width {
    left: 0;
}
.w-threejs-slice-panel-left .w-threejs-slice-width::before {
    right: 2px;
}
.w-threejs-slice-panel-right .w-threejs-slice-width::before {
    left: 2px;
}

/* 按鈕; 滑過與按下以疊加底色表示 */
.w-threejs-slice-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 4px;
    font: inherit;
    color: var(--w-threejs-slice-icon);
    background: transparent;
    cursor: pointer;
}
.w-threejs-slice-btn-label {
    gap: 4px;
    width: auto;
    padding: 0 8px;
    border: 1px solid var(--w-threejs-slice-border);
    color: var(--w-threejs-slice-text);
    white-space: nowrap;
}
.w-threejs-slice-btn-active {
    color: var(--w-threejs-slice-focus);
}
.w-threejs-slice-btn:hover, .w-threejs-slice-menu-item:hover {
    background: var(--w-threejs-slice-hover);
}
.w-threejs-slice-btn:active, .w-threejs-slice-menu-item:active {
    background: var(--w-threejs-slice-press);
}
.w-threejs-slice-btn-blank {
    width: 28px;
    height: 28px;
}
.w-threejs-slice-tooltip {
    padding: 3px 0;
    font-size: 12px;
    white-space: nowrap;
}

/* 選單 */
.w-threejs-slice-menu {
    padding: 4px;
    border: 1px solid var(--w-threejs-slice-border);
    border-radius: 4px;
    font-size: 13px;
    line-height: 18px;
}
.w-threejs-slice-menu-item {
    display: block;
    width: 100%;
    margin: 0;
    padding: 5px 10px;
    border: 0;
    border-radius: 3px;
    font: inherit;
    text-align: left;
    white-space: nowrap;
    color: var(--w-threejs-slice-text);
    background: transparent;
    cursor: pointer;
}
.w-threejs-slice-menu-item-active {
    color: var(--w-threejs-slice-focus);
}

/* 群組 */
.w-threejs-slice-group + .w-threejs-slice-group {
    margin-top: 8px;
}
.w-threejs-slice-group-head {
    display: flex;
    align-items: center;
    padding-right: 4px;
    border-radius: 4px;
    background: var(--w-threejs-slice-group-background);
}
.w-threejs-slice-group-name {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: 30px;
    margin: 0;
    padding: 0 4px;
    border: 0;
    border-radius: 4px;
    font: inherit;
    font-weight: bold;
    text-align: left;
    color: var(--w-threejs-slice-text);
    background: transparent;
    cursor: pointer;
}
.w-threejs-slice-group-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.w-threejs-slice-empty {
    padding: 6px 8px;
    color: var(--w-threejs-slice-sub-text);
}

/* 共用刻度與位置軌道: 兩者左右起訖相同, 內部各留8px供標記與端點文字外伸 */
.w-threejs-slice-ruler-box {
    padding: 4px 0 0 24px;
}
.w-threejs-slice-ruler-box-wide {
    padding-left: 300px;
}
.w-threejs-slice-ruler {
    height: 26px;
    font-size: 11px;
    line-height: 14px;
    cursor: copy;
    user-select: none;
}
.w-threejs-slice-axis {
    position: relative;
    height: 100%;
    margin: 0 8px;
}
.w-threejs-slice-ruler .w-threejs-slice-axis {
    border-bottom: 1px solid var(--w-threejs-slice-track);
}
.w-threejs-slice-tick {
    position: absolute;
    bottom: 0;
    width: 1px;
    height: 6px;
    transform: translateX(-50%);
    background: var(--w-threejs-slice-track);
}
.w-threejs-slice-tick-text {
    position: absolute;
    top: 3px;
    transform: translateX(-50%);
    white-space: nowrap;
    color: var(--w-threejs-slice-tick-text);
}
.w-threejs-slice-track {
    height: 24px;
}
.w-threejs-slice-track-line {
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    height: 2px;
    margin-top: -1px;
    background: var(--w-threejs-slice-track);
}
.w-threejs-slice-track-range {
    position: absolute;
    top: 50%;
    height: 4px;
    margin-top: -2px;
    background: var(--w-threejs-slice-range);
}
.w-threejs-slice-track-part {
    position: absolute;
    top: 50%;
    width: 2px;
    height: 12px;
    margin-top: -6px;
    transform: translateX(-50%);
    background: var(--w-threejs-slice-range);
}
.w-threejs-slice-mark {
    position: absolute;
    top: 50%;
    width: 12px;
    height: 12px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: var(--w-threejs-slice-mark);
    box-shadow: 0 0 0 2px var(--w-threejs-slice-mark-outline);
    cursor: ew-resize;
    user-select: none;
    touch-action: none;
}
.w-threejs-slice-mark::before { /* 擴大命中範圍 */
    content: '';
    position: absolute;
    top: -6px;
    right: -4px;
    bottom: -6px;
    left: -4px;
}
.w-threejs-slice-mark-from, .w-threejs-slice-mark-to {
    width: 8px;
    height: 16px;
    border-radius: 2px;
}
.w-threejs-slice-mark-from::before { /* 起點與終點之命中範圍各往外側加大, 兩者重疊時仍可各自拖曳 */
    left: -8px;
    right: 0;
}
.w-threejs-slice-mark-to::before {
    left: 0;
    right: -8px;
}
.w-threejs-slice-panel .w-threejs-slice-mark:focus-visible {
    outline-offset: 2px;
}

/* 列 */
.w-threejs-slice-item-moving {
    position: relative;
    z-index: 1;
    border-radius: 4px;
    background: var(--w-threejs-slice-group-background);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}
.w-threejs-slice-row {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr) auto;
    align-items: center;
    padding: 2px 0;
    border-radius: 4px;
    outline: 0;
}
.w-threejs-slice-row-wide {
    grid-template-columns: 24px 152px 120px minmax(0, 1fr);
}
.w-threejs-slice-row-wide .w-threejs-slice-cell-track { /* 標記之命中範圍不蓋住刪除鈕 */
    padding-left: 4px;
}
.w-threejs-slice-row:not(.w-threejs-slice-row-wide) .w-threejs-slice-cell-track {
    grid-column: 2 / 4;
}
.w-threejs-slice-grip {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 28px;
    border-radius: 4px;
    color: var(--w-threejs-slice-icon);
    cursor: grab;
    user-select: none;
    touch-action: none;
}
.w-threejs-slice-item-moving .w-threejs-slice-grip {
    cursor: grabbing;
}
.w-threejs-slice-cell-name {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    padding-right: 4px;
}
.w-threejs-slice-name {
    min-width: 0;
    padding: 4px;
    overflow: hidden;
    border-radius: 4px;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: text;
}
.w-threejs-slice-count {
    flex-shrink: 0;
    color: var(--w-threejs-slice-sub-text);
}
.w-threejs-slice-row-hidden .w-threejs-slice-name, .w-threejs-slice-row-hidden .w-threejs-slice-count {
    color: var(--w-threejs-slice-hidden-text);
}
.w-threejs-slice-warn {
    display: flex;
    flex-shrink: 0;
    color: var(--w-threejs-slice-warn);
}
.w-threejs-slice-cell-btns {
    display: flex;
}

/* 輸入欄 */
.w-threejs-slice-input {
    width: 100%;
    min-width: 0;
    height: 26px;
    margin: 0;
    padding: 0 6px;
    border: 1px solid var(--w-threejs-slice-border);
    border-radius: 4px;
    font: inherit;
    color: var(--w-threejs-slice-text);
    background: var(--w-threejs-slice-input-background);
    appearance: textfield;
}
.w-threejs-slice-input::-webkit-inner-spin-button, .w-threejs-slice-input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
}
.w-threejs-slice-num {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
.w-threejs-slice-num input[type="range"] {
    flex: 1;
    min-width: 0;
    height: 18px;
    margin: 0;
    border-radius: 4px;
    background: transparent;
    appearance: none;
    cursor: pointer;
}
.w-threejs-slice-num input[type="range"]::-webkit-slider-runnable-track {
    height: 2px;
    background: var(--w-threejs-slice-track);
}
.w-threejs-slice-num input[type="range"]::-moz-range-track {
    height: 2px;
    background: var(--w-threejs-slice-track);
}
.w-threejs-slice-num input[type="range"]::-webkit-slider-thumb {
    width: 12px;
    height: 12px;
    margin-top: -5px;
    border: 0;
    border-radius: 50%;
    background: var(--w-threejs-slice-mark);
    box-shadow: 0 0 0 2px var(--w-threejs-slice-mark-outline);
    appearance: none;
}
.w-threejs-slice-num input[type="range"]::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border: 0;
    border-radius: 50%;
    background: var(--w-threejs-slice-mark);
    box-shadow: 0 0 0 2px var(--w-threejs-slice-mark-outline);
}
.w-threejs-slice-num input[type="range"] + .w-threejs-slice-input {
    flex: 0 0 60px;
}
.w-threejs-slice-unit {
    flex: 0 0 14px;
    color: var(--w-threejs-slice-sub-text);
}

/* 編輯區 */
.w-threejs-slice-editor {
    margin: 2px 0 6px 24px;
    padding: 8px;
    border: 1px solid var(--w-threejs-slice-border);
    border-radius: 4px;
}
.w-threejs-slice-field {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    justify-items: start;
    margin-top: 6px;
}
.w-threejs-slice-field > .w-threejs-slice-num, .w-threejs-slice-field > .w-threejs-slice-pair {
    justify-self: stretch;
}
.w-threejs-slice-field-name {
    color: var(--w-threejs-slice-sub-text);
}
.w-threejs-slice-pair {
    display: flex;
    gap: 8px;
}
.w-threejs-slice-pair-item {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
}
.w-threejs-slice-pair-name {
    flex-shrink: 0;
    color: var(--w-threejs-slice-sub-text);
}
.w-threejs-slice-sect {
    margin-top: 12px;
    font-weight: bold;
}
.w-threejs-slice-subsect {
    margin-top: 10px;
}
.w-threejs-slice-subsect-name {
    margin-right: 6px;
}
.w-threejs-slice-subsect .w-threejs-slice-hint {
    display: inline-block; /* 放不下時整段換行, 不從句中拆開 */
}
.w-threejs-slice-hint {
    font-size: 12px;
    color: var(--w-threejs-slice-sub-text);
}
</style>
