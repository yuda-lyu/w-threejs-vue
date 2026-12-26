//剖面執行期測試共用: 由三角形陣列產生STL之data網址, 以及由three場景讀出剖面之可觀察狀態(換回模型座標)
import { Vector3 } from 'three'


//genStlUrl, 由三角形陣列(soup)產生二進位STL之data網址
export let genStlUrl = (soup) => {
    let n = soup.length / 9
    let buf = Buffer.alloc(84 + n * 50)
    buf.writeUInt32LE(n, 80)
    for (let i = 0; i < n; i++) {
        for (let k = 0; k < 9; k++) {
            buf.writeFloatLE(soup[i * 9 + k], 84 + i * 50 + 12 + k * 4)
        }
    }
    return `data:model/stl;base64,${buf.toString('base64')}`
}


//getBox, 三角形陣列之範圍盒
export let getBox = (soup) => {
    let min = [Infinity, Infinity, Infinity]
    let max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < soup.length; i++) {
        min[i % 3] = Math.min(min[i % 3], Math.fround(soup[i]))
        max[i % 3] = Math.max(max[i % 3], Math.fround(soup[i]))
    }
    return { min, max }
}


//genConv, 由已知模型座標範圍盒之一個模型, 求世界座標與模型座標之換算
export let genConv = (mesh, box) => {
    let { min, max } = mesh.geometry.boundingBox
    let [lo, hi] = [min.toArray(), max.toArray()]
    let k = [0, 1, 2].reduce((r, i) => box.max[i] - box.min[i] > box.max[r] - box.min[r] ? i : r, 0)
    let r = (hi[k] - lo[k]) / (box.max[k] - box.min[k])
    return {
        r,
        toModel: (p) => p.map((v, i) => (v - (lo[i] + hi[i]) / 2) / r + (box.min[i] + box.max[i]) / 2),
        toWorld: (p) => p.map((v, i) => (v - (box.min[i] + box.max[i]) / 2) * r + (lo[i] + hi[i]) / 2),
    }
}


//isShown, 物件自身與各上層皆為顯示, 且其材質為顯示
let isShown = (o) => {
    if (!o.material.visible) {
        return false
    }
    for (let p = o; p; p = p.parent) {
        if (!p.visible) {
            return false
        }
    }
    return true
}


let calcTriArea = (a, b, c) => new Vector3().crossVectors(new Vector3().subVectors(b, a), new Vector3().subVectors(c, a)).length() / 2


//readSlices, 由場景讀出各剖面, 依加入場景之次序; 每個剖面為其各片之陣列, 每片為{ fill, line, frame, label, areas, area, normal, at, lineLength, text }
//areas為各顏色(十六進位)之面積, 未顯示者為空; at為片之原點(模型座標); lineLength為所顯示交線之總長
export let readSlices = (scene, conv) => {
    scene.updateMatrixWorld(true)
    let r = new Map()
    scene.traverse((o) => {
        if (!(o.isMesh && o.material.stencilWrite) || o.isLineSegments2) {
            return
        }
        let group = o.parent
        let [fill, line, frame, label = null] = group.children
        let areas = {}
        if (isShown(fill)) {
            let { position, color } = fill.geometry.attributes
            for (let i = 0; i < position.count; i += 3) {
                let [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k).applyMatrix4(fill.matrixWorld))
                let hex = fill.material.color.clone().setRGB(color.getX(i), color.getY(i), color.getZ(i)).getHexString()
                areas[hex] = (areas[hex] || 0) + calcTriArea(a, b, c) / conv.r ** 2
            }
        }
        let lineLength = 0
        if (isShown(line) && line.geometry.attributes.instanceStart) {
            let { instanceStart: s, instanceEnd: e } = line.geometry.attributes
            for (let i = 0; i < s.count; i++) {
                lineLength += Math.hypot(e.getX(i) - s.getX(i), e.getY(i) - s.getY(i)) * group.getWorldScale(new Vector3()).x / conv.r
            }
        }
        let piece = {
            fill,
            line,
            frame,
            label,
            areas,
            area: Object.values(areas).reduce((x, y) => x + y, 0),
            normal: new Vector3().setFromMatrixColumn(group.matrixWorld, 2).normalize().toArray(),
            at: conv.toModel(group.getWorldPosition(new Vector3()).toArray()),
            lineLength,
            isLine: isShown(line) && line.geometry.attributes.instanceStart !== undefined,
            isFrame: isShown(frame),
            text: label && isShown({ parent: label, visible: true, material: { visible: true } }) ? label.element.textContent : null,
        }
        let view = group.parent
        r.set(view, [...(r.get(view) || []), piece])
    })
    return [...r.values()]
}


//isKept, 模型座標之點是否未被模型材質之裁切平面切除
export let isKept = (mesh, conv, p) => {
    let v = new Vector3(...conv.toWorld(p))
    return (mesh.material.clippingPlanes || []).every((plane) => plane.distanceToPoint(v) >= 0)
}
