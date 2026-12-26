//剖面測試共用之網格產生器與對抗案例(規格之案例表31案). 網格一律為每9個數一個三角形之陣列(soup), 面方向向外; 應得面積為解析值, 不使用被測函數


//makeRnd, 固定種子之亂數產生器(mulberry32)
export let makeRnd = (seed) => {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6D2B79F5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}


export let toTris = (s) => Array.from({ length: s.length / 9 }, (_, i) => s.slice(i * 9, i * 9 + 9))
export let concat = (...ss) => ss.flat()
export let flip = (s) => toTris(s).flatMap((t) => [...t.slice(3, 6), ...t.slice(0, 3), ...t.slice(6, 9)])
export let mess = (s, rnd) => toTris(s).flatMap((t) => rnd() < 0.5 ? flip(t) : t)
export let mapPoints = (s, f) => Array.from({ length: s.length / 3 }, (_, i) => f(s.slice(i * 3, i * 3 + 3))).flat()


//shuffle, 三角形順序隨機
export let shuffle = (s, rnd) => {
    let ts = toTris(s)
    for (let i = ts.length - 1; i > 0; i--) {
        let j = Math.floor(rnd() * (i + 1))
        let t = ts[i]
        ts[i] = ts[j]
        ts[j] = t
    }
    return ts.flat()
}


//grid, 由f(i,j)之點格產生三角形, 面方向為(沿i)與(沿j)之外積
export let grid = (ni, nj, f) => {
    let r = []
    for (let i = 0; i < ni; i++) {
        for (let j = 0; j < nj; j++) {
            let [a, b, c, d] = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]
            r.push(...a, ...b, ...c, ...a, ...c, ...d)
        }
    }
    return r
}


//box, 長方體, 各軸切nx、ny、nz段
export let box = (x0, x1, y0, y1, z0, z1, nx = 1, ny = 1, nz = 1) => {
    let gen = (a, b, n) => (i) => i === n ? b : a + (b - a) * i / n
    let [x, y, z] = [gen(x0, x1, nx), gen(y0, y1, ny), gen(z0, z1, nz)]
    return concat(
        grid(ny, nz, (i, j) => [x1, y(i), z(j)]),
        grid(nz, ny, (i, j) => [x0, y(j), z(i)]),
        grid(nz, nx, (i, j) => [x(j), y1, z(i)]),
        grid(nx, nz, (i, j) => [x(i), y0, z(j)]),
        grid(nx, ny, (i, j) => [x(i), y(j), z1]),
        grid(ny, nx, (i, j) => [x(j), y(i), z0]),
    )
}


//prism, 以y-z平面之多邊形ps(首尾不重複)沿x由0至1之側面, 不含兩端; ps逆時針時面方向向外
export let prism = (ps) => grid(ps.length, 1, (i, j) => [j, ...ps[i % ps.length]])


//cylinder, 圓柱, 以z為軸, n邊
export let cylinder = (r, z0, z1, n) => {
    let p = (i) => [r * Math.cos(Math.PI * 2 * (i % n) / n), r * Math.sin(Math.PI * 2 * (i % n) / n)]
    let caps = Array.from({ length: n }, (_, i) => [0, 0, z1, ...p(i), z1, ...p(i + 1), z1, 0, 0, z0, ...p(i + 1), z0, ...p(i), z0])
    return concat(grid(n, 1, (i, j) => [...p(i), j ? z1 : z0]), ...caps)
}


//sphere, 球, 經向n段, 緯向m段
export let sphere = (r, n, m, [cx, cy, cz] = [0, 0, 0]) => grid(n, m, (i, j) => {
    let a = Math.PI * 2 * (i % n) / n
    let b = Math.PI * j / m
    let s = j === m ? 0 : Math.sin(b)
    return [cx + r * s * Math.cos(-a), cy + r * s * Math.sin(-a), cz + r * Math.cos(b)]
})


