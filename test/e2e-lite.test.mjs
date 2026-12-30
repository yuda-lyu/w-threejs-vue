import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import createLitePage from './tools/litePage.mjs'
import genBigModel, { formats } from './tools/bigModel.mjs'
import { sphere } from './tools/sliceCases.mjs'
import { genStlUrl } from './tools/sliceScene.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R20(重繪出口與簡化模型之界線)、R13(背景計算之失敗處置)、R21(執行緒產物)
//本檔於真瀏覽器(軟體WebGL)以真滑鼠與觸控驗移動中之簡化模型、背景載入與各頁面環境, 只作語意斷言, 不使用標準圖
//測試中介資料(建置之UMD)置於test/_tmp/e2e-lite/, 測完刪除; 模型皆即時產生


let dirTest = path.dirname(fileURLToPath(import.meta.url))
let dirCase = path.join(dirTest, '_tmp', 'e2e-lite')


//各模型: 皆逾載入改用執行緒之大小, a與b合計逾簡化之門檻, small則兩者皆不逾
let a = genBigModel(70000)
let b = genBigModel(60000, { oz: 300 })
let c = genBigModel(60000, { oz: 600 })
let ball = sphere(400, 240, 125, [500, 400, 0])
let models = {
    'a.stl': formats.stl.gen(a),
    'c.vtp': formats.zip.gen(c),
    'b.stl': formats.stl.gen(b),
    'ball.stl': Buffer.from(genStlUrl(ball).split(',')[1], 'base64'),
    'small.stl': formats.stl.gen(genBigModel(2000, { oz: 900 })),
}
let numTotal = 50000 //簡化後之三角形總數上限(規格繪-8, 設定表confLod)
let C = [320, 240] //畫面中央


