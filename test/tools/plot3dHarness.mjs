//於Node內執行真plot3d之harness: 只把plot3d匯入之three(WebGLRenderer、Timer)、CSS2DRenderer、camera-controls換成替身, 其餘(場景、光源、座標軸、標籤、拾取)皆真程式
import { registerHooks } from 'node:module'
import { installFakeDom, FakeElement } from './plot3dFakeDom.mjs'


let urlPlot3d = new URL('../../src/js/plot3d.mjs', import.meta.url).href

let fakes = new Map([
    ['three', new URL('./plot3dFakeThree.mjs', import.meta.url).href],
    ['three/addons/renderers/CSS2DRenderer.js', new URL('./plot3dFakeCss2d.mjs', import.meta.url).href],
    ['camera-controls', new URL('./plot3dFakeControls.mjs', import.meta.url).href],
])

let targets = new Set()

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (context.parentURL && targets.has(context.parentURL) && fakes.has(specifier)) {
            return { url: fakes.get(specifier), shortCircuit: true }
        }
        return nextResolve(specifier, context)
    },
})


//loadPlot3d, 預設載入src之plot3d; 傳入url可載入他處之副本(改前改後對拍用)
let loadPlot3d = async (url = urlPlot3d) => {
    installFakeDom()
    let u = `${url}?harness`
    targets.add(u)
    return (await import(u)).default
}


//genStl, 邊長2之立方體(12個三角面)之ASCII STL, 以data網址供STLLoader載入
let genStlUrl = () => {
    let v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
    let fs = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [0, 4, 7], [0, 7, 3]]
    let s = 'solid cube\n'
    for (let f of fs) {
        s += 'facet normal 0 0 0\nouter loop\n'
        for (let i of f) {
            s += `vertex ${v[i].join(' ')}\n`
        }
        s += 'endloop\nendfacet\n'
    }
    s += 'endsolid cube\n'
    return `data:model/stl;base64,${Buffer.from(s).toString('base64')}`
}


let cube = () => ({ type: 'stl', url: genStlUrl(), name: 'cube-a', color: 'rgba(214, 92, 92, 1)' })


let rnd = (v) => {
    let n = Math.round(v * 1e6) / 1e6
    return n === 0 ? 0 : n
}


//sigObject, 單一場景物件之可觀察狀態
let sigObject = (o) => {
    let r = [o.type, o.visible !== false, o.position.toArray().map(rnd)]
    if (o.isLight) {
        r.push(o.color.getHexString(), o.intensity, o.distance, o.decay)
    }
    let m = o.material
    if (m) {
        r.push(m.color ? m.color.getHexString() : null, m.opacity, m.transparent, m.linewidth)
    }
    if (o.geometry && o.geometry.attributes.position) {
        r.push(Array.from(o.geometry.attributes.position.array, rnd))
        if (o.geometry.attributes.color) {
            r.push(Array.from(o.geometry.attributes.color.array, rnd))
        }
    }
    if (o.element) {
        let e = o.element
        r.push(e.textContent, e.style.color, e.style.fontSize, e.style.fontFamily, e.style.visibility)
    }
    return JSON.stringify(r)
}


//createPlot, 以給定之opt與items建立plot3d, 回傳操作與觀察用之物件
let createPlot = async (opt = {}, { items = [cube()], url } = {}) => {
    let plot3d = await loadPlot3d(url)
    let reg = globalThis.__plot3dFakes
    let panel = new FakeElement('div')
    panel.clientWidth = 800
    panel.clientHeight = 600

    //以屬性描述子複製opt, 不觸發存取器, 且保留原型
    let o = Object.create(Object.getPrototypeOf(opt), Object.getOwnPropertyDescriptors(opt))
    Object.defineProperty(o, 'domPanel', { value: panel, enumerable: true, writable: true, configurable: true })

    let nWebgl = reg.webgl.length
    let nCss2d = reg.css2d.length
    let nControls = reg.controls.length
    let nRaf = reg.raf.length
    let ev = await plot3d(items, o)
    let renderer = reg.webgl[nWebgl]
    let rendererLabels = reg.css2d[nCss2d]
    let controls = () => reg.controls[reg.controls.length - 1]
    if (reg.controls.length === nControls) {
        throw new Error('controls not created')
    }

    if (!ev.getReady()) {
        await new Promise((resolve, reject) => {
            ev.on('init', resolve)
            ev.on('error', reject)
        })
    }

    let clicks = []
    ev.on('click-mesh', (msg) => clicks.push(msg))
    let configs = []
    ev.on('config-change', (msg) => configs.push(msg))

    //signature, 場景、相機、控制器之可觀察狀態(與建立順序無關)
    let signature = () => {
        let camera = renderer.camera
        let scene = renderer.scene
        let objs = []
        scene.traverse((x) => {
            if (x !== scene) {
                objs.push(sigObject(x))
            }
        })
        objs.sort()
        let c = controls()
        return {
            background: scene.background.getHexString(),
            camera: [camera.type, camera.fov, camera.near, camera.far, camera.left, camera.right, camera.top, camera.bottom, camera.position.toArray().map(rnd), camera.projectionMatrix.toArray().map(rnd)],
            controls: [rnd(c.azimuthAngle), rnd(c.polarAngle)],
            objects: objs,
        }
    }

    //lookAtMesh, 替身控制器不移動相機, 拾取前令相機看向原點
    let lookAtMesh = () => {
        let camera = renderer.camera
        camera.lookAt(0, 0, 0)
        camera.updateMatrixWorld(true)
    }

    //pointer, 對rendererLabels之DOM送指標事件, 預設為畫面中央之滑鼠主鍵主指標
    let pointer = (type, p = {}) => {
        rendererLabels.domElement.dispatch(type, { button: 0, isPrimary: true, pointerId: 1, clientX: 400, clientY: 300, ...p })
    }

    //frame, 執行本實例之一幀(plot3d建立時即以requestAnimationFrame登記其animate, 每幀傳同一函數)
    let animate = reg.raf[nRaf]
    let frame = () => {
        animate()
    }

    return { ev, panel, renderer, rendererLabels, controls, signature, lookAtMesh, pointer, frame, clicks, configs }
}


export {
    loadPlot3d,
    createPlot,
    cube
}