//knot, (2,3)環面結, 管半徑r
export let knot = (R, r, n, m) => {
    let cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    let unit = (a) => a.map((v) => v / Math.hypot(...a))
    let c = (i) => {
        let a = Math.PI * 4 * i / n
        let k = R * (2 + Math.cos(a * 1.5)) / 2
        return [k * Math.cos(a), k * Math.sin(a), R * Math.sin(a * 1.5) / 2]
    }
    let ps = Array.from({ length: n * m }, (_, k) => {
        let i = Math.floor(k / m)
        let a = Math.PI * 2 * (k % m) / m
        let p = c(i)
        let q = c(i + 0.01)
        let t = unit(q.map((x, h) => x - p[h]))
        let b = unit(cross(t, q.map((x, h) => x + p[h])))
        let e = cross(b, t)
        return p.map((x, h) => x + r * (Math.cos(a) * e[h] - Math.sin(a) * b[h]))
    })
    return grid(n, m, (i, j) => ps[(i % n) * m + j % m])
}


let rnd = makeRnd(11)
let B = (y0, y1, z0, z1, n = 2) => box(0, 1, y0, y1, z0, z1, n, n, n)
let rep = (n, ...ss) => concat(...Array.from({ length: n }, () => concat(...ss)))
let points = (t) => [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)]
let pick = (s, f) => toTris(s).filter((t) => f(points(t))).flat()


//miss, 去掉第一個符合條件且跨過x=0.3之三角形
let miss = (s, f = () => true) => {
    let ts = toTris(s)
    let i = ts.findIndex((t) => {
        let xs = points(t).map((p) => p[0])
        return Math.min(...xs) < 0.3 && Math.max(...xs) > 0.3 && f(points(t))
    })
    ts.splice(i, 1)
    return ts.flat()
}


let isAt = (k, v) => (ps) => ps.every((p) => p[k] === v)
let isTopBottom = (ps) => isAt(2, ps[0][2])(ps)


//位於y或z處之單面隔面; 不與長方體接觸之曲面
let wallY = (y, n, z0 = 0, z1 = 10) => grid(n, n, (i, j) => [i / n, y, z0 + (z1 - z0) * j / n])
let wallZ = (z, n) => grid(n, n, (i, j) => [i / n, 10 * j / n, z])
let sheet = grid(4, 4, (i, j) => [i / 4, 20, 10 * j / 4])


let A = B(0, 10, 0, 10)
let L = B(0, 5, 0, 10)
let R = B(5, 10, 0, 10)
let R3 = box(0, 1, 5, 10, 0, 10, 3, 2, 3)
let far = B(20, 25, 0, 10)
let ring = [B(0, 10, 0, 3), B(0, 10, 7, 10), B(0, 3, 3, 7), B(7, 10, 3, 7)]
let nine = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => B(i * 10 / 3, (i + 1) * 10 / 3, j * 10 / 3, (j + 1) * 10 / 3)))
let hole = flip(box(0.1, 0.9, 1, 3, 1, 3))
let tri = [[0, 5], [3, 3], [3, 7]]
let star = [0, 2, 4, 1, 3].map((i) => [10 * Math.cos(Math.PI * 2 * i / 5), 10 * Math.sin(Math.PI * 2 * i / 5)])

//五角星面積(含中央): 10個三角形, 其兩邊為外接圓半徑與內凹點半徑, 夾角36度
let starArea = 10 * 0.5 * 10 * (10 * Math.cos(Math.PI * 2 / 5) / Math.cos(Math.PI / 5)) * Math.sin(Math.PI / 5)


//各案以x=0.3之平面切割. area為應得覆蓋面積, open為開放線條數, repeated為是否須發slice-repeated-face, isOverlap為各塊是否重疊(面積和大於覆蓋面積, 須以點取樣或分格求覆蓋面積)
let add = (name, soup, area, open = 0, opt = {}) => ({ name, soup, area, open, repeated: false, isOverlap: false, ...opt })
let repeated = { repeated: true }
let isOverlap = { isOverlap: true }


