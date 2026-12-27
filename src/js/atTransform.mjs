import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import round from 'lodash-es/round.js'
import dig from 'wsemi/src/dig.mjs'


//originals, 各模型載入時之頂點、範圍盒與範圍球(原始座標), 為正規化與剖面共用之唯一來源; 模型不再使用時一併回收
let originals = new WeakMap()


//keepOriginal, 保存模型之原始頂點與範圍, 須於首次正規化之前呼叫
let keepOriginal = (mesh) => {
    let { boundingBox, boundingSphere, attributes } = mesh.geometry
    originals.set(mesh, {
        positions: attributes.position.array.slice(),
        box: { min: boundingBox.min.toArray(), max: boundingBox.max.toArray() },
        sphere: boundingSphere.clone(),
    })
}


//getOriginal, 取得keepOriginal所保存者, 未保存者為undefined
let getOriginal = (mesh) => originals.get(mesh)


//convert, 將from之各頂點以fx、fy、fz換算後寫入to
let convert = (from, to, fx, fy, fz) => {
    for (let i = 0; i < from.length; i += 3) {
        to[i] = fx(from[i])
        to[i + 1] = fy(from[i + 1])
        to[i + 2] = fz(from[i + 2])
    }
    return to
}


//transform, 將from之各頂點換算後寫入geometry, 並以three重算範圍盒與範圍球
let transform = (geometry, from, fx, fy, fz) => {
    let attr = geometry.getAttribute('position')
    convert(from, attr.array, fx, fy, fz)
    attr.needsUpdate = true
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
}


//genNorms, 產生三軸之正規化函數: 先平移後縮放; 平移後先捨入為單精度, 末加0使-0成為0, 使結果與以three之translate、scale分兩趟寫回者逐位相同
let genNorms = (csr) => {
    let gen = (c, r) => {
        return (v) => Math.fround(v - c) * r + 0
    }
    return [gen(csr.xc, csr.rx), gen(csr.yc, csr.ry), gen(csr.zc, csr.rz)]
}


//calcTransform, 正規化各模型之頂點: 一律由所保存之原始頂點算出, 故不論先後正規化幾次皆不累積捨入誤差; 未保存者(不經圖台使用時)以現值換算
let calcTransform = (csr, meshs) => {
    each(meshs, (mesh) => {
        let geometry = get(mesh, 'geometry')
        try {
            transform(geometry, get(getOriginal(mesh), 'positions', geometry.getAttribute('position').array), ...genNorms(csr))
        }
        catch (err) { }
    })
}


//calcPositions, 由原始頂點算出以csr正規化之頂點, 不更動模型
let calcPositions = (csr, mesh) => {
    let { positions } = getOriginal(mesh)
    return convert(positions, new Float32Array(positions.length), ...genNorms(csr))
}


//resetTransform, 由正規化後之頂點反算, 先恢復縮放再恢復平移, 捨入方式同calcTransform; 有捨入誤差, 圖台不使用(還原一律取原始頂點), 只供測試對照
let resetTransform = (csr, meshs) => {
    let gen = (c, r) => {
        let ri = 1 / r
        return (v) => Math.fround(v * ri) + c
    }
    each(meshs, (mesh) => {
        transform(mesh.geometry, mesh.geometry.getAttribute('position').array, gen(csr.xc, csr.rx), gen(csr.yc, csr.ry), gen(csr.zc, csr.rz))
    })
}


//toOriginal, 正規化座標換回原始座標, 為calcTransform之反算(中心 + 位置 / 縮放倍率); 顯示給人看之座標一律由此得出, key為軸名x、y、z
let toOriginal = (csr, key, v) => {
    return csr[`${key}c`] + v / csr[`r${key}`]
}


//toOriginalText, 正規化座標換回原始座標並取nDig位小數之文字
//進位界線皆為多取一位之值: 算得之值與該值只差浮點運算之尾差者, 改以該值取位, 使恰在界線上之座標不因尾差而少進一位
//尾差以運算中最大之數(中心與全範圍)計, 中心與範圍各由兩次捨入得出, 換算另有三次, 合計不逾其1.2e-15倍
let toOriginalText = (csr, key, v, nDig) => {
    let c = toOriginal(csr, key, v)
    let near = round(c, nDig + 1)
    let tol = Math.max(Math.abs(csr[`${key}c`]), 1 / csr[`r${key}`]) * 4e-15
    return dig(Math.abs(near - c) <= tol ? near : c, nDig)
}


export {
    keepOriginal,
    getOriginal,
    calcTransform,
    calcPositions,
    resetTransform,
    toOriginal,
    toOriginalText
}
