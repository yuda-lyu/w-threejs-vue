<template>
    <div
        :style="`position:relative; width:${widthInp}px; height:${heightInp}px;`"
        :loading="loading"
    >

        <!-- 圖台區 -->
        <!-- 須使用isolation:isolate自成堆疊層, 標註之z-index才不會越出圖台而蓋住選單與圖例 -->
        <div
            ref="panel"
            :style="`isolation:isolate; width:${widthInp}px; height:${heightInp}px; opacity:${loading?0:1};`"
            v-domresize
            @domresize="resizePanel"
        ></div>

        <!-- 輔助區 -->
        <!-- 須使用pointer-events:none吃掉事件, 才能點擊選單區透明區域 -->
        <div
            :style="`position:absolute; top:0px; left:0px; pointer-events:none;`"
            v-if="!loading"
        >

            <div :style="`padding:${panelItemsHeights.start}px ${space}px ${space}px ${space}px; display:flex; align-items:flex-start;`">

                <!-- 設定區 -->
                <!-- 須使用pointer-events:auto恢復子元素接收事件, 才能點擊與捲動選單 -->
                <WPanelScrolly
                    :style="`width:${panelItemsIconSize}px; height:${panelItemsHeights.heightMax}px; pointer-events:auto;`"
                    :bar-opacity="0"
                    :bar-opacity-hover="0.8"
                >

                    <WGroupIconCheck
                        ref="menu"
                        :items="useItems"
                        :dir="'vertical'"
                        :iconColor="'#aaa'"
                        :iconColorHover="'#ccc'"
                        :iconColorFocus="'#ccc'"
                        :iconColorActive="'#fff'"
                        :backgroundColor="'#000'"
                        :backgroundColorHover="'#111'"
                        :backgroundColorFocus="'#111'"
                        :backgroundColorActive="'#444'"
                        :seplineColor="'#333'"
                        :tooltipTextFontSize="'0.7rem'"
                        :value="itemsSelects"
                        _input="updateItem"
                        @click="ckItem"
                    ></WGroupIconCheck>

                </WPanelScrolly>

                <template v-if="useLegend">

                    <div :style="`padding-left:${space}px;`"></div>

                    <!-- 圖例區 -->
                    <!-- 須使用pointer-events:none吃掉事件, 才能點擊選單區透明區域 -->
                    <!-- 剖面面板開啟而寬度不足時只隱藏而不移除, 使其寬度仍可量得 -->
                    <div
                        ref="legend"
                        :style="`box-sizing:border-box; max-width:200px; padding:5px; border-radius:4px; background:${useLegendBackgroundColor}; pointer-events:auto; ${useSlice&&!slicePanelLayout.isLegend?'visibility:hidden;':''}`"
                        v-domresize="{event:'resize',sync:true}"
                        @domresize="resizeLegend"
                    >
                        <div :style="`${useLegendHeight}`">

                            <div
                                :style="``"
                                :key="'km-'+meshKeys[km]"
                                v-for="(m,km) in meshs"
                            >

                                <div style="display:flex; align-items:center; padding:3px;">

                                    <WIcon
                                        style="cursor:pointer;"
                                        :icon="m.visible?mdiEyeOutline:mdiEyeOffOutline"
                                        :color="'#ccc'"
                                        :colorHover="'#ddd'"
                                        :size="20"
                                        @click="toggleMeshVisible(m,km)"
                                    ></WIcon>

                                    <div style="padding-left:5px;"></div>

                                    <WColorSelect
                                        panelMode="flat"
                                        theme="dark"
                                        :colorBlockBorderColor="'#888'"
                                        :showColorText="false"
                                        v-bind="legendTextsColor"
                                        :value="getMeshColor(m)"
                                        @input="(c)=>{setMeshColor(m,km,c)}"
                                    ></WColorSelect>

                                    <div style="padding-left:5px;"></div>

                                    <!-- 左右內距以等量之負外距抵消: 裁切線退到字外, 不裁到字緣之反鋸齒 -->
                                    <div
                                        :style="`min-width:0; margin:0 -2px; padding:0 2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:${m.labelTextColor}; font-size:${m.labelTextFontSize}; font-family:${m.labelTextFontFamily};`"
                                        :title="m.labelText"
                                    >
                                        {{m.labelText}}
                                    </div>

                                </div>

                            </div>

                        </div>
                    </div>

                </template>

            </div>

        </div>

        <!-- 剖面面板, 左側兩角者位於選單與圖例右方 -->
        <SlicePanel
            :style="`${slicePanelPosition.startsWith('top')?`top:${slicePanelHeights.start}px;`:`bottom:${slicePanelHeights.start}px;`} ${slicePanelPosition.endsWith('left')?`left:${slicePanelLayout.left}px;`:`right:${space}px;`}`"
            :ctl="slicePanelCtl"
            :texts="sliceTexts"
            :colors="sliceColors"
            :theme="sliceTheme"
            :position="slicePanelPosition"
            :folds="sliceGroupsFold"
            :width="slicePanelLayout.width"
            :widthMax="slicePanelLayout.widthMax"
            :heightMax="slicePanelHeights.heightMax"
            v-if="!loading&&useSlice&&slicePanelCtl!==null"
            @close="onPanelClose"
            @change="onPanelChange"
            @drag-width="(width)=>{slicePanelWidthDrag=width}"
        ></SlicePanel>

    </div>
</template>

<script>
import { mdiCogOutline, mdiAxis, mdiAxisZRotateCounterclockwise, mdiGrid, mdiProjectorScreenOutline, mdiPackageVariantClosed, mdiListBoxOutline, mdiEyeOutline, mdiEyeOffOutline } from '@mdi/js/mdi.js'
import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import map from 'lodash-es/map.js'
import keyBy from 'lodash-es/keyBy.js'
import size from 'lodash-es/size.js'
import toUpper from 'lodash-es/toUpper.js'
import keys from 'lodash-es/keys.js'
import omit from 'lodash-es/omit.js'
import pick from 'lodash-es/pick.js'
import pull from 'lodash-es/pull.js'
import isEqual from 'lodash-es/isEqual.js'
import isObjectLike from 'lodash-es/isObjectLike.js'
import cloneDeep from 'lodash-es/cloneDeep.js'
import waitFun from 'wsemi/src/waitFun.mjs'
import haskey from 'wsemi/src/haskey.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isEle from 'wsemi/src/isEle.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import debounce from 'wsemi/src/debounce.mjs'
import strleft from 'wsemi/src/strleft.mjs'
import strdelleft from 'wsemi/src/strdelleft.mjs'
import oc from 'wsemi/src/color.mjs'
import domResize from 'w-component-vue/src/js/domResize.mjs'
import WPanelScrolly from 'w-component-vue/src/components/WPanelScrolly.vue'
import WGroupIconCheck from 'w-component-vue/src/components/WGroupIconCheck.vue'
import WIcon from 'w-component-vue/src/components/WIcon.vue'
import WColorSelect from 'w-component-vue/src/components/WColorSelect.vue'
import plot3d, { getMeshKeys, getSlicePanel } from '../js/plot3d.mjs'
import copyOpt from '../js/copyOpt.mjs'
import logDiag from '../js/logDiag.mjs'
import { normCompOpt, normPlot3dOpt } from '../js/plot3dOpts.mjs'
import { calcPanelLayout, calcPanelHeight } from '../js/slicePanelCalc.mjs'
import { getColorTexts } from '../js/sliceTexts.mjs'
import { getSliceColors } from '../js/sliceThemes.mjs'
import SlicePanel from './slice/SlicePanel.vue'


let pathXY = `M 11.846997,18.39162 H 10.298964 L 7.0132374,12.771255 3.7275112,18.39162 H 2.1683717 L 6.2340948,11.441753 2.4024562,4.8687472 H 3.9504895 L 7.0132374,10.102848 10.064879,4.8687472 h 1.548034 L 7.7821281,11.441753 Z M 22.650766,4.8687472 18.552578,11.922776 v 6.468844 h -1.436971 v -6.450037 l -4.13236,-7.0728358 h 1.548034 l 3.285725,5.6203648 3.285727,-5.6203648 z`
let pathXZ = `M 11.271926,18.568104 H 9.7408431 L 6.4910943,12.996958 3.2413455,18.568104 H 1.6992781 L 5.7204831,11.679099 1.9307994,5.1636556 H 3.4618823 L 6.4910943,10.351919 9.5093217,5.1636556 H 11.040404 L 7.2515659,11.679099 Z m 10.465779,0 h -8.889914 v -0.57002 L 19.886379,6.3137351 H 13.067483 V 5.1636556 h 8.670222 V 5.7429974 L 14.698273,17.418742 h 7.039432 z`
let pathYZ = `M 22.049294,18.372083 H 12.678108 V 17.831045 L 20.097742,6.7407687 H 12.910584 V 5.6491633 h 9.13871 v 0.549886 L 14.628768,17.281159 h 7.420526 z M 11.249404,5.6491633 6.976656,12.285907 v 6.086176 H 5.4784775 V 12.303601 L 1.1701008,5.6491633 H 2.7840719 L 6.2097526,10.937053 9.635433,5.6491633 Z`


