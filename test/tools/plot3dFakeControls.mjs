//plot3d測試用之camera-controls替身: 只保存方位角與極角, 不移動相機


export default class CameraControls {

    static install() {}

    static ACTION = { ROTATE: 1, DOLLY: 2, OFFSET: 3, ZOOM: 4, TOUCH_ROTATE: 5, TOUCH_DOLLY_OFFSET: 6, TOUCH_OFFSET: 7 }

    constructor(camera) {
        this.camera = camera
        this.azimuthAngle = 0
        this.polarAngle = Math.PI / 2
        this.disposed = false
        globalThis.__plot3dFakes.controls.push(this)
    }

    addEventListener() {}

    update() {
        return false
    }

    dispose() {
        this.disposed = true
    }

}