export let cases = [
    add('1 長方體', A, 100),
    add('2 內含空腔, 方向相反', concat(A, flip(box(0.1, 0.9, 3, 6, 3, 6))), 91),
    add('2 內含空腔, 方向相同', concat(A, box(0.1, 0.9, 3, 6, 3, 6)), 91),
    add('3 三層巢狀', concat(A, box(0.1, 0.9, 2, 8, 2, 8), box(0.2, 0.8, 4, 6, 4, 6)), 68),
    add('4 相鄰兩塊, 分割相同', concat(L, R), 100),
    add('4 相鄰兩塊, 分割不同', concat(L, R3), 100),
    add('5 相鄰兩塊, 一塊反向', concat(L, flip(R)), 100),
    add('5 相鄰兩塊, 方向隨機', concat(mess(L, rnd), mess(R, rnd)), 100),
    add('6 單塊, 方向隨機', mess(A, rnd), 100),
    ...[0.1, 0.3, 0.6, 0.9].map((w) => {
        //側面與上下面分割不同; 平移x使切面落在原座標w處
        let s = concat(pick(box(0, 1, 0, 10, 0, 10, 4, 1, 1), (ps) => !isTopBottom(ps)), pick(box(0, 1, 0, 10, 0, 10, 3, 1, 1), isTopBottom))
        return add(`7 T接點, 切於${w}`, mapPoints(s, ([x, y, z]) => [x + 0.3 - w, y, z]), 100)
    }),
    add('8 不相鄰兩塊, 整體兩份', rep(2, A, far), 150),
    add('8 不相鄰兩塊, 只第一塊兩份', concat(rep(2, A), far), 150),
    add('8 不相鄰兩塊, 第一塊三份', concat(rep(3, A), far), 150),
    add('9 只有一個面重複', concat(A, pick(A, isAt(1, 0))), 100, 0, repeated),
    add('10 加一片單面曲面', concat(A, sheet), 100, 1),
    add('10 加一片雙面曲面', concat(A, sheet, flip(sheet)), 100),
    add('11 樑柱十字', concat(B(0, 10, 4, 6), B(4, 6, 0, 10)), 36, 0, isOverlap),
    add('11 重疊兩塊', concat(A, B(4, 11, 3, 7)), 104, 0, isOverlap),
    add('12 缺一個三角形', miss(A), 0, 1),
    add('13 完整者加缺一個三角形者', concat(A, miss(far)), 100, 1),
    add('14 相鄰兩塊, 一塊兩份', concat(L, L, R), 100),
    add('15 八字形', prism([[0, 0], [10, 10], [10, 0], [0, 10]]), 50),
    add('15 五角星', prism(star), starArea),
    add('20 相鄰兩塊, 整體兩份', rep(2, L, R), 100),
    add('20 相鄰兩塊分割不同, 整體兩份', rep(2, L, R3), 100),
    add('20 相鄰兩塊, 整體三份', rep(3, L, R), 100),
    add('20 相鄰三塊, 整體兩份', rep(2, B(0, 3, 0, 10), B(3, 7, 0, 10), B(7, 10, 0, 10)), 100),
    add('21 隔面於y=3', concat(A, wallY(3, 2)), 100, 1),
    add('21 隔面於y=5', concat(A, wallY(5, 2)), 100, 1),
    add('21 隔面分割為3×3', concat(A, wallY(3, 3)), 100, 1),
    add('21 兩片平行隔面', concat(A, wallY(3, 2), wallY(7, 2)), 100, 2),
    add('21 兩片交叉隔面', concat(A, wallY(3, 2), wallZ(4, 2)), 100, 1),
    add('22 兩塊以角點相接, 一塊兩份', concat(rep(2, L), B(5, 10, 10, 20)), 100),
    add('23 含空腔者與較大者穿插', concat(A, hole, box(0, 1, 5.3, 17.3, 2.2, 11.2)), 100 + 108 - 4.7 * 7.8 - 4, 0, isOverlap),
    add('23 含空腔者與較小者穿插', concat(A, hole, box(0, 1, 5.3, 11.3, 2.2, 8.2)), 100 + 36 - 4.7 * 6 - 4, 0, isOverlap),
    add('23 只有較大者含空腔', concat(box(0, 1, 0, 6, 0, 6), box(0, 1, 4.3, 14.3, 2.2, 12.2), flip(box(0.1, 0.9, 10, 12, 8, 10))), 36 + 100 - 1.7 * 3.8 - 4, 0, isOverlap),
    add('24 重疊兩塊, 上下面共面', concat(A, B(5, 15, 0, 10)), 150, 0, isOverlap),
    add('24 柱穿樑, 底面共面', concat(B(0, 10, 0, 2), B(4, 6, 0, 10)), 36, 0, isOverlap),
    add('24 柱穿樑, 底面共面, 柱反向', concat(B(0, 10, 0, 2), flip(B(4, 6, 0, 10))), 32, 0, isOverlap),
    add('25 四塊圍成環', concat(...ring), 84),
    add('25 四塊圍成環, 一塊反向', concat(...ring.slice(0, 3), flip(ring[3])), 84),
    add('25 四塊圍成環, 整體兩份', rep(2, ...ring), 84),
    add('26 九宮格', concat(...nine), 100),
    add('26 九宮格, 兩塊反向', concat(...nine.map((g, i) => i === 4 || i === 7 ? flip(g) : g)), 100),
    add('26 九宮格, 整體兩份', rep(2, ...nine), 100),
    add('27 每面正反各一個三角形', concat(A, flip(A)), 100),
    add('28 相鄰兩塊, 共用面缺一個', concat(miss(L, isAt(1, 5)), R), 100, 1),
    add('28 相鄰兩塊, 外側面缺一個', concat(miss(L, isAt(1, 0)), R), 50, 2, repeated),
    add('29 階梯狀相鄰兩塊', concat(B(0, 5, 0, 10), B(5, 10, 0, 6)), 80),
    add('30 環加兩片隔面', concat(...ring, wallY(5, 1, 0, 3), wallY(5, 1, 7, 10)), 84, 2),
    add('31 內含面接觸外框一點, 方向相反', concat(A, flip(prism(tri))), 94),
    add('31 內含面接觸外框一點, 方向相同', concat(A, prism(tri)), 100, 0, isOverlap),
]


