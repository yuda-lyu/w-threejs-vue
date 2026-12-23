//plot3d測試用之CSS2DRenderer替身(只換plot3d匯入者, atLabel之CSS2DObject仍用真物件)
import { FakeElement } from './plot3dFakeDom.mjs'


export class CSS2DRenderer {

    constructor() {
        this.domElement = new FakeElement('div')
        globalThis.__plot3dFakes.css2d.push(this)
    }

    setSize(w, h) {
        this.domElement.clientWidth = w
        this.domElement.clientHeight = h
    }

    render() {}

}
