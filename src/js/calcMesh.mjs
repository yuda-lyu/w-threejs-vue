import weldArrays from './weldArrays.mjs'


//載入之計算(calcMesh、calcStl、calcVtp)由主執行緒與背景執行緒共用同一份: 只收送陣列, 不匯入three本體, 不使用DOM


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


//calcMesh, 由頂點座標(Float32Array)與索引(未給代表每3個頂點為一個三角形)剔除非有限者並合併頂點, 回傳{ position, index, count }, count為剔除之三角形數
let calcMesh = (position, index = null) => {
    let r = cullNonFinite(position, index)
    return { ...weldArrays(position, r.index), count: r.count }
}


export default calcMesh
