import assert from 'assert/strict'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import addStl from '../src/js/addStl.mjs'
import parseStl from '../src/js/parseStl.mjs'
import { genFaces } from './tools/cmpVtpLoad.mjs'


//STL載入: 正常檔之座標與three之STLLoader逐位相同; 不完整、不為STL、面之頂點數不符者以固定訊息失敗
//規則帳本對應: sgud/rule/rulebook.md 之 R05、R13

let msgStl = 'invalid stl: must be a complete binary or ASCII STL with triangles'
let msgFacet = 'invalid stl.facet: must have 3 vertices'

let enc = (s) => new TextEncoder().encode(s)

//genBinary, 二進位STL; tris各為9個座標值, head為標頭文字, nf為所宣告之面數, tail為檔尾附加之位元組數
let genBinary = (tris, { head = '', nf = tris.length, tail = 0 } = {}) => {
    let buf = Buffer.alloc(84 + 50 * tris.length + tail, 7) //法線、屬性與附加資料皆不為0, 誤讀時結果即不同
    buf.fill(32, 0, 80)
    buf.write(head, 0, 80, 'latin1')
    buf.writeUInt32LE(nf, 80)
    tris.forEach((vs, i) => vs.forEach((v, j) => buf.writeFloatLE(v, 84 + 50 * i + 12 + 4 * j)))
    return new Uint8Array(buf)
}

//genText, 純文字STL; tris各為頂點之文字清單
let genFacet = (vs, eol = '\n') => ['facet normal 0 0 1', 'outer loop', ...vs.map((v) => `vertex ${v}`), 'endloop', 'endfacet'].join(eol)
let genText = (tris, { name = ' a', eol = '\n' } = {}) => [`solid${name}`, ...tris.map((vs) => genFacet(vs, eol)), `endsolid${name}`, ''].join(eol)

//load, 由addStl載入, 回傳{ faces, warns }
let load = async(u8) => {
    let warns = []
    let mesh = await addStl({ emit: () => {} }, `data:model/stl;base64,${Buffer.from(u8).toString('base64')}`, { onWarn: (msg) => warns.push(msg) })
    return { faces: genFaces(mesh.geometry.attributes.position.array, mesh.geometry.getIndex().array), warns }
}

//getMsg, 載入失敗之訊息, 未失敗為null
let getMsg = async(u8) => {
    try {
        await load(u8)
    }
    catch (err) {
        return err.message
    }
    return null
}

//byThree, 以three之STLLoader讀取之座標
let byThree = (u8) => new STLLoader().parse(u8.slice().buffer).getAttribute('position').array

let A = ['0 0 0', '1 0 0', '0 1 0']
let B = ['5 0 0', '6 0 0', '5 1 0']
let FA = '0,0,0,1,0,0,0,1,0'
let FB = '5,0,0,6,0,0,5,1,0'
let toNums = (vs) => vs.join(' ').split(' ').map(Number)


