import { confMove } from './plot3dOpts.mjs'


//createMoveState, 使用者以控制器移動視角之狀態(規則帳本R20), panActions為含平移之動作(控制器ACTION之位元合併)
//由控制器之事件與公開狀態判定, 不自行讀取滑鼠鍵與觸控; 滾輪只發control, 不發controlstart與controlend, 故兩種開始事件都聽
let createMoveState = (panActions) => {
    let controls = null
    let holding = false //指標按住中
    let moving = false //由開始至放開後滑行結束

    //setSmoothTime, 以平移動作按住期間畫面緊跟指標, 其餘為預設之平滑時間
    let setSmoothTime = () => {
        let isPan = holding && (controls.currentAction & panActions) !== 0
        controls.draggingSmoothTime = isPan ? confMove.smoothTimePan : confMove.smoothTime
    }

    let onStart = () => {
        holding = true
        moving = true
        setSmoothTime()
    }
    let onMove = () => { //按住期間動作可改變(例如觸控之指數), 故每次重設
        moving = true
        setSmoothTime()
    }

    //release, 放開; 視窗失去焦點時亦呼叫, 此時瀏覽器不再送來放開之事件
    let release = () => {
        holding = false
        setSmoothTime()
    }

    //bind, 掛上新建之控制器, 狀態歸為靜止; 舊控制器之監聽由其dispose移除
    let bind = (ctrls) => {
        controls = ctrls
        controls.addEventListener('controlstart', onStart)
        controls.addEventListener('control', onMove)
        controls.addEventListener('controlend', release)
        moving = false
        release()
    }

    //settle, 於控制器該格沒有更新時呼叫, 未按住者即為靜止
    let settle = () => {
        moving = moving && holding
    }

    return {
        bind,
        release,
        settle,
        isMoving: () => moving,
    }
}


export default createMoveState
