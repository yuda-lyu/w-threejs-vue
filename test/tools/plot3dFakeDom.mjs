//plot3d之Node測試替身所用之最小DOM: 只含plot3d、atLabel、CSS2DObject、domRemove用到之成員


class FakeElement {

    constructor(tag) {
        this.nodeType = 1
        this.tagName = String(tag).toUpperCase()
        this.nodeName = this.tagName
        this.style = {}
        this.children = []
        this.parentNode = null
        this.textContent = ''
        this.clientWidth = 0
        this.clientHeight = 0
        this.listeners = new Map()
    }

    get ownerDocument() {
        return globalThis.document
    }

    appendChild(child) {
        child.parentNode = this
        this.children.push(child)
        return child
    }

    removeChild(child) {
        let i = this.children.indexOf(child)
        if (i >= 0) {
            this.children.splice(i, 1)
        }
        child.parentNode = null
        return child
    }

    remove() {
        if (this.parentNode) {
            this.parentNode.removeChild(this)
        }
    }

    setAttribute() {}

    addEventListener(type, fn) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, new Set())
        }
        this.listeners.get(type).add(fn)
    }

    removeEventListener(type, fn) {
        if (this.listeners.has(type)) {
            this.listeners.get(type).delete(fn)
        }
    }

    //dispatch, 以給定之事件屬性呼叫已掛之監聽
    dispatch(type, ev = {}) {
        for (let fn of this.listeners.get(type) || []) {
            fn({ type, ...ev })
        }
    }

    //countListeners, 某事件之監聽數; 未給type為全部事件之合計
    countListeners(type) {
        if (type === undefined) {
            return [...this.listeners.values()].reduce((n, v) => n + v.size, 0)
        }
        return (this.listeners.get(type) || new Set()).size
    }

    getBoundingClientRect() {
        return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }
    }

}


//installFakeDom, 掛上全域document與requestAnimationFrame(只記錄回呼, 由測試決定是否執行一幀)、cancelAnimationFrame(只記錄所取消之編號)
let installFakeDom = () => {
    if (globalThis.document && globalThis.document.__fake) {
        return
    }
    let body = new FakeElement('body')
    body.clientWidth = 800
    body.clientHeight = 600
    globalThis.document = {
        __fake: true,
        body,
        createElement: (tag) => new FakeElement(tag),
        defaultView: Object.assign(new FakeElement('window'), { Element: FakeElement }),
    }
    globalThis.requestAnimationFrame = (fn) => {
        globalThis.__plot3dFakes.raf.push(fn)
        return globalThis.__plot3dFakes.raf.length
    }
    globalThis.cancelAnimationFrame = (id) => {
        globalThis.__plot3dFakes.rafCanceled.push(id)
    }
    //three之FileLoader回報進度時使用瀏覽器全域ProgressEvent, Node無此全域
    if (typeof globalThis.ProgressEvent === 'undefined') {
        globalThis.ProgressEvent = class ProgressEvent extends Event {
            constructor(type, init = {}) {
                super(type)
                this.lengthComputable = init.lengthComputable || false
                this.loaded = init.loaded || 0
                this.total = init.total || 0
            }
        }
    }
}


//登記表: 各替身之實例
if (!globalThis.__plot3dFakes) {
    //errWebgl: 有值時建立WebGLRenderer即拋出該錯誤; onRender: 每次實際繪製時呼叫(renderer, scene, camera)
    //gl: 各繪圖器之WebGL內容(只供讀取裝置名稱); genWorkers: Worker產物之產生函數{ load, lod }, 未給者不能建立
    globalThis.__plot3dFakes = { webgl: [], css2d: [], controls: [], raf: [], rafCanceled: [], errWebgl: null, onRender: null, gl: null, genWorkers: {} }
}


export {
    FakeElement,
    installFakeDom
}