/**
 * @vue-prop {Object} [opt={}] 輸入設定物件，預設{}，未給、null、不為物件或無法讀取者視為{}；下列各設定鍵之初始化與其後更新(改值、設null、刪鍵)套用同一套規則，未給或無效值一律回到預設值(cameraPos、labelTextColor、labelTextFontFamily、labelTextFontSize、useLiteRender僅於初始化讀取，其後之更新不生效)
 * @vue-prop {Number} [opt.width=0] 輸入元件寬度數字，單位px，須為大於等於0之有限數或數字字串，未給或無效取預設0
 * @vue-prop {Number} [opt.height=0] 輸入元件高度數字，單位px，須為大於等於0之有限數或數字字串，未給或無效取預設0
 * @vue-prop {Array} [opt.items=[]] 輸入3D場景中要渲染的物件資料陣列，預設[]；元素之color未給或無法解析時取'#fff'；載入失敗之元素略過，其餘照常顯示，setMeshColor等方法所用之模型索引依已載入者之順序；元素之各鍵如下
 * @vue-prop {String} opt.items[].url 輸入模型檔之網址字串
 * @vue-prop {String} [opt.items[].type] 輸入模型檔之格式字串，可選'stl'、'vtp'，不分大小寫，未給時取url之副檔名(不計第一個?或#以後之部分)；url沒有副檔名(如blob:網址)者必填，否則該檔載入失敗
 * @vue-prop {String} [opt.items[].name] 輸入名稱字串，用於圖例與模型之標籤
 * @vue-prop {String} [opt.items[].color='#fff'] 輸入顏色字串，可含透明度，未給或無法解析時取預設'#fff'
 * @vue-prop {String} [opt.backgroundColor='#222'] 輸入場景背景色字串，須為可解析之顏色，未給或無效取預設'#222'
 * @vue-prop {Boolean} [opt.useAutoRotate=false] 輸入是否啟用自動旋轉布林值，只收true或false，未給或無效取預設false
 * @vue-prop {Number} [opt.autoRotateDeg=20] 輸入自動旋轉角度數字，單位度，須為有限數或數字字串，未給或無效取預設20
 * @vue-prop {Boolean} [opt.useLiteRender=null] 輸入是否使用精簡繪圖布林值，只收true或false，未給或無效取預設null，代表自動：以軟體繪圖(無顯示卡)者使用；精簡繪圖關閉邊緣平滑；僅於初始化讀取，其後之更新不生效
 * @vue-prop {Boolean} [opt.useMoveLod=null] 輸入移動視角期間是否以簡化模型繪製布林值，只收true或false，未給或無效取預設null，代表使用精簡繪圖時才啟用；停止移動後恢復完整模型，全部模型合計不逾50000個三角形者不簡化；點選、範圍、剖面與getInst().render()一律取自完整模型；頁面不能使用背景執行緒或WebAssembly者，移動期間亦畫完整模型
 * @vue-prop {Boolean} [opt.useHelperAxes=true] 輸入是否顯示輔助軸線布林值，只收true或false，未給或無效取預設true
 * @vue-prop {Number} [opt.helperAxesLengthRatio=1] 輸入輔助軸線長度比例數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {Boolean} [opt.useHelperGrid=true] 輸入是否顯示輔助網格布林值，只收true或false，未給或無效取預設true
 * @vue-prop {Number} [opt.helperGridLengthRatio=5] 輸入輔助網格長度比例數字，須為大於等於0之有限數或數字字串，未給或無效取預設5
 * @vue-prop {Number} [opt.helperGridDensity=50] 輸入輔助網格密度數字，須為大於等於0且小於等於100000之有限數或數字字串，未給或無效取預設50
 * @vue-prop {Number} [opt.helperGridPositionRatioZ=-1] 輸入輔助網格Z軸位置比例數字，須為有限數或數字字串，未給或無效取預設-1
 * @vue-prop {Boolean} [opt.useLightAmbient=true] 輸入是否啟用環境光布林值，只收true或false，未給或無效取預設true
 * @vue-prop {String} [opt.lightAmbientColor='#999'] 輸入環境光顏色字串，須為可解析之顏色，未給或無效取預設'#999'
 * @vue-prop {Boolean} [opt.useLightPoint=false] 輸入是否啟用點光源布林值，只收true或false，未給或無效取預設false
 * @vue-prop {Array} [opt.lightPointPoss] 輸入點光源位置陣列，須為非空之座標陣列清單[[x,y,z],...]，未給或無效取預設[[5,5,5],[-5,5,5],[5,-5,5]]
 * @vue-prop {String} [opt.lightPointColor='#fff'] 輸入點光源顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.lightPointIntensity=100] 輸入點光源強度數字，須為大於等於0之有限數或數字字串，未給或無效取預設100
 * @vue-prop {Number} [opt.lightPointDistance=0] 輸入點光源照射距離數字，須為大於等於0之有限數或數字字串，未給或無效取預設0
 * @vue-prop {Number} [opt.lightPointDecay=2] 輸入點光源衰減率數字，須為大於等於0之有限數或數字字串，未給或無效取預設2
 * @vue-prop {Boolean} [opt.useLightDirection=true] 輸入是否啟用平行光布林值，只收true或false，未給或無效取預設true
 * @vue-prop {String} [opt.lightDirectionColor='#fff'] 輸入平行光顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.lightDirectionIntensity=3] 輸入平行光強度數字，須為大於等於0之有限數或數字字串，未給或無效取預設3
 * @vue-prop {Array} [opt.lightDirectionPos] 輸入平行光位置物件，須為座標陣列[x,y,z]，元素為有限數或數字字串(未給之元素視為0)，未給或無效取預設[10,10,10]
 * @vue-prop {Boolean} [opt.useAxis=false] 輸入是否顯示座標軸布林值，只收true或false，未給或無效取預設false
 * @vue-prop {String} [opt.axisXTitle='X'] 輸入X軸標題文字字串，須為非空字串，未給或無效取預設'X'
 * @vue-prop {String} [opt.axisXTitleColor='#fff'] 輸入X軸標題顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisXTitleFontSize='1.0rem'] 輸入X軸標題字型大小字串，須為非空字串，未給或無效取預設'1.0rem'
 * @vue-prop {String} [opt.axisXTitleFontFamily='Microsoft JhengHei'] 輸入X軸標題字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {Number} [opt.axisXTitleDistance=0.22] 輸入X軸標題與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.22
 * @vue-prop {String} [opt.axisXLineColor='#fff'] 輸入X軸線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisXLineWidth=1] 輸入X軸線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.axisXTickLineColor='#fff'] 輸入X軸刻度線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisXTickLineWidth=1] 輸入X軸刻度線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {Number} [opt.axisXTickLineLength=0.03] 輸入X軸刻度線長度數字，須為大於等於0之有限數或數字字串，未給或無效取預設0.03
 * @vue-prop {Number} [opt.axisXTickNum=11] 輸入X軸刻度數量數字，須為1至1000之整數或整數字串，未給或無效取預設11
 * @vue-prop {Number} [opt.axisXTickLabelDistance=0.11] 輸入X軸刻度標籤與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.11
 * @vue-prop {Number} [opt.axisXTickLabelDig=0] 輸入X軸刻度標籤小數位數數字，標籤為該刻度位置所對應之模型原始座標，須為0至100之整數或整數字串，未給或無效取預設0
 * @vue-prop {String} [opt.axisXTickLabelColor='#fff'] 輸入X軸刻度標籤顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisXTickLabelFontSize='0.7rem'] 輸入X軸刻度標籤字型大小字串，須為非空字串，未給或無效取預設'0.7rem'
 * @vue-prop {String} [opt.axisXTickLabelFontFamily='Microsoft JhengHei'] 輸入X軸刻度標籤字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {String} [opt.axisXGridLineColor='transparent'] 輸入X軸網格線顏色字串，須為可解析之顏色，未給或無效取預設'transparent'
 * @vue-prop {Number} [opt.axisXGridLineWidth=1] 輸入X軸網格線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.axisYTitle='Y'] 輸入Y軸標題文字字串，須為非空字串，未給或無效取預設'Y'
 * @vue-prop {String} [opt.axisYTitleColor='#fff'] 輸入Y軸標題顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisYTitleFontSize='1.0rem'] 輸入Y軸標題字型大小字串，須為非空字串，未給或無效取預設'1.0rem'
 * @vue-prop {String} [opt.axisYTitleFontFamily='Microsoft JhengHei'] 輸入Y軸標題字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {Number} [opt.axisYTitleDistance=0.22] 輸入Y軸標題與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.22
 * @vue-prop {String} [opt.axisYLineColor='#fff'] 輸入Y軸線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisYLineWidth=1] 輸入Y軸線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.axisYTickLineColor='#fff'] 輸入Y軸刻度線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisYTickLineWidth=1] 輸入Y軸刻度線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {Number} [opt.axisYTickLineLength=0.03] 輸入Y軸刻度線長度數字，須為大於等於0之有限數或數字字串，未給或無效取預設0.03
 * @vue-prop {Number} [opt.axisYTickNum=11] 輸入Y軸刻度數量數字，須為1至1000之整數或整數字串，未給或無效取預設11
 * @vue-prop {Number} [opt.axisYTickLabelDistance=0.11] 輸入Y軸刻度標籤與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.11
 * @vue-prop {Number} [opt.axisYTickLabelDig=0] 輸入Y軸刻度標籤小數位數數字，標籤為該刻度位置所對應之模型原始座標，須為0至100之整數或整數字串，未給或無效取預設0
 * @vue-prop {String} [opt.axisYTickLabelColor='#fff'] 輸入Y軸刻度標籤顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisYTickLabelFontSize='0.7rem'] 輸入Y軸刻度標籤字型大小字串，須為非空字串，未給或無效取預設'0.7rem'
 * @vue-prop {String} [opt.axisYTickLabelFontFamily='Microsoft JhengHei'] 輸入Y軸刻度標籤字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {String} [opt.axisYGridLineColor='transparent'] 輸入Y軸網格線顏色字串，須為可解析之顏色，未給或無效取預設'transparent'
 * @vue-prop {Number} [opt.axisYGridLineWidth=1] 輸入Y軸網格線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.axisZTitle='Z'] 輸入Z軸標題文字字串，須為非空字串，未給或無效取預設'Z'
 * @vue-prop {String} [opt.axisZTitleColor='#fff'] 輸入Z軸標題顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisZTitleFontSize='1.0rem'] 輸入Z軸標題字型大小字串，須為非空字串，未給或無效取預設'1.0rem'
 * @vue-prop {String} [opt.axisZTitleFontFamily='Microsoft JhengHei'] 輸入Z軸標題字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {Number} [opt.axisZTitleDistance=0.22] 輸入Z軸標題與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.22
 * @vue-prop {String} [opt.axisZLineColor='#fff'] 輸入Z軸線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisZLineWidth=1] 輸入Z軸線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.axisZTickLineColor='#fff'] 輸入Z軸刻度線顏色字串，須為可解析之顏色，未給或無效取預設'#fff'
 * @vue-prop {Number} [opt.axisZTickLineWidth=1] 輸入Z軸刻度線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {Number} [opt.axisZTickLineLength=0.03] 輸入Z軸刻度線長度數字，須為大於等於0之有限數或數字字串，未給或無效取預設0.03
 * @vue-prop {Number} [opt.axisZTickNum=11] 輸入Z軸刻度數量數字，須為1至1000之整數或整數字串，未給或無效取預設11
 * @vue-prop {Number} [opt.axisZTickLabelDistance=0.11] 輸入Z軸刻度標籤與軸線距離數字，須為有限數或數字字串，未給或無效取預設0.11
 * @vue-prop {Number} [opt.axisZTickLabelDig=0] 輸入Z軸刻度標籤小數位數數字，標籤為該刻度位置所對應之模型原始座標，須為0至100之整數或整數字串，未給或無效取預設0
 * @vue-prop {String} [opt.axisZTickLabelColor='#fff'] 輸入Z軸刻度標籤顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.axisZTickLabelFontSize='0.7rem'] 輸入Z軸刻度標籤字型大小字串，須為非空字串，未給或無效取預設'0.7rem'
 * @vue-prop {String} [opt.axisZTickLabelFontFamily='Microsoft JhengHei'] 輸入Z軸刻度標籤字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {String} [opt.axisZGridLineColor='transparent'] 輸入Z軸網格線顏色字串，須為可解析之顏色，未給或無效取預設'transparent'
 * @vue-prop {Number} [opt.axisZGridLineWidth=1] 輸入Z軸網格線寬度數字，須為大於等於0之有限數或數字字串，未給或無效取預設1
 * @vue-prop {String} [opt.cameraType='perspective'] 輸入相機類型字串，可選'perspective'或'orthographic'，未給或無效取預設'perspective'
 * @vue-prop {Number} [opt.cameraFov=35] 輸入透視相機視野角度數字，須為大於0且小於180之有限數或數字字串，未給或無效取預設35
 * @vue-prop {Number} [opt.cameraNear=0.1] 輸入相機近裁剪面數字，須為大於0之有限數或數字字串，未給或無效取預設0.1
 * @vue-prop {Number} [opt.cameraFar=1000] 輸入相機遠裁剪面數字，須為大於0之有限數或數字字串，未給或無效取預設1000
 * @vue-prop {Number} [opt.cameraOrthographicRatio=0.5] 輸入正交相機比例數字，須為大於0之有限數或數字字串，未給或無效取預設0.5
 * @vue-prop {Number} [opt.cameraAzimuthAngle=130] 輸入相機方位角(水平角度)數字，單位度，因可通過UI改變導致Vue無法監聽變數有變而觸發computed，故建議直接使用setCameraAzimuthAngle變更，須為有限數或數字字串；未給或無效時，有給opt.cameraPos者取該位置之方位角，否則取預設130
 * @vue-prop {Number} [opt.cameraPolarAngle=50] 輸入相機極角(垂直角度)數字，單位度，因可通過UI改變導致Vue無法監聽變數有變而觸發computed，故建議直接使用setCameraPolarAngle變更，須為有限數或數字字串；未給或無效時，有給opt.cameraPos者取該位置之極角，否則取預設50
 * @vue-prop {Array} [opt.cameraPos] 輸入相機初始位置座標陣列，須為座標陣列[x,y,z]，元素為有限數或數字字串(未給之元素視為0)，未給或無效取預設[1,1,1]；相機由該位置看向原點，另給opt.cameraAzimuthAngle或opt.cameraPolarAngle者，該角度以其為準；正上方與正下方之位置沒有方位角，取0；只決定方向，遠近由opt.cameraFov與模型範圍決定
 * @vue-prop {String} [opt.labelTextColor='#fff'] 輸入區塊標籤文字顏色字串，須為非空字串，未給或無效取預設'#fff'
 * @vue-prop {String} [opt.labelTextFontFamily='Microsoft JhengHei'] 輸入區塊標籤字型字串，須為非空字串，未給或無效取預設'Microsoft JhengHei'
 * @vue-prop {String} [opt.labelTextFontSize='0.8rem'] 輸入區塊標籤字型大小字串，須為非空字串，未給或無效取預設'0.8rem'
 * @vue-prop {Array} [opt.slices=[]] 輸入剖面陣列，預設[]，非陣列視為[]；為整份替換之指令，與上次套用之內容相同者(含每次重繪皆產生新物件之模板字面值)不動作，故不會還原以剖面面板或getInst()之方法所作之修改，要還原須呼叫getInst()之setSlices；以getSlices()之結果給予本鍵或setSlices()者，各鍵皆視為明確給過，樣式不再隨opt.sliceStyle改變，位置也不再隨模型改變；元素之各鍵如下，type無效或num給了而無效者整筆略過而不影響其餘元素，全部無效時即為空清單(不保留原有之剖面)，opt.debug為true時逐一提示略過者，其餘鍵無效取預設。剖面為無限平面，以全部模型(含隱藏者)之範圍盒為界，座標與長度皆為模型座標
 * @vue-prop {String} opt.slices[].type 輸入剖面種類字串，可選'x'(垂直X軸)、'y'(垂直Y軸)、'line'(通過兩點之斜剖面)，必填
 * @vue-prop {String} [opt.slices[].id] 輸入識別字串，須為非空字串，未給、無效或與前面之元素重複時自動產生
 * @vue-prop {String} [opt.slices[].name] 輸入名稱字串，顯示於剖面外框左上角，須為非空且至多60字之字串，未給或無效時依種類自動命名(例如'X1')
 * @vue-prop {Boolean} [opt.slices[].visible=true] 輸入是否顯示布林值，false時不畫亦不切除模型
 * @vue-prop {Number} [opt.slices[].num] 輸入等分之片數，須為1至100之整數或整數字串，給了即為等分剖面(於from與to之間均分，兩端不取)，未給即為單一剖面
 * @vue-prop {Number} [opt.slices[].pos=null] 輸入單一x、y剖面之位置數字，null時取模型範圍之中點，並隨模型增刪更換而變
 * @vue-prop {Array} [opt.slices[].a=null] 輸入單一斜剖面之起點座標陣列[x,y]，與b決定走向與通過之位置，null時取通過模型範圍中心、走向為+x之兩點
 * @vue-prop {Array} [opt.slices[].b=null] 輸入單一斜剖面之終點座標陣列[x,y]，與a之水平距離須大於模型最大邊長之1e-6倍，否則兩點皆取預設
 * @vue-prop {Number} [opt.slices[].z=null] 輸入斜剖面傾斜軸之高程數字，null時取模型範圍之高程中點，dip為90時不影響位置
 * @vue-prop {Number} [opt.slices[].dip=90] 輸入斜剖面之傾角數字，單位度，須為1至179，由a看向b時朝右側向下傾斜
 * @vue-prop {Number} [opt.slices[].azimuth=45] 輸入等分斜剖面之走向方位角數字，單位度，由+y起順時針
 * @vue-prop {Number} [opt.slices[].from=null] 輸入等分之起始位置數字，斜剖面者為沿法向距模型範圍中心(高程取z)之距離，null時取模型邊界
 * @vue-prop {Number} [opt.slices[].to=null] 輸入等分之結束位置數字，同from
 * @vue-prop {String} [opt.slices[].clip='none'] 輸入單一剖面切除模型之側字串，可選'none'(不切除)、'positive'(切除法向所指側)、'negative'(切除相反側)，法向於x、y剖面為+x、+y，斜剖面為由a看向b時之右側
 * @vue-prop {Number} [opt.slices[].opacity] 輸入切面之不透明度數字，須為0至1，不受模型顏色之透明度影響；本鍵與以下四鍵未給時一律隨opt.sliceStyle之現值
 * @vue-prop {Number} [opt.slices[].frameWidth] 輸入外框寬度數字，單位px，須為0至20，0為不畫
 * @vue-prop {String} [opt.slices[].frameColor] 輸入外框顏色字串，須為可解析之顏色，可含透明度
 * @vue-prop {Number} [opt.slices[].lineWidth] 輸入切面與模型交線之寬度數字，單位px，須為0至20，0為不畫
 * @vue-prop {String} [opt.slices[].lineColor] 輸入交線顏色字串，須為可解析之顏色，可含透明度
 * @vue-prop {Object} [opt.sliceStyle] 輸入剖面之共用樣式物件，子鍵同opt.slices元素之opacity、frameWidth、frameColor、lineWidth、lineColor，預設為1、1、'rgba(255,255,255,0.45)'、1、'rgba(26,26,26,1)'，未給或無效之子鍵取預設，只影響未明確給過該鍵之剖面
 * @vue-prop {Boolean} [opt.useSlice=false] 輸入是否顯示剖面面板布林值，預設false；為起始值與變更指令，只在此鍵本身之值改變時套用，其他設定改變時保留使用者手動切換之現況；面板關閉時不建立其內容
 * @vue-prop {Array} [opt.sliceGroupsFold=[]] 輸入剖面面板收合之群組陣列，元素可選'x'、'y'、'line'，未知元素濾除，未給或無效取預設[]；套用時機同opt.useSlice
 * @vue-prop {String} [opt.slicePanelPosition='top-left'] 輸入剖面面板停駐角落字串，可選'top-left'、'top-right'、'bottom-left'、'bottom-right'，未給或無效取預設'top-left'；左側兩角者位於選單與圖例右方；套用時機同opt.useSlice
 * @vue-prop {Number} [opt.slicePanelWidth=null] 輸入剖面面板寬度數字，單位px，須為大於等於300之有限數或數字字串，未給或無效取預設null，即420，可用寬度不足時縮小；可用寬度不足300時，面板開啟期間不顯示圖例；套用時機同opt.useSlice
 * @vue-prop {Number} [opt.slicePanelHeightMax=null] 輸入剖面面板最大高度數字，單位px，須為大於0之有限數或數字字串，未給或無效取預設null，即圖台高度減上下間距；停駐上緣者之上間距含opt.menuYShift，停駐下緣者不受其影響；面板一律不超出圖台上下緣；內容超過時只捲動清單
 * @vue-prop {Object} [opt.sliceTexts] 輸入剖面之文字物件，含面板、自動名稱與選色器之文字，未給或非空字串以外之子鍵取預設之英文；自動名稱之子鍵為nameX、nameY、nameLine、nameXSplit、nameYSplit、nameLineSplit，其內之{n}代入流水號；全部子鍵見README
 * @vue-prop {String} [opt.sliceTheme='dark'] 輸入剖面面板主題字串，可選'dark'、'light'，未給或無效取預設'dark'
 * @vue-prop {Object} [opt.sliceColors={}] 輸入剖面面板自訂顏色物件，值須為可解析之顏色，未給或無效之子鍵取主題之顏色；可給panelBackground、headBackground、groupBackground、inputBackground、text、subText、hiddenText、tickText、icon、border、track、range、mark、focus、warn
 * @vue-prop {Number} [opt.menuYShift=0] 輸入選單區域頂部位移數字，單位px，正值向下移動，停駐上緣之剖面面板隨之移動，須為有限數或數字字串，未給或無效取預設0
 * @vue-prop {Boolean} [opt.useSetting=true] 輸入是否顯示設定選單布林值，預設true；為起始值與變更指令，只在此鍵本身之值改變時套用，其他設定改變時保留使用者手動切換之現況
 * @vue-prop {String} [opt.menuSettingIcon] 輸入設定選單圖示字串，可為SVG path(如@mdi/js所匯出者)，或圖示字型之類名(如'mdi-cog'、'fas fa-cog')，後者之字型樣式表由使用端自行載入，預設mdiCogOutline
 * @vue-prop {String} [opt.menuSettingTooltip='Settings'] 輸入設定選單tooltip文字字串，預設'Settings'
 * @vue-prop {Boolean} [opt.useMenuItemHelperAxes=true] 輸入是否顯示輔助軸線選單項目布林值，預設true
 * @vue-prop {String} [opt.menuHelperAxesIcon] 輸入輔助軸線圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiAxis
 * @vue-prop {String} [opt.menuHelperAxesTooltip='Help axes'] 輸入輔助軸線tooltip文字字串，預設'Help axes'
 * @vue-prop {Boolean} [opt.useMenuItemHelperGrid=true] 輸入是否顯示輔助網格選單項目布林值，預設true
 * @vue-prop {String} [opt.menuHelperGridIcon] 輸入輔助網格圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiGrid
 * @vue-prop {String} [opt.menuHelperGridTooltip='Help grid'] 輸入輔助網格tooltip文字字串，預設'Help grid'
 * @vue-prop {Boolean} [opt.useMenuItemPerspective=true] 輸入是否顯示透視切換選單項目布林值，預設true
 * @vue-prop {String} [opt.menuPerspectiveIcon] 輸入透視切換圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiProjectorScreenOutline
 * @vue-prop {String} [opt.menuPerspectiveTooltip='Perspective'] 輸入透視切換tooltip文字字串，預設'Perspective'
 * @vue-prop {Boolean} [opt.useMenuItemAxis=true] 輸入是否顯示座標軸選單項目布林值，預設true
 * @vue-prop {String} [opt.menuAxisIcon] 輸入座標軸圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiPackageVariantClosed
 * @vue-prop {String} [opt.menuAxisTooltip='Axis'] 輸入座標軸tooltip文字字串，預設'Axis'
 * @vue-prop {Boolean} [opt.useMenuItemAutoRotate=true] 輸入是否顯示自動旋轉選單項目布林值，預設true
 * @vue-prop {String} [opt.menuAutoRotateIcon] 輸入自動旋轉圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiAxisZRotateCounterclockwise
 * @vue-prop {String} [opt.menuAutoRotateTooltip='Auto rotate'] 輸入自動旋轉tooltip文字字串，預設'Auto rotate'
 * @vue-prop {Boolean} [opt.useMenuItemViewXY=true] 輸入是否顯示XY平面視角選單項目布林值，預設true
 * @vue-prop {String} [opt.menuViewXYIcon] 輸入XY平面視角圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)
 * @vue-prop {String} [opt.menuViewXYTooltip='XY plane'] 輸入XY平面視角tooltip文字字串，預設'XY plane'
 * @vue-prop {Boolean} [opt.useMenuItemViewXZ=true] 輸入是否顯示XZ平面視角選單項目布林值，預設true
 * @vue-prop {String} [opt.menuViewXZIcon] 輸入XZ平面視角圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)
 * @vue-prop {String} [opt.menuViewXZTooltip='XZ plane'] 輸入XZ平面視角tooltip文字字串，預設'XZ plane'
 * @vue-prop {Boolean} [opt.useMenuItemViewYZ=true] 輸入是否顯示YZ平面視角選單項目布林值，預設true
 * @vue-prop {String} [opt.menuViewYZIcon] 輸入YZ平面視角圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)
 * @vue-prop {String} [opt.menuViewYZTooltip='YZ plane'] 輸入YZ平面視角tooltip文字字串，預設'YZ plane'
 * @vue-prop {Boolean} [opt.useMenuItemSlice=true] 輸入是否顯示剖面選單項目布林值，預設true，按下時切換剖面面板之顯示
 * @vue-prop {String} [opt.menuSliceIcon] 輸入剖面圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiBoxCutter
 * @vue-prop {String} [opt.menuSliceTooltip='Slice'] 輸入剖面tooltip文字字串，預設'Slice'
 * @vue-prop {Boolean} [opt.useLegend=true] 輸入是否顯示圖例布林值，預設true；為起始值與變更指令，只在此鍵本身之值改變時套用，其他設定改變時保留使用者手動切換之現況
 * @vue-prop {Boolean} [opt.useMenuItemLegend=true] 輸入是否顯示圖例選單項目布林值，預設true
 * @vue-prop {String} [opt.menuLegendIcon] 輸入圖例圖示字串，可為SVG path或圖示字型之類名(見opt.menuSettingIcon)，預設mdiListBoxOutline
 * @vue-prop {String} [opt.menuLegendTooltip='Legend'] 輸入圖例tooltip文字字串，預設'Legend'
 * @vue-prop {String} [opt.legendBackgroundColor='rgba(90,90,90,0.5)'] 輸入圖例區域背景色字串，須為可解析之顏色，未給或無效取預設'rgba(90,90,90,0.5)'
 * @vue-prop {Number} [opt.legendHeight] 輸入圖例區域固定高度數字，單位px，須為大於0之有限數或數字字串，未給或無效則不套用
 * @vue-prop {Number} [opt.legendHeightMax] 輸入圖例區域最大高度數字，單位px，須為大於0之有限數或數字字串，未給或無效則不套用
 * @vue-prop {Boolean} [opt.debug=false] 輸入是否提示無效之輸入布林值，須恰為true才生效，預設false；為true時提示被略過之剖面、無效之方法引數與3D場景之設定值，可隨時改變
 * @vue-prop {Function} [opt.funLog] 輸入接收提示之函數，格式為(msg,info)=>{}，msg為提示文字，opt.debug為true時才呼叫，未給或非函數則以console.warn輸出；初始化失敗，與所接住而沒有error事件之錯誤(例如監聽者拋錯)，不論opt.debug皆呼叫，格式為(msg,info,err)=>{}，msg為固定文字，info為錯誤類型{errType}，err為遮蔽帳密後之錯誤，已由error事件發出者無err，未給或非函數則以console.log輸出msg與info
 * @vue-prop {Boolean} [opt.logDetail=false] 輸入是否於主控台輸出所接住之錯誤之內容布林值，須恰為true才生效，預設false只輸出固定文字與錯誤類型；帳密一律遮蔽，已由error事件發出者與有opt.funLog者不作用，可隨時改變
 * @vue-event init 首次載入結束且圖台可用時發出，無引數；部分模型載入失敗者仍發出；此時getInst()已可取得圖台
 * @vue-event {Boolean} loading 首次載入開始時發出true，結束(含初始化失敗)時發出false，期間圖台不顯示；其後更換opt.items者不發出
 * @vue-event {Object} resize 圖台依元件尺寸或瀏覽器視窗尺寸之改變調整後發出，內容為{sold,snew,from}等，sold與snew為改變前後之尺寸{w,h}，from為'dom'(元件)或'window'(視窗)
 * @vue-event {Object} change-view-angle 視角改變時發出，包括使用者操作、自動旋轉與以方法變更者，內容為{azimuthAngle,polarAngle}，單位度，依序為方位角與極角
 * @vue-event dispose 圖台被銷毀時發出一次，無引數，包括元件被移除與呼叫getInst().dispose()；圖台尚未建立即移除元件，或元件重新初始化而更換圖台者不發出；其後getInst()所得物件之各方法皆不動作
 * @vue-event {Error} error 初始化或模型載入失敗時發出；模型載入失敗者每檔發出一次，其餘模型照常顯示，並另帶itemIndex(該檔於opt.items之索引)與itemName(該檔之名稱)
 * @vue-event {Object} warn 發生不影響使用之狀況時發出，內容為{code,index,sliceId,count}，只含適用者：'non-finite-vertex'為剔除含非有限座標之三角形，index為模型索引，count為剔除之數量；'context-lost'為WebGL內容遺失，復原後自動重畫；'worker-fallback'為不能以背景執行緒計算較大之模型檔，已改於主執行緒計算，結果相同，只是計算期間畫面可能停頓，每個元件至多發一次；以下三者index為模型索引，sliceId為剖面之id，同一剖面於同一模型之同一情形在消失前只發一次：'slice-open-mesh'為模型不封閉，該處只畫交線而不填滿，'slice-repeated-face'為模型有部分重複或缺少之面，切面可能缺塊或多填，'slice-fill-mismatch'為切面填滿失敗，該塊只畫交線
 * @vue-event {Object} prog 下載模型檔期間發出(含首次載入)，內容為{url,prog,loaded,total}，prog為0至100之百分比，總長度未知時為null，loaded與total為位元組數
 * @vue-event {Object} click-mesh 點擊模型時發出，內容為{index,name,color,visible,point}，index為模型索引，point為點擊處之原始座標{x,y,z}(與模型檔、座標軸之刻度標籤、剖面之座標一致)
 * @vue-event {Array} change-slices 以剖面面板或getInst()之addSlice、updateSlice、removeSlice、setSlices改動剖面且內容確有變更時發出，第一個引數為剖面陣列(同getSlices)，第二個引數為{done}：於面板拖曳之過程為false，放開或取消時為true，其餘皆為true；opt.slices之套用不發出；於監聽者內再改動剖面者，該次之事件排在本次送完全部監聽者之後，故各監聽者收到之次序相同，最後一次即為現況，一次操作所引起者逾100次時視為不收斂，捨棄其後之事件並拋出錯誤
 * @vue-event {Object} change-slice-panel 使用者改變剖面面板之顯示、停駐角落、寬度、收合時發出，內容為{show,position,width,folds}，依序同opt.useSlice、opt.slicePanelPosition、opt.slicePanelWidth(未指定者為null)、opt.sliceGroupsFold；面板狀態不寫回opt，由opt引起者不發出
 */
