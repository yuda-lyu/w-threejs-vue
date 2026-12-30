//plot3d測試用之camera-controls替身: 只保存方位角、極角與平移量, 不移動相機; 動作之位元取自真套件, 事件與每格是否更新由測試指定
import CameraControlsReal from 'camera-controls'


export default class CameraControls {

    static install() {}

    static ACTION = CameraControlsReal.ACTION

    constructor(camera) {
        this.camera = camera
        this.azimuthAngle = 0
        this.polarAngle = Math.PI / 2
        this.draggingSmoothTime = 0.125 //同真套件之預設
        this.currentAction = 0
        this.isUpdated = false //update之回傳
        this.disposed = false
        this.numCancel = 0 //cancel之呼叫次數
        this.focalOffset = [0, 0, 0] //平移量之現值與目標
        this.focalOffsetEnd = [0, 0, 0]
        this.listeners = new Map()
        globalThis.__plot3dFakes.controls.push(this)
    }

    addEventListener(type, fn) {
        this.listeners.set(type, [...(this.listeners.get(type) || []), fn])
    }

    //send, 由測試發送事件; action為當時之動作
    send(type, action = this.currentAction) {
        this.currentAction = action
        for (let fn of this.listeners.get(type) || []) {
            fn({ type })
        }
    }

    //cancel, 同真套件: 動作進行中者放掉全部指標並發controlend, 其他時候無作用
    cancel() {
        this.numCancel++
        if (this.currentAction !== 0) {
            this.send('controlend', 0)
        }
    }

    update() {
        return this.isUpdated
    }

    getFocalOffset(out, receiveEndValue = true) {
        let [x, y, z] = receiveEndValue ? this.focalOffsetEnd : this.focalOffset
        return { x, y, z }
    }

    setFocalOffset(x, y, z, enableTransition = false) {
        this.focalOffsetEnd = [x, y, z]
        if (!enableTransition) {
            this.focalOffset = [x, y, z]
        }
    }

    dispose() {
        this.disposed = true
        this.listeners.clear() //同真套件, 其後之放開不再送出
    }

}
