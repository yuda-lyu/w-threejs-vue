//weldArrays, 合併座標完全相同之頂點: 以三個單精度值之位元相同為準(-0視同0), 不以距離合併
//position為Float32Array(每3個值一頂點); index為索引陣列, 未給代表每3個頂點依序為一個三角形
//回傳{ position, index }: 三角形數、順序與各頂點座標不變, 頂點依首次被引用之順序排列, 未被引用者不留


let weldArrays = (position, index = null) => {
    let nv = Math.floor(position.length / 3)
    let ni = index ? index.length : nv
    let bits = new Int32Array(position.buffer, position.byteOffset, position.length)

    //table, 開放定址雜湊表, 存新頂點編號加1, 0為空位; 容量為2之冪且至少為可能頂點數之2倍
    let nMax = Math.min(nv, ni)
    let cap = 16
    while (cap < nMax * 2) {
        cap *= 2
    }
    let mask = cap - 1
    let table = new Int32Array(cap)

    let ps = new Float32Array(nMax * 3)
    let pbits = new Int32Array(ps.buffer)
    let n = 0

    let find = (k) => {
        let x = bits[k * 3]
        let y = bits[k * 3 + 1]
        let z = bits[k * 3 + 2]
        x = x === -2147483648 ? 0 : x //-0之位元
        y = y === -2147483648 ? 0 : y
        z = z === -2147483648 ? 0 : z
        let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
        h = Math.imul(h ^ (h >>> 16), 2048144789) //座標多為整齊之數, 低位元常為0, 故以高位元混入
        h = (h ^ (h >>> 13)) & mask
        while (table[h] !== 0) {
            let j = (table[h] - 1) * 3
            if (pbits[j] === x && pbits[j + 1] === y && pbits[j + 2] === z) {
                return table[h] - 1
            }
            h = (h + 1) & mask
        }
        pbits[n * 3] = x
        pbits[n * 3 + 1] = y
        pbits[n * 3 + 2] = z
        n++
        table[h] = n
        return n - 1
    }

    let ix = new Uint32Array(ni)
    if (index) {
        let map = new Int32Array(nv) //原頂點對新頂點之編號加1, 0為尚未處理
        for (let i = 0; i < ni; i++) {
            let k = index[i]
            if (map[k] === 0) {
                map[k] = find(k) + 1
            }
            ix[i] = map[k] - 1
        }
    }
    else {
        for (let i = 0; i < ni; i++) {
            ix[i] = find(i)
        }
    }

    return {
        position: ps.slice(0, n * 3),
        index: n > 65535 ? ix : new Uint16Array(ix),
    }
}


export default weldArrays
