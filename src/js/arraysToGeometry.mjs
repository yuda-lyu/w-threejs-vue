import get from 'lodash-es/get.js'
import isfun from 'wsemi/src/isfun.mjs'
import * as THREE from 'three'
import weldArrays from './weldArrays.mjs'


//cullNonFinite, 剔除任一座標非有限之三角形; 回傳{ index, count }, count為剔除之三角形數, 無須剔除時index原樣交回
let cullNonFinite = (position, index) => {
    let isBad = (k) => {
        let s = position[k * 3] + position[k * 3 + 1] + position[k * 3 + 2] //單精度值以倍精度相加不溢位, 故和為有限即三者皆有限
        return s - s !== 0
    }

    let ni = index ? index.length : Math.floor(position.length / 9) * 3
    let at = index ? (i) => index[i] : (i) => i
    let ix = null
    let n = 0
    for (let i = 0; i < ni; i += 3) {
        let a = at(i)
        let b = at(i + 1)
        let c = at(i + 2)
        if (isBad(a) || isBad(b) || isBad(c)) {
            if (ix === null) { //首次遇到才建立新索引
                ix = new Uint32Array(ni)
                for (let j = 0; j < i; j++) {
                    ix[j] = at(j)
                }
            }
            continue
        }
        if (ix !== null) {
            ix[n] = a
            ix[n + 1] = b
            ix[n + 2] = c
        }
        n += 3
    }

    if (ix === null) {
        return { index, count: 0 }
    }
    return { index: ix.slice(0, n), count: (ni - n) / 3 }
}


//arraysToGeometry, 由頂點座標(Float32Array)與索引(未給代表每3個頂點為一個三角形)產生BufferGeometry, 含position、index與範圍, 不含normal
//opt.onWarn, 有剔除三角形時呼叫一次, 傳入{ code, count }
let arraysToGeometry = (position, index, opt = {}) => {
    let onWarn = get(opt, 'onWarn')

    let r = cullNonFinite(position, index)
    if (r.count > 0 && isfun(onWarn)) {
        onWarn({ code: 'non-finite-vertex', count: r.count })
    }

    let w = weldArrays(position, r.index)

    let geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(w.position, 3))
    geometry.setIndex(new THREE.BufferAttribute(w.index, 1))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()

    return geometry
}


export default arraysToGeometry
