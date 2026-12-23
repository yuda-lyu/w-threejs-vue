import assert from 'assert'
import vm from 'vm'
import addStl from '../src/js/addStl.mjs'
import addVtp from '../src/js/addVtp.mjs'
import { parseVtpArrayBuffer } from '../src/js/vtkPolyDataToBufferGeometry.mjs'
import { genMesh, variants } from './tools/vtpGen.mjs'


//網格輸入: opacity之範圍、他頁框之ArrayBuffer
//規則帳本對應: sgud/rule/rulebook.md 之 R05、R06

if (typeof globalThis.ProgressEvent === 'undefined') {
    //three之FileLoader回報進度時使用瀏覽器全域ProgressEvent, Node無此全域
    globalThis.ProgressEvent = class ProgressEvent extends Event {
        constructor(type, init = {}) {
            super(type)
            this.lengthComputable = init.lengthComputable || false
            this.loaded = init.loaded || 0
            this.total = init.total || 0
        }
    }
}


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
    }

    it('parseVtpArrayBuffer: 他realm(頁框)之ArrayBuffer可解析, 結果同本realm之TypedArray', function() {
        let ab = vm.runInNewContext(`new ArrayBuffer(${vtpBytes.length})`)
        assert.ok(!(ab instanceof ArrayBuffer)) //確為他realm
        new Uint8Array(ab).set(vtpBytes)
        let n = parseVtpArrayBuffer(new Uint8Array(vtpBytes)).getPoints().getNumberOfPoints()
        assert.ok(n > 0)
        assert.strictEqual(parseVtpArrayBuffer(ab).getPoints().getNumberOfPoints(), n)
    })

    it('parseVtpArrayBuffer: 非ArrayBuffer亦非TypedArray者拋固定訊息', function() {
        for (let v of ['abc', 5, {}, null, undefined, [1, 2]]) {
            assert.throws(() => parseVtpArrayBuffer(v), /invalid vtp data, need ArrayBuffer or TypedArray/, String(v))
        }
    })

})
