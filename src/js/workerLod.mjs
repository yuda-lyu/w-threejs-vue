import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'


//本檔為背景執行緒程式之原始檔, 其產物為workerLod.wk.umd.js; 本檔改動後須執行node toolg/gDistRollupWorkerFuncs.mjs
//簡化程式庫於匯入當下即啟動WebAssembly, 不允許者會有未處理之拒絕, 故只能由本檔匯入, 主執行緒不得匯入本檔與該程式庫


//ready, WebAssembly是否可用, 不支援或被拒者為false
let ready = Promise.resolve(MeshoptSimplifier.ready).then(() => MeshoptSimplifier.supported === true, () => false)


//getBox, 取得頂點(以map指定, 未給為全部)之範圍[xmin, ymin, zmin, xmax, ymax, zmax]
let getBox = (position, map = null) => {
    let r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    let n = map ? map.length : position.length / 3
    for (let i = 0; i < n; i++) {
        let p = (map ? map[i] : i) * 3
        for (let k = 0; k < 3; k++) {
            let v = position[p + k]
            r[k] = v < r[k] ? v : r[k]
            r[k + 3] = v > r[k + 3] ? v : r[k + 3]
        }
    }
    return r
}


//compact, 只留索引所引用之頂點, 回傳{ map, index }, map為各新頂點於原頂點內之編號
let compact = (index, nv) => {
    let news = new Uint32Array(nv) //原頂點對新頂點之編號加1, 0為未引用
    let map = new Uint32Array(Math.min(nv, index.length))
    let n = 0
    let ix = new Uint32Array(index.length)
    for (let i = 0; i < index.length; i++) {
        let k = index[i]
        if (news[k] === 0) {
            map[n++] = k
            news[k] = n
        }
        ix[i] = news[k] - 1
    }
    return { map: map.slice(0, n), index: n > 65535 ? ix : new Uint16Array(ix) }
}


//simplify, 將模型簡化為約num個三角形, 回傳{ map, index }; 任一軸之範圍改變逾範圍盒對角線之ratioRange倍, 或所餘三角形少於numKeep者不採用, 回傳null
let simplify = (position, index, num, { ratioRange, numKeep }) => {
    let [ix] = MeshoptSimplifier.simplify(new Uint32Array(index), position, 3, num * 3, 1)
    if (ix.length < numKeep * 3) {
        return null
    }
    let r = compact(ix, position.length / 3)
    let a = getBox(position)
    let b = getBox(position, r.map)
    let tol = Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]) * ratioRange
    return a.every((v, k) => Math.abs(v - b[k]) <= tol) ? r : null
}


//workerLod, main於背景執行緒簡化一個模型, 回傳{ isReady, data }: isReady為WebAssembly是否可用, data為simplify之結果
let workerLod = () => ({
    main: async(position, index, num, conf) => {
        if (!(await ready)) {
            return { isReady: false, data: null }
        }
        return { isReady: true, data: simplify(position, index, num, conf) }
    },
})


export default workerLod
