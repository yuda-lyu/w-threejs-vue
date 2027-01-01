import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import createSlicePage from './tools/slicePage.mjs'
import { box, concat, sphere } from './tools/sliceCases.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R15(剖面之繪製)、R16(剖面之計算時機與釋放)
//本檔於真瀏覽器(軟體WebGL)驗剖面之像素與資源, 只作語意斷言, 不使用標準圖
//測試中介資料(建置之UMD)置於test/_tmp/e2e-slice/, 測完刪除


let dirTest = path.dirname(fileURLToPath(import.meta.url))
let dirCase = path.join(dirTest, '_tmp', 'e2e-slice')


let red = [214, 92, 92]
let blue = [40, 90, 220]
let bg = [34, 34, 34] //預設背景色#222
let css = (c, a = 1) => `rgba(${c.join(',')},${a})`


//各模型(模型座標)
let models = {
    cube: box(0, 100, 0, 100, 0, 100, 2, 2, 2),
    ball: sphere(20, 32, 16, [50, 50, 50]),
    side: box(20, 80, 60, 160, 20, 80), //與cube部分重疊
    cross: concat(box(0, 100, 0, 60, 0, 100), box(0, 100, 40, 100, 0, 100)), //同一模型內兩實體重疊於y=40～60
    pair: concat(box(0, 50, 0, 100, 0, 100), box(50, 100, 0, 100, 0, 100)), //兩實體共用x=50之面
    front: box(60, 100, 0, 100, 0, 100),
    rear: box(0, 40, 0, 100, 0, 100),
    far: box(1000, 1100, 0, 100, 0, 100),
}


//視角: 由+x看向-x時, 畫面右方為+y, 上方為+z
let view = (cameraAzimuthAngle, cameraPolarAngle = 90) => ({ cameraType: 'orthographic', cameraAzimuthAngle, cameraPolarAngle })
let fromX = view(90)


//各色之差皆在1以內(色彩空間換算之捨入)
let isColor = (got, want) => got.every((v, k) => Math.abs(v - want[k]) <= 1)
let isColors = (got, want, msg = '') => {
    assert.equal(got.length, want.length)
    got.forEach((c, i) => assert.ok(isColor(c, want[i]), `${msg}[${i}] got ${c} want ${want[i]}`))
}