export default {
    directives: {
        domresize: domResize(),
    },
    components: {
        WPanelScrolly,
        WGroupIconCheck,
        WIcon,
        WColorSelect,
        SlicePanel,
    },
    props: {
        opt: {
            type: Object,
            default: () => ({}),
        },
    },
    data: function() {
        return {
            mdiEyeOutline,
            mdiEyeOffOutline,

            loading: true,

            timer: null,
            dbcRefresh: debounce(),
            syncRunning: false,
            syncPending: false,
            disposed: false,

            // items,
            itemsSelectIds: [],
            itemsSelects: [],

            useSetting: true,
            useAutoRotate: false,
            useHelperAxes: true,
            useHelperGrid: true,
            usePerspective: true,
            useAxis: false,
            useLegend: true,

            //剖面面板之現況
            useSlice: false,
            slicePanelPosition: 'top-left',
            slicePanelWidth: null, //使用者或opt所給之寬度, null為預設
            slicePanelWidthDrag: null, //拖曳寬度把手期間之暫時寬度
            sliceGroupsFold: [],
            sliceTheme: 'dark',
            sliceColors: {},
            legendWidth: 0,

            nidInit: 0,
            nidRefresh: 0,
            optTemp: null,
            optSwitch: {}, //最近一次套用之opt.useSetting、opt.useLegend與剖面面板各現況之鍵
            optSlice: {}, //最近一次套用之opt.slices、opt.sliceStyle與opt.sliceTexts
            loadItems: null, //進行中之opt.items載入, 為{ items, ac }
            creating: null, //最近一次建立圖台之結束通知(Promise), 不會拒絕

            meshs: [],
            meshKeys: [],

            ev: null,

            menuSettingIcon: '',
            menuSettingTooltip: '',
            menuHelperAxesIcon: '',
            menuHelperAxesTooltip: '',
            menuHelperGridIcon: '',
            menuHelperGridTooltip: '',
            menuPerspectiveIcon: '',
            menuPerspectiveTooltip: '',
            menuAxisIcon: '',
            menuAxisTooltip: '',
            menuAutoRotateIcon: '',
            menuAutoRotateTooltip: '',
            menuViewXYIcon: '',
            menuViewXYTooltip: '',
            menuViewXZIcon: '',
            menuViewXZTooltip: '',
            menuViewYZIcon: '',
            menuViewYZTooltip: '',
            menuLegendIcon: '',
            menuLegendTooltip: '',
            menuSliceIcon: '',
            menuSliceTooltip: '',

            useLegendBackgroundColor: '',
            useLegendHeight: '',

            space: 10,
            panelItemsIconSize: 30,

        }
    },
    mounted: function() {
        let vo = this
        vo.timer = setInterval(() => {
            if (vo.ev === null) {
                return
            }
            vo.refreshControlState()
            vo.refreshMeshsState()
        }, 1000)
    },
    beforeDestroy: function() {
        let vo = this
        vo.disposed = true
        vo.syncPending = false
        clearInterval(vo.timer)
        vo.dbcRefresh.cancel() //尚未執行之更新不再執行
        vo.abortLoadItems() //起始載入期間尚無ev可供銷毀, 故須由此中止
        vo.dispose(true)
    },
    watch: {
        'optNow': { //opt之任一層改變即為新物件
            handler(value) {
                // console.log('watch optNow handler', cloneDeep(value))

                let vo = this

                //items於載入中再次變更, 即中止前一次, 不等更新輪到
                if (vo.loadItems !== null && !isEqual(vo.toItems(get(vo, 'optNow.items')), vo.loadItems.items)) {
                    vo.abortLoadItems()
                }

                //refreshDebounce
                vo.refreshDebounce()

            },
            immediate: true,
        }
    },
    computed: {

        //optNow, opt之現值之副本, 讀取拋錯之鍵視為未給, opt本身不為物件或無法讀取者視為{}; 元件內一律由此讀取opt
        optNow: function() {
            let vo = this
            let opt = copyOpt(vo.opt)
            return isObjectLike(opt) ? opt : {}
        },

        widthInp: function() {
            //console.log('computed widthInp')

            let vo = this

            //w, 大於等於0之數, 無效取0
            return normCompOpt('width', get(vo, 'optNow.width', null))
        },

        heightInp: function() {
            //console.log('computed heightInp')

            let vo = this

            //h, 大於等於0之數, 無效取0
            return normCompOpt('height', get(vo, 'optNow.height', null))
        },

        menuYShiftInp: function() {
            //console.log('computed menuYShiftInp')

            let vo = this

            //y, 有限數, 無效取0
            return normCompOpt('menuYShift', get(vo, 'optNow.menuYShift', null))
        },

        useMenuItemHelperAxesInp: function() {
            //console.log('computed useMenuItemHelperAxesInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemHelperAxes', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemHelperGridInp: function() {
            //console.log('computed useMenuItemHelperGridInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemHelperGrid', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemPerspectiveInp: function() {
            //console.log('computed useMenuItemPerspectiveInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemPerspective', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemAxisInp: function() {
            //console.log('computed useMenuItemAxisInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemAxis', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemAutoRotateInp: function() {
            //console.log('computed useMenuItemAutoRotateInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemAutoRotate', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemViewXYInp: function() {
            //console.log('computed useMenuItemViewXYInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemViewXY', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemViewXZInp: function() {
            //console.log('computed useMenuItemViewXZInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemViewXZ', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemViewYZInp: function() {
            //console.log('computed useMenuItemViewYZInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemViewYZ', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        useMenuItemLegendInp: function() {
            //console.log('computed useMenuItemLegendInp')

            let vo = this

            //b
            let b = get(vo, 'optNow.useMenuItemLegend', null)
            if (!isbol(b)) {
                b = true
            }

            return b
        },

        //slicePanelCtl, 剖面之內部操作物件, 無圖台時為null
        slicePanelCtl: function() {
            let vo = this
            return vo.ev === null ? null : getSlicePanel(vo.ev)
        },

        //sliceTexts, 剖面之文字表, 同最近一次套用於剖面名稱者
        sliceTexts: function() {
            let vo = this
            return normPlot3dOpt('sliceTexts', get(vo, 'optSlice.sliceTexts', null))
        },

        legendTextsColor: function() {
            let vo = this
            return getColorTexts(vo.sliceTexts)
        },

        slicePanelLayout: function() {
            let vo = this
            return calcPanelLayout({
                width: vo.widthInp,
                menu: vo.space + vo.panelItemsIconSize,
                legend: vo.useLegend ? vo.legendWidth : 0,
                space: vo.space,
                want: vo.slicePanelWidthDrag === null ? vo.slicePanelWidth : vo.slicePanelWidthDrag,
            })
        },

        //slicePanelHeights, 面板停駐側之間距與最大高度; 只有停駐上緣者隨選單之位移
        slicePanelHeights: function() {
            let vo = this
            return calcPanelHeight({
                height: vo.heightInp,
                start: vo.slicePanelPosition.startsWith('top') ? vo.space + vo.menuYShiftInp : vo.space,
                space: vo.space,
                want: normCompOpt('slicePanelHeightMax', get(vo, 'optNow.slicePanelHeightMax', null)),
            })
        },

        items: function() {
            let vo = this
            let rs = [
                {
                    id: 'setting',
                    icon: vo.menuSettingIcon,
                    tooltip: vo.menuSettingTooltip,
                },
            ]
            if (vo.useMenuItemHelperAxesInp) {
                rs.push({
                    id: 'helperAxes',
                    icon: vo.menuHelperAxesIcon,
                    tooltip: vo.menuHelperAxesTooltip,
                })
            }
            if (vo.useMenuItemHelperGridInp) {
                rs.push({
                    id: 'helperGrid',
                    icon: vo.menuHelperGridIcon,
                    tooltip: vo.menuHelperGridTooltip,
                })
            }
            if (vo.useMenuItemPerspectiveInp) {
                rs.push({
                    id: 'perspective',
                    icon: vo.menuPerspectiveIcon,
                    tooltip: vo.menuPerspectiveTooltip,
                })
            }
            if (vo.useMenuItemAxisInp) {
                rs.push({
                    id: 'axis',
                    icon: vo.menuAxisIcon,
                    tooltip: vo.menuAxisTooltip,
                })
            }
            if (vo.useMenuItemViewXYInp) {
                rs.push({
                    id: 'viewxy',
                    icon: vo.menuViewXYIcon,
                    tooltip: vo.menuViewXYTooltip,
                })
            }
            if (vo.useMenuItemViewXZInp) {
                rs.push({
                    id: 'viewxz',
                    icon: vo.menuViewXZIcon,
                    tooltip: vo.menuViewXZTooltip,
                })
            }
            if (vo.useMenuItemViewYZInp) {
                rs.push({
                    id: 'viewyz',
                    icon: vo.menuViewYZIcon,
                    tooltip: vo.menuViewYZTooltip,
                })
            }
            if (vo.useMenuItemAutoRotateInp) {
                rs.push({
                    id: 'autoRotate',
                    icon: vo.menuAutoRotateIcon,
                    tooltip: vo.menuAutoRotateTooltip,
                })
            }
            if (vo.useMenuItemLegendInp) {
                rs.push({
                    id: 'legend',
                    icon: vo.menuLegendIcon,
                    tooltip: vo.menuLegendTooltip,
                })
            }
            if (normCompOpt('useMenuItemSlice', get(vo, 'optNow.useMenuItemSlice', null))) {
                rs.push({
                    id: 'slice',
                    icon: vo.menuSliceIcon,
                    tooltip: vo.menuSliceTooltip,
                })
            }
            // console.log('computed gen items', rs)
            return rs
        },

        useItems: function() {
            let vo = this
            let rs = []
            if (vo.useSetting) {
                rs = cloneDeep(vo.items)
            }
            else {
                rs = [cloneDeep(vo.items[0])]
            }
            // console.log('computed gen useItems', rs)
            return rs
        },

        //panelItemsHeights, 選單之上緣位置與高度; 位移後仍不超出圖台上下緣, 放不下者可捲動
        panelItemsHeights: function() {
            let vo = this
            let h = 0
            if (vo.useSetting) {
                let n = size(vo.items)
                h = size(vo.items) * vo.panelItemsIconSize + (n - 1) * 1
            }
            else {
                h = vo.panelItemsIconSize
            }
            return calcPanelHeight({ height: vo.heightInp, start: vo.space + vo.menuYShiftInp, space: vo.space, want: h })
        },

    },
    methods: {

        resizePanel: function(msg) {
            // console.log('methods resizePanel', msg)

            let vo = this

            //check
            if (vo.disposed || vo.ev === null) {
                return
            }

            //resize
            let fun = get(vo, 'ev.resize')
            if (isfun(fun)) {

                //resize
                fun()

                //emit
                vo.$emit('resize', msg)

            }

        },

        resizeLegend: function() {
            let vo = this
            vo.legendWidth = vo.$refs.legend.offsetWidth
        },

        syncItemsSelectIds: function() {
            let vo = this

            let ids = []
            if (vo.useSetting) {
                ids.push('setting')
            }
            if (vo.useHelperAxes) {
                ids.push('helperAxes')
            }
            if (vo.useHelperGrid) {
                ids.push('helperGrid')
            }
            if (vo.usePerspective) {
                ids.push('perspective')
            }
            if (vo.useAxis) {
                ids.push('axis')
            }
            if (vo.useAutoRotate) {
                ids.push('autoRotate')
            }
            if (vo.useLegend) {
                ids.push('legend')
            }
            if (vo.useSlice) {
                ids.push('slice')
            }

            //check
            if (isEqual(vo.itemsSelectIds, ids)) {
                return
            }

            //save
            vo.itemsSelectIds = ids
            // console.log('syncItemsSelectIds itemsSelectIds', cloneDeep(vo.itemsSelectIds))

        },

        updateItemsSelects: function(force = false) {
            let vo = this

            //check
            let ids = map(vo.itemsSelects, 'id')
            if (!force && isEqual(vo.itemsSelectIds, ids)) {
                return
            }

            let itemsById = keyBy(vo.items, 'id')
            let rs = []
            each(vo.itemsSelectIds, (id) => {
                let r = get(itemsById, id)
                if (iseobj(r)) {
                    rs.push(r)
                }
                else {
                    // console.log(`invalid id[${id}]`)
                }
            })

            //save
            vo.itemsSelects = rs
            // console.log('updateItemsSelects itemsSelects', cloneDeep(vo.itemsSelects))

        },

        //refreshItemsSelects, 使選單之作用中狀態與現況一致; 改變任一選單項之現況者須於同一次操作內呼叫, 不等計時器
        refreshItemsSelects: function() {
            let vo = this
            vo.syncItemsSelectIds()
            vo.updateItemsSelects(false)
        },

        refreshControlState: function() {
            let vo = this

            let t = vo.getParam('useHelperAxes')
            if (vo.useHelperAxes !== t) {
                vo.useHelperAxes = t
            }

            t = vo.getParam('useAutoRotate')
            if (vo.useAutoRotate !== t) {
                vo.useAutoRotate = t
            }

            t = vo.getParam('useHelperGrid')
            if (vo.useHelperGrid !== t) {
                vo.useHelperGrid = t
            }

            t = vo.getParam('cameraType') === 'perspective'
            if (vo.usePerspective !== t) {
                vo.usePerspective = t
            }

            t = vo.getParam('useAxis')
            if (vo.useAxis !== t) {
                vo.useAxis = t
            }

            vo.refreshItemsSelects()

        },

        refreshMeshsState: function() {
            let vo = this

            let meshs = vo.getMeshs()
            if (!isEqual(vo.meshs, meshs)) {
                vo.meshs = meshs
                // console.log('meshs', vo.meshs)
            }

            //meshKeys, 圖例各列以模型之識別為鍵, 更換模型後各列重建, 前一個模型未確認之顏色與開啟中之選色器不留給新模型
            let meshKeys = getMeshKeys(vo.ev)
            if (!isEqual(vo.meshKeys, meshKeys)) {
                vo.meshKeys = meshKeys
            }

        },

        updateMenus: function() {
            let vo = this

            //useSetting, useLegend與剖面面板之現況為起始值與變更指令, 只在該鍵本身之值改變時寫入, 其他鍵改變時保留使用者手動切換之現況
            let toSwitch = (v) => isbol(v) ? v : true
            each({
                useSetting: toSwitch,
                useLegend: toSwitch,
                useSlice: (v) => normCompOpt('useSlice', v),
                slicePanelPosition: (v) => normCompOpt('slicePanelPosition', v),
                slicePanelWidth: (v) => normCompOpt('slicePanelWidth', v),
                sliceGroupsFold: (v) => normCompOpt('sliceGroupsFold', v),
            }, (norm, k) => {
                let v = get(vo, `optNow.${k}`, null)
                if (haskey(vo.optSwitch, k) && isEqual(vo.optSwitch[k], v)) {
                    return
                }
                vo.optSwitch[k] = v
                vo[k] = norm(v)
            })

            //sliceTheme, sliceColors, 內容未變者沿用原物件, 使面板不重繪
            vo.sliceTheme = normCompOpt('sliceTheme', get(vo, 'optNow.sliceTheme', null))
            let sliceColors = getSliceColors(vo.sliceTheme, normCompOpt('sliceColors', get(vo, 'optNow.sliceColors', null)))
            if (!isEqual(vo.sliceColors, sliceColors)) {
                vo.sliceColors = sliceColors
            }

            let menuSettingIcon = get(vo, 'optNow.menuSettingIcon', '')
            if (!isestr(menuSettingIcon)) {
                menuSettingIcon = mdiCogOutline
            }

            let menuSettingTooltip = get(vo, 'optNow.menuSettingTooltip', '')
            if (!isestr(menuSettingTooltip)) {
                menuSettingTooltip = 'Settings'
            }

            let menuHelperAxesIcon = get(vo, 'optNow.menuHelperAxesIcon', '')
            if (!isestr(menuHelperAxesIcon)) {
                menuHelperAxesIcon = mdiAxis
            }

            let menuHelperAxesTooltip = get(vo, 'optNow.menuHelperAxesTooltip', '')
            if (!isestr(menuHelperAxesTooltip)) {
                menuHelperAxesTooltip = 'Help axes'
            }

            let menuHelperGridIcon = get(vo, 'optNow.menuHelperGridIcon', '')
            if (!isestr(menuHelperGridIcon)) {
                menuHelperGridIcon = mdiGrid
            }

            let menuHelperGridTooltip = get(vo, 'optNow.menuHelperGridTooltip', '')
            if (!isestr(menuHelperGridTooltip)) {
                menuHelperGridTooltip = 'Help grid'
            }

            let menuPerspectiveIcon = get(vo, 'optNow.menuPerspectiveIcon', '')
            if (!isestr(menuPerspectiveIcon)) {
                menuPerspectiveIcon = mdiProjectorScreenOutline
            }

            let menuPerspectiveTooltip = get(vo, 'optNow.menuPerspectiveTooltip', '')
            if (!isestr(menuPerspectiveTooltip)) {
                menuPerspectiveTooltip = 'Perspective'
            }

            let menuAxisIcon = get(vo, 'optNow.menuAxisIcon', '')
            if (!isestr(menuAxisIcon)) {
                menuAxisIcon = mdiPackageVariantClosed
            }

            let menuAxisTooltip = get(vo, 'optNow.menuAxisTooltip', '')
            if (!isestr(menuAxisTooltip)) {
                menuAxisTooltip = 'Axis'
            }

            let menuAutoRotateIcon = get(vo, 'optNow.menuAutoRotateIcon', '')
            if (!isestr(menuAutoRotateIcon)) {
                menuAutoRotateIcon = mdiAxisZRotateCounterclockwise
            }

            let menuAutoRotateTooltip = get(vo, 'optNow.menuAutoRotateTooltip', '')
            if (!isestr(menuAutoRotateTooltip)) {
                menuAutoRotateTooltip = 'Auto rotate'
            }

            let menuViewXYIcon = get(vo, 'optNow.menuViewXYIcon', '')
            if (!isestr(menuViewXYIcon)) {
                menuViewXYIcon = pathXY
            }

            let menuViewXYTooltip = get(vo, 'optNow.menuViewXYTooltip', '')
            if (!isestr(menuViewXYTooltip)) {
                menuViewXYTooltip = 'XY plane'
            }

            let menuViewXZIcon = get(vo, 'optNow.menuViewXZIcon', '')
            if (!isestr(menuViewXZIcon)) {
                menuViewXZIcon = pathXZ
            }

            let menuViewXZTooltip = get(vo, 'optNow.menuViewXZTooltip', '')
            if (!isestr(menuViewXZTooltip)) {
                menuViewXZTooltip = 'XZ plane'
            }

            let menuViewYZIcon = get(vo, 'optNow.menuViewYZIcon', '')
            if (!isestr(menuViewYZIcon)) {
                menuViewYZIcon = pathYZ
            }

            let menuViewYZTooltip = get(vo, 'optNow.menuViewYZTooltip', '')
            if (!isestr(menuViewYZTooltip)) {
                menuViewYZTooltip = 'YZ plane'
            }

            let menuLegendIcon = get(vo, 'optNow.menuLegendIcon', '')
            if (!isestr(menuLegendIcon)) {
                menuLegendIcon = mdiListBoxOutline
            }

            let menuLegendTooltip = get(vo, 'optNow.menuLegendTooltip', '')
            if (!isestr(menuLegendTooltip)) {
                menuLegendTooltip = 'Legend'
            }

            //save
            vo.menuSettingIcon = menuSettingIcon
            vo.menuSettingTooltip = menuSettingTooltip
            vo.menuHelperAxesIcon = menuHelperAxesIcon
            vo.menuHelperAxesTooltip = menuHelperAxesTooltip
            vo.menuHelperGridIcon = menuHelperGridIcon
            vo.menuHelperGridTooltip = menuHelperGridTooltip
            vo.menuPerspectiveIcon = menuPerspectiveIcon
            vo.menuPerspectiveTooltip = menuPerspectiveTooltip
            vo.menuAxisIcon = menuAxisIcon
            vo.menuAxisTooltip = menuAxisTooltip
            vo.menuAutoRotateIcon = menuAutoRotateIcon
            vo.menuAutoRotateTooltip = menuAutoRotateTooltip
            vo.menuViewXYIcon = menuViewXYIcon
            vo.menuViewXYTooltip = menuViewXYTooltip
            vo.menuViewXZIcon = menuViewXZIcon
            vo.menuViewXZTooltip = menuViewXZTooltip
            vo.menuViewYZIcon = menuViewYZIcon
            vo.menuViewYZTooltip = menuViewYZTooltip
            vo.menuLegendIcon = menuLegendIcon
            vo.menuLegendTooltip = menuLegendTooltip
            vo.menuSliceIcon = normCompOpt('menuSliceIcon', get(vo, 'optNow.menuSliceIcon', null))
            vo.menuSliceTooltip = normCompOpt('menuSliceTooltip', get(vo, 'optNow.menuSliceTooltip', null))

            //vo.items會因為computed自動變更, 故不須另外處理

            //updateItemsSelects, 更新icon或tooltip者id不變, 故此處須使用強制變更
            vo.syncItemsSelectIds()
            vo.updateItemsSelects(true)

        },

        refreshLegend: function() {
            let vo = this

            //legendBackgroundColor, 未給或無法解析者取預設
            let legendBackgroundColor = normCompOpt('legendBackgroundColor', get(vo, 'optNow.legendBackgroundColor', null))

            vo.useLegendBackgroundColor = oc.toRgbaString(legendBackgroundColor)
            // console.log('useLegendBackgroundColor', vo.useLegendBackgroundColor)

            //legendHeight, legendHeightMax, 大於0之數, 無效為null(不套用)
            let legendHeight = normCompOpt('legendHeight', get(vo, 'optNow.legendHeight', null))
            let legendHeightMax = normCompOpt('legendHeightMax', get(vo, 'optNow.legendHeightMax', null))

            let useLegendHeight = ''
            if (legendHeight !== null) {
                useLegendHeight += `height:${legendHeight}px;`
            }
            if (legendHeightMax !== null) {
                useLegendHeight += `max-height:${legendHeightMax}px;`
            }
            if (legendHeight !== null || legendHeightMax !== null) {
                useLegendHeight += `overflow-y:auto;`
            }
            vo.useLegendHeight = useLegendHeight
            // console.log('useLegendHeight', vo.useLegendHeight)

        },

        toItems: function(v) {
            return Array.isArray(v) ? v : []
        },

        startLoadItems: function(items) {
            let vo = this
            let ac = new AbortController()
            vo.loadItems = Object.freeze({ items, ac }) //凍結者不被轉為響應式
            return ac.signal
        },

        abortLoadItems: function() {
            let vo = this
            if (vo.loadItems !== null) {
                vo.loadItems.ac.abort()
            }
            vo.loadItems = null
        },

        init: async function(nid) {
            let vo = this

            //check disposed
            if (vo.disposed) {
                return
            }

            //nid
            if (!isnum(nid)) {
                nid = ++vo.nidInit
            }

            //release, 任一時刻只有一個圖台: 先中止前一次之載入並釋放前一個圖台
            if (nid === vo.nidInit) {
                vo.abortLoadItems()
                vo.dispose(true)
            }

            //emitProg
            let emitProg = (msg) => {
                if (vo.disposed || nid !== vo.nidInit) {
                    return
                }
                // console.log('prog', msg)
                vo.$emit('prog', msg)
            }

            let core = async () => {

                //waitFun
                await waitFun(() => {
                    return vo.disposed || isEle(vo.$refs.panel)
                })
                // console.log('vo.$refs.panel', vo.$refs.panel)
                if (vo.disposed || nid !== vo.nidInit) {
                    return
                }

                //show and emit loading
                vo.loading = true
                vo.$emit('loading', true)

                //creating
                let creatingPre = vo.creating
                let endCreating
                vo.creating = new Promise((resolve) => {
                    endCreating = resolve
                })

                let optUsed
                let ev
                let signal
                try {

                    //前一次之建立尚未返回者, 等其返回並釋放後才建立
                    await creatingPre
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }

                    do {

                        //optPlot3d
                        optUsed = cloneDeep(vo.optNow)
                        let optPlot3d = cloneDeep(optUsed)
                        optPlot3d.domPanel = vo.$refs.panel

                        //items
                        let items = vo.toItems(get(optPlot3d, 'items'))
                        // console.log('items', items)

                        //signal
                        signal = vo.startLoadItems(vo.toItems(get(optUsed, 'items')))
                        optPlot3d.signal = signal

                        //onProg, 首次載入期間之進度; 圖台此時尚未返回而無從監聽
                        optPlot3d.onProg = emitProg

                        //debug, funLog, logDetail, 圖台每次提示時讀取, 故交給現值
                        each(['debug', 'funLog', 'logDetail'], (k) => {
                            Object.defineProperty(optPlot3d, k, { get: () => get(vo, `optNow.${k}`) })
                        })

                        //plot3d
                        ev = await plot3d(items, optPlot3d)
                        if (vo.disposed || nid !== vo.nidInit || signal.aborted) {
                            ev.dispose()
                        }
                        if (vo.disposed || nid !== vo.nidInit) {
                            return
                        }

                    } while (signal.aborted) //items於載入中再次變更者, 以最新之opt重新開始
                    vo.loadItems = null

                    //save
                    vo.ev = ev
                    vo.optSlice = { slices: optUsed.slices, sliceStyle: optUsed.sliceStyle, sliceTexts: optUsed.sliceTexts }

                    //首次下載期間所改之剖面, 於第一次繪製前套用
                    vo.applySlices()

                }
                finally {
                    endCreating()
                }

                //resolveInit
                let resolveInit = () => {}
                let initPromise = new Promise((resolve) => {
                    resolveInit = resolve
                })

                //handleInit
                let initHandled = false
                let handleInit = () => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        resolveInit()
                        return
                    }
                    if (initHandled) {
                        return
                    }
                    initHandled = true
                    // console.log('init')

                    //圖台建立後至此所改之剖面, 須於init發出之前套用, 否則會還原其監聽者以方法所作之修改
                    vo.applySlices()

                    //emit
                    vo.$emit('init')

                    //updateMenus
                    vo.updateMenus()

                    //refreshLegend
                    vo.refreshLegend()

                    //refreshControlState
                    vo.refreshControlState()

                    //refreshMeshsState
                    vo.refreshMeshsState()

                    //save applied opt
                    vo.optTemp = cloneDeep(optUsed)

                    //hide and emit loading
                    vo.loading = false
                    vo.$emit('loading', false)

                    //resolveInit
                    resolveInit()

                }

                //handleError
                let handleError = (err) => {

                    //check
                    if (vo.disposed || nid !== vo.nidInit) {
                        resolveInit()
                        return
                    }
                    // console.log('error', err)

                    //init尚未發出者為初始化失敗, 須結束loading; 其後者為個別操作之錯誤(例如某檔載入失敗), 只轉發
                    if (!initHandled) {
                        vo.loading = false
                        vo.$emit('loading', false)
                    }

                    //emit
                    vo.$emit('error', err)

                    //resolveInit
                    resolveInit()

                }

                //on
                ev.on('init', handleInit)
                ev.on('prog', emitProg)
                ev.on('error', handleError)
                ev.on('warn', (msg) => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('warn', msg)
                    vo.$emit('warn', msg)
                })
                ev.once('dispose', () => { //元件銷毀時亦發出, 故不檢測vo.disposed; 重新初始化而釋放前一個圖台者不發
                    if (nid === vo.nidInit) {
                        // console.log('dispose')
                        vo.$emit('dispose')
                    }
                    resolveInit()
                })
                ev.on('change-view-angle', (msg) => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('change-view-angle')
                    vo.$emit('change-view-angle', msg)
                })
                ev.on('mesh-change', () => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('mesh-change')
                    vo.refreshMeshsState()
                })
                ev.on('config-change', () => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('config-change')
                    vo.refreshControlState()
                })
                ev.on('click-mesh', (msg) => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('click-mesh', msg)
                    vo.$emit('click-mesh', msg)
                })
                ev.on('change-slices', (slices, msg) => {
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }
                    // console.log('change-slices', slices, msg)
                    vo.$emit('change-slices', slices, msg)
                })

                //check
                if (isfun(ev.getReady) && ev.getReady()) {
                    handleInit()
                }

                //readyError
                let readyError = isfun(ev.getReadyError) ? ev.getReadyError() : null

                //check
                if (readyError) {
                    handleError(readyError)
                }

                //initPromise
                await initPromise

            }

            //core
            await core()
                .catch((err) => {

                    //check
                    if (vo.disposed || nid !== vo.nidInit) {
                        return
                    }

                    //reset and emit loading
                    vo.loading = false
                    vo.$emit('loading', false)

                    //emit
                    vo.$emit('error', err)

                    //logDiag, 錯誤已由error事件發出, 此處不重複其內容, 只輸出固定詞彙與錯誤類型
                    logDiag(vo.optNow, 'w-threejs-vue: failed to initialize, see the error event', err, true)

                })

        },

        //applyOptSlice, 套用opt.slices、opt.sliceStyle或opt.sliceTexts; 與最近一次所套用者比對, 內容相同者不動作, 使用者以方法所作之修改不被還原
        applyOptSlice: function(key, name) {
            let vo = this
            let v = get(vo, `optNow.${key}`, null)
            if (isEqual(v, get(vo, `optSlice.${key}`, null))) {
                return
            }
            v = cloneDeep(v)
            vo.optSlice = { ...vo.optSlice, [key]: v }
            vo.ev[name](v)
        },

        //applySliceLook, 樣式與文字
        applySliceLook: function() {
            let vo = this
            vo.applyOptSlice('sliceStyle', 'setSliceStyle')
            vo.applyOptSlice('sliceTexts', 'setSliceTexts')
        },

        //applySlices, 先樣式與文字後剖面
        applySlices: function() {
            let vo = this
            vo.applySliceLook()
            vo.applyOptSlice('slices', 'setOptSlices')
        },

        refreshCore: async function (nid) {
            let vo = this

            //check
            if (vo.disposed) {
                return false
            }

            let core = async () => {

                //check ev
                if (vo.ev === null) {
                    let nidInit = ++vo.nidInit
                    await vo.init(nidInit)
                    return true
                }

                //check nid
                if (nid !== vo.nidRefresh) {
                    return false
                }

                //optUsed, 本次所套用之opt
                let optUsed = cloneDeep(vo.optNow)

                //check optTemp
                if (vo.optTemp === null) {
                    vo.optTemp = optUsed
                    return true
                }

                //ks, ksTemp
                let ks = keys(optUsed)
                let ksTemp = keys(vo.optTemp)
                // console.log('ks', ks)
                // console.log('ksTemp', ksTemp)

                //rs
                let rs = []
                each(ks, (k) => {

                    //vNew, vOld
                    let vNew = get(optUsed, k, null)
                    let vOld = get(vo, `optTemp.${k}`, null)

                    //check
                    if (!isEqual(vNew, vOld)) {
                        rs.push({
                            type: 'mod',
                            k,
                            vOld,
                            vNew,
                        })
                    }

                    //pull
                    pull(ksTemp, k)

                })
                each(ksTemp, (k) => {
                    let vOld = get(vo, `optTemp.${k}`, null)
                    rs.push({
                        type: 'del',
                        k,
                        vOld,
                        vNew: null,
                    })
                })
                // console.log('rs', rs)

                //kpSet
                let kpSet = {

                    items: 'reloadItems',

                    slices: 'applyOptSlice',
                    sliceStyle: 'applyOptSlice',
                    sliceTexts: 'applyOptSlice',

                    debug: 'live',
                    funLog: 'live',
                    logDetail: 'live',

                    useLiteRender: 'live', //只在初始化時採用, 其後變更不套用
                    useMoveLod: 'ev.setUseMoveLod',

                    width: 'resize',
                    height: 'resize',

                    useMenuItemHelperAxes: 'updateMenus',
                    useMenuItemHelperGrid: 'updateMenus',
                    useMenuItemPerspective: 'updateMenus',
                    useMenuItemAxis: 'updateMenus',
                    useMenuItemAutoRotate: 'updateMenus',
                    useMenuItemViewXY: 'updateMenus',
                    useMenuItemViewXZ: 'updateMenus',
                    useMenuItemViewYZ: 'updateMenus',
                    useMenuItemLegend: 'updateMenus',
                    useMenuItemSlice: 'updateMenus',

                    backgroundColor: 'ev.setBackgroundColor',

                    useSetting: 'updateMenus',
                    useLegend: 'updateMenus',

                    useSlice: 'updateMenus',
                    slicePanelPosition: 'updateMenus',
                    slicePanelWidth: 'updateMenus',
                    slicePanelHeightMax: 'live',
                    sliceGroupsFold: 'updateMenus',
                    sliceTheme: 'updateMenus',
                    sliceColors: 'updateMenus',

                    useAutoRotate: 'ev.setUseAutoRotate',
                    autoRotateDeg: 'ev.setAutoRotateDeg',

                    useHelperAxes: 'ev.setUseHelperAxes',
                    helperAxesLengthRatio: 'ev.setHelperAxesLengthRatio',

                    useHelperGrid: 'ev.setUseHelperGrid',
                    helperGridLengthRatio: 'ev.setHelperGridLengthRatio',
                    helperGridDensity: 'ev.setHelperGridDensity',
                    helperGridPositionRatioZ: 'ev.setHelperGridPositionRatioZ',

                    useLightAmbient: 'ev.setUseLightAmbient',
                    lightAmbientColor: 'ev.setLightAmbientColor',

                    useLightPoint: 'ev.setUseLightPoint',
                    lightPointPoss: 'ev.setLightPointPoss',
                    lightPointColor: 'ev.setLightPointColor',
                    lightPointIntensity: 'ev.setLightPointIntensity',
                    lightPointDistance: 'ev.setLightPointDistance',
                    lightPointDecay: 'ev.setLightPointDecay',

                    useLightDirection: 'ev.setUseLightDirection',
                    lightDirectionColor: 'ev.setLightDirectionColor',
                    lightDirectionIntensity: 'ev.setLightDirectionIntensity',
                    lightDirectionPos: 'ev.setLightDirectionPos',

                    useAxis: 'ev.setUseAxis',
                    axisXTitle: 'ev.setAxisXTitle',
                    axisXTitleColor: 'ev.setAxisXTitleColor',
                    axisXTitleFontSize: 'ev.setAxisXTitleFontSize',
                    axisXTitleFontFamily: 'ev.setAxisXTitleFontFamily',
                    axisXTitleDistance: 'ev.setAxisXTitleDistance',
                    axisXLineColor: 'ev.setAxisXLineColor',
                    axisXLineWidth: 'ev.setAxisXLineWidth',
                    axisXTickLineColor: 'ev.setAxisXTickLineColor',
                    axisXTickLineWidth: 'ev.setAxisXTickLineWidth',
                    axisXTickLineLength: 'ev.setAxisXTickLineLength',
                    axisXTickNum: 'ev.setAxisXTickNum',
                    axisXTickLabelDistance: 'ev.setAxisXTickLabelDistance',
                    axisXTickLabelDig: 'ev.setAxisXTickLabelDig',
                    axisXTickLabelColor: 'ev.setAxisXTickLabelColor',
                    axisXTickLabelFontSize: 'ev.setAxisXTickLabelFontSize',
                    axisXTickLabelFontFamily: 'ev.setAxisXTickLabelFontFamily',
                    axisXGridLineColor: 'ev.setAxisXGridLineColor',
                    axisXGridLineWidth: 'ev.setAxisXGridLineWidth',
                    axisYTitle: 'ev.setAxisYTitle',
                    axisYTitleColor: 'ev.setAxisYTitleColor',
                    axisYTitleFontSize: 'ev.setAxisYTitleFontSize',
                    axisYTitleFontFamily: 'ev.setAxisYTitleFontFamily',
                    axisYTitleDistance: 'ev.setAxisYTitleDistance',
                    axisYLineColor: 'ev.setAxisYLineColor',
                    axisYLineWidth: 'ev.setAxisYLineWidth',
                    axisYTickLineColor: 'ev.setAxisYTickLineColor',
                    axisYTickLineWidth: 'ev.setAxisYTickLineWidth',
                    axisYTickLineLength: 'ev.setAxisYTickLineLength',
                    axisYTickNum: 'ev.setAxisYTickNum',
                    axisYTickLabelDistance: 'ev.setAxisYTickLabelDistance',
                    axisYTickLabelDig: 'ev.setAxisYTickLabelDig',
                    axisYTickLabelColor: 'ev.setAxisYTickLabelColor',
                    axisYTickLabelFontSize: 'ev.setAxisYTickLabelFontSize',
                    axisYTickLabelFontFamily: 'ev.setAxisYTickLabelFontFamily',
                    axisYGridLineColor: 'ev.setAxisYGridLineColor',
                    axisYGridLineWidth: 'ev.setAxisYGridLineWidth',
                    axisZTitle: 'ev.setAxisZTitle',
                    axisZTitleColor: 'ev.setAxisZTitleColor',
                    axisZTitleFontSize: 'ev.setAxisZTitleFontSize',
                    axisZTitleFontFamily: 'ev.setAxisZTitleFontFamily',
                    axisZTitleDistance: 'ev.setAxisZTitleDistance',
                    axisZLineColor: 'ev.setAxisZLineColor',
                    axisZLineWidth: 'ev.setAxisZLineWidth',
                    axisZTickLineColor: 'ev.setAxisZTickLineColor',
                    axisZTickLineWidth: 'ev.setAxisZTickLineWidth',
                    axisZTickLineLength: 'ev.setAxisZTickLineLength',
                    axisZTickNum: 'ev.setAxisZTickNum',
                    axisZTickLabelDistance: 'ev.setAxisZTickLabelDistance',
                    axisZTickLabelDig: 'ev.setAxisZTickLabelDig',
                    axisZTickLabelColor: 'ev.setAxisZTickLabelColor',
                    axisZTickLabelFontSize: 'ev.setAxisZTickLabelFontSize',
                    axisZTickLabelFontFamily: 'ev.setAxisZTickLabelFontFamily',
                    axisZGridLineColor: 'ev.setAxisZGridLineColor',
                    axisZGridLineWidth: 'ev.setAxisZGridLineWidth',

                    cameraType: 'ev.setCameraType',
                    // cameraPos: 'ev.setCameraPos', //因cameraPos跟cameraPolarAngle與cameraAzimuthAngle衝突, 故僅提供設定cameraPolarAngle與cameraAzimuthAngle
                    cameraFov: 'ev.setCameraFov',
                    cameraNear: 'ev.setCameraNear',
                    cameraFar: 'ev.setCameraFar',
                    cameraOrthographicRatio: 'ev.setCameraOrthographicRatio',
                    cameraAzimuthAngle: 'ev.setCameraAzimuthAngle', //因可通過ui改變導致vue無法監聽變數有變而觸發computed, 故建議直接使用setCameraAzimuthAngle變更
                    cameraPolarAngle: 'ev.setCameraPolarAngle', //因可通過ui改變導致vue無法監聽變數有變而觸發computed, 故建議直接使用setCameraPolarAngle變更

                    menuSettingIcon: 'updateMenus',
                    menuSettingTooltip: 'updateMenus',
                    menuHelperAxesIcon: 'updateMenus',
                    menuHelperAxesTooltip: 'updateMenus',
                    menuHelperGridIcon: 'updateMenus',
                    menuHelperGridTooltip: 'updateMenus',
                    menuPerspectiveIcon: 'updateMenus',
                    menuPerspectiveTooltip: 'updateMenus',
                    menuAxisIcon: 'updateMenus',
                    menuAxisTooltip: 'updateMenus',
                    menuAutoRotateIcon: 'updateMenus',
                    menuAutoRotateTooltip: 'updateMenus',
                    menuViewXYIcon: 'updateMenus',
                    menuViewXYTooltip: 'updateMenus',
                    menuViewXZIcon: 'updateMenus',
                    menuViewXZTooltip: 'updateMenus',
                    menuViewYZIcon: 'updateMenus',
                    menuViewYZTooltip: 'updateMenus',
                    menuLegendIcon: 'updateMenus',
                    menuLegendTooltip: 'updateMenus',
                    menuSliceIcon: 'updateMenus',
                    menuSliceTooltip: 'updateMenus',

                    legendBackgroundColor: 'refreshLegend',
                    legendHeight: 'refreshLegend',
                    legendHeightMax: 'refreshLegend',

                }

                //call
                let needUpdateMenus = false
                let needRefreshLegend = false
                let needResize = false
                let needReloadItems = false
                let itemsToReload = []
                let beginBatchUpdate = get(vo, 'ev.beginBatchUpdate')
                let endBatchUpdate = get(vo, 'ev.endBatchUpdate')
                if (isfun(beginBatchUpdate)) {
                    beginBatchUpdate()
                }
                try {
                    vo.applySliceLook()
                    for (let v of rs) {
                        let k = v.k
                        if (haskey(kpSet, k)) {
                            let cf = kpSet[k]
                            // console.log('call', k, cf)
                            if (cf === 'updateMenus') {
                                needUpdateMenus = true
                            }
                            else if (cf === 'refreshLegend') {
                                needRefreshLegend = true
                            }
                            else if (cf === 'resize') {
                                needResize = true
                            }
                            else if (cf === 'reloadItems') {
                                needReloadItems = true
                                itemsToReload = cloneDeep(vo.toItems(v.vNew))
                            }
                            else if (cf === 'applyOptSlice') {
                                //剖面之樣式與文字已於迴圈前套用, 剖面於模型更換後套用, 不隨鍵之列舉順序
                            }
                            else if (cf === 'live') {
                                //每次使用時讀取現值, 不須另外套用
                            }
                            else {
                                let fun = get(vo, cf)
                                if (isfun(fun)) {
                                    try {
                                        fun(v.vNew)
                                    }
                                    catch (err) {
                                        logDiag(vo.optNow, `w-threejs-vue: failed to apply opt.${k}`, err)
                                    }
                                }
                            }
                        }
                        else {
                            logDiag(vo.optNow, `尚未建置 ${k} 之 set 函數`)
                        }
                    }
                }
                finally {
                    if (isfun(endBatchUpdate)) {
                        endBatchUpdate()
                    }
                }

                //optTemp, 套用後立即記錄, 使下載期間改為中間值又改回者於下次比對時看得出; items於載入完成後才記錄
                vo.optTemp = needReloadItems ? { ...omit(optUsed, 'items'), ...pick(vo.optTemp, 'items') } : optUsed

                //reloadItems, 批次只包同步套用設定之段落, 下載期間視角改變照常重繪
                //剖面於換上新模型時一併套用, 使兩者同一次畫出; 載入中止者留待下一次更新, 屆時items必再次變更
                if (needReloadItems) {
                    let setMeshs = get(vo, 'ev.setMeshs')
                    if (isfun(setMeshs)) {
                        let signal = vo.startLoadItems(itemsToReload)
                        try {
                            await setMeshs(itemsToReload, { signal, onMeshs: vo.applySlices })
                        }
                        catch (err) { //圖台事件之監聽者拋錯者, 模型仍已更換, 其後之步驟照常; 錯誤已由error事件發出
                            logDiag(vo.optNow, 'w-threejs-vue: failed to replace the models, see the error event', err, true)
                        }
                        if (!signal.aborted) {
                            vo.loadItems = null
                            vo.optTemp = optUsed
                            vo.applySlices() //載入由使用端之setMeshs取代者, 不會呼叫onMeshs
                        }
                    }
                }
                else {
                    vo.applySlices()
                }

                //updateMenus
                if (needUpdateMenus) {
                    vo.updateMenus()
                }

                //refreshLegend
                if (needRefreshLegend) {
                    vo.refreshLegend()
                }

                //resizePanel
                if (needResize) {
                    vo.resizePanel()
                }

                return true
            }

            //core
            let r = false
            await core()
                .then((res) => {
                    r = res
                })
                .catch((err) => {
                    logDiag(vo.optNow, 'w-threejs-vue: failed to apply the changes of opt', err)
                })

            return r
        },

        refreshDebounce: function() {
            let vo = this

            //check
            if (vo.disposed) {
                return
            }

            //syncRunning
            if (vo.syncRunning) {
                vo.syncPending = true
            }

            let run = () => {
                vo.refreshLatest()
                    .catch((err) => {
                        logDiag(vo.optNow, 'w-threejs-vue: failed to update', err)
                    })
            }

            //run
            if (vo.ev === null) {
                run() //首次初始化(ev尚未建立)立即執行, 後續變更才debounce節流
            }
            else {
                vo.dbcRefresh(run)
            }

        },

        refreshLatest: async function() {
            let vo = this

            //check disposed
            if (vo.disposed) {
                return
            }

            //check syncRunning
            if (vo.syncRunning) {
                vo.syncPending = true
                return
            }
            vo.syncRunning = true

            //refreshCore
            try {
                do {

                    //check disposed
                    if (vo.disposed) {
                        return
                    }
                    vo.syncPending = false

                    //nid
                    let nid = ++vo.nidRefresh

                    //refreshCore
                    await vo.refreshCore(nid)

                } while (vo.syncPending)
            }
            finally {
                vo.syncRunning = false
            }

        },

        dispose: function(immediate = false) {
            let vo = this
            let ev = vo.ev

            //check ev
            if (ev === null) {
                return
            }

            let disposeCore = () => {
                let fun = get(ev, 'dispose')
                if (isfun(fun)) {
                    try {
                        ev.dispose()
                    }
                    catch (err) { //dispose之監聽者拋錯者, 圖台仍已釋放, 其後之步驟照常
                        logDiag(vo.optNow, 'w-threejs-vue: a listener of dispose failed', err)
                    }
                    if (vo.ev === ev) {
                        vo.ev = null
                    }
                    // console.log('dispose')
                }
            }

            //disposeCore
            if (immediate) {
                disposeCore()
                return
            }

            //使用setTimeout讓記憶體脫勾, 避免被computed視為連動
            setTimeout(disposeCore, 1)

        },

        getInst: function() {
            let vo = this
            return get(vo, 'ev')
        },

        resetView: function(opt) {
            let vo = this
            let fun = get(vo, 'ev.resetView')
            if (isfun(fun)) {
                fun(opt)
            }
        },

        getMeshs: function() {
            let vo = this
            let fun = get(vo, 'ev.getMeshsInfor')
            let meshs = []
            if (isfun(fun)) {
                meshs = fun()
                // console.log('meshs', meshs)
            }
            return meshs
        },

        getMeshColor: function(m) {
            // let vo = this
            let c = get(m, 'color', '')
            c = oc.toRgbaString(c)
            return c
        },

        setMeshColor: function(m, km, c) {
            let vo = this
            let fun = get(vo, 'ev.setMeshColor')
            if (isfun(fun)) {
                fun(km, c)
            }
        },

        toggleMeshVisible: function(m, km) {
            let vo = this
            let fun = get(vo, 'ev.setMeshVisible')
            if (isfun(fun)) {
                fun(km, !m.visible)
            }
        },

        strUpperHead: function(c) {
            // let vo = this
            let c0 = strleft(c, 1)
            c0 = toUpper(c0)
            let c1 = strdelleft(c, 1)
            return `${c0}${c1}`
        },

        getParam: function(key) {
            let vo = this
            let r = null
            key = vo.strUpperHead(key)
            let fun = get(vo, `ev.get${key}`)
            if (isfun(fun)) {
                r = fun()
            }
            return r
        },

        setParam: function(key, v1, v2) {
            let vo = this
            key = vo.strUpperHead(key)
            let fun = get(vo, `ev.set${key}`)
            if (isfun(fun)) {
                fun(v1, v2)
            }
        },

        toggleParam: function(key) {
            let vo = this
            let b = vo.getParam(key)
            b = !b
            vo.setParam(key, b)
        },

        emitSlicePanel: function() {
            let vo = this
            vo.$emit('change-slice-panel', {
                show: vo.useSlice,
                position: vo.slicePanelPosition,
                width: vo.slicePanelWidth,
                folds: [...vo.sliceGroupsFold],
            })
        },

        showSlicePanel: function(b) {
            let vo = this
            vo.useSlice = b
            vo.refreshItemsSelects()
            vo.emitSlicePanel()
        },

        //onPanelClose, 關閉後焦點交回選單之剖面項, 沒有該項者(不提供或選單收起)交給選單之第一項
        onPanelClose: function() {
            let vo = this
            let { menu } = vo.$refs //須於告知前取得, 使用端於告知中可能銷毀本元件
            vo.showSlicePanel(false)
            let i = vo.useItems.findIndex((item) => item.id === 'slice')
            let eles = menu.$el.querySelectorAll('[tabindex="0"]')
            let ele = eles[i] || eles[0]
            if (ele) {
                ele.focus()
            }
        },

        onPanelChange: function(patch) {
            let vo = this
            let ks = { position: 'slicePanelPosition', width: 'slicePanelWidth', folds: 'sliceGroupsFold' }
            let changed = false
            each(patch, (v, k) => {
                if (!isEqual(vo[ks[k]], v)) {
                    vo[ks[k]] = v
                    changed = true
                }
            })
            if (changed) {
                vo.emitSlicePanel()
            }
        },

        ckItem: function(item) {
            let vo = this

            //kp
            let kp = {
                setting: () => {
                    vo.useSetting = !vo.useSetting
                    vo.refreshItemsSelects()
                },
                helperAxes: () => {
                    vo.toggleParam('useHelperAxes')
                },
                helperGrid: () => {
                    vo.toggleParam('useHelperGrid')
                },
                perspective: () => {
                    if (vo.usePerspective) {
                        vo.setParam('cameraType', 'orthographic')
                    }
                    else {
                        vo.setParam('cameraType', 'perspective')
                    }
                },
                axis: () => {
                    vo.toggleParam('useAxis')
                },
                autoRotate: () => {
                    vo.toggleParam('useAutoRotate')
                },
                viewxy: () => {
                    vo.setParam('cameraViewAngle', 0, 0)
                },
                viewxz: () => {
                    vo.setParam('cameraViewAngle', 0, 90)
                },
                viewyz: () => {
                    vo.setParam('cameraViewAngle', 90, 90)
                },
                legend: () => {
                    vo.useLegend = !vo.useLegend
                    vo.refreshItemsSelects()
                },
                slice: () => {
                    vo.showSlicePanel(!vo.useSlice)
                },
            }

            //id
            let id = get(item, 'id', '')
            // console.log('id', id)

            //fun
            let fun = get(kp, id)

            //call
            if (isfun(fun)) {
                fun()
            }
            else {
                logDiag(vo.optNow, `invalid id[${id}]`)
            }

        },

    },
}
</script>

<style scoped>
</style>