describe('unit-stl-load', function() {

    describe('正常檔', function() {

        //rnd, 固定種子之亂數
        let seed = 7
        let rnd = () => {
            seed = (seed * 48271) % 2147483647
            return seed / 2147483647
        }
        let nums = Array.from({ length: 1500 }, () => Array.from({ length: 9 }, (v, j) => (rnd() - 0.5) * 10 ** (j - 3)))
        nums[3] = [0, -0, 1e-40, 3.4e38, -3.4e38, 1, 250000.123456, 0.1, 1 / 3]
        let few = nums.slice(0, 40)
        let toText = (fmt) => few.map((t) => [0, 3, 6].map((k) => t.slice(k, k + 3).map(fmt).join(' ')))
        let texts = toText(String)

        let files = {
            '二進位': genBinary(nums),
            '二進位 標頭以solid開頭': genBinary(nums, { head: 'solid exported by x' }),
            '二進位 標頭含COLOR=': genBinary(nums, { head: 'COLOR=abcd,MATERIAL=' }),
            '二進位 只有一面': genBinary(nums.slice(0, 1)),
            '純文字': enc(genText(texts)),
            '純文字 逾1000面': enc(genText(nums.map((t) => [0, 3, 6].map((k) => t.slice(k, k + 3).join(' '))))),
            '純文字 CRLF': enc(genText(texts, { eol: '\r\n' })),
            '純文字 縮排與空白行': enc(genText(texts).replaceAll('vertex ', '\t  vertex   ').replaceAll('facet normal', '\n  facet normal').replaceAll(' 0 1\n', ' 0 1  \n')),
            '純文字 科學記號': enc(genText(toText((v) => v.toExponential(9)))),
            '純文字 大寫E與正號': enc(genText(toText((v) => `${v >= 0 ? '+' : ''}${v.toExponential(5).toUpperCase()}`))),
            '純文字 沒有名稱': enc(genText(texts, { name: '' })),
            '純文字 名稱含關鍵字': enc(genText(texts, { name: ' facet vertex 1 solid' })),
            '純文字 沒有結尾換行': enc(genText(texts).trimEnd()),
            '純文字 兩個solid': enc(genText(texts.slice(0, 9)) + genText(texts.slice(9), { name: ' b' })),
            '純文字 全在一行': enc(genText(texts.slice(0, 3), { eol: ' ' })),
        }
        for (let [name, u8] of Object.entries(files)) {
            it(`[載-1] ${name}: 座標與STLLoader逐位相同`, function() {
                let r = parseStl(u8)
                let want = byThree(u8)
                assert.ok(r instanceof Float32Array)
                assert.ok(r.length > 0 && r.length % 9 === 0)
                assert.equal(r.length, want.length)
                assert.ok(Buffer.from(r.buffer, r.byteOffset, r.byteLength).equals(Buffer.from(want.buffer, want.byteOffset, want.byteLength)))
            })
        }

        it('[載-7] 檔尾附有資料之二進位檔照宣告之面數讀取', async function() {
            for (let tail of [1, 49, 50, 1000]) {
                assert.deepEqual(await load(genBinary([toNums(A), toNums(B)], { tail })), { faces: [FA, FB], warns: [] }, String(tail))
            }
            assert.deepEqual((await load(genBinary([toNums(A), toNums(B)], { nf: 1 }))).faces, [FA])
        })

        it('檔首有BOM之純文字檔照常讀取; 傳入之位元組為較大緩衝區之一段者亦同', async function() {
            assert.deepEqual((await load(new Uint8Array([239, 187, 191, ...enc(genText([A, B]))]))).faces, [FA, FB])
            for (let u8 of [genBinary([toNums(A)]), enc(genText([A]))]) {
                let big = new Uint8Array(u8.length + 20).fill(9)
                big.set(u8, 10)
                assert.deepEqual(genFaces(parseStl(big.subarray(10, 10 + u8.length))), [FA])
            }
        })

        it('[載-8] 純文字之非有限座標: 該三角形剔除並提示數量, 其餘照常', async function() {
            let warns = [{ code: 'non-finite-vertex', count: 1 }]
            for (let v of ['nan', '-nan(ind)', 'inf', '1.#QNAN', '1e39']) {
                assert.deepEqual(await load(enc(genText([A, ['0 0 0', `1 ${v} 0`, '0 1 0'], B]))), { faces: [FA, FB], warns }, v)
            }
        })

    })

    describe('不完整或不為STL之檔', function() {

        it('單行內有許多solid者, 耗時不隨個數之平方增加', function() {
            let u8 = enc(`solid a ${genFacet(A, ' ')} endsolid a `.repeat(20000))
            let t = performance.now()
            assert.equal(parseStl(u8).length, 20000 * 9)
            assert.ok(performance.now() - t < 5000) //隨平方增加者逾30秒
        })

        it('[載-7] 二進位檔截斷於任一位置皆失敗, 標頭是否以solid開頭皆同', async function() {
            for (let head of ['', 'solid x']) {
                let u8 = genBinary([toNums(A), toNums(B), toNums(A)], { head })
                assert.equal(await getMsg(u8), null)
                for (let n = 0; n < u8.length; n += 3) {
                    assert.equal(await getMsg(u8.subarray(0, n)), msgStl, `${head} ${n}`)
                }
            }
        })

        it('[載-7] 純文字檔截斷於endsolid之前皆失敗, 不顯示部分之面', async function() {
            let s = genText([A, B])
            let end = s.indexOf('endsolid') + 'endsolid'.length
            for (let n = 0; n < s.length; n++) {
                let msg = await getMsg(enc(s.slice(0, n)))
                assert.ok(n < end ? [msgStl, msgFacet].includes(msg) : msg === null, `${n}: ${msg}`)
            }
        })

        it('[載-7] 沒有面、不為STL、宣告面數多於實際者皆失敗', async function() {
            for (let [name, u8] of Object.entries({
                '空檔': new Uint8Array(0),
                '二進位0面': genBinary([]),
                '二進位0面而檔尾有資料': genBinary([], { tail: 50 }),
                '宣告多一面': genBinary([toNums(A)], { nf: 2 }),
                '宣告面數極大': genBinary([toNums(A)], { nf: 4294967295 }),
                '純文字0面': enc('solid a\nendsolid a\n'),
                'HTML頁': enc('<!DOCTYPE html><html><head><title>Not Found</title></head><body><p>The requested page was not found on this server.</p></body></html>'),
                'JSON': enc('{"state":"error"}'),
                '全為0之位元組': new Uint8Array(500),
                '沒有solid': enc(genFacet(A)),
            })) {
                assert.equal(await getMsg(u8), msgStl, name)
            }
        })

        it('[載-7] 純文字之關鍵字次序不符者失敗: 面外之vertex、未結束即另起一面或結束模型', async function() {
            let f = genFacet(A)
            let open = f.replace('\nendfacet', '')
            for (let s of [`${f}\nvertex 0 0 0`, `${open}\n${f}`, open, `${'vertex 0 0 0\n'.repeat(4)}endfacet`]) {
                assert.equal(await getMsg(enc(`solid a\n${s}\nendsolid a\n`)), msgStl, s)
            }
            for (let s of ['vertex 0 0 0', `${genText([A])}vertex 0 0 0`]) { //模型之外
                assert.equal(await getMsg(enc(s)), msgStl, s)
            }
            assert.equal(await getMsg(enc(`solid a\n${f}\nendsolid a\n`)), null)
        })

        it('[載-7] 頂點缺值者失敗, 不取次行之文字; 多於3個值者取前3個', async function() {
            for (let v of ['0 1', '0', '']) {
                assert.equal(await getMsg(enc(genText([['0 0 0', v, '0 1 0'], B]))), msgStl, `"${v}"`)
            }
            assert.deepEqual((await load(enc(genText([['0 0 0 9', '1 0 0 9', '0 1 0 9']])))).faces, [FA])
        })

        it('[載-7] 面之頂點數不為3者整檔失敗, 前後面之頂點不接成一面', async function() {
            let D = '9 9 9'
            for (let [name, tris] of Object.entries({
                '缺1點': [A, B.slice(1)],
                '多1點': [A, [...B, D]],
                '沒有頂點': [A, []],
                '相鄰兩面合計6點': [A.slice(1), [...B, D]],
                '相鄰三面合計6點': [A.slice(1), B.slice(1), [D, D]],
            })) {
                assert.equal(await getMsg(enc(genText(tris))), msgFacet, name)
            }
        })

    })

})