describe('e2e-slice', function() {

    this.timeout(180000)

    let pager = null
    let cur = null
    let closed = false

    let cleanup = async() => {
        let p = pager
        pager = null
        if (p) {
            await p.close()
        }
        fs.rmSync(dirCase, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.join(dirTest, '_tmp')) //空才刪
        }
        catch (err) {}
    }

    before(async function() {
        pager = await createSlicePage({ dir: dirCase, models })
        if (closed) { //本鉤子逾時後after已執行
            await cleanup()
        }
    })

    afterEach(async function() {
        let c = cur
        cur = null
        if (c) {
            await c.close()
            assert.deepEqual(c.errs, [])
        }
    })

    after(async function() {
        closed = true
        await cleanup()
    })

    //open, 回傳頁面操作: call呼叫getInst()之方法, read讀取各點(模型座標)之顏色
    let open = async(items, opt) => {
        cur = await pager.open(items, opt)
        let { page } = cur
        return {
            page,
            call: (name, ...args) => page.evaluate(([name, args]) => window.__inst()[name](...args), [name, args]),
            read: (ps) => page.evaluate((ps) => window.__read(ps), ps),
        }
    }

    it('[算-13][算-20] 切除: 被切側不畫, 切面以模型之原色呈現且不受光照; 切面被其他剖面切除, 不被自己切除', async function() {
        let p = await open([['cube', css(red)]], fromX)
        let ps = [[50, 25, 50], [50, 75, 50]]

        let lit = await p.read(ps)
        assert.ok(lit.every((c) => !isColor(c, red) && !isColor(c, bg)), `未切除時應為受光照之表面: ${JSON.stringify(lit)}`)

        await p.call('setSlices', [{ type: 'x', clip: 'positive' }])
        isColors(await p.read(ps), [red, red], 'x')
        await p.call('setSlices', [{ type: 'x', clip: 'positive' }, { type: 'y', clip: 'positive' }])
        isColors(await p.read(ps), [red, bg], 'x與y')
        await p.call('setSlices', [{ type: 'x', clip: 'positive' }, { type: 'y', clip: 'negative' }])
        isColors(await p.read(ps), [bg, red], 'x與y之另一側')
        await p.call('setSlices', [{ type: 'x', clip: 'positive' }, { type: 'y', clip: 'positive', visible: false }])
        isColors(await p.read(ps), [red, red], '不顯示者不切除')
        await p.call('setSlices', [])
        assert.deepEqual(await p.read(ps), lit)
    })

    it('[算-2][算-13] 斜剖面之positive切除由a看向b時之右側', async function() {
        let p = await open([['cube', css(red)]], view(0, 0))
        let ps = [[80, 20, 100], [20, 80, 100]]
        await p.call('setSlices', [{ type: 'line', a: [0, 0], b: [100, 100], clip: 'positive' }])
        let [right, left] = await p.read(ps)
        assert.ok(isColor(right, bg), `${right}`)
        assert.ok(!isColor(left, bg), `${left}`)
        await p.call('setSlices', [{ type: 'line', a: [0, 0], b: [100, 100], clip: 'negative' }]);
        [right, left] = await p.read(ps)
        assert.ok(!isColor(right, bg), `${right}`)
        assert.ok(isColor(left, bg), `${left}`)
    })

    it('[算-14] 兩模型重疊: 被包住者在上層, 與模型順序無關; 部分重疊者後面之模型在上', async function() {
        let opt = { ...fromX, slices: [{ type: 'x', pos: 50, clip: 'positive' }] }
        for (let names of [['cube', 'ball'], ['ball', 'cube']]) {
            let p = await open(names.map((name) => [name, css(name === 'ball' ? blue : red)]), opt)
            isColors(await p.read([[50, 50, 50], [50, 65, 50], [50, 75, 50]]), [blue, blue, red], names.join())
            await cur.close()
        }
        for (let names of [['cube', 'side'], ['side', 'cube']]) {
            let color = (name) => name === 'side' ? blue : red
            let p = await open(names.map((name) => [name, css(color(name))]), opt)
            isColors(await p.read([[50, 30, 50], [50, 80, 50], [50, 130, 50]]), [red, color(names[1]), blue], names.join())
            if (names[0] === 'cube') {
                await cur.close()
            }
        }
    })

    it('[算-20] 改模型顏色於同一次重繪換色; 不透明度只用剖面者; 隱藏模型時切面一併隱藏', async function() {
        let p = await open([['cube', css(red, 0.2)]], { ...fromX, slices: [{ type: 'x', clip: 'positive', id: 'a' }] })
        let at = [[50, 30, 30]]
        isColors(await p.read(at), [red], '模型透明度0.2、剖面不透明度1')
        let got = await p.page.evaluate((at) => {
            window.__inst().setMeshColor(0, 'rgba(40,90,220,1)')
            return window.__read(at)
        }, at)
        isColors(got, [blue])

        //不透明度0: 只見其後之模型; 不透明度0.5: 兩者各半
        await p.call('updateSlice', 'a', { opacity: 0 })
        let [behind] = await p.read(at)
        assert.ok(!isColor(behind, blue) && !isColor(behind, bg), `${behind}`)
        await p.call('updateSlice', 'a', { opacity: 0.5 })
        let [half] = await p.read(at)
        half.forEach((v, k) => assert.ok(Math.abs(v - (behind[k] + blue[k]) / 2) <= 2, `${half} ${behind}`))

        await p.call('setMeshVisible', 0, false)
        isColors(await p.read(at), [bg], '隱藏')
        await p.call('setMeshVisible', 0, true)
        isColors(await p.read(at), [half], '再顯示')
    })

    it('[算-12] 半透明: 同一模型之切面重疊處與非重疊處像素相同; 半透明交線於線段相接處不加深', async function() {
        let slice = { id: 'a', type: 'x', clip: 'positive', opacity: 0.5, frameWidth: 0, lineWidth: 0 }
        let p = await open([['cross', css(red)]], { ...fromX, slices: [slice] })
        let [a, over, b] = await p.read([[50, 20, 50], [50, 50, 50], [50, 80, 50]])
        assert.ok(!isColor(a, red) && !isColor(a, bg), `應為半透明: ${a}`)
        assert.deepEqual([over, b], [a, a])

        //交線: 切面不畫, 線寬16之線於轉角處與線段中央相同
        await p.call('setSlices', [{ ...slice, opacity: 0, lineWidth: 16, lineColor: 'rgba(0,255,0,0.5)' }])
        let [none, mid, corner] = await p.read([[50, 20, 50], [50, 25, 1.5], [50, 1.5, 1.5]])
        assert.ok(mid[1] > none[1] + 50, `應有綠色之線: ${mid} ${none}`)
        assert.deepEqual(corner, mid)
    })

    it('交線與外框之寬度以像素計, 顏色為所設者', async function() {
        let p = await open([['cube', css(red)]], { ...fromX, slices: [{ type: 'x', clip: 'positive', lineWidth: 6, lineColor: '#00ff00', frameWidth: 0 }] })

        //count, 切面中央高程之橫列上, 左半邊某顏色之像素數
        let count = (color) => p.page.evaluate((color) => {
            let { data, width } = window.__shot()
            let [xm, y] = window.__toPixel([50, 50, 50]).map(Math.floor)
            let n = 0
            for (let x = 0; x < xm; x++) {
                let i = (y * width + x) * 4
                n += color.every((v, k) => Math.abs(data[i + k] - v) <= 1) ? 1 : 0
            }
            return n
        }, color)
        let line = await count([0, 255, 0])
        assert.ok(line >= 5 && line <= 7, `交線寬6, 得${line}`)
        let id = (await p.call('getSlices'))[0].id
        await p.call('updateSlice', id, { lineWidth: 0, frameWidth: 10, frameColor: '#ffff00' })
        assert.equal(await count([0, 255, 0]), 0)
        let frame = await count([255, 255, 0])
        assert.ok(frame >= 9 && frame <= 11, `外框寬10, 得${frame}`)
    })

    it('[算-12][算-13] 切面與模型表面共面: 各視角下不閃爍(表面內部各取樣點之顏色一致)', async function() {
        let grid = Array.from({ length: 144 }, (_, i) => [4 + (i % 12) * 8.3, 4 + Math.floor(i / 12) * 8.3])
        let edges = [(v) => [v, 0.3], (v) => [v, 99.7], (v) => [0.3, v], (v) => [99.7, v]].map((f) => Array.from({ length: 40 }, (_, i) => f(4 + i * 2.3)))
        let green = [0, 255, 0]
        let angles = Array.from({ length: 12 }, (_, i) => [50 + i * 7, 60 + (i * 5) % 12 * 5])
        let p = await open([['pair', css(red)]], { cameraType: 'perspective', cameraFov: 50 }) //各視角下模型皆完整在畫布內

        //scan, 各視角下各點之顏色; 視角於下一幀才套用至相機
        let scan = async(ps, turn = 0) => {
            let r = await p.page.evaluate(async([ps, angles]) => {
                let frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
                let r = []
                for (let [az, polar] of angles) {
                    window.__inst().setCameraViewAngle(az, polar)
                    await frame()
                    await frame()
                    r.push({ colors: window.__read(ps), at: window.__toPixel(ps[0]).join() })
                }
                return r
            }, [ps, angles.map(([az, polar]) => [az + turn, polar])])
            assert.equal(new Set(r.map((v) => v.at)).size, angles.length, '各視角之畫面應互異')
            return r.map((v) => v.colors)
        }

        //兩實體之共用面在剖面上: 留下側之該表面已去除, 恆為切面
        for (let [clip, turn] of [['positive', 0], ['negative', 180]]) {
            await p.call('setSlices', [{ type: 'x', pos: 50, clip, lineWidth: 0, frameWidth: 0 }])
            let rows = await scan(grid.map(([y, z]) => [50, y, z]), turn)
            rows.forEach((row, i) => isColors(row, row.map(() => red), `${clip} 視角${i}`))

            //交線恆在切面之前: 沿四邊內側之各點恆為線之顏色
            await p.call('setSlices', [{ type: 'x', pos: 50, clip, lineWidth: 6, lineColor: '#00ff00', frameWidth: 0 }])
            rows = await scan(edges.flat().map(([y, z]) => [50, y, z]), turn)
            rows.forEach((row, i) => isColors(row, row.map(() => green), `${clip} 交線 視角${i}`))
        }

        //剖面貼在模型外表面: 恆為模型表面, 與沒有剖面時相同
        let face = grid.map(([y, z]) => [100, y, z])
        await p.call('setSlices', [])
        let base = await scan(face)
        await p.call('setSlices', [{ type: 'x', pos: 100, lineWidth: 0, frameWidth: 0 }])
        let got = await scan(face)
        got.forEach((row, i) => isColors(row, base[i], `外表面 視角${i}`))

        //同上而有交線: 線之中央(四邊上)恆為線之顏色, 不被相接之表面蓋出斑點
        await p.call('setSlices', [{ type: 'x', pos: 100, lineWidth: 6, lineColor: '#00ff00', frameWidth: 0 }])
        let rims = edges.flat().map((q) => [100, ...q.map((v) => v < 1 ? 0 : v > 99 ? 100 : v)])
        let rows = await scan(rims)
        rows.forEach((row, i) => isColors(row, row.map(() => green), `外表面之交線 視角${i}`))
    })

    it('[算-15] 真滑鼠點選: 被切除之模型不擋住其後之模型, 切面不參與點選', async function() {
        let p = await open([['rear', css(red)], ['front', css(blue)]], fromX)
        let click = async() => {
            let [x, y] = await p.page.evaluate(() => {
                window.vm.clicks.splice(0)
                let r = window.__renderer.domElement.getBoundingClientRect()
                window.__shot()
                let q = window.__toPixel([40, 50, 50])
                return [r.left + q[0], r.top + q[1]]
            })
            await p.page.mouse.click(x, y)
            return p.page.evaluate(() => [...window.vm.clicks])
        }
        assert.deepEqual(await click(), ['front'])
        await p.call('setSlices', [{ type: 'x', pos: 50, clip: 'positive' }])
        assert.deepEqual(await click(), ['rear'])
        await p.call('setSlices', [{ type: 'x', pos: 80 }])
        assert.deepEqual(await click(), ['front'])
    })

    it('[態-10] 名稱標註於外框左上角', async function() {
        let p = await open([['cube', css(red)]], { ...fromX, slices: [{ type: 'x', name: 'Section A' }] })
        let [d, n] = await p.page.evaluate(() => {
            window.__inst().render()
            let ele = [...document.querySelectorAll('div')].filter((v) => v.children.length === 0 && v.textContent === 'Section A')
            let r = ele[0].getBoundingClientRect()
            let c = window.__renderer.domElement.getBoundingClientRect()
            let q = window.__toPixel([50, 0, 100])
            return [Math.hypot((r.left + r.right) / 2 - c.left - q[0], (r.top + r.bottom) / 2 - c.top - q[1]), ele.length]
        })
        assert.equal(n, 1)
        assert.ok(d < 30, `標註中心距外框左上角${d}px`)
    })

    it('[態-10] 剖面隱藏時其標註不顯示, 再顯示時恢復; 起始即隱藏者亦不顯示', async function() {
        let p = await open([['cube', css(red)]], { ...fromX, slices: [{ id: 'a', type: 'x', name: 'Section A' }, { id: 'b', type: 'x', pos: 80, name: 'Section B', visible: false }] })
        let shows = () => p.page.evaluate(() => {
            window.__inst().render()
            return ['Section A', 'Section B'].map((text) => [...document.querySelectorAll('div')].filter((v) => v.children.length === 0 && v.textContent === text && v.getClientRects().length > 0).length)
        })
        let set = (id, visible) => p.page.evaluate(([id, visible]) => window.__inst().updateSlice(id, { visible }), [id, visible])
        assert.deepEqual(await shows(), [1, 0])
        await set('a', false)
        assert.deepEqual(await shows(), [0, 0])
        await set('b', true)
        assert.deepEqual(await shows(), [0, 1])
        await set('a', true)
        assert.deepEqual(await shows(), [1, 1])
    })

    it('[R12] 正方體之正面於畫面上寬高相等, 正交與透視皆同, 不隨圖台之寬高比例改變', async function() {
        let rs = []
        for (let cameraType of ['orthographic', 'perspective']) {
            for (let [width, height] of [[640, 480], [400, 480]]) {
                let p = await open([['cube', css(red)]], { ...fromX, cameraType, width, height })
                let r = await p.page.evaluate(() => {
                    let { data, width, height } = window.__shot()
                    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1]
                    for (let i = 0; i < width * height; i++) {
                        if (data[i * 4] - data[i * 4 + 2] > 30) { //紅色之模型
                            let [x, y] = [i % width, Math.floor(i / width)]
                            x0 = Math.min(x0, x)
                            y0 = Math.min(y0, y)
                            x1 = Math.max(x1, x)
                            y1 = Math.max(y1, y)
                        }
                    }
                    return [x1 - x0 + 1, y1 - y0 + 1]
                })
                rs.push(`${cameraType} ${width}x${height}: ${r.join('x')}`)
                assert.ok(r[0] > 100 && r[1] < height, rs.at(-1))
                assert.ok(Math.abs(r[0] - r[1]) <= 1, rs.join(', '))
                let c = cur
                cur = null
                await c.close()
                assert.deepEqual(c.errs, [])
            }
        }
    })

    it('[R12] 改變尺寸後模型於畫面上之寬高比例不變, 大小與畫面高度成正比, 正交與透視皆同; 改回原尺寸者與改變前逐像素相同', async function() {
        for (let cameraType of ['orthographic', 'perspective']) {
            let p = await open([['ball', css(red)]], { ...view(40, 60), cameraType })
            let measure = async(width, height) => {
                await p.page.evaluate(([width, height]) => {
                    window.vm.$set(window.vm.opt, 'width', width)
                    window.vm.$set(window.vm.opt, 'height', height)
                }, [width, height])
                await p.page.waitForFunction(([width, height]) => {
                    let { clientWidth, clientHeight } = window.__renderer.domElement
                    return clientWidth === width && clientHeight === height
                }, [width, height])
                return p.page.evaluate(() => {
                    let { data, width, height } = window.__shot()
                    window.__shots = [...(window.__shots || []), data]
                    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1]
                    for (let i = 0; i < width * height; i++) {
                        if (data[i * 4] - data[i * 4 + 2] > 30) { //紅色之模型
                            let [x, y] = [i % width, Math.floor(i / width)]
                            x0 = Math.min(x0, x)
                            y0 = Math.min(y0, y)
                            x1 = Math.max(x1, x)
                            y1 = Math.max(y1, y)
                        }
                    }
                    return [x1 - x0 + 1, y1 - y0 + 1]
                })
            }
            let [w0, h0] = await measure(640, 480)
            assert.ok(w0 > 150 && h0 > 150 && w0 < 640 && h0 < 480, `${w0} ${h0}`)
            for (let [width, height] of [[560, 480], [640, 240], [600, 300]]) {
                let [w, h] = await measure(width, height)
                let msg = `${cameraType} ${width}x${height}: ${w}x${h}, 原${w0}x${h0}`
                assert.ok(Math.abs(w - h * w0 / h0) <= 2, msg)
                assert.ok(Math.abs(h - h0 * height / 480) <= 2, msg)
            }
            assert.deepEqual(await measure(640, 480), [w0, h0])
            assert.ok(await p.page.evaluate(() => window.__shots.at(-1).every((v, i) => v === window.__shots[0][i])), cameraType)
            let c = cur
            cur = null
            await c.close()
            assert.deepEqual(c.errs, [])
        }
    })

    it('[態-4] opt同時更新items與slices: 載入後新模型與新剖面一併呈現', async function() {
        let p = await open([['cube', css(red)]], { ...fromX, slices: [{ type: 'x', clip: 'positive' }] })
        await p.page.evaluate(() => {
            let { vm } = window
            vm.opt = { ...vm.opt, slices: [{ type: 'y', clip: 'positive' }, { type: 'x', clip: 'positive' }], items: [{ url: '/far.stl', name: 'far', color: 'rgba(40,90,220,1)' }] }
        })
        await p.page.waitForFunction(() => window.__inst().getMeshsInfor().some((v) => v.labelText === 'far'), null, { timeout: 30000 })
        assert.deepEqual((await p.call('getSlices')).map((s) => [s.type, s.pos]), [['y', 50], ['x', 1050]])
        await p.page.evaluate(() => {
            window.__box = { min: [1000, 0, 0], max: [1100, 100, 100] }
        })
        isColors(await p.read([[1050, 25, 50], [1050, 75, 50]]), [blue, bg])
    })

    it('[態-8] 50輪增刪剖面後, 幾何、貼圖、場景物件與標註DOM之數量回到起始值, 著色程式不隨輪數增加; 換模型亦然', async function() {
        let p = await open([['cube', css(red)], ['ball', css(blue)]], {})
        let r = await p.page.evaluate(async() => {
            let inst = window.__inst()
            let programs = []
            let count = () => {
                inst.render()
                let n = 0
                window.__scene.traverse((o) => {
                    n += o.isMesh || o.isCSS2DObject ? 1 : 0
                })
                let { memory } = window.__renderer.info
                return { geometries: memory.geometries, textures: memory.textures, objects: n, doms: window.vm.$el.querySelectorAll('*').length }
            }
            let start = count()
            let most = null
            for (let i = 0; i < 50; i++) {
                let ids = [
                    inst.addSlice({ type: 'x', clip: 'positive', pos: 30 + i }),
                    inst.addSlice({ type: 'line', num: 5, dip: 60, opacity: 0.5 }),
                    inst.addSlice({ type: 'y', name: `s${i}` }),
                ]
                most = count()
                ids.forEach((id) => inst.removeSlice(id))
                count()
                programs.push(window.__renderer.info.programs.length) //模型材質保留有無裁切兩種著色程式, 故於各輪之間比較
            }
            let end = count()

            inst.setSlices([{ type: 'x' }, { type: 'y', num: 3 }])
            let before = count()
            for (let i = 0; i < 5; i++) {
                await inst.setMeshs(window.vm.opt.items)
                count()
            }
            return { start, most, end, before, after: count(), programs: [...new Set(programs)] }
        })
        assert.ok(r.most.geometries >= r.start.geometries + 14, `對照: 有剖面時應較多 ${JSON.stringify(r)}`)
        assert.ok(r.most.objects > r.start.objects && r.most.doms > r.start.doms)
        assert.deepEqual(r.end, r.start)
        assert.equal(r.programs.length, 1, `${r.programs}`)
        assert.deepEqual(r.after, r.before)
    })

    it('[敗-4] WebGL內容遺失而復原後重畫, 含切面、切除、半透明與等分, 與遺失前0像素差', async function() {
        let p = await open([['cube', css(red)], ['ball', css(blue)]], {
            slices: [{ type: 'x', clip: 'positive' }, { type: 'y', num: 3, opacity: 0.5 }, { type: 'line', dip: 60, clip: 'negative', z: 20 }],
        })
        let n = await p.page.evaluate(() => {
            window.__a = window.__shot().data
            window.__lose = window.__renderer.getContext().getExtension('WEBGL_lose_context')
            window.__lose.loseContext()
            return window.__a.filter((v, i) => i % 4 === 0 && v > 100).length
        })
        assert.ok(n > 5000, `對照: 遺失前應有模型與切面 ${n}`)
        await p.page.waitForFunction(() => window.vm.warns.some((v) => v.code === 'context-lost'), null, { timeout: 30000 })
        await p.page.evaluate(() => window.__lose.restoreContext())
        await p.page.waitForFunction(() => !window.__renderer.getContext().isContextLost(), null, { timeout: 30000 })
        let diff = await p.page.evaluate(() => {
            let b = window.__shot().data
            return window.__a.reduce((r, v, i) => r + (v !== b[i] ? 1 : 0), 0)
        })
        assert.equal(diff, 0)
    })

})
