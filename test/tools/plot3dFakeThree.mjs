//plot3d測試用之three替身: 其餘匯出照真three, 只換掉須WebGL之WebGLRenderer與以時間計之Timer(固定每幀0.1秒)
/* eslint-disable import/export */
//本檔以本地匯出覆蓋星號匯出之同名項(ES模組規格: 本地匯出優先), 故關閉import/export
import { FakeElement } from './plot3dFakeDom.mjs'

export * from 'three'


export class WebGLRenderer {

    constructor(opt) {
        if (globalThis.__plot3dFakes.errWebgl) {
            throw globalThis.__plot3dFakes.errWebgl //模擬無法建立WebGL
        }
        this.domElement = new FakeElement('canvas')
        this.scene = null
        this.camera = null
        this.nRender = 0
        this.nClearStencil = 0
        this.localClippingEnabled = false
        this.disposed = false
        this.opt = opt //建立時之設定
        this.info = { render: { calls: 0, triangles: 0 } }
        globalThis.__plot3dFakes.webgl.push(this)
    }

    setSize(w, h) {
        this.domElement.clientWidth = w
        this.domElement.clientHeight = h
    }

    render(scene, camera) {
        this.scene = scene
        this.camera = camera
        this.nRender++
        if (globalThis.__plot3dFakes.onRender) {
            globalThis.__plot3dFakes.onRender(this, scene, camera)
        }
    }

    getContext() {
        return globalThis.__plot3dFakes.gl
    }

    clearStencil() {
        this.nClearStencil++
    }

    dispose() {
        this.disposed = true
    }

    forceContextLoss() {}

}


export class Timer {

    delta = 0 //同真Timer, 未更新過者為0

    update() {
        this.delta = 0.1
    }

    getDelta() {
        return this.delta
    }

    dispose() {}

}
