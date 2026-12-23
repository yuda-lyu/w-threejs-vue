import get from 'lodash-es/get.js'
import isenum from 'wsemi/src/isenum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
// import genPm from 'wsemi/src/genPm.mjs'
import oc from 'wsemi/src/color.mjs'
import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'


let addStl = async(ev, url, opt = {}) => {

    //color
    let color = get(opt, 'color', null)
    if (!isestr(color)) {
        color = '#fff'
    }
    color = oc.toRgbString(color)
    // console.log('color', color)

    //opacity, 0~1, 未給或無效取1
    let opacity = get(opt, 'opacity', null)
    opacity = isenum(opacity, { use: 'ratio' }) ? Number(opacity) : 1

    //transparent
    let transparent = opacity < 1

    //loader
    let loader = new STLLoader()
    let geometry = await loader.loadAsync(url, (xhr) => {
        let loaded = xhr.loaded || 0
        let total = xhr.total || 0
        let prog = total > 0 ? (loaded / total) * 100 : null
        ev.emit('prog', {
            url,
            loaded,
            total,
            prog,
        })
    })
    // let lad = (url) => {
    //     let pm = genPm()
    //     let onLoad = (res) => {
    //         console.log('onLoad', res)
    //         pm.resolve(res)
    //     }
    //     let onProgress = (xhr) => {
    //         console.log('onProgress', xhr)
    //         let prog = (xhr.loaded / xhr.total) * 100
    //         ev.emit('loading', {
    //             url,
    //             prog,
    //         })
    //     }
    //     let onError = (err) => {
    //         console.log('onError', err)
    //         pm.reject(err)
    //     }
    //     loader.load(url, onLoad, onProgress, onError)
    //     return pm
    // }
    // let geometry = await lad(url)
    // console.log('geometry', geometry)

    // STLLoader 不保證後續流程需要的 bounding 資訊已存在，這裡先補齊。
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()

    //material, MeshLambertMaterial, MeshPhysicalMaterial
    let material = new THREE.MeshLambertMaterial({

        // visible:false,

        color: new THREE.Color(color),
        // wireframe: true,

        depthTest: true,
        depthWrite: true,

        transparent,
        opacity,

        side: THREE.DoubleSide,

        // polygonOffset: true,
        // polygonOffsetFactor: 1, // positive value pushes polygon further away
        // polygonOffsetUnits: 1,

        // //for MeshPhysicalMaterial
        // clearcoat: 1.0,//物体表面清漆层或者说透明涂层的厚度
        // clearcoatRoughness: 0.1,//透明涂层表面的粗糙度
        // envMap: envTexture,
        // metalness: 0.25,
        // roughness: 0.1,
        // transmission: 0.99,

    })

    //mesh
    let mesh = new THREE.Mesh(geometry, material)
    // console.log('mesh', mesh)

    // // wireframe, 若要使用也需要座標平移
    // var geo = new THREE.WireframeGeometry( geometry ); // or WireframeGeometry
    // var mat = new THREE.LineBasicMaterial( { color: 0x000000 } );
    // var wireframe = new THREE.LineSegments( geo, mat );
    // mesh.add( wireframe )

    return mesh
}


export default addStl