//coverArea, 三角形[u0,v0,u1,v1,u2,v2,...]之覆蓋面積(重疊處只計一次): 逐條水平帶求各三角形之截距並取聯集, 帶界取全部頂點與全部邊之交點之v值, 帶內各界線互不相交, 故以帶中央之聯集長度乘帶高即為精確值
export let coverArea = (tris) => {
    let edges = []
    for (let i = 0; i < tris.length; i += 6) {
        for (let [a, b] of [[0, 2], [2, 4], [4, 0]]) {
            edges.push([tris[i + a], tris[i + a + 1], tris[i + b], tris[i + b + 1]])
        }
    }
    let vs = edges.map((e) => e[1])
    for (let i = 0; i < edges.length; i++) {
        for (let j = i + 1; j < edges.length; j++) {
            let [x0, y0, x1, y1] = edges[i]
            let [x2, y2, x3, y3] = edges[j]
            let d = (x1 - x0) * (y3 - y2) - (y1 - y0) * (x3 - x2)
            let t = ((x2 - x0) * (y3 - y2) - (y2 - y0) * (x3 - x2)) / d
            let s = ((x2 - x0) * (y1 - y0) - (y2 - y0) * (x1 - x0)) / d
            if (t > 0 && t < 1 && s > 0 && s < 1) {
                vs.push(y0 + (y1 - y0) * t)
            }
        }
    }
    vs.sort((a, b) => a - b)
    let r = 0
    for (let k = 1; k < vs.length; k++) {
        let [lo, hi] = [vs[k - 1], vs[k]]
        let v = (lo + hi) / 2
        if (!(v > lo && v < hi)) {
            continue
        }
        let ss = []
        for (let i = 0; i < edges.length; i += 3) {
            let us = edges.slice(i, i + 3).filter((e) => (e[1] > v) !== (e[3] > v)).map((e) => e[0] + (e[2] - e[0]) * (v - e[1]) / (e[3] - e[1]))
            if (us.length === 2) {
                ss.push([Math.min(...us), Math.max(...us)])
            }
        }
        ss.sort((a, b) => a[0] - b[0])
        let end = -Infinity
        for (let [a, b] of ss) {
            if (b > end) {
                r += (b - Math.max(a, end)) * (hi - lo)
                end = b
            }
        }
    }
    return r
}
