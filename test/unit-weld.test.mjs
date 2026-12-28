import assert from 'assert/strict'
import * as THREE from 'three'
import calcMesh from '../src/js/calcMesh.mjs'
import weldArrays from '../src/js/weldArrays.mjs'
import { calcTransform } from '../src/js/atTransform.mjs'
import { genFaces } from './tools/cmpVtpLoad.mjs'


//頂點合併與平移縮放
//規則帳本對應: sgud/rule/rulebook.md 之 R13(載入)

//genRnd, 固定種子之亂數(mulberry32), 值域為0~1
let genRnd = (s) => () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

let bits = (f32) => Array.from(new Int32Array(f32.buffer, f32.byteOffset, f32.length))
let next = (v) => { //下一個單精度值
    let i = new Int32Array(new Float32Array([v]).buffer)
    i[0]++
    return new Float32Array(i.buffer)[0]
}


describe('unit-weld', function() {

    describe('頂點合併', function() {

        it('[載-9] 三個單精度值皆相同者合併, 頂點依首次被引用之順序排列', function() {
            let ps = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0])
            let r = weldArrays(ps)
            assert.deepEqual(Array.from(r.position), [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0])
            assert.deepEqual(Array.from(r.index), [0, 1, 2, 2, 1, 3])
        })

        it('[載-9] 不以距離合併: 只差一個最小單位者為不同頂點', function() {
            for (let v of [1, 250000.125, 1e-30, 0]) {
                for (let axis of [0, 1, 2]) {
                    let ps = new Float32Array(9).fill(v)
                    ps[3 + axis] = next(v)
                    let r = weldArrays(ps)
                    assert.equal(r.position.length / 3, 2, `${v} 第${axis}軸`)
                    assert.deepEqual(Array.from(r.index), [0, 1, 0])
                }
            }
        })

        it('[載-9] -0視同0, 合併後之值為0', function() {
            for (let ps of [[0, 0, 0, -0, -0, -0, 0, -0, 0], [-0, 0, -0, 0, 0, 0, 0, 0, -0]]) {
                let r = weldArrays(new Float32Array(ps))
                assert.deepEqual(bits(r.position), [0, 0, 0])
                assert.deepEqual(Array.from(r.index), [0, 0, 0])
            }
        })

        it('[載-9] 給索引時未被引用之頂點不留, 傳入之陣列不被改動', function() {
            let ps = new Float32Array([9, 9, 9, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0])
            let ix = [1, 2, 4, 3, 4, 2]
            let r = weldArrays(ps, ix)
            assert.deepEqual(Array.from(r.position), [0, 0, 0, 1, 0, 0, 0, 1, 0])
            assert.deepEqual(Array.from(r.index), [0, 1, 2, 0, 2, 1])
            assert.deepEqual(Array.from(ps), [9, 9, 9, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0])
            assert.deepEqual(ix, [1, 2, 4, 3, 4, 2])
        })

        it('[載-9] 三角形數、順序、各頂點座標與合併前逐位相同, 且合併後沒有重複頂點(含大座標、負值與共用頂點之亂數)', function() {
            let rnd = genRnd(9)
            let nMerged = 0
            for (let k = 0; k < 40; k++) {
                let scale = [1, 100, 250000, 1e-6][k % 4]
                let nv = 3 * (1 + Math.floor(rnd() * 200))
                let ps = Float32Array.from({ length: nv * 3 }, () => Math.round((rnd() - 0.5) * 8) * scale + 0) //值域小, 重複者多
                let ix = k % 2 === 0 ? null : Array.from({ length: nv * 2 }, () => Math.floor(rnd() * nv))
                let r = weldArrays(ps, ix)
                assert.deepEqual(genFaces(r.position, r.index), genFaces(ps, ix))
                let keys = genFaces(r.position, Array.from({ length: r.position.length / 3 }, (v, i) => [i, i, i]).flat())
                assert.equal(new Set(keys).size, r.position.length / 3)
                nMerged += ix === null ? nv - r.position.length / 3 : 0 //給索引者另含未被引用之頂點, 不計
            }
            assert.ok(nMerged > 500, `亂數資料應含大量重複頂點: ${nMerged}`)
        })

        it('[載-8] 任一頂點之任一座標單獨為非有限值者, 只剔除該三角形, 其餘依原次序; 有無索引皆同', function() {
            let ps = Float32Array.from({ length: 4 * 9 }, (v, i) => i + 1) //4個三角形, 各值相異
            for (let i = 0; i < ps.length; i++) {
                for (let v of [NaN, Infinity, -Infinity]) {
                    for (let index of [null, Uint32Array.from({ length: 12 }, (v, j) => j)]) {
                        let bad = ps.slice()
                        bad[i] = v
                        let r = calcMesh(bad, index)
                        assert.equal(r.count, 1)
                        assert.deepEqual(Array.from(r.index).flatMap((k) => Array.from(r.position.slice(k * 3, k * 3 + 3))), Array.from(ps).filter((u, j) => Math.floor(j / 9) !== Math.floor(i / 9)))
                    }
                }
            }
        })

        it('[載-9] 起點不在緩衝區開頭之陣列視圖亦正確', function() {
            let all = new Float32Array([7, 7, 7, 1, 2, 3, 4, 5, 6, 1, 2, 3])
            let r = weldArrays(all.subarray(3))
            assert.deepEqual(Array.from(r.position), [1, 2, 3, 4, 5, 6])
            assert.deepEqual(Array.from(r.index), [0, 1, 0])
        })

        it('頂點數逾65535時索引為Uint32Array, 否則為Uint16Array; 空陣列回傳空結果', function() {
            for (let [n, type] of [[65535, Uint16Array], [65538, Uint32Array]]) {
                let r = weldArrays(Float32Array.from({ length: n * 3 }, (v, i) => i % 3 === 0 ? i / 3 : 0))
                assert.equal(r.position.length / 3, n)
                assert.ok(r.index instanceof type, String(n))
                assert.equal(r.index[n - 1], n - 1)
            }
            let r = weldArrays(new Float32Array(0), new Uint32Array(0))
            assert.deepEqual([r.position.length, r.index.length], [0, 0])
        })

    })

    describe('平移縮放', function() {

        let genGeometry = (ps) => {
            let geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ps), 3))
            return geometry
        }

        //sig, 頂點、範圍盒、範圍球之逐位內容
        let sig = (geometry) => {
            let { boundingBox: b, boundingSphere: s } = geometry
            return [bits(geometry.getAttribute('position').array), b.min.toArray(), b.max.toArray(), s.center.toArray(), s.radius]
        }

        it('[載-11] 結果與three之translate後scale逐位相同, 範圍盒與範圍球皆重算', function() {
            let rnd = genRnd(11)
            for (let k = 0; k < 60; k++) {
                let c = [0, 100, 250000, 2650000][k % 4]
                let size = [1, 37.7, 1234.5][k % 3]
                let ps = Array.from({ length: 300 }, () => c + (rnd() - 0.5) * size)
                let csr = { xc: c + rnd(), yc: c - rnd(), zc: c + rnd() * 3, rx: 1 / size, ry: 1 / size, rz: 1 / size }

                let want = genGeometry(ps)
                want.translate(-csr.xc, -csr.yc, -csr.zc)
                want.scale(csr.rx, csr.ry, csr.rz)
                want.computeBoundingBox()
                want.computeBoundingSphere()

                let mesh = { geometry: genGeometry(ps) }
                mesh.geometry.computeBoundingBox()
                mesh.geometry.computeBoundingSphere()
                calcTransform(csr, [mesh])
                assert.deepEqual(sig(mesh.geometry), sig(want), `第${k}組`)
                assert.equal(mesh.geometry.getAttribute('position').version, 1) //已標示須重新上傳
            }
        })

        it('[載-11] 縮放倍率為0者(模型全在一個平面上之方向)得0而非-0, 與three逐位相同', function() {
            for (let rs of [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]]) {
                let ps = [-3, -3, -3, 0, 0, 0, 2, 2, 2, 5, 5, 5]
                let want = genGeometry(ps)
                want.translate(-2, -2, -2)
                want.scale(...rs)
                want.computeBoundingBox()
                want.computeBoundingSphere()
                let mesh = { geometry: genGeometry(ps) }
                calcTransform({ xc: 2, yc: 2, zc: 2, rx: rs[0], ry: rs[1], rz: rs[2] }, [mesh])
                assert.deepEqual(sig(mesh.geometry), sig(want), rs.join())
                assert.ok(!mesh.geometry.getAttribute('position').array.some((v) => Object.is(v, -0)))
            }
        })

    })

})