describe('e2e-lite', function() {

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
        pager = await createLitePage({ dir: dirCase, models })
        if (closed) { //本鉤子逾時後after已執行
            await cleanup()
        }
    })

    afterEach(async function() {
        let c = cur
        cur = null
        if (c) {
            let rejects = await c.page.evaluate(() => window.__rejects)
            await c.close()
            assert.deepEqual(rejects, [])
            assert.deepEqual(c.errs.filter((s) => !c.isKnown(s)), [])
        }
    })

    after(async function() {
        closed = true
        await cleanup()
    })

    //open, 開啟頁面, 回傳頁面操作; num為應起之執行緒數(各模型載入與簡化各一), 等其全部結束才返回
    let open = async(names, opt = {}, optPage = {}, { num = null, isKnown = () => false } = {}) => {
        cur = { ...await pager.open(names, opt, optPage), isKnown }
        let { page } = cur
        let still = (ms = 300) => page.evaluate((ms) => window.__still(ms), ms)
        let waitWorkers = (n) => page.waitForFunction((n) => window.__workers.made >= n && window.__workers.live === 0, n, { timeout: 60000 })
        if (num !== null) {
            await waitWorkers(num)
        }
        await still()
        let fulls = (await page.evaluate(() => window.__draws[window.__draws.length - 1])).ns
        let full = fulls.reduce((s, v) => s + v, 0)

        //seqs, 執行fun期間至靜止為止之各次繪製, F為完整模型, L為簡化模型
        let seqs = async(fun, ms) => {
            let from = await page.evaluate(() => window.__draws.length)
            await fun()
            await still(ms)
            let ds = await page.evaluate((from) => window.__draws.slice(from), from)
            return ds.map(({ ns }) => ns.reduce((s, v) => s + v, 0) === full ? 'F' : 'L').join('')
        }

        //drag, 由目前位置移動dx、dy, 分n步
        let drag = async(dx, dy = 0, n = 8) => {
            for (let i = 1; i <= n; i++) {
                await page.mouse.move(C[0] + dx * i / n, C[1] + dy * i / n)
                await page.waitForTimeout(20)
            }
        }
        let press = async(button = 'left') => {
            await page.mouse.move(...C)
            await page.mouse.down({ button })
        }
        return {
            ...cur,
            fulls,
            still,
            waitWorkers,
            seqs,
            drag,
            press,
            up: (button = 'left') => page.mouse.up({ button }),
            call: (name, ...args) => page.evaluate(async([name, args]) => {
                await window.__inst()[name](...args)
            }, [name, args]),
            stats: () => page.evaluate(() => window.__inst().getRenderStats()),
            last: () => page.evaluate(() => window.__draws[window.__draws.length - 1]),
            labels: () => page.evaluate(() => window.__labels()),
            shot: async() => {
                await page.mouse.move(670, 510) //離開元件, 避免停留效果入鏡
                await still()
                return page.screenshot()
            },
            warns: () => page.evaluate(() => window.__evs.filter((e) => e[0] !== 'init')),
            workers: () => page.evaluate(() => window.__workers),
        }
    }

    it('[繪-6] 軟體繪圖自動精簡而關閉邊緣平滑並啟用簡化模型; useLiteRender為false者皆不啟用; useMoveLod可單獨開關', async function() {
        let rs = {}
        for (let [name, opt, num] of [
            ['auto', {}, 2],
            ['off', { useLiteRender: false }, 1],
            ['offLod', { useLiteRender: false, useMoveLod: true }, 2],
            ['liteNoLod', { useLiteRender: true, useMoveLod: false }, 1],
        ]) {
            let p = await open(['a.stl'], opt, {}, { num })
            let { lite, isSoftware, device } = await p.stats()
            assert.ok(isSoftware && /swiftshader/i.test(device), device)
            rs[name] = {
                lite,
                antialias: await p.page.evaluate(() => window.__renderer.getContext().getContextAttributes().antialias),
                seq: /L/.test(await p.seqs(async() => {
                    await p.press()
                    await p.drag(80)
                    await p.up()
                })),
                made: (await p.workers()).made,
            }
            await p.close()
            cur = null
        }
        assert.deepEqual(rs, {
            auto: { lite: true, antialias: false, seq: true, made: 2 },
            off: { lite: false, antialias: true, seq: false, made: 1 },
            offLod: { lite: false, antialias: true, seq: true, made: 2 },
            liteNoLod: { lite: true, antialias: false, seq: false, made: 1 },
        })
    })

    it('[繪-7][繪-8] 移動中各模型皆在而總數不逾門檻, 實際送繪之三角形隨之減少; 小模型不簡化', async function() {
        let p = await open(['a.stl', 'b.stl', 'small.stl'], { useAxis: false, useHelperAxes: false, useHelperGrid: false }, {}, { num: 4 })
        let before = await p.stats()
        assert.deepEqual([before.lod, before.triangles], [false, p.fulls.reduce((s, v) => s + v, 0)])
        await p.press()
        await p.drag(80)
        await p.still()
        let { ns } = await p.last()
        let during = await p.stats()
        await p.up()
        assert.equal(ns[2], p.fulls[2])
        assert.ok(ns[0] > 10000 && ns[1] > 10000, `${ns}`)
        assert.ok(ns.reduce((s, v) => s + v, 0) <= numTotal, `${ns}`)
        assert.deepEqual([during.lod, during.triangles], [true, ns.reduce((s, v) => s + v, 0)])
        await p.still()
        assert.deepEqual((await p.last()).ns, p.fulls)
    })

    it('[繪-9] 拖曳、滾輪、右鍵平移: 移動中皆為簡化模型, 停止後恰以完整模型畫一次', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        let run = {
            drag: async() => {
                await p.press()
                await p.drag(120, 30)
                await p.up()
            },
            wheel: async() => {
                await p.page.mouse.move(...C)
                await p.page.mouse.wheel(0, 300)
            },
            pan: async() => {
                await p.press('right')
                await p.drag(60, 40)
                await p.up('right')
            },
        }
        for (let [name, fun] of Object.entries(run)) {
            assert.match(await p.seqs(fun), /^L+F$/, name)
        }
        assert.equal(await p.seqs(async() => {
            await p.press()
            await p.up()
        }), '', '單純點擊')
    })

    it('[繪-9] 按住不動仍為移動中: 期間改變顏色與剖面者畫簡化模型, 放開後畫完整模型一次; render()一律為完整模型', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        await p.press()
        assert.match(await p.seqs(() => p.drag(80)), /^L+$/)
        assert.match(await p.seqs(() => p.call('setMeshColor', 0, '#00ff00')), /^L+$/)
        assert.match(await p.seqs(() => p.call('setSlices', [{ type: 'x', clip: 'positive' }])), /^L+$/)
        assert.equal(await p.seqs(() => p.call('render')), 'F')
        assert.match(await p.seqs(() => p.call('setMeshColor', 0, '#0000ff')), /^L+$/)
        assert.match(await p.seqs(() => p.up()), /^F$/)
    })

    it('[繪-9] 起始、程式設定視角、resetView、更改尺寸皆為完整模型', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        assert.deepEqual(await p.page.evaluate(() => window.__draws.map(({ ns }) => ns[0]).filter((n, i, ns) => n !== ns[0])), [])
        assert.match(await p.seqs(() => p.call('setCameraViewAngle', 120, 50)), /^F+$/)
        assert.match(await p.seqs(() => p.call('resetView')), /^F+$/)
        assert.match(await p.seqs(() => p.call('resize')), /^F+$/)
    })

    it('[繪-9] 拖曳中重建控制器: 立即以完整模型呈現, 殘留之按住不再視為移動, 其後之拖曳照常', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        for (let [name, v] of [['setCameraType', 'orthographic'], ['setCameraOrthographicRatio', 1.4]]) {
            await p.press()
            assert.match(await p.seqs(() => p.drag(80)), /^L+$/, name)
            assert.match(await p.seqs(() => p.call(name, v)), /^F+$/, name)
            assert.match(await p.seqs(() => p.drag(-80)), /^F*$/, name)
            assert.match(await p.seqs(() => p.up()), /^F*$/, name)
            assert.match(await p.seqs(async() => {
                await p.press()
                await p.drag(80)
                await p.up()
            }), /^L+F$/, name)
        }
    })

    it('[繪-9] 自動旋轉期間為簡化模型, 關閉後畫完整模型一次即停', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        let seq = await p.seqs(async() => {
            await p.call('setUseAutoRotate', true)
            await p.page.waitForFunction((n) => window.__draws.length >= n, (await p.page.evaluate(() => window.__draws.length)) + 10)
            await p.call('setUseAutoRotate', false)
        })
        assert.match(seq, /^L{8,}F$/)
    })

    it('[繪-9] 觸控取消與視窗失去焦點皆視為放開', async function() {
        let p = await open(['a.stl'], {}, { hasTouch: true }, { num: 2 })
        let cdp = await p.page.context().newCDPSession(p.page)
        let touch = (type, ...ps) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([x, y], id) => ({ x, y, id })) })
        let move = async() => {
            await touch('touchStart', C)
            for (let i = 1; i <= 8; i++) {
                await touch('touchMove', [C[0] + i * 10, C[1]])
                await p.page.waitForTimeout(20)
            }
        }
        assert.match(await p.seqs(move), /^L+$/)
        assert.equal(await p.seqs(() => touch('touchCancel')), 'F')
        await p.press()
        assert.match(await p.seqs(() => p.drag(80)), /^L+$/)
        assert.equal(await p.seqs(() => p.page.evaluate(() => { //無頭瀏覽器之視窗恆有焦點, 以事件代替切換視窗
            window.dispatchEvent(new Event('blur'))
        })), 'F')
        await p.up()
    })

    it('[繪-9] 批次更新中不畫, 結束時依當時是否移動中', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        await p.press()
        assert.match(await p.seqs(() => p.drag(80)), /^L+$/)
        await p.call('beginBatchUpdate')
        assert.equal(await p.seqs(() => p.drag(-80)), '')
        assert.match(await p.seqs(() => p.call('endBatchUpdate')), /^L+$/)
        await p.call('beginBatchUpdate')
        assert.equal(await p.seqs(() => p.up()), '')
        assert.equal(await p.seqs(() => p.call('endBatchUpdate')), 'F')
    })

    it('[繪-10] 停止後之畫面(含標註之前後次序)與停用簡化模型者、及從未啟用者逐像素相同; 移動中不重排標註', async function() {
        let opt = { useLiteRender: true, cameraType: 'orthographic', useAxis: true }
        let p = await open(['a.stl', 'b.stl'], opt, {}, { num: 4 })
        let before = await p.labels()
        assert.ok(before.length > 10)
        await p.press()
        await p.drag(300, 40)
        await p.still()
        assert.deepEqual(await p.labels(), before)
        await p.up()
        let stop = await p.shot()
        let after = await p.labels()
        assert.notDeepEqual(after, before, '對照: 視角改變後次序應不同')
        await p.call('render')
        assert.deepEqual(await p.labels(), after)
        await p.call('setUseMoveLod', false)
        assert.ok(stop.equals(await p.shot()), '停用後應逐像素相同')

        let view = await p.page.evaluate(() => {
            let v = window.__inst().getCameraViewAngle()
            return Object.values(v).map((r) => Math.round(r))
        })
        await p.call('setUseMoveLod', true)
        await p.waitWorkers(6)
        assert.match(await p.seqs(async() => {
            await p.press()
            await p.drag(-120)
            await p.up()
        }), /^L+F$/)
        await p.call('resetView')
        await p.call('setCameraViewAngle', ...view)
        let one = await p.shot()
        await p.close()
        cur = null

        let q = await open(['a.stl', 'b.stl'], { ...opt, useMoveLod: false }, {}, { num: 2 })
        await q.call('resetView')
        await q.call('setCameraViewAngle', ...view)
        assert.ok(one.equals(await q.shot()), '與從未啟用者應逐像素相同')
    })

    it('[繪-12] 切面於移動中仍為完整切面', async function() {
        let p = await open(['ball.stl'], { slices: [{ type: 'x', clip: 'positive' }] }, {}, { num: 2 })
        let { caps } = await p.last()
        assert.ok(caps.length > 0 && caps.every((n) => n > 0), `${caps}`)
        await p.press()
        assert.match(await p.seqs(() => p.drag(100)), /^L+$/)
        assert.deepEqual((await p.last()).caps, caps)
        await p.up()
    })

    it('[繪-13] 平移於放開後畫面不再移動, 旋轉於放開後照常緩和; 透視與正交皆同', async function() {
        for (let cameraType of ['perspective', 'orthographic']) {
            let p = await open(['a.stl'], { cameraType }, {}, { num: 2 })
            await p.page.evaluate(() => window.addEventListener('pointerup', () => {
                window.__upAt = window.__draws.length
            }, true))

            //flick, 快速拖曳並於移動途中放開, 回傳放開後各次繪製相對放開前最末次、與相對放開後第一次之最大位移px
            let flick = async(button) => {
                await p.press(button)
                for (let i = 1; i <= 12; i++) {
                    await p.page.mouse.move(C[0] + i * 15, C[1] + i * 5)
                }
                await p.up(button)
                await p.still(500)
                return p.page.evaluate(() => {
                    let ps = window.__draws.slice(window.__upAt - 1).map(({ at }) => at)
                    let far = (from) => Math.max(...from.map((q) => Math.hypot(q[0] - from[0][0], q[1] - from[0][1])))
                    return { num: ps.length, all: far(ps), after: far(ps.slice(1)) }
                })
            }
            for (let i = 0; i < 3; i++) {
                let pan = await flick('right')
                assert.ok(pan.num > 1 && pan.after < 1e-6, `${cameraType} ${JSON.stringify(pan)}`)
            }
            let rotate = await flick('left')
            assert.ok(rotate.num > 5 && rotate.after > 1, `${cameraType} ${JSON.stringify(rotate)}`)
            await p.close()
            cur = null
        }
    })

    it('[R10] 起始視角: 只給cameraPos者相機位於該處而看向原點; 另給方位角或極角者該軸以角度為準; 三者皆未給者為方位角130度、極角50度', async function() {
        let q = Math.sqrt(3)
        let [az, po] = [130, 50].map((v) => v * Math.PI / 180)
        let rows = [
            [{ cameraPos: [0, 0, 5] }, [0, 0, 5]],
            [{ cameraPos: [0, 0, -5] }, [0, 0, -5]],
            [{ cameraPos: [-2, 1, -1] }, [-2, 1, -1]],
            [{ cameraPos: [3, 0, 0], cameraType: 'orthographic' }, [3, 0, 0]],
            [{ cameraPos: [3, 0, 0], cameraAzimuthAngle: 0 }, [0, -3, 0]],
            [{ cameraPos: [0, -3, 4], cameraPolarAngle: 90 }, [0, -5, 0]],
            [{}, [q * Math.sin(po) * Math.sin(az), -q * Math.sin(po) * Math.cos(az), q * Math.cos(po)]],
        ]
        for (let [opt, want] of rows) {
            let p = await open(['small.stl'], opt)
            let { pos, look, right } = await p.page.evaluate(() => {
                let e = window.__camera.matrixWorld.elements
                return { pos: window.__camera.position.toArray(), look: [-e[8], -e[9], -e[10]], right: [e[0], e[1], e[2]] }
            })
            let msg = `${JSON.stringify(opt)} ${pos} ${look} ${right}`
            let r = Math.hypot(...want)
            assert.ok(pos.every((v, i) => Math.abs(v - want[i]) < 1e-4), msg)
            assert.ok(look.every((v, i) => Math.abs(v + want[i] / r) < 1e-4), msg)
            if (want[0] === 0 && want[1] === 0) { //正上與正下: 畫面右側為+x
                assert.ok(Math.abs(right[0] - 1) < 1e-4, msg)
            }
            await p.close()
            cur = null
        }
    })

    it('[繪-13] 平移按住期間畫面緊跟指標, 旋轉照常緩和', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        await p.page.evaluate(() => window.addEventListener('pointermove', () => {
            window.__moveAt = performance.now()
        }, true))
        //rest, 按住而停止移動指標後, 畫面仍在變動之時間
        let rest = async(button) => {
            await p.press(button)
            await p.seqs(() => p.drag(80), 400)
            let ms = await p.page.evaluate(() => window.__draws[window.__draws.length - 1].t - window.__moveAt)
            await p.up(button)
            await p.still(400)
            return ms
        }
        let rotate = await rest('left')
        let pan = await rest('right')
        let again = await rest('left')
        assert.ok(pan < rotate / 2 && pan < again / 2, `${[rotate, pan, again].map(Math.round)}`)
    })

    it('[繪-8] 重複換模型20次: 幾何、緩衝與執行緒皆不增加', async function() {
        this.timeout(300000)
        let p = await open(['a.stl', 'b.stl'], {}, {}, { num: 4 })
        await p.call('setUseAutoRotate', true)
        let run = (names) => p.page.evaluate(async(items) => {
            await window.__inst().setMeshs(items)
            let from = window.__draws.length
            let full = window.__draws[from - 1].ns
            await new Promise((resolve) => { //等各模型皆以簡化模型畫過, 其緩衝才已上傳
                let check = () => {
                    let { ns } = window.__draws[window.__draws.length - 1]
                    let isAll = window.__draws.length > from && ns.length === items.length && ns.every((n) => n < 40000)
                    if (isAll && window.__workers.live === 0) {
                        resolve()
                        return
                    }
                    setTimeout(check, 20)
                }
                check()
            })
            let { geometries, textures } = window.__renderer.info.memory
            return { geometries, textures, buffers: window.__buffers, live: window.__workers.live, num: full.length }
        }, pager.toItems(names))
        let rs = []
        for (let i = 0; i < 20; i++) {
            rs.push(await run(i % 2 === 0 ? ['a.stl', 'b.stl'] : ['b.stl', 'a.stl']))
        }
        assert.ok(rs[0].geometries >= 4 && rs[0].buffers > 8, JSON.stringify(rs[0]))
        rs.forEach((r, i) => assert.deepEqual(r, rs[0], `第${i + 1}次`))

        await p.call('setUseAutoRotate', false)
        await p.still()
        await p.call('setUseMoveLod', false)
        await p.still()
        let geometries = await p.page.evaluate(() => window.__renderer.info.memory.geometries)
        assert.equal(geometries, rs[0].geometries - 2, '停用者釋放簡化模型')
    })

    it('[敗-4] 移動中WebGL內容遺失而復原: 以完整模型重畫, 其後之移動照常使用簡化模型', async function() {
        let p = await open(['a.stl'], {}, {}, { num: 2 })
        let before = await p.shot()
        assert.equal(await p.seqs(async() => {
            await p.page.evaluate(() => {
                window.__lose = window.__renderer.getContext().getExtension('WEBGL_lose_context')
                window.__lose.loseContext()
            })
            await p.page.waitForFunction(() => window.__evs.some((e) => e[0] === 'warn' && e[1].code === 'context-lost'))
            await p.page.evaluate(() => window.__lose.restoreContext())
            await p.page.waitForFunction(() => !window.__renderer.getContext().isContextLost())
        }), 'F')
        assert.ok(before.equals(await p.shot()))
        assert.match(await p.seqs(async() => {
            await p.press()
            await p.drag(80)
            await p.up()
        }), /^L+F$/)
    })

    it('[載-13] 以執行緒載入與於主執行緒載入之頂點、索引及畫面皆相同, 各檔只下載一次', async function() {
        let names = ['a.stl', 'c.vtp', 'b.stl', 'small.stl']
        let opt = { useMoveLod: false }
        let rs = []
        for (let hasWorker of [true, false]) {
            let p = await open(names, opt, { hasWorker }, { num: hasWorker ? 3 : 0 })
            rs.push({
                sha: await p.page.evaluate(() => window.__sha()),
                shot: await p.shot(),
                warns: await p.warns(),
                made: (await p.workers()).made,
                count: names.map((name) => p.count(name)),
            })
            await p.close()
            cur = null
        }
        assert.equal(rs[0].sha.length, 4)
        assert.deepEqual(rs[0].sha, rs[1].sha)
        assert.ok(rs[0].shot.equals(rs[1].shot))
        assert.deepEqual(rs.map((r) => r.warns), [[], [['warn', { code: 'worker-fallback' }]]])
        assert.deepEqual(rs.map((r) => r.made), [3, 0])
        assert.deepEqual(rs.map((r) => r.count), [[1, 1, 1, 1], [1, 1, 1, 1]])
    })

    //各頁面環境: 內容安全性原則、是否發worker-fallback、移動中有無簡化模型
    let known = (s) => /Content Security Policy|TrustedScriptURL/.test(s) //瀏覽器自行印出之違規訊息
    let envs = [
        ['script-src \'self\'', true, false],
        ['script-src \'self\'; worker-src blob:', false, false],
        ['script-src \'self\' \'wasm-unsafe-eval\'; worker-src blob:', false, true],
        ['require-trusted-types-for \'script\'', true, false],
    ]
    envs.forEach(([csp, isFallback, isLod]) => {
        it(`[敗-1][敗-3] ${csp}: 模型照常顯示, ${isFallback ? '發一次' : '不發'}worker-fallback, 移動中${isLod ? '有' : '無'}簡化模型`, async function() {
            let p = await open(['a.stl', 'b.stl'], {}, { csp }, { num: isFallback ? null : 4, isKnown: known })
            assert.deepEqual(p.fulls, [a.conn.length / 3, b.conn.length / 3])
            assert.deepEqual(await p.warns(), isFallback ? [['warn', { code: 'worker-fallback' }]] : [])
            assert.deepEqual(['a.stl', 'b.stl'].map((name) => p.count(name)), [1, 1])
            assert.match(await p.seqs(async() => {
                await p.press()
                await p.drag(80)
                await p.up()
            }), isLod ? /^L+F$/ : /^F+$/)
        })
    })

})
