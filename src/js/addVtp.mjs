import get from 'lodash-es/get.js'
import isenum from 'wsemi/src/isenum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import oc from 'wsemi/src/color.mjs'
import * as THREE from 'three'
import loadVtpAsGeometry from './loadVtpAsGeometry.mjs'


let addVtp = async(ev, url, opt = {}) => {

    //color
    let color = get(opt, 'color', null)
    if (!isestr(color)) {
        color = '#fff'
    }
    color = oc.toRgbString(color)

    //opacity, 0~1, 未給或無效取1
    let opacity = get(opt, 'opacity', null)
    opacity = isenum(opacity, { use: 'ratio' }) ? Number(opacity) : 1

    //transparent
    let transparent = opacity < 1

    let geometry = await loadVtpAsGeometry(url, {
        onProgress: (msg) => {
            ev.emit('prog', msg)
        },
        onWarn: get(opt, 'onWarn'),
        signal: get(opt, 'signal'),
        calc: get(opt, 'calc'),
    })

    let material = new THREE.MeshLambertMaterial({
        color: new THREE.Color(color),
        depthTest: true,
        depthWrite: true,
        transparent,
        opacity,
        side: THREE.DoubleSide,
        flatShading: true, //以面法線上色
    })

    let mesh = new THREE.Mesh(geometry, material)

    return mesh
}


export default addVtp
