import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'


//transform, 將geometry之各頂點以fx、fy、fz換算後寫回, 並以three重算範圍盒與範圍球
let transform = (geometry, fx, fy, fz) => {
    let attr = geometry.getAttribute('position')
    let ps = attr.array
    for (let i = 0; i < ps.length; i += 3) {
        ps[i] = fx(ps[i])
        ps[i + 1] = fy(ps[i + 1])
        ps[i + 2] = fz(ps[i + 2])
    }
    attr.needsUpdate = true
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
}


//calcTransform, 先平移後縮放; 平移後先捨入為單精度, 末加0使-0成為0, 使結果與以three之translate、scale分兩趟寫回者逐位相同
let calcTransform = (csr, meshs) => {
    let gen = (c, r) => {
        return (v) => Math.fround(v - c) * r + 0
    }
    each(meshs, (mesh) => {
        let geometry = get(mesh, 'geometry')
        try {
            transform(geometry, gen(csr.xc, csr.rx), gen(csr.yc, csr.ry), gen(csr.zc, csr.rz))
        }
        catch (err) { }
    })
}


//resetTransform, 先恢復縮放再恢復平移, 捨入方式同calcTransform
let resetTransform = (csr, meshs) => {
    let gen = (c, r) => {
        let ri = 1 / r
        return (v) => Math.fround(v * ri) + c
    }
    each(meshs, (mesh) => {
        transform(mesh.geometry, gen(csr.xc, csr.rx), gen(csr.yc, csr.ry), gen(csr.zc, csr.rz))
    })
}


export {
    calcTransform,
    resetTransform
}
