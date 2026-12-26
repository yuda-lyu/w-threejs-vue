import assert from 'assert'
import vm from 'vm'
import addStl from '../src/js/addStl.mjs'
import addVtp from '../src/js/addVtp.mjs'
import loadVtpAsGeometry from '../src/js/loadVtpAsGeometry.mjs'
import { genMesh, variants } from './tools/vtpGen.mjs'
import { genFaces } from './tools/cmpVtpLoad.mjs'


//網格輸入: opacity之範圍、STL之法線與損毀內容、他頁框之ArrayBuffer
//規則帳本對應: sgud/rule/rulebook.md 之 R05、R06、R13


let ev = { emit: () => {} }
let urlStl = `data:model/stl;base64,${Buffer.from('solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n').toString('base64')}`
let vtpBytes = variants.ascii(genMesh({ seg: 6, rings: 4, r: 1 }))
let urlVtp = `data:application/xml;base64,${vtpBytes.toString('base64')}`


describe('網格輸入', function() {

    //[輸入, 預期opacity]
    let cases = [
        [undefined, 1], [null, 1], [NaN, 1], [Infinity, 1], [-Infinity, 1], [-0.1, 1], [1.1, 1], [-1, 1],
        ['0x1', 1], ['', 1], ['Infinity', 1], [true, 1], [{}, 1], [[0.5], 1],
        [0, 0], [0.5, 0.5], [1, 1], ['0.25', 0.25], [' 0.75 ', 0.75],
    ]

    for (let [name, fn, url] of [['addStl', addStl, urlStl], ['addVtp', addVtp, urlVtp]]) {
        it(`${name}: opacity為0~1之數(數字字串照收), 無效取1, transparent隨之`, async function() {
            for (let [v, want] of cases) {
                let mesh = await fn(ev, url, { color: '#fff', opacity: v })
                assert.strictEqual(mesh.material.opacity, want, `opacity(${String(v)})`)
                assert.strictEqual(mesh.material.transparent, want < 1, `transparent(${String(v)})`)
            }
        })

        it(`[載-12] ${name}: 下載進度以ev之prog事件送出, signal中止時以其reason拋出`, async function() {
            let evs = []
            await fn({ emit: (key, msg) => evs.push([key, msg]) }, url, {})
            assert.ok(evs.length > 0)
            assert.ok(evs.every(([key, msg]) => key === 'prog' && msg.url === url))
            assert.strictEqual(evs.at(-1)[1].loaded, Buffer.from(url.split(',')[1], 'base64').length)
            let ac = new AbortController()
            let reason = new Error('stop')
            ac.abort(reason)
            await assert.rejects(fn(ev, url, { signal: ac.signal }), (err) => err === reason)
        })

        it(`[載-10] ${name}: 以面法線上色, geometry不帶normal`, async function() {
            let mesh = await fn(ev, url, { color: '#fff' })
            assert.strictEqual(mesh.material.flatShading, true)
            assert.deepStrictEqual(Object.keys(mesh.geometry.attributes), ['position'])
            assert.ok(mesh.geometry.getIndex().count > 0)
        })
    }

    //genStl, 二進位STL; tris各為[法線, 頂點a, 頂點b, 頂點c]
    let genStl = (tris) => {
        let buf = Buffer.alloc(84 + 50 * tris.length)
        buf.writeUInt32LE(tris.length, 80)
        tris.forEach((tri, i) => {
            tri.flat().forEach((v, j) => buf.writeFloatLE(v, 84 + 50 * i + 4 * j))
        })
        return `data:model/stl;base64,${buf.toString('base64')}`
    }

    it('[載-10] addStl: 檔內法線為0、反向、正確三者所得之頂點、索引、材質皆相同', async function() {
        let sig = async(sign) => {
            let n = [0, 0, sign]
            let mesh = await addStl(ev, genStl([[n, [0, 0, 0], [2, 0, 0], [2, 3, 0]], [n, [0, 0, 0], [2, 3, 0], [0, 3, 0]]]), { color: '#fff' })
            let { position, normal } = mesh.geometry.attributes
            return [Array.from(position.array), Array.from(mesh.geometry.getIndex().array), normal, mesh.material.flatShading, mesh.material.vertexColors]
        }
        let want = [[0, 0, 0, 2, 0, 0, 2, 3, 0, 0, 3, 0], [0, 1, 2, 0, 2, 3], undefined, true, false]
        for (let sign of [1, 0, -1]) {
            assert.deepStrictEqual(await sig(sign), want, String(sign))
        }
    })

    it('[載-8] addStl: 含非有限座標之三角形剔除並回報數量, 其餘照常', async function() {
        let n = [0, 0, 1]
        let warns = []
        let mesh = await addStl(ev, genStl([
            [n, [0, 0, 0], [1, 0, 0], [0, 1, 0]],
            [n, [NaN, 0, 0], [1, 0, 0], [0, 1, 0]],
            [n, [5, 0, 0], [6, 0, 0], [5, 1, 0]],
            [n, [0, 0, 0], [1, 0, 0], [0, Infinity, 0]],
        ]), { onWarn: (msg) => warns.push(msg) })
        assert.deepStrictEqual(genFaces(mesh.geometry.attributes.position.array, mesh.geometry.getIndex().array), ['0,0,0,1,0,0,0,1,0', '5,0,0,6,0,0,5,1,0'])
        assert.deepStrictEqual(mesh.geometry.boundingBox.max.toArray(), [6, 1, 0])
        assert.deepStrictEqual(warns, [{ code: 'non-finite-vertex', count: 2 }])
    })

    it('loadVtpAsGeometry: 他realm(頁框)之ArrayBuffer可解析, 結果同本realm者', async function() {
        let ab = vm.runInNewContext(`new ArrayBuffer(${vtpBytes.length})`)
        assert.ok(!(ab instanceof ArrayBuffer)) //確為他realm
        new Uint8Array(ab).set(vtpBytes)
        let load = async() => {
            let geometry = await loadVtpAsGeometry(urlVtp)
            return genFaces(geometry.attributes.position.array, geometry.getIndex().array)
        }
        let want = await load()
        assert.ok(want.length > 0)
        let fetchOld = globalThis.fetch
        let n = 0
        globalThis.fetch = async() => {
            n++
            return { ok: true, status: 200, headers: new Headers(), body: null, arrayBuffer: async() => ab }
        }
        try {
            assert.deepStrictEqual(await load(), want)
            assert.strictEqual(n, 1)
        }
        finally {
            globalThis.fetch = fetchOld
        }
    })

})
