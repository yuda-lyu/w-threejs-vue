import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { mdiBoxCutter } from '@mdi/js/mdi.js'
import createSlicePage from './tools/slicePage.mjs'
import { box } from './tools/sliceCases.mjs'


//規則帳本對應: sgud/rule/rulebook.md 之 R19(剖面面板)
//本檔於真瀏覽器驗剖面面板(畫-2～畫-27、介-10), 操作一律為真滑鼠與真鍵盤, 只作語意斷言與版面量測, 不使用標準圖
//測試中介資料(建置之UMD)置於test/_tmp/e2e-slice-panel/, 測完刪除


let dirTest = path.dirname(fileURLToPath(import.meta.url))
let dirCase = path.join(dirTest, '_tmp', 'e2e-slice-panel')


//各模型(模型座標)
let models = {
    a: box(0, 100, 0, 60, 0, 40), //步進0.1
    far: box(100, 300, 0, 60, 0, 40),
    deep: box(1000, 1200, 0, 60, 0, 40),
    open: box(0, 100, 0, 60, 0, 40).slice(9), //缺一個三角形, 不封閉
}


let near = (got, want, tol, msg = '') => assert.ok(Number.isFinite(got) && Math.abs(got - want) <= tol, `${msg} got ${got} want ${want} tol ${tol}`)
let rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
let xs = (n, v = {}) => Array.from({ length: n }, (_, i) => ({ id: `x${i + 1}`, type: 'x', pos: i + 1, ...v }))


//initPanel, 頁內之讀取函數, 並計window與document上之監聽數
let initPanel = () => {
    window.__listens = 0
    for (let target of [window, document]) {
        let { addEventListener, removeEventListener } = target
        let all = new Map()
        let toKey = (fun, opt) => `${typeof opt === 'object' && opt !== null ? !!opt.capture : !!opt}`
        target.addEventListener = function(name, fun, opt) {
            let key = `${name} ${toKey(fun, opt)}`
            let set = all.get(key) || new Set()
            if (fun && !set.has(fun)) {
                set.add(fun)
                all.set(key, set)
                window.__listens++
            }
            return addEventListener.call(target, name, fun, opt)
        }
        target.removeEventListener = function(name, fun, opt) {
            let set = all.get(`${name} ${toKey(fun, opt)}`)
            if (set && set.delete(fun)) {
                window.__listens--
            }
            return removeEventListener.call(target, name, fun, opt)
        }
    }

    //放開事件之遺失: __lose為true時, 頁面收不到下一次pointerup(同於視窗外放開); 不計入上列監聽數
    EventTarget.prototype.addEventListener.call(window, 'pointerup', (e) => {
        if (window.__lose === true) {
            window.__lose = false
            e.stopImmediatePropagation()
        }
    }, true)

    //focus, 焦點所在: 剖面之id、部分、標記之鍵、群組, 於面板外者只有tag
    window.__focus = () => {
        let e = document.activeElement
        let get = (name) => {
            let v = e.closest(`[${name}]`)
            return v ? v.getAttribute(name) : null
        }
        let key = get('data-key')
        return { id: get('data-w-threejs-slice-id'), part: key === null ? get('data-part') : null, key, group: get('data-w-threejs-slice-group'), tag: e.tagName }
    }
}


describe('e2e-slice-panel', function() {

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
        pager = await createSlicePage({ dir: dirCase, models, init: initPanel })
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

    //open, 開啟頁面; 預設面板開啟. 回傳之各函數: call呼叫getInst()之方法, slices取現有清單, setOpt改opt並等套用, 其餘見各行
    let open = async(opt = {}, { items = [['a', '#6af']], width = 720, height = 560, ready = true, isBar = false } = {}) => {
        cur = await pager.open(items, { width, height, useSlice: true, ...opt }, { width: width + 40, height: height + 40 }, { isBar })
        let { page } = cur
        let panel = page.locator('.w-threejs-slice-panel')
        let row = (id) => page.locator(`[data-w-threejs-slice-id="${id}"]`)
        let part = (id, name) => row(id).locator(`[data-part="${name}"]`).first()
        let btn = (id, name) => part(id, name).locator('button')
        let mark = (id, key) => row(id).locator(`[data-key="${key}"][role="slider"]`)
        let group = (type, name) => page.locator(`[data-w-threejs-slice-group="${type}"] [data-part="${name}"]`).first()
        let rect = (loc) => loc.evaluate((e) => {
            let { left, top, right, bottom, width, height } = e.getBoundingClientRect()
            return { left, top, right, bottom, width, height, x: (left + right) / 2, y: (top + bottom) / 2 }
        })
        let call = (name, ...args) => page.evaluate(([name, args]) => window.__inst()[name](...args), [name, args])
        let slices = () => call('getSlices')
        let get = async(id) => (await slices()).find((s) => s.id === id)
        let flush = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        let p = {
            page,
            panel,
            row,
            part,
            btn,
            mark,
            group,
            rect,
            call,
            slices,
            get,
            flush,
            ids: async() => (await slices()).map((s) => s.id),
            order: () => page.locator('[data-w-threejs-slice-id]').evaluateAll((es) => es.map((e) => e.getAttribute('data-w-threejs-slice-id'))),
            focus: () => page.evaluate(() => window.__focus()),
            css: (loc, name) => loc.evaluate((e, name) => getComputedStyle(e)[name], name),
            press: async(...keys) => {
                for (let key of keys) {
                    await page.keyboard.press(key)
                }
            },
            //takes, 取出並清空事件: changes為各次change-slices, panels為各次change-slice-panel
            takes: () => page.evaluate(() => {
                let { changes, panels } = window.vm
                let r = { changes: changes.splice(0), panels: panels.splice(0) }
                return JSON.parse(JSON.stringify(r))
            }),
            setOpt: async(patch) => {
                await page.evaluate((patch) => {
                    for (let [k, v] of Object.entries(patch)) {
                        window.vm.$set(window.vm.opt, k, v)
                    }
                }, patch)
                await page.waitForFunction(() => {
                    let c = window.vm.$refs.thr
                    return !c.syncRunning && !c.syncPending && JSON.stringify(c.optTemp) === JSON.stringify(c.optNow)
                })
                await flush()
            },
            //down, 於某元素中心(可偏移)按下主鍵
            down: async(loc, dx = 0, dy = 0) => {
                let r = await rect(loc)
                let at = [r.x + dx, r.y + dy]
                await page.mouse.move(...at)
                await page.mouse.down()
                return at
            },
        }
        if (ready && opt.useSlice !== false) {
            await panel.waitFor()
            await flush()
        }
        return p
    }

    //setFun, 將函數送入頁面為window.__fun, 供其內之監聽器呼叫; 函數不得取用外部變數
    let setFun = (p, fun) => p.page.evaluate(`window.__fun = ${fun}`)

    let menuItem = (p) => p.page.locator(`[tabindex="0"]:has(path[d="${mdiBoxCutter}"])`).last()

    describe('開關與版面', function() {

        it('[畫-2][介-10] 選單之剖面項切換面板並顯示為作用中; 關閉時不建立內容; 關閉鈕關閉後焦點回到該選單項; 各發一次change-slice-panel而不改opt', async function() {
            let p = await open({ useSlice: false, slices: xs(2) })
            assert.equal(await p.panel.count(), 0)
            assert.equal(await p.page.locator('[class*="w-threejs-slice"], [data-w-threejs-slice-id]').count(), 0)
            //waitActive, 移開滑鼠並等底色之過場結束
            let waitActive = async(isActive) => {
                await p.page.mouse.move(700, 580)
                await p.page.waitForFunction(([d, isActive]) => [...document.querySelectorAll('path')].some((e) => e.getAttribute('d') === d && (getComputedStyle(e.closest('[tabindex="0"]')).backgroundColor === 'rgb(68, 68, 68)') === isActive), [mdiBoxCutter, isActive], { timeout: 10000 })
            }

            await menuItem(p).click()
            await p.panel.waitFor()
            await waitActive(true)
            await p.page.locator('[data-part="close"] button').click()
            assert.equal(await p.panel.count(), 0)
            assert.equal(await p.page.evaluate((d) => document.activeElement.querySelector('path').getAttribute('d') === d, mdiBoxCutter), true)
            await p.press('Enter')
            await p.panel.waitFor()
            await menuItem(p).click()
            assert.equal(await p.panel.count(), 0)
            await waitActive(false)
            let { panels, changes } = await p.takes()
            assert.deepEqual(panels.map((v) => v.show), [true, false, true, false])
            assert.deepEqual(panels[0], { show: true, position: 'top-left', width: null, folds: [] })
            assert.deepEqual(changes, [])
            assert.equal(await p.page.evaluate(() => window.vm.opt.useSlice), false)
        })

        it('[畫-3][畫-5] 四個角落: 與選單、圖例、圖台邊緣相距10px, 圖例不移動且不相交; 寬度把手在朝圖台中央之一側, 可視寬4px、命中不小於10px', async function() {
            let p = await open({ slices: xs(2), useSlice: false }, { width: 1280, height: 760 })
            let legend = p.page.locator('[title="a"]').locator('xpath=ancestor::div[contains(@style,"max-width")][1]')
            let old = await p.rect(legend)
            await menuItem(p).click()
            await p.panel.waitFor()
            await p.flush()
            for (let [i, position] of ['top-left', 'top-right', 'bottom-left', 'bottom-right'].entries()) {
                if (i > 0) {
                    await p.page.getByRole('button', { name: 'Position' }).click()
                    await p.page.getByRole('menuitemradio').nth(i).click()
                    await p.page.waitForFunction(() => !document.querySelector('.WPopperFix[state="opened"]'), null, { timeout: 5000 }) //選後選單收起
                    await p.flush()
                    assert.equal((await p.takes()).panels.at(-1).position, position)
                }
                let [r, l, h] = [await p.rect(p.panel), await p.rect(legend), await p.rect(p.page.getByRole('separator'))]
                assert.deepEqual(l, old, position)
                assert.equal(r.width, 420, position)
                near(position.startsWith('top') ? r.top : 760 - r.bottom, 10, 0.01, position)
                near(position.endsWith('left') ? r.left - l.right : 1280 - r.right, 10, 0.51, position) //圖例之寬度可為小數
                assert.ok(h.width >= 10 && h.height >= r.height - 1, position)
                near(position.endsWith('left') ? h.right - r.right : h.left - r.left, 0, 0.01, position)
                assert.equal(await p.page.getByRole('separator').evaluate((e) => getComputedStyle(e, '::before').width), '4px')
                assert.equal(await p.page.getByRole('separator').evaluate((e) => getComputedStyle(e, '::before').backgroundColor), rgb('#7a7d84'))
            }
        })

        it('[畫-4] 窄圖台: 不足300者開啟期間不顯示圖例而用滿, 關閉後圖例恢復; 名稱變長使寬度不足者亦隱藏; 圖例名稱單行省略、最寬200px、title為完整名稱', async function() {
            let name = 'A very long model name that can not fit in the legend'
            //360: 開啟期間即不足而隱藏, 關閉面板後恢復; 560: 短名稱足夠, 名稱變長(圖例200)後只餘290, 不足300而隱藏; 1280: 皆足夠
            for (let [width, isLegend, isLong] of [[360, false, true], [560, true, false], [1280, true, true]]) {
                let p = await open({ slices: xs(1), labelTextFontSize: '13px' }, { width, height: 400 })
                let legend = p.page.locator('[title="a"]')
                assert.equal(await legend.isVisible(), isLegend, `${width}`)
                let r = await p.rect(p.panel)
                assert.ok(r.width >= 300 && r.right <= width - 10 + 0.01, `${width}: ${r.width}`)
                if (!isLegend) {
                    near(r.left, 50, 0.01)
                    near(r.right, width - 10, 0.01)
                    await p.page.locator('[data-part="close"] button').click()
                    assert.equal(await legend.isVisible(), true)
                    assert.equal(await p.page.evaluate(() => window.vm.$refs.thr.useLegend), true)
                    assert.equal((await p.takes()).panels.length, 1)
                }
                await p.call('setMeshLabelText', 0, name)
                let long = p.page.locator(`[title="${name}"]`)
                await long.waitFor({ state: 'attached' })
                await p.page.waitForFunction(([name, v]) => getComputedStyle(document.querySelector(`[title="${name}"]`)).visibility === v, [name, isLong ? 'visible' : 'hidden']) //版面於圖例變寬之後才重算
                await p.flush()
                assert.equal(await long.isVisible(), isLong, `${width}`)
                let box = await p.rect(long.locator('xpath=ancestor::div[contains(@style,"max-width")][1]'))
                near(box.width, 200, 0.01)
                assert.ok(box.height < 45, `單行: ${box.height}`)
                assert.ok(await long.evaluate((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis'))
                await cur.close()
                assert.deepEqual(cur.errs, [])
                cur = null
            }
        })

        it('[畫-8] 高度不足時只捲動清單而標題列不動, 面板不超出圖台; slicePanelHeightMax另限制之', async function() {
            for (let [height, opt, max] of [[400, {}, 380], [760, {}, 740], [760, { slicePanelHeightMax: 300 }, 300]]) {
                let p = await open({ slices: xs(30), ...opt }, { height })
                let r = await p.rect(p.panel)
                near(r.height, max, 0.01)
                let head = p.page.locator('.w-threejs-slice-head')
                let top = (await p.rect(p.row('x1'))).top
                let h0 = await p.rect(head)
                await p.page.mouse.move(r.x, r.bottom - 50)
                await p.page.mouse.wheel(0, 200)
                await p.page.waitForFunction((top) => document.querySelector('[data-w-threejs-slice-id="x1"]').getBoundingClientRect().top < top - 100, top)
                assert.deepEqual(await p.rect(head), h0)
                await cur.close()
                cur = null
            }
        })

        it('[畫-8] menuYShift為正、負、過大時面板皆不超出圖台上下緣: 停駐上緣者隨之移動, 停駐下緣者不受影響', async function() {
            let p = await open({ slices: xs(30) }, { height: 400 })
            let canvas = await p.rect(p.page.locator('canvas').first())
            assert.equal(canvas.height, 400)
            let tops = [[0, 10], [40, 50], [-40, 0], [2000, 324], [-2000, 0]]
            for (let slicePanelPosition of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
                for (let [menuYShift, top] of tops) {
                    await p.setOpt({ slicePanelPosition, menuYShift })
                    await p.flush()
                    let r = await p.rect(p.panel)
                    let msg = `${slicePanelPosition} ${menuYShift}`
                    near(r.top - canvas.top, slicePanelPosition.startsWith('top') ? top : 10, 0.5, msg)
                    near(r.bottom - canvas.top, 390, 0.5, msg)
                }
            }
        })

        it('[畫-8] 選單: 項目全開而圖台高度不足時不超出圖台下緣, 以捲動取得其餘項目; menuYShift為負或過大者亦在圖台之內', async function() {
            let p = await open({ slices: [] }, { height: 350 })
            let canvas = await p.rect(p.page.locator('canvas').first())
            let view = () => p.page.evaluate(() => { //由選單第一個項目往外找到捲動之外框
                let e = document.querySelector('canvas').parentElement.nextElementSibling.firstElementChild.firstElementChild
                let { top, bottom } = e.getBoundingClientRect()
                return { top, bottom }
            })
            for (let [menuYShift, top, bottom] of [[0, 10, 340], [40, 50, 340], [-40, 0, 340], [2000, 274, 340]]) {
                await p.setOpt({ menuYShift })
                await p.flush()
                let r = await view()
                near(r.top - canvas.top, top, 0.5, String(menuYShift))
                near(r.bottom - canvas.top, bottom, 0.5, String(menuYShift))
            }
        })

        it('[畫-6][畫-7] 寬度小於560者每列兩行, 560以上一行; 標記與同值之刻度對齊, 刻度落在範圍內、文字間距不小於6px、不與按鈕重疊; 按鈕大小一致', async function() {
            let list = [{ id: 'a', type: 'x', pos: 50 }, { id: 'm', type: 'x', num: 3, from: 20, to: 80 }, { id: 'b', type: 'y', pos: 20 }, { id: 'l', type: 'line' }]
            for (let width of [300, 420, 559, 560, 700]) {
                let p = await open({ slices: list, slicePanelWidth: width }, { width: 1280, height: 760 })
                let ticks = async(type) => p.page.locator(`[data-w-threejs-slice-group="${type}"] .w-threejs-slice-tick`).evaluateAll((es) => es.map((e) => {
                    let { left, right } = e.getBoundingClientRect()
                    let r = document.createRange()
                    r.selectNodeContents(e.nextElementSibling)
                    let t = r.getBoundingClientRect()
                    return { value: Number(e.getAttribute('data-value')), x: (left + right) / 2, text: e.nextElementSibling.textContent, left: t.left, right: t.right, bottom: t.bottom }
                }))
                let isWide = width >= 560
                let [name, track] = [await p.rect(p.part('a', 'name')), await p.rect(p.row('a').locator('.w-threejs-slice-track'))]
                assert.equal(Math.abs(name.y - track.y) < 4, isWide, `${width}: ${name.y} ${track.y}`)
                for (let [type, lo, hi, marks] of [['x', 0, 100, [['a', 'pos', 50], ['m', 'from', 20], ['m', 'to', 80]]], ['y', 0, 60, [['b', 'pos', 20]]], ['line', -61.7, 61.7, [['l', 'shift', 0]]]]) {
                    let ts = await ticks(type)
                    assert.ok(ts.length >= 4, `${width} ${type}: ${ts.length}`)
                    assert.ok(ts.every((t) => t.value >= lo && t.value <= hi && Number(t.text) === t.value))
                    ts.slice(1).forEach((t, i) => assert.ok(t.left - ts[i].right >= 5.5, `${width} ${type} ${t.text}: ${t.left - ts[i].right}`))
                    for (let [id, key, value] of marks) {
                        let t = ts.find((t) => t.value === value)
                        let x = (await p.rect(p.mark(id, key))).x
                        if (t) {
                            near(x, t.x, 0.6, `${width} ${id} ${key}`)
                        }
                        let axis = await p.rect(p.row(id).locator('.w-threejs-slice-axis'))
                        near((x - axis.left) / axis.width, (value - lo) / (hi - lo), 0.005, `${width} ${id} ${key}`)
                        let ruler = await p.rect(p.page.locator(`[data-w-threejs-slice-group="${type}"] .w-threejs-slice-ruler .w-threejs-slice-axis`))
                        assert.deepEqual([axis.left, axis.right].map(Math.round), [ruler.left, ruler.right].map(Math.round))
                    }
                    let add = await p.rect(p.group(type, 'add'))
                    assert.ok(ts.every((t) => t.bottom > add.bottom), '刻度文字在按鈕之下')
                }
                let sizes = await p.panel.locator('.w-threejs-slice-btn:not(.w-threejs-slice-btn-label)').evaluateAll((es) => es.map((e) => `${e.offsetWidth}x${e.offsetHeight}`))
                assert.deepEqual([...new Set(sizes)], ['28x28'])
                let over = await p.panel.evaluate((e) => {
                    let { left, right } = e.getBoundingClientRect()
                    return [...e.querySelectorAll('button, input, [role="slider"]')].filter((v) => {
                        let r = v.getBoundingClientRect()
                        return r.left < left || r.right > right
                    }).length
                })
                assert.equal(over, 0)
                await cur.close()
                cur = null
            }
        })

        it('[畫-7] 寬度由300逐步加至860: 三個群組之刻度文字實際間距皆不小於6px', async function() {
            let p = await open({ slices: [{ type: 'x' }] }, { items: [['deep', '#6af']], width: 1280 }) //刻度文字為4位數, 量寬偏小時始現重疊
            let nums = new Set()
            for (let width = 300; width <= 860; width += 14) {
                await p.setOpt({ slicePanelWidth: width })
                let gaps = await p.panel.locator('.w-threejs-slice-ruler').evaluateAll((es) => es.map((e) => {
                    let rs = [...e.querySelectorAll('.w-threejs-slice-tick')].map((v) => {
                        let r = document.createRange()
                        r.selectNodeContents(v.nextElementSibling)
                        return r.getBoundingClientRect()
                    })
                    return { n: rs.length, min: Math.min(...rs.slice(1).map((r, i) => r.left - rs[i].right)) }
                }))
                assert.equal(gaps.length, 3)
                gaps.forEach((v, i) => {
                    assert.ok(v.n >= 3 && v.min >= 5.95, `${width} ${i}: ${JSON.stringify(v)}`)
                    nums.add(v.n)
                })
            }
            assert.ok(nums.size >= 2, `${[...nums]}`) //個數隨寬度改變
        })

        it('[畫-10] 名稱過長者單行省略而title為完整名稱, 不擠壓按鈕', async function() {
            let name = 'A very long slice name which can not be shown completely at'
            let p = await open({ slices: [{ id: 'a', type: 'x', name }, { id: 'b', type: 'x' }], slicePanelWidth: 300 })
            let e = p.part('a', 'name')
            assert.equal(await e.getAttribute('title'), name)
            assert.ok(await e.evaluate((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis' && e.offsetHeight < 30))
            assert.equal((await p.rect(p.btn('a', 'remove'))).left, (await p.rect(p.btn('b', 'remove'))).left)
        })

        it('[畫-19][畫-26] 寬度把手: 拖曳即時改變, 放開發一次事件; Esc取消; 雙擊還原預設; 左右鍵每次20px; 不小於300、不超過可用寬度; 停駐右側者方向相反', async function() {
            let p = await open({ slices: xs(1) }, { width: 1000 })
            let bar = p.page.getByRole('separator')
            let width = async() => (await p.rect(p.panel)).width
            let [x, y] = await p.down(bar)
            await p.page.mouse.move(x + 60, y)
            assert.equal(await width(), 480)
            assert.deepEqual((await p.takes()).panels, [])
            await p.page.mouse.move(x + 90, y)
            await p.page.mouse.up()
            assert.equal(await width(), 510)
            assert.deepEqual((await p.takes()).panels.map((v) => v.width), [510])

            ;[x, y] = await p.down(bar)
            await p.page.mouse.move(x - 999, y)
            assert.equal(await width(), 300)
            await p.press('Escape')
            assert.equal(await width(), 510)
            await p.page.mouse.move(x + 50, y)
            assert.equal(await width(), 510)
            await p.page.mouse.up()
            assert.deepEqual((await p.takes()).panels, [])
            assert.equal(await p.panel.count(), 1)

            let r = await p.rect(bar)
            await p.page.mouse.dblclick(r.x, r.y)
            assert.equal(await width(), 420)
            assert.deepEqual((await p.takes()).panels.map((v) => v.width), [null])

            await bar.focus()
            await p.press('ArrowRight')
            assert.equal(await width(), 440)
            assert.equal(await bar.getAttribute('aria-valuenow'), '440')
            await p.press('ArrowLeft', 'ArrowLeft')
            assert.equal(await width(), 400)
            assert.deepEqual((await p.takes()).panels.map((v) => v.width), [440, 420, 400])
            await p.press(...Array(8).fill('ArrowLeft'))
            assert.equal(await width(), 300)

            await p.setOpt({ slicePanelPosition: 'top-right' })
            await bar.focus()
            await p.press('ArrowLeft')
            assert.equal(await width(), 320)
            ;[x, y] = await p.down(bar)
            await p.page.mouse.move(0, y)
            let legend = await p.rect(p.page.locator('[title="a"]').locator('xpath=ancestor::div[contains(@style,"max-width")][1]'))
            near((await p.rect(p.panel)).left, legend.right + 10, 0.51)
            await p.page.mouse.up()
        })

    })

    describe('操作(7.3)', function() {

        it('[畫-11] 新增: 加於群組末端、位置隨模型中點, 該處已有者取最大空隙之中點並固定; 焦點移至新列名稱; 收合之群組自動展開', async function() {
            let p = await open({ slices: [{ id: 'y1', type: 'y', pos: 5 }], sliceGroupsFold: ['line'] })
            for (let i = 0; i < 3; i++) {
                await p.group('x', 'add').locator('button').click()
                let ids = await p.order()
                let f = await p.focus()
                assert.deepEqual([f.id, f.part], [ids[i], 'name'])
            }
            await p.group('x', 'split').locator('button').click()
            assert.equal((await p.focus()).id, (await p.order())[3])
            let vs = (await p.slices()).filter((s) => s.type === 'x')
            assert.deepEqual(vs.map((s) => [s.name, s.pos, s.num, s.from, s.to]), [['X1', 50, undefined, undefined, undefined], ['X2', 25, undefined, undefined, undefined], ['X3', 75, undefined, undefined, undefined], ['X multi 1', undefined, 5, 0, 100]])
            let { changes } = await p.takes()
            assert.deepEqual(changes.map((c) => c.done), [true, true, true, true])

            await p.group('line', 'split').locator('button').click()
            assert.deepEqual((await p.takes()).panels.map((v) => v.folds), [[]])
            let l = (await p.slices()).at(-1)
            assert.deepEqual([l.type, l.num, l.azimuth, l.dip], ['line', 5, 45, 90])
            assert.equal((await p.focus()).id, l.id)

            //未定者隨模型改變, 固定者不變
            await p.page.evaluate(() => window.__inst().addMesh({ type: 'stl', url: '/far.stl', name: 'far', color: '#f00' }))
            assert.deepEqual((await p.slices()).filter((s) => s.type === 'x').map((s) => s.num ? [s.from, s.to] : s.pos), [150, 25, 75, [0, 300]])
        })

        it('[畫-11] 於共用刻度雙擊: X、Y於該座標新增單一剖面, 斜向以預設走向、傾角90新增於該偏移', async function() {
            let p = await open({ slices: [] })
            for (let [type, ratio, want] of [['x', 0.25, 25], ['y', 0.5, 30], ['line', 0.5, 0], ['line', 0.75, 30.8]]) {
                let r = await p.rect(p.page.locator(`[data-w-threejs-slice-group="${type}"] .w-threejs-slice-ruler .w-threejs-slice-axis`))
                await p.page.mouse.dblclick(r.left + r.width * ratio, r.y)
                let s = (await p.slices()).at(-1)
                assert.equal(s.type, type)
                let v = Number(await p.row(s.id).locator('[role="slider"]').getAttribute('aria-valuenow'))
                near(v, want, 0.31, type) //1px約為0.28
                near(v * 10, Math.round(v * 10), 1e-6) //取至步進之倍數
                if (type === 'line') {
                    assert.equal(s.dip, 90)
                    assert.equal(s.a[1], s.b[1])
                }
                assert.deepEqual([(await p.focus()).id, (await p.focus()).part], [s.id, 'name'])
            }
            assert.equal((await p.slices()).length, 4)
        })

        it('[畫-12] 拖曳位置標記: 即時移動並取至步進之倍數, 維持按下處與標記之偏移; 過程done為false, 放開送一次true; 右鍵不可拖曳; 移出視窗外仍追蹤', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'l', type: 'line', a: [10, 10], b: [40, 50] }] })
            let axis = await p.rect(p.row('a').locator('.w-threejs-slice-axis'))
            let [x, y] = await p.down(p.mark('a', 'pos'), 4)
            await p.page.mouse.move(x + 1, y)
            await p.page.mouse.move(x + axis.width * 0.2, y + 30)
            let r = await p.rect(p.mark('a', 'pos'))
            near(r.x, axis.left + axis.width * 0.7, 0.6)
            assert.equal((await p.get('a')).pos, 70)
            let { changes } = await p.takes()
            assert.ok(changes.length >= 2 && changes.every((c) => c.done === false))
            await p.page.mouse.up()
            changes = (await p.takes()).changes
            assert.deepEqual(changes.map((c) => [c.done, c.slices[0].pos]), [[true, 70]])
            let f = await p.focus()
            assert.deepEqual([f.id, f.key], ['a', 'pos'])

            //超出兩端者停於端點
            ;[x, y] = await p.down(p.mark('a', 'pos'))
            await p.page.mouse.move(-50, y)
            assert.equal((await p.get('a')).pos, 0)
            await p.page.mouse.up()
            await p.takes()

            //右鍵
            r = await p.rect(p.mark('a', 'pos'))
            await p.page.mouse.move(r.x, r.y)
            await p.page.mouse.down({ button: 'right' })
            await p.page.mouse.move(r.x + 50, r.y)
            await p.page.mouse.up({ button: 'right' })
            assert.equal((await p.get('a')).pos, 0)
            assert.deepEqual((await p.takes()).changes, [])

            //斜向: 兩點平移而走向不變
            ;[x, y] = await p.down(p.mark('l', 'shift'))
            await p.page.mouse.move(x + 40, y)
            await p.page.mouse.up()
            let l = await p.get('l')
            near(l.b[0] - l.a[0], 30, 1e-9)
            near(l.b[1] - l.a[1], 40, 1e-9)
            assert.notDeepEqual(l.a, [10, 10])
        })

        it('[畫-12][畫-27] 拖曳中按Esc還原為按下前之位置並送done為true, 其後之移動不再作用; 未定之位置恢復為未定', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            let [x, y] = await p.down(p.mark('a', 'pos'))
            await p.page.mouse.move(x + 60, y)
            assert.notEqual((await p.get('a')).pos, 50)
            assert.ok((await p.takes()).changes.every((c) => !c.done))
            await p.press('Escape')
            assert.equal((await p.get('a')).pos, 50)
            await p.page.mouse.move(x + 90, y)
            await p.page.mouse.up()
            assert.equal((await p.get('a')).pos, 50)
            assert.deepEqual((await p.takes()).changes.map((c) => [c.done, c.slices[0].pos]), [[true, 50]]) //還原後只送一次
            assert.equal(await p.panel.count(), 1)
            await p.page.evaluate(() => window.__inst().addMesh({ type: 'stl', url: '/far.stl', name: 'far', color: '#f00' }))
            assert.equal((await p.get('a')).pos, 150)
        })

        it('[畫-12] 拖曳等分之起點或終點: 只改from或to, 兩者不交錯, 最小間距為1個步進', async function() {
            let p = await open({ slices: [{ id: 'm', type: 'x', num: 3, from: 20, to: 60 }] })
            let [x, y] = await p.down(p.mark('m', 'from'))
            await p.page.mouse.move(x + 900, y)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [59.9, 60])
            ;[x, y] = await p.down(p.mark('m', 'from'), -9) //兩標記重疊時, 外側仍可拖曳起點
            await p.page.mouse.move(x - 900, y)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [0, 60])
            ;[x, y] = await p.down(p.mark('m', 'to'))
            await p.page.mouse.move(x - 900, y)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [0, 0.1])
            ;[x, y] = await p.down(p.mark('m', 'to'), 9)
            await p.page.mouse.move(x + 900, y)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [0, 100])
            assert.ok((await p.takes()).changes.every((c) => c.slices[0].num === 3))
        })

        it('[畫-13] 列與群組之顯示圖示: 列切換visible且文字變為隱藏色; 群組全部同時切換而只送一次事件', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'b', type: 'x' }, { id: 'c', type: 'y' }] })
            await p.btn('a', 'visible').click()
            assert.equal((await p.get('a')).visible, false)
            assert.equal(await p.css(p.part('a', 'name'), 'color'), rgb('#a0a2a7'))
            assert.equal(await p.css(p.part('b', 'name'), 'color'), rgb('#e8e8ea'))
            assert.equal(await p.btn('a', 'visible').getAttribute('aria-label'), 'Show')
            assert.equal((await p.takes()).changes.length, 1)
            let all = async() => (await p.slices()).map((s) => s.visible)
            let btn = p.group('x', 'visible-all').locator('button')
            for (let want of [false, true, false]) { //尚有顯示者時為全部隱藏
                assert.equal(await btn.getAttribute('aria-label'), want ? 'Show all' : 'Hide all')
                await btn.click()
                assert.deepEqual(await all(), [want, want, true])
                assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
            }
            assert.equal(await p.css(p.group('x', 'fold'), 'color'), rgb('#e8e8ea')) //群組標題恆為主要文字色
        })

        it('[畫-14] 列之切除圖示依序循環, title寫明所切之側, 作用中為focus色; 等分無此鈕; 編輯區之選單同步', async function() {
            let p = await open({ slices: [{ id: 'x', type: 'x' }, { id: 'y', type: 'y' }, { id: 'l', type: 'line' }, { id: 'm', type: 'x', num: 2 }] })
            for (let [id, plus, minus] of [['x', 'Larger X side', 'Smaller X side'], ['y', 'Larger Y side', 'Smaller Y side'], ['l', 'Right side of A to B', 'Left side of A to B']]) {
                let btn = p.btn(id, 'clip')
                assert.equal(await btn.getAttribute('title'), 'Clip model: None')
                let icons = [await btn.locator('path').getAttribute('d')]
                for (let [clip, text] of [['positive', plus], ['negative', minus], ['none', 'None']]) {
                    await btn.click()
                    assert.equal((await p.get(id)).clip, clip)
                    assert.equal(await btn.getAttribute('title'), `Clip model: ${text}`)
                    assert.equal(await btn.getAttribute('aria-label'), `Clip model: ${text}`)
                    assert.equal(await p.css(btn, 'color'), clip === 'none' ? rgb('#c3c5c9') : rgb('#5cc8e6'))
                    icons.push(await btn.locator('path').getAttribute('d'))
                }
                assert.equal(new Set(icons).size, 3)
                assert.equal(icons[3], icons[0])
            }
            assert.equal(await p.part('m', 'clip').count(), 0)
            await p.btn('x', 'edit').click()
            await p.row('x').getByRole('button', { name: 'Clip model: None' }).last().click()
            await p.page.getByRole('menuitemradio', { name: 'Smaller X side' }).click()
            assert.equal((await p.get('x')).clip, 'negative')
            assert.equal(await p.btn('x', 'clip').getAttribute('title'), 'Clip model: Smaller X side')
        })

        it('[畫-15] 雙擊名稱就地改名: Enter或失焦確定, Esc取消, 空白視為取消, 至多60字; 編輯區之名稱欄亦同', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'b', type: 'x' }] })
            let name = async() => (await p.get('a')).name
            let begin = async() => {
                let r = await p.rect(p.part('a', 'name'))
                await p.page.mouse.dblclick(r.left + 10, r.y)
                assert.equal((await p.focus()).tag, 'INPUT')
            }
            let input = p.row('a').locator('.w-threejs-slice-cell-name input')
            await begin()
            await p.page.keyboard.type('east')
            await p.press('Enter')
            assert.equal(await name(), 'east')
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['a', 'name'])

            await begin()
            await p.page.keyboard.type('zzz')
            await p.press('Escape')
            assert.equal(await name(), 'east')
            assert.deepEqual([await input.count(), await p.panel.count(), (await p.focus()).part], [0, 1, 'name'])

            for (let text of ['   ', '']) {
                await begin()
                await p.press('Delete')
                await p.page.keyboard.type(text)
                await p.press('Enter')
                assert.equal(await name(), 'east')
            }

            await begin()
            await p.page.keyboard.type('字'.repeat(65))
            assert.equal((await input.inputValue()).length, 60)
            await p.part('b', 'name').click() //失焦確定
            assert.equal(await name(), '字'.repeat(60))
            assert.equal(await input.count(), 0)

            await p.btn('a', 'edit').click()
            let field = p.row('a').getByRole('textbox', { name: 'Name' })
            await field.click({ clickCount: 3 })
            await p.page.keyboard.type('west')
            await p.press('Escape')
            assert.equal(await field.inputValue(), '字'.repeat(60))
            await field.click({ clickCount: 3 })
            await p.page.keyboard.type('west')
            await p.press('Tab')
            assert.equal(await name(), 'west')
        })

        it('[畫-16][畫-17] 刪除: 焦點移至下一列, 無則上一列, 皆無則新增鈕; 復原回到操作前之清單(含id與順序), 只保留一步, 下一次修改或關閉面板時消失', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'b', type: 'x', num: 2 }, { id: 'y', type: 'y' }, { id: 'c', type: 'x', pos: 3 }] })
            let old = await p.slices()
            let undo = p.page.locator('[data-part="undo"] button')
            assert.equal(await undo.count(), 0)
            await p.btn('b', 'remove').click()
            assert.deepEqual(await p.ids(), ['a', 'y', 'c'])
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['c', 'row'])
            let [u, r] = [await p.rect(undo), await p.rect(p.panel)]
            assert.ok(u.bottom <= r.bottom && u.top > (await p.rect(p.row('y'))).bottom) //位於面板底部
            await undo.click()
            assert.deepEqual(await p.slices(), old)
            assert.equal(await undo.count(), 0)
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['b', 'row'])

            await p.btn('c', 'remove').click()
            assert.equal((await p.focus()).id, 'b')
            await p.btn('b', 'remove').click()
            await p.btn('a', 'remove').click()
            assert.deepEqual([(await p.focus()).group, (await p.focus()).part], ['x', 'add'])
            await undo.click()
            assert.deepEqual(await p.ids(), ['a', 'y']) //只保留一步
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), Array(6).fill(true))

            await p.btn('a', 'remove').click()
            await p.btn('y', 'visible').click()
            assert.equal(await undo.count(), 0)
            await p.btn('y', 'remove').click()
            assert.equal(await undo.count(), 1)
            await p.page.locator('[data-part="close"] button').click()
            await menuItem(p).click()
            await p.panel.waitFor()
            assert.equal(await undo.count(), 0)
        })

        it('[畫-16][畫-17] 拆開: 換成num個單一剖面並接在原處, 焦點移至第一個; 可復原', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'm', type: 'x', num: 3, clip: 'none' }, { id: 'b', type: 'x', pos: 3 }] })
            let old = await p.slices()
            await p.btn('m', 'edit').click()
            await p.page.getByRole('button', { name: 'Break into single slices' }).click()
            let vs = await p.slices()
            assert.deepEqual(vs.map((s) => s.pos), [50, 25, 50, 75, 3])
            assert.ok(vs.every((s) => s.num === undefined))
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], [vs[1].id, 'row'])
            assert.equal(await p.page.locator('.w-threejs-slice-editor').count(), 0)
            await p.page.locator('[data-part="undo"] button').click()
            assert.deepEqual(await p.slices(), old)
        })

        it('[畫-16][畫-17] 套用至全部: 只套用外框與交線之線寬、顏色, 送一次事件; 可復原', async function() {
            let look = { frameWidth: 3, frameColor: '#ff0000', lineWidth: 4, lineColor: '#00ff00' }
            let p = await open({ slices: [{ id: 'a', type: 'x', ...look, opacity: 0.5 }, { id: 'b', type: 'y' }, { id: 'c', type: 'line', num: 2 }] })
            let old = await p.slices()
            await p.btn('a', 'edit').click()
            await p.page.getByRole('button', { name: 'Apply lines to all slices' }).click()
            let vs = await p.slices()
            assert.deepEqual(vs, old.map((s) => ({ ...s, ...look })))
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
            await p.page.locator('[data-part="undo"] button').click()
            assert.deepEqual(await p.slices(), old)
            await p.setOpt({ sliceStyle: { lineWidth: 9 } }) //復原者未明確給過之鍵仍隨共用樣式
            assert.deepEqual((await p.slices()).map((s) => s.lineWidth), [4, 9, 9])
        })

        it('[畫-18] 拖曳握把: 其他列即時讓位, 放開後才改變順序且只送一次事件, 焦點留在該列; Esc取消; 清單邊緣自動捲動', async function() {
            let p = await open({ slices: [...xs(3), { id: 'y1', type: 'y' }] })
            let tops = async() => Object.fromEntries(await Promise.all(['x1', 'x2', 'x3', 'y1'].map(async(id) => [id, (await p.rect(p.row(id))).top])))
            let t0 = await tops()
            let h = (await p.rect(p.row('x1'))).height
            let [x, y] = await p.down(p.part('x1', 'grip'))
            await p.page.mouse.move(x, y + 5)
            await p.page.mouse.move(x, y + h * 1.2)
            let t = await tops()
            near(t.x1, t0.x1 + h * 1.2, 0.6)
            near(t.x2, t0.x2 - h, 0.6)
            near(t.x3, t0.x3, 0.6)
            assert.deepEqual(await p.ids(), ['x1', 'x2', 'x3', 'y1'])
            assert.deepEqual((await p.takes()).changes, [])
            await p.page.mouse.move(x, y + 900) //不移出本群組
            near((await tops()).x1, t0.x3, 0.6)
            await p.page.mouse.move(x, y + h * 1.2)
            await p.page.mouse.up()
            assert.deepEqual(await p.ids(), ['x2', 'x1', 'x3', 'y1'])
            assert.deepEqual(await p.order(), ['x2', 'x1', 'x3', 'y1'])
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'grip'])
            assert.equal((await tops()).y1, t0.y1)

            ;[x, y] = await p.down(p.part('x3', 'grip'))
            await p.page.mouse.move(x, y - h * 2)
            await p.press('Escape')
            assert.equal((await tops()).x3, t0.x3)
            await p.page.mouse.move(x, y - h)
            await p.page.mouse.up()
            assert.deepEqual(await p.ids(), ['x2', 'x1', 'x3', 'y1'])
            assert.deepEqual((await p.takes()).changes, [])

            await p.call('setSlices', xs(40))
            await p.flush()
            ;[x, y] = await p.down(p.part('x2', 'grip'))
            let r = await p.rect(p.panel)
            await p.page.mouse.move(x, r.bottom - 5)
            await p.page.evaluate(() => { //每幀捲動一次, 忙碌時幀率低而總時間長, 故不以總時間判斷: 位置持續前進即繼續等, 逾5秒未前進才視為停滯
                let ele = document.querySelector('[data-w-threejs-slice-id="x39"]')
                let last = Infinity
                let t = Date.now()
                return new Promise((resolve, reject) => {
                    let check = () => {
                        let { top } = ele.getBoundingClientRect()
                        if (top < 560) {
                            resolve()
                            return
                        }
                        if (top < last) {
                            last = top
                            t = Date.now()
                        }
                        if (Date.now() - t > 5000) {
                            reject(new Error(`the list stopped scrolling at ${top}`))
                            return
                        }
                        requestAnimationFrame(check)
                    }
                    check()
                })
            })
            await p.page.mouse.up()
            assert.ok((await p.ids()).indexOf('x2') > 30, `${(await p.ids()).indexOf('x2')}`)
        })

        it('[畫-20] 有警告之剖面顯示警告圖示, title為原因; 群組無剖面者顯示說明', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'y' }, { id: 'b', type: 'y', visible: false }] }, { items: [['open', '#6af']] }) //缺口於x方向之端面
            let warn = p.row('a').locator('.w-threejs-slice-warn')
            await warn.waitFor()
            assert.equal(await warn.getAttribute('title'), 'The model is not closed, so part of this slice is not filled')
            assert.equal(await p.css(warn, 'color'), rgb('#ffc861'))
            assert.equal(await p.row('b').locator('.w-threejs-slice-warn').count(), 0)
            assert.deepEqual(await p.page.locator('.w-threejs-slice-empty').allTextContents(), ['No slice yet', 'No slice yet'])
        })

        it('[畫-9] 編輯區一次只展開一列; 旋轉、縮放場景與改變其他設定時不關閉; 展開之列捲入可視範圍', async function() {
            let p = await open({ slices: xs(3) }, { width: 900, height: 420 })
            await p.btn('x1', 'edit').click()
            await p.btn('x3', 'edit').scrollIntoViewIfNeeded()
            await p.btn('x3', 'edit').click()
            let editor = p.page.locator('.w-threejs-slice-editor')
            assert.equal(await editor.count(), 1)
            assert.equal(await p.row('x3').locator('.w-threejs-slice-editor').count(), 1)
            assert.deepEqual([await p.btn('x3', 'edit').getAttribute('aria-expanded'), await p.btn('x1', 'edit').getAttribute('aria-expanded')], ['true', 'false'])
            let az = (await p.call('getCameraViewAngle')).azimuthAngle
            await p.page.mouse.move(700, 200)
            await p.page.mouse.down()
            await p.page.mouse.move(760, 220, { steps: 4 })
            await p.page.mouse.up()
            await p.page.mouse.wheel(0, 100)
            await p.setOpt({ backgroundColor: '#333333' })
            assert.notEqual((await p.call('getCameraViewAngle')).azimuthAngle, az)
            assert.equal(await editor.count(), 1)
            await p.call('updateSlice', 'x3', { pos: 8 }) //清單改變而該列仍在者亦不關閉
            await p.call('removeSlice', 'x2')
            await p.call('addSlice', { id: 'x4', type: 'x' })
            await p.page.evaluate(() => window.__inst().addMesh({ type: 'stl', url: '/far.stl', name: 'far', color: '#f00' }))
            await p.flush()
            assert.deepEqual(await p.order(), ['x1', 'x3', 'x4'])
            assert.equal(await p.row('x3').locator('.w-threejs-slice-editor').count(), 1)
            await p.btn('x3', 'edit').click()
            assert.equal(await editor.count(), 0)
        })

    })

    describe('操作全集: 三種群組 × 單一與等分 × 寬度', function() {

        for (let [width, theme] of [[300, 'dark'], [600, 'light']]) {

            it(`[畫-11][畫-16] 寬${width}、由0片起: 各群組之新增、新增等分、拆開以滑鼠與鍵盤操作皆作用, 焦點落在所加者`, async function() {
                let p = await open({ slices: [], slicePanelWidth: width, sliceTheme: theme }, { width: 900, height: 600 })
                let last = async() => (await p.slices()).at(-1)
                for (let type of ['x', 'y', 'line']) {
                    for (let name of ['add', 'split']) {
                        let btn = p.group(type, name).locator('button')
                        for (let isKey of [false, true]) {
                            let n = (await p.slices()).length
                            if (isKey) {
                                await btn.focus()
                                await p.press('Enter')
                            }
                            else {
                                await btn.click()
                            }
                            let s = await last()
                            assert.deepEqual([(await p.slices()).length, s.type, s.num], [n + 1, type, name === 'split' ? 5 : undefined])
                            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], [s.id, 'name'])
                        }
                    }
                    for (let isKey of [false, true]) { //該群組之兩個等分各拆開一次
                        let { id } = (await p.slices()).filter((s) => s.type === type && s.num).at(-1)
                        let n = (await p.slices()).length
                        await p.btn(id, 'edit').click()
                        let btn = p.row(id).getByRole('button', { name: 'Break into single slices' })
                        if (isKey) {
                            await btn.focus()
                            await p.press('Enter')
                        }
                        else {
                            await btn.click()
                        }
                        let ss = await p.slices()
                        assert.equal(ss.length, n + 4)
                        assert.ok(ss.every((s) => s.id !== id))
                        assert.equal(ss.filter((s) => s.type === type && s.num).length, isKey ? 0 : 1)
                    }
                }
            })

        }

        for (let [width, theme, num] of [[300, 'light', 6], [420, 'dark', 40], [600, 'light', 6]]) {

            it(`[7.3][7.4] 寬${width}、共${num}片: 每個控制項皆在面板內且按得到, 文字不截斷; 標記以滑鼠與鍵盤移動皆只改該鍵; 顯示、切除、刪除、復原以滑鼠與鍵盤操作皆作用`, async function() {
                let kinds = ['x', 'y', 'line'].flatMap((type) => [{ id: `${type}1`, type }, { id: `${type}m`, type, num: 3 }])
                let p = await open({ slices: [...kinds, ...xs(num - 6).map((v) => ({ ...v, id: `e${v.id}` }))], slicePanelWidth: width, sliceTheme: theme }, { width: 900, height: 600 })
                assert.equal((await p.rect(p.panel)).width, width)
                let undo = p.page.locator('[data-part="undo"] button')
                for (let { id, type, num } of kinds) {
                    await p.btn(id, 'edit').click()
                    await p.flush()

                    //控制項: trial只驗可見、不動、該處收得到點擊
                    let ctls = p.row(id).locator('button, input, [role="slider"], [role="button"]')
                    let n = await ctls.count()
                    assert.ok(n >= 12, `${id} ${n}`)
                    for (let i = 0; i < n; i++) {
                        await ctls.nth(i).click({ trial: true })
                    }
                    assert.deepEqual(await p.row(id).evaluate((row) => {
                        let { left, right } = row.closest('.w-threejs-slice-panel').getBoundingClientRect()
                        return [...row.querySelectorAll('*')].filter((e) => {
                            let r = e.getBoundingClientRect()
                            let isText = [...e.childNodes].some((v) => v.nodeType === 3 && v.textContent.trim() !== '')
                            return r.width > 0 && (r.left < left || r.right > right || (isText && e.scrollWidth > e.clientWidth && getComputedStyle(e).display !== 'inline'))
                        }).map((e) => e.outerHTML.slice(0, 150))
                    }), [], id)

                    //標記
                    for (let key of num ? ['from', 'to'] : [type === 'line' ? 'shift' : 'pos']) {
                        let mark = p.mark(id, key)
                        let now = async() => Number(await mark.getAttribute('aria-valuenow'))
                        await mark.scrollIntoViewIfNeeded()
                        await p.takes()
                        let [pre, v0] = [await p.get(id), await now()]
                        let dx = key === 'to' ? -20 : 20
                        let [x, y] = await p.down(mark)
                        await p.page.mouse.move(x + dx, y)
                        await p.page.mouse.up()
                        let [post, v1] = [await p.get(id), await now()]
                        assert.ok((v1 - v0) * dx > 0, `${id} ${key} ${v0} ${v1}`)
                        let keys = Object.keys(pre).filter((k) => JSON.stringify(pre[k]) !== JSON.stringify(post[k]))
                        assert.deepEqual(keys, key === 'shift' ? ['a', 'b'] : [key], id)
                        assert.equal((await p.takes()).changes.filter((c) => c.done).length, 1)
                        await p.press('ArrowRight')
                        near(await now() - v1, 0.1, 1e-9, `${id} ${key}`)
                        assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
                    }

                    //按鈕: 滑鼠一次, 鍵盤一次
                    await p.btn(id, 'visible').click()
                    assert.equal((await p.get(id)).visible, false)
                    await p.press('Enter')
                    assert.equal((await p.get(id)).visible, true)
                    if (!num) {
                        await p.btn(id, 'clip').click()
                        await p.press('Space')
                        assert.equal((await p.get(id)).clip, 'negative')
                    }
                    await p.btn(id, 'edit').click()
                    assert.equal(await p.row(id).locator('.w-threejs-slice-editor').count(), 0)
                    let old = await p.slices()
                    await p.btn(id, 'remove').click()
                    assert.equal(await p.row(id).count(), 0)
                    await undo.click()
                    assert.deepEqual(await p.slices(), old)
                    await p.btn(id, 'remove').focus()
                    await p.press('Enter')
                    assert.equal(await p.row(id).count(), 0)
                    await undo.focus()
                    await p.press('Enter')
                    assert.deepEqual(await p.slices(), old)
                }
            })

        }

    })

    describe('編輯區之數字欄、滑桿與顏色(畫-21)', function() {

        //field, 編輯區內某數字欄; range, 其滑桿
        let field = (p, name) => p.page.locator(`.w-threejs-slice-editor input[type="number"][aria-label="${name}"]`)
        let range = (p, name) => p.page.locator(`.w-threejs-slice-editor input[type="range"][aria-label="${name}"]`)
        let type = async(p, name, text, key = 'Enter') => {
            await field(p, name).click({ clickCount: 3 })
            await p.page.keyboard.type(text)
            await p.press(key)
        }

        it('各滑桿之範圍與數字欄之完整範圍如規格; 無效者於Enter或失焦後還原為現值', async function() {
            let p = await open({ slices: [{ id: 'm', type: 'line', num: 5 }] }, { height: 900 })
            await p.btn('m', 'edit').click()
            for (let [name, lo, hi, key, valids, bads] of [
                ['Slices', '1', '30', 'num', [['1', 1], ['100', 100], ['7', 7]], ['5.3', '0', '101', '', '-3']],
                ['Dip', '20', '160', 'dip', [['1', 1], ['179', 179], ['60.5', 60.5]], ['0', '180', '', '-60']],
                ['Frame line Line width', '0', '10', 'frameWidth', [['0', 0], ['20', 20], ['2.25', 2.25]], ['-1', '21', '']],
                ['Intersection lines Line width', '0', '10', 'lineWidth', [['0', 0], ['20', 20], ['0.5', 0.5]], ['-1', '20.5', '']],
                ['Face opacity', '0', '100', 'opacity', [['0', 0], ['100', 1], ['55', 0.55], ['7', 0.07]], ['-1', '101', '']],
            ]) {
                assert.deepEqual([await range(p, name).getAttribute('min'), await range(p, name).getAttribute('max')], [lo, hi], name)
                let now
                for (let [text, want] of valids) {
                    await type(p, name, text)
                    assert.equal((await p.get('m'))[key], want, `${name} ${text}`)
                    assert.equal(await field(p, name).inputValue(), text)
                    now = text
                }
                let old = await p.get('m')
                for (let bad of bads) {
                    for (let end of ['Enter', 'Tab']) {
                        await field(p, name).click({ clickCount: 3 })
                        await p.press('Delete')
                        await p.page.keyboard.type(bad)
                        await p.press(end)
                        assert.equal(await field(p, name).inputValue(), now, `${name} ${bad} ${end}`)
                    }
                }
                assert.deepEqual(await p.get('m'), old)
            }
        })

        it('尚無模型而位置未定者欄位為空; 輸入非數字之文字後於Enter、失焦、Esc皆回到空, 不留殘字', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            await p.setOpt({ items: [] })
            assert.deepEqual([await p.call('getSliceBounds'), (await p.get('a')).pos], [null, null])
            await p.btn('a', 'edit').click()
            let f = field(p, 'Position')
            let isBad = () => f.evaluate((e) => e.validity.badInput) //有文字而非數字時value亦為空字串, 須以此分辨
            for (let end of ['Enter', 'Tab', 'Escape']) {
                await f.click()
                await p.page.keyboard.type('-e')
                assert.equal(await isBad(), true)
                await p.press(end)
                await p.flush()
                assert.deepEqual([await isBad(), await f.inputValue()], [false, ''], end)
            }
            assert.equal((await p.get('a')).pos, null)
            assert.deepEqual((await p.takes()).changes, [])
        })

        it('顯示值與實際值相同而不取整; 上下鍵移動1個步進且不留浮點數尾差; Esc取消輸入', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x', pos: 12.3456789 }] })
            await p.btn('a', 'edit').click()
            let f = field(p, 'Position')
            assert.equal(await f.inputValue(), '12.3456789')
            await type(p, 'Position', '0.2')
            await p.press('ArrowUp')
            assert.equal((await p.get('a')).pos, 0.3)
            assert.equal(await f.inputValue(), '0.3')
            await p.press('ArrowDown', 'ArrowDown')
            assert.equal((await p.get('a')).pos, 0.1)
            await f.click({ clickCount: 3 })
            await p.page.keyboard.type('77')
            await p.press('Escape')
            assert.deepEqual([await f.inputValue(), (await p.get('a')).pos], ['0.1', 0.1])
            assert.equal((await p.focus()).tag, 'INPUT') //只取消輸入, 未離開
        })

        it('斜剖面之偏移、兩點、傾斜軸高程皆可輸入; 未改之鍵不視為明確給過', async function() {
            let p = await open({ slices: [{ id: 'l', type: 'line' }] }, { height: 900 })
            await p.btn('l', 'edit').click()
            assert.equal(await field(p, 'Shift').inputValue(), '0')
            await type(p, 'Shift', '-12')
            assert.deepEqual([(await p.get('l')).a, (await p.get('l')).b], [[25, 42], [75, 42]])
            await type(p, 'Point B Y', '30')
            assert.deepEqual([(await p.get('l')).a, (await p.get('l')).b], [[25, 42], [75, 30]])
            await type(p, 'Dip', '60')
            await type(p, 'Elevation of the tilt axis', '15')
            assert.deepEqual([(await p.get('l')).dip, (await p.get('l')).z], [60, 15])
            await type(p, 'Intersection lines Line width', '3')
            await p.setOpt({ sliceStyle: { lineWidth: 9, frameWidth: 8, opacity: 0.3 } })
            let l = await p.get('l')
            assert.deepEqual([l.lineWidth, l.frameWidth, l.opacity], [3, 8, 0.3])
            assert.equal(await field(p, 'Frame line Line width').inputValue(), '8') //編輯區隨共用樣式更新
            assert.equal(await field(p, 'Face opacity').inputValue(), '30')
        })

        it('等分: 起訖可輸入, 摘要為片數、塊數與每塊寬度', async function() {
            let p = await open({ slices: [{ id: 'm', type: 'x', num: 5 }] })
            await p.btn('m', 'edit').click()
            let hint = p.page.locator('.w-threejs-slice-editor .w-threejs-slice-hint').first()
            assert.equal(await hint.textContent(), '5 slices, 6 blocks, 16.6667 per block')
            await type(p, 'From', '40')
            await type(p, 'To', '10')
            await type(p, 'Slices', '2')
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [40, 10])
            assert.equal(await hint.textContent(), '2 slices, 3 blocks, 10 per block')
        })

        it('滑桿: 拖曳過程done為false, 放開送一次true; Esc還原; 鍵盤每次送一次true', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            await p.btn('a', 'edit').click()
            let name = 'Intersection lines Line width'
            await range(p, name).scrollIntoViewIfNeeded()
            let r = await p.rect(range(p, name))
            await p.takes()
            await p.page.mouse.move(r.left + r.width * 0.3, r.y)
            await p.page.mouse.down()
            await p.page.mouse.move(r.left + r.width * 0.6, r.y, { steps: 3 })
            let { changes } = await p.takes()
            assert.ok(changes.length >= 2 && changes.every((c) => !c.done))
            await p.page.mouse.up()
            changes = (await p.takes()).changes
            assert.deepEqual(changes.map((c) => c.done), [true])
            let v = (await p.get('a')).lineWidth
            near(v, 6, 1)
            assert.equal(await field(p, name).inputValue(), String(v))

            await p.page.mouse.down()
            await p.page.mouse.move(r.right, r.y, { steps: 2 })
            assert.equal((await p.get('a')).lineWidth, 10)
            await p.press('Escape')
            assert.equal((await p.get('a')).lineWidth, v)
            await p.page.mouse.move(r.left, r.y)
            await p.page.mouse.up()
            assert.equal((await p.get('a')).lineWidth, v)
            assert.equal(await range(p, name).inputValue(), String(v))
            assert.deepEqual((await p.takes()).changes.filter((c) => c.done).length, 1)

            await p.press('ArrowLeft')
            assert.equal((await p.get('a')).lineWidth, v - 0.5)
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
        })

        it('選色器: 圖台高600、760時確認鈕皆看得到且按得到; 確認後套用並只送一次事件, 焦點不落在body; 圖例之選色器為同一版面', async function() {
            for (let height of [600, 760]) {
                let p = await open({ slices: [{ id: 'a', type: 'x' }], slicePanelWidth: 420 }, { width: 900, height: height - 40 })
                await p.btn('a', 'edit').click()
                for (let where of ['frameColor', 'lineColor', 'legend']) {
                    let trigger = where === 'legend' ? p.page.locator('[title="a"]').locator('xpath=preceding-sibling::div').locator('[tabindex="0"]').last() : p.page.locator(`[data-key="${where}"] [tabindex="0"]`)
                    await trigger.scrollIntoViewIfNeeded()
                    await trigger.click()
                    let btn = p.page.getByRole('button', { name: 'Confirm' })
                    await btn.waitFor()
                    let pop = p.page.locator('.WPopperFix[state="opened"]')
                    await pop.waitFor()
                    let [r, b] = [await p.rect(btn), await p.rect(pop)]
                    assert.ok(b.top >= 0 && b.bottom <= height && b.left >= 0, `${height} ${where} ${JSON.stringify(b)}`)
                    assert.ok(await btn.evaluate((e, [x, y]) => e.contains(document.elementFromPoint(x, y)), [r.x, r.y]), `${height} ${where}`)
                    let input = pop.locator('input[aria-label="HEX"]')
                    await input.click({ clickCount: 3 })
                    await p.page.keyboard.type('#336699')
                    await p.press('Tab')
                    await p.takes()
                    await btn.click()
                    await pop.waitFor({ state: 'detached' }).catch(() => {})
                    let { changes } = await p.takes()
                    if (where === 'legend') {
                        assert.deepEqual(changes, [])
                    }
                    else {
                        assert.deepEqual(changes.map((c) => c.done), [true], where)
                        assert.match((await p.get('a'))[where], where === 'frameColor' ? /^rgba\(51, ?102, ?153, ?0\.45\)$/ : /^rgba\(51, ?102, ?153, ?1\)$/)
                        assert.equal((await p.focus()).id, 'a')
                    }
                    await p.page.waitForFunction(() => !document.querySelector('.WPopperFix[state="opened"]'))
                }
                await cur.close()
                cur = null
            }
        })

    })

    describe('鍵盤與輔助技術(7.4)', function() {

        //stops, 由選單之剖面項起按Tab走完面板之停點數
        let stops = async(p) => {
            await p.page.getByRole('button', { name: 'Position' }).focus()
            let n = 1
            for (; n < 200; n++) {
                await p.press('Tab')
                if (!(await p.panel.evaluate((e) => e.contains(document.activeElement)))) {
                    break
                }
            }
            return n
        }

        it('[畫-22] 每個群組之清單為一個Tab停點, 停點數不隨剖面數增加; 上下鍵換列, Enter或F2進入第一個控制項, Tab走該列之控制項, Esc回到列層', async function() {
            let p = await open({ slices: xs(1) })
            let n1 = await stops(p)
            await p.call('setSlices', xs(40))
            await p.flush()
            assert.equal(await stops(p), n1)
            await p.call('setSlices', [...xs(3), { id: 'y1', type: 'y' }])
            await p.flush()

            await p.group('x', 'split').locator('button').focus()
            await p.press('Tab')
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'row'])
            let old = await p.slices()
            await p.press('ArrowLeft', 'ArrowRight', 'Home', 'End') //列層之左右鍵不移動剖面
            assert.deepEqual(await p.slices(), old)
            await p.press('ArrowDown', 'ArrowDown', 'ArrowDown')
            assert.equal((await p.focus()).id, 'x3')
            await p.press('ArrowUp')
            assert.equal((await p.focus()).id, 'x2')
            assert.deepEqual(await p.page.locator('[data-w-threejs-slice-group="x"] [data-part="row"]').evaluateAll((es) => es.map((e) => e.tabIndex)), [-1, 0, -1])

            for (let key of ['Enter', 'F2']) {
                await p.press(key)
                let parts = []
                for (let i = 0; i < 7; i++) {
                    let f = await p.focus()
                    assert.equal(f.id, 'x2')
                    parts.push(f.part === null ? f.key : f.part)
                    await p.press('Tab')
                }
                assert.deepEqual(parts, ['grip', 'name', 'visible', 'clip', 'edit', 'remove', 'pos'])
                assert.deepEqual([(await p.focus()).group, (await p.focus()).part], ['y', 'fold']) //走完該列即離開清單
                await p.press('Shift+Tab')
                assert.equal((await p.focus()).id, 'x2')
                await p.press('Escape')
                if ((await p.focus()).part !== 'row') {
                    await p.press('Escape')
                }
                assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x2', 'row'])
            }
            let tabs = await p.row('x1').locator('button, [role="slider"], [role="button"]').evaluateAll((es) => es.map((e) => e.tabIndex))
            assert.ok(tabs.length >= 7 && tabs.every((v) => v === -1), `${tabs}`)
        })

        it('[畫-22] 展開之編輯區, 其控制項為Tab停點: 焦點在該列之列層者按Tab即走到; 收起後按Tab離開清單', async function() {
            let p = await open({ slices: [...xs(3), { id: 'y1', type: 'y' }] })
            let inEditor = () => p.page.evaluate(() => document.activeElement.closest('.w-threejs-slice-editor') !== null)
            await p.btn('x2', 'edit').click()
            await p.page.locator('.w-threejs-slice-editor').waitFor()
            await p.press('Escape')
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x2', 'row'])
            await p.press('Tab')
            assert.equal(await inEditor(), true)
            await p.press('Escape')
            if ((await p.focus()).part !== 'row') { //文字欄之第一次Esc為取消輸入
                await p.press('Escape')
            }
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x2', 'row'])
            await p.press('Escape')
            await p.page.locator('.w-threejs-slice-editor').waitFor({ state: 'detached' })
            await p.press('Tab')
            assert.deepEqual([(await p.focus()).group, (await p.focus()).part], ['y', 'fold'])
        })

        it('[畫-22][畫-8] 以鍵盤移至可視範圍外之列時捲入; 新增者亦捲入', async function() {
            let p = await open({ slices: xs(30) }, { height: 400 })
            let isShown = async(id) => {
                let [r, h, b] = [await p.rect(p.part(id, 'row')), await p.rect(p.page.locator('.w-threejs-slice-head')), await p.rect(p.panel)]
                return r.top >= h.bottom - 0.5 && r.bottom <= b.bottom + 0.5
            }
            await p.group('x', 'split').locator('button').focus()
            await p.press('Tab')
            for (let i = 1; i <= 12; i++) {
                assert.ok(await isShown(`x${i}`), `x${i}`)
                await p.press('ArrowDown')
                await p.flush()
            }
            await p.press(...Array(12).fill('ArrowUp'))
            await p.flush()
            assert.ok(await isShown('x1'))
            await p.group('x', 'add').locator('button').click()
            await p.flush()
            let id = (await p.ids()).at(-1)
            assert.equal((await p.focus()).id, id)
            assert.ok(await isShown(id))
        })

        it('[畫-25] 位置標記為slider: 左右鍵1步進, Shift加左右與PageUp、PageDown為10步進, Home、End至兩端; 每次按鍵送一次done為true', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x', name: 'cut' }, { id: 'm', type: 'x', num: 3, from: 20, to: 60 }, { id: 'l', type: 'line' }] })
            let m = p.mark('a', 'pos')
            let attrs = (loc) => loc.evaluate((e) => ['role', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-label'].map((k) => e.getAttribute(k)))
            assert.deepEqual(await attrs(m), ['slider', '0', '100', '50', 'cut'])
            await m.click()
            for (let [key, want] of [['ArrowRight', 50.1], ['ArrowLeft', 50], ['Shift+ArrowRight', 51], ['Shift+ArrowLeft', 50], ['PageUp', 51], ['PageDown', 50], ['Home', 0], ['End', 100]]) {
                await p.press(key)
                assert.equal((await p.get('a')).pos, want, key)
                assert.equal(await m.getAttribute('aria-valuenow'), String(want))
                assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true], key)
            }
            await p.press('ArrowRight') //已在端點, 不送事件
            assert.deepEqual((await p.takes()).changes, [])
            assert.deepEqual(await attrs(p.mark('m', 'from')), ['slider', '0', '59.9', '20', 'X multi 1 From'])
            assert.deepEqual(await attrs(p.mark('m', 'to')), ['slider', '20.1', '100', '60', 'X multi 1 To'])
            await p.mark('m', 'to').click()
            await p.press('Home')
            assert.deepEqual([(await p.get('m')).from, (await p.get('m')).to], [20, 20.1])
            await p.mark('l', 'shift').click()
            await p.press('ArrowRight')
            assert.deepEqual([(await p.get('l')).a, (await p.get('l')).b], [[25, 29.9], [75, 29.9]])
        })

        it('[畫-26] Alt加上下鍵改變順序: 列層與握把皆可, 焦點留在原處並報告新位置; 不加Alt者不改順序', async function() {
            let p = await open({ slices: xs(3) })
            let live = p.page.locator('[aria-live="polite"]')
            await p.group('x', 'split').locator('button').focus()
            await p.press('Tab', 'Alt+ArrowDown')
            assert.deepEqual(await p.ids(), ['x2', 'x1', 'x3'])
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'row'])
            assert.equal(await live.textContent(), 'X1 2 / 3')
            await p.press('Alt+ArrowDown', 'Alt+ArrowDown')
            assert.deepEqual(await p.ids(), ['x2', 'x3', 'x1'])
            assert.equal(await live.textContent(), 'X1 3 / 3')
            await p.press('Enter')
            assert.equal((await p.focus()).part, 'grip')
            await p.press('Alt+ArrowUp')
            assert.deepEqual(await p.ids(), ['x2', 'x1', 'x3'])
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'grip'])
            await p.takes()
            for (let key of ['ArrowUp', 'ArrowDown']) { //逐鍵驗, 兩鍵連按者互相抵消而看不出
                await p.press(key)
                assert.deepEqual(await p.ids(), ['x2', 'x1', 'x3'], key)
            }
            assert.deepEqual((await p.takes()).changes, [])
            assert.equal(await p.part('x1', 'grip').getAttribute('aria-keyshortcuts'), 'Alt+ArrowUp Alt+ArrowDown')
        })

        it('[畫-27] Esc一次只做一項: 關閉彈窗、由列內層回列層、收起編輯區; 不關閉面板', async function() {
            let p = await open({ slices: xs(2) }, { height: 700 })
            let editor = p.page.locator('.w-threejs-slice-editor')
            let popups = () => p.page.evaluate(() => [...document.querySelectorAll('.WPopperFix:not([state="hidden"])')].filter((e) => e.querySelector('[role="menu"], input')).length)
            let toMenu = () => p.row('x1').getByRole('button', { name: 'Clip model: None' }).last()
            let toColor = () => p.page.locator('[data-key="lineColor"] [tabindex="0"]')
            for (let [toTrigger, isKey] of [[toMenu, true], [toColor, true], [toMenu, false], [toColor, false]]) {
                await p.group('x', 'split').locator('button').focus()
                await p.press('Tab', 'Enter', 'Tab', 'Tab', 'Tab', 'Tab', 'Enter')
                assert.equal(await editor.count(), 1)
                if (isKey) {
                    await toTrigger().focus()
                    await p.press('Enter')
                }
                else { //以滑鼠開啟者焦點留在觸發鈕, Esc先經過列與面板才由彈窗處理
                    await toTrigger().scrollIntoViewIfNeeded()
                    await toTrigger().click()
                    assert.equal((await p.focus()).id, 'x1')
                }
                await p.page.waitForFunction(() => document.querySelector('.WPopperFix[state="opened"] :is([role="menu"], input)'))
                await p.press('Escape')
                if (await popups() > 0) { //選色器內有焦點之項目正顯示提示窗, 該次只關提示窗
                    assert.equal(await editor.count(), 1)
                    await p.press('Escape')
                }
                assert.equal(await popups(), 0)
                assert.equal(await editor.count(), 1)
                let f = await p.focus()
                assert.ok(f.id === 'x1' && f.part !== 'row', JSON.stringify(f))
                await p.press('Escape')
                assert.deepEqual([(await p.focus()).id, (await p.focus()).part, await editor.count()], ['x1', 'row', 1])
                await p.press('Escape')
                assert.deepEqual([(await p.focus()).id, (await p.focus()).part, await editor.count()], ['x1', 'row', 0])
                await p.press('Escape')
                assert.equal(await p.panel.count(), 1)
            }
        })

        it('鍵盤全流程: 只用鍵盤開啟面板、新增、改名、移動、切除、編輯、刪除、復原、換停駐角落、關閉, 焦點始終不落在body', async function() {
            let p = await open({ useSlice: false, slices: [] })
            let has = async(msg) => assert.notEqual((await p.focus()).tag, 'BODY', msg)
            await menuItem(p).focus()
            await p.press('Enter')
            await p.panel.waitFor()
            for (let i = 0; i < 40 && (await p.focus()).part !== 'add'; i++) {
                await p.press('Tab')
            }
            assert.equal((await p.focus()).group, 'x')
            await p.press('Enter')
            assert.equal((await p.focus()).part, 'name')
            await p.press('Enter')
            await p.page.keyboard.type('mine')
            await p.press('Enter')
            assert.equal((await p.slices())[0].name, 'mine')
            await p.press('Tab', 'Tab', 'Enter')
            assert.equal((await p.slices())[0].clip, 'positive')
            await has('clip')
            await p.press('Tab', 'Enter')
            assert.equal(await p.page.locator('.w-threejs-slice-editor').count(), 1)
            await p.press('Tab', 'Tab')
            assert.equal((await p.focus()).key, 'pos')
            await p.press('PageUp')
            assert.equal((await p.slices())[0].pos, 51)
            await p.press('Shift+Tab', 'Enter')
            assert.deepEqual(await p.slices(), [])
            assert.deepEqual([(await p.focus()).group, (await p.focus()).part], ['x', 'add'])
            await p.press('Shift+Tab')
            for (let i = 0; i < 60 && (await p.focus()).part !== 'undo'; i++) {
                await p.press('Tab')
            }
            await p.press('Enter')
            assert.deepEqual((await p.slices()).map((s) => [s.name, s.pos]), [['mine', 51]])
            await has('undo')

            await p.page.getByRole('button', { name: 'Position' }).focus()
            await p.press('Enter')
            await p.page.waitForFunction(() => document.activeElement.getAttribute('role') === 'menuitemradio')
            await p.press('ArrowDown', 'Enter')
            await p.flush()
            near((await p.rect(p.panel)).right, 710, 0.01)
            assert.equal(await p.page.evaluate(() => document.activeElement.textContent.trim()), 'Position')
            await p.press('Tab')
            assert.equal((await p.focus()).part, 'close')
            await p.press('Enter')
            assert.equal(await p.panel.count(), 0)
            await has('close')
        })

    })

    describe('深淺色(7.5)', function() {

        let themes = {
            dark: { panel: 'rgba(32, 33, 36, 0.94)', head: '#2b2d31', group: '#45484f', input: '#141518', text: '#e8e8ea', sub: '#b4b6bb', tick: '#d0d2d6', icon: '#c3c5c9', border: '#85888f', track: '#7a7d84', range: '#e4e6ea', mark: '#ffffff', focus: '#5cc8e6', outline: 'rgb(32, 33, 36)', hover: 'rgba(232, 232, 234, 0.1)' },
            light: { panel: 'rgba(255, 255, 255, 0.96)', head: '#f0f1f3', group: '#e2e4e8', input: '#ffffff', text: '#24262a', sub: '#54575d', tick: '#54575d', icon: '#4a4d53', border: '#7c8087', track: '#868a91', range: '#33363b', mark: '#0f1114', focus: '#0b6f8c', outline: 'rgb(255, 255, 255)', hover: 'rgba(36, 38, 42, 0.1)' },
        }

        //checkColors, 各元素之實際顏色與規格相同
        let checkColors = async(p, t) => {
            let one = (sel) => p.page.locator(sel).first()
            for (let [sel, name, want] of [
                ['.w-threejs-slice-panel', 'backgroundColor', t.panel],
                ['.w-threejs-slice-panel', 'color', rgb(t.text)],
                ['.w-threejs-slice-head', 'backgroundColor', rgb(t.head)],
                ['.w-threejs-slice-group-head', 'backgroundColor', rgb(t.group)],
                ['.w-threejs-slice-group-name', 'color', rgb(t.text)],
                ['.w-threejs-slice-tick-text', 'color', rgb(t.tick)],
                ['.w-threejs-slice-tick', 'backgroundColor', rgb(t.track)],
                ['.w-threejs-slice-track-line', 'backgroundColor', rgb(t.track)],
                ['.w-threejs-slice-track-range', 'backgroundColor', rgb(t.range)],
                ['.w-threejs-slice-mark', 'backgroundColor', rgb(t.mark)],
                ['.w-threejs-slice-grip', 'color', rgb(t.icon)],
                ['.w-threejs-slice-editor .w-threejs-slice-input', 'backgroundColor', rgb(t.input)],
                ['.w-threejs-slice-editor .w-threejs-slice-input', 'borderTopColor', rgb(t.border)],
                ['.w-threejs-slice-editor .w-threejs-slice-field-name', 'color', rgb(t.sub)],
            ]) {
                assert.equal(await p.css(one(sel), name), want, `${sel} ${name}`)
            }
            //標記之2px外框線
            for (let key of ['pos', 'from']) {
                assert.equal(await p.css(p.page.locator(`[data-key="${key}"]`).first(), 'boxShadow'), `${t.outline} 0px 0px 0px 2px`)
            }
        }

        it('[畫-23] 兩主題之各元素顏色與規格相同; 標記有2px外框線; 滑過之底色只用於按鈕而不用於整列; 焦點框為2px之focus色', async function() {
            for (let [theme, t] of Object.entries(themes)) {
                let p = await open({ sliceTheme: theme, slices: [{ id: 'a', type: 'x' }, { id: 'm', type: 'x', num: 2 }] })
                await p.btn('a', 'edit').click()
                await checkColors(p, t)
                await p.btn('m', 'edit').hover() //先捲入可視範圍
                assert.equal(await p.css(p.btn('m', 'edit'), 'backgroundColor'), t.hover)
                let row = p.part('m', 'row')
                let r = await p.rect(row)
                await p.page.mouse.move(r.left + r.width * 0.45, r.top + 10)
                assert.equal(await row.evaluate((e) => e.matches(':hover')), true)
                assert.equal(await p.css(row, 'backgroundColor'), 'rgba(0, 0, 0, 0)')
                await p.group('x', 'split').locator('button').focus()
                await p.press('Tab')
                assert.deepEqual([await p.css(p.part('a', 'row'), 'outlineWidth'), await p.css(p.part('a', 'row'), 'outlineStyle'), await p.css(p.part('a', 'row'), 'outlineColor')], ['2px', 'solid', rgb(t.focus)])
                await cur.close()
                cur = null
            }
        })

        it('[畫-24] 切換主題時編輯區、彈窗、選色器同步換色, 捲動位置與展開狀態不變; sliceColors只覆寫所給之子鍵', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'm', type: 'x', num: 2 }, ...xs(20)] })
            await p.btn('a', 'edit').click()
            await p.row('a').getByRole('button', { name: 'Clip model: None' }).last().click()
            let menu = p.page.getByRole('menu')
            await menu.waitFor()
            let top = () => p.rect(p.row('m')).then((r) => r.top)
            let old = await top()
            for (let theme of ['light', 'dark']) {
                await p.setOpt({ sliceTheme: theme })
                await checkColors(p, themes[theme])
                assert.equal(await p.css(p.page.getByRole('menuitemradio').nth(1), 'color'), rgb(themes[theme].text))
                assert.equal(await p.css(p.page.getByRole('menuitemradio').nth(0), 'color'), rgb(themes[theme].focus)) //作用中者
                assert.equal(await p.css(menu, 'borderTopColor'), rgb(themes[theme].border))
                await p.page.getByRole('menuitemradio').nth(1).hover()
                assert.equal(await p.css(p.page.getByRole('menuitemradio').nth(1), 'backgroundColor'), themes[theme].hover)
                assert.equal(await p.css(menu.locator('xpath=..'), 'backgroundColor'), rgb(themes[theme].head))
                assert.equal(await top(), old)
            }
            await p.press('Escape')
            await p.page.waitForFunction(() => !document.querySelector('.WPopperFix[state="opened"]'))
            await p.page.locator('[data-key="lineColor"] [tabindex="0"]').scrollIntoViewIfNeeded()
            await p.page.locator('[data-key="lineColor"] [tabindex="0"]').click()
            let pop = p.page.locator('.WPopperFix[state="opened"]')
            await pop.waitFor()
            let bg = () => pop.locator('> div').first().evaluate((e) => getComputedStyle(e).backgroundColor)
            let dark = await bg()
            await p.setOpt({ sliceTheme: 'light' })
            assert.notEqual(await bg(), dark)
            assert.equal(await p.page.locator('.w-threejs-slice-editor').count(), 1)

            await p.setOpt({ sliceColors: { text: '#ff0000', groupBackground: 'nope' } })
            await checkColors(p, { ...themes.light, text: '#ff0000' })
        })

        it('[附錄A] 文字可自訂: 只換所給之子鍵, 執行期更換者面板與名稱同步', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }], sliceTexts: { head: '剖面工具', nameX: '東西{n}', empty: '' } })
            let head = p.page.locator('.w-threejs-slice-head-text')
            assert.deepEqual([await head.textContent(), await p.part('a', 'name').textContent(), await p.page.locator('.w-threejs-slice-empty').first().textContent()], ['剖面工具', '東西1', 'No slice yet'])
            await p.setOpt({ sliceTexts: { groupX: '東西向', nameX: 'EW{n}' } })
            assert.deepEqual([await head.textContent(), await p.part('a', 'name').textContent(), (await p.group('x', 'fold').textContent()).trim()], ['Slice tool', 'EW1', '東西向 (1)'])
        })

    })

    describe('由程式改變與釋放(態-2、態-8)', function() {

        it('程式改動剖面者面板同步; 拖曳與改名途中不被蓋掉; 有焦點之列被移除時焦點移至鄰列而不落在body', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x', pos: 10 }, { id: 'b', type: 'x', pos: 20 }] })
            await p.call('updateSlice', 'a', { pos: 40, name: 'moved' })
            await p.flush()
            assert.deepEqual([await p.mark('a', 'pos').getAttribute('aria-valuenow'), await p.part('a', 'name').textContent()], ['40', 'moved'])

            let [x, y] = await p.down(p.mark('a', 'pos'))
            await p.page.mouse.move(x + 60, y)
            let v = (await p.get('a')).pos
            await p.call('updateSlice', 'b', { pos: 33 })
            await p.setOpt({ sliceStyle: { lineWidth: 3 } })
            assert.equal((await p.get('a')).pos, v)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('a')).pos, (await p.get('b')).pos], [v, 33])

            let r = await p.rect(p.part('b', 'name'))
            await p.page.mouse.dblclick(r.left + 10, r.y)
            await p.page.keyboard.type('draft')
            await p.call('updateSlice', 'b', { pos: 44, name: 'other' })
            await p.flush()
            assert.equal(await p.row('b').locator('.w-threejs-slice-cell-name input').inputValue(), 'draft')
            await p.press('Enter')
            assert.deepEqual([(await p.get('b')).name, (await p.get('b')).pos], ['draft', 44])

            await p.call('removeSlice', 'b')
            await p.flush()
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['a', 'row'])
            await p.call('setSlices', [])
            await p.flush()
            assert.deepEqual([(await p.focus()).group, (await p.focus()).part], ['x', 'add'])
        })

        it('拖曳排序途中清單被改動者取消該次拖曳; 收合之群組於程式新增後不自動展開', async function() {
            let p = await open({ slices: [...xs(3)], sliceGroupsFold: ['y'] })
            let [x, y] = await p.down(p.part('x1', 'grip'))
            await p.page.mouse.move(x, y + 80)
            await p.call('addSlice', { id: 'x9', type: 'x' })
            await p.call('addSlice', { id: 'y9', type: 'y' })
            await p.flush()
            assert.equal(await p.row('x2').evaluate((e) => e.style.transform), '')
            assert.equal((await p.focus()).part, 'grip')
            await p.press('Escape') //已取消而仍按著, 不攔截Esc
            assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'row'])
            await p.page.mouse.move(x, y + 90)
            await p.page.mouse.up()
            assert.deepEqual(await p.ids(), ['x1', 'x2', 'x3', 'x9', 'y9'])
            assert.equal(await p.row('y9').count(), 0)
            assert.equal((await p.group('y', 'fold').textContent()).trim(), 'Y slices (1)')
            await p.group('y', 'fold').click()
            assert.equal(await p.row('y9').count(), 1)
            assert.deepEqual((await p.takes()).panels.map((v) => v.folds), [[]])
        })

        it('[態-8] 反覆開關面板、拖曳途中關閉面板或移除元件: 監聽器、彈窗、面板DOM無殘留, 拖曳中關閉者仍收到done為true', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }, { id: 'm', type: 'x', num: 2 }], useSlice: false })
            let count = () => p.page.evaluate(() => ({ listens: window.__listens, pops: document.querySelectorAll('.WPopperFix').length, nodes: document.body.children.length }))
            let show = async(b) => {
                await p.setOpt({ useSlice: b })
                assert.equal(await p.panel.count(), b ? 1 : 0)
            }
            await show(true)
            await show(false)
            let base = await count()
            for (let kind of ['none', 'mark', 'grip', 'width', 'range', 'popup']) {
                await show(true)
                let loc = { mark: p.mark('a', 'pos'), grip: p.part('a', 'grip'), width: p.page.getByRole('separator') }[kind]
                if (kind === 'range' || kind === 'popup') {
                    await p.btn('a', 'edit').click()
                }
                if (kind === 'range') {
                    loc = p.page.locator('.w-threejs-slice-editor input[type="range"]').first()
                    await loc.scrollIntoViewIfNeeded()
                }
                if (kind === 'popup') {
                    await p.page.getByRole('button', { name: 'Position' }).click()
                    await p.page.getByRole('menu').waitFor()
                }
                await p.takes()
                if (loc) {
                    let [x, y] = await p.down(loc)
                    await p.page.mouse.move(x - 40, y + 5, { steps: 2 })
                }
                await show(false)
                let { changes, panels } = await p.takes()
                if (kind === 'mark' || kind === 'range') {
                    assert.deepEqual([changes.at(-1).done, changes.filter((c) => c.done).length], [true, 1], kind)
                }
                else {
                    assert.deepEqual(changes, [], kind)
                }
                assert.ok(panels.every((v) => v.show !== true || kind === 'width'), kind)
                await p.page.mouse.move(400, 300)
                await p.page.mouse.up()
                await p.page.waitForFunction((n) => document.querySelectorAll('.WPopperFix').length === n, base.pops)
                assert.deepEqual(await count(), base, kind)
                assert.deepEqual((await p.takes()).changes, [], kind)
            }

            //拖曳途中移除元件
            await show(true)
            let [x, y] = await p.down(p.mark('a', 'pos'))
            await p.page.mouse.move(x + 40, y)
            await p.page.evaluate(() => {
                window.vm.show = false
            })
            await p.page.waitForFunction(() => document.querySelectorAll('.WPopperFix, .w-threejs-slice-panel').length === 0)
            await p.page.mouse.move(x + 80, y)
            await p.page.mouse.up()
            await p.press('Escape', 'ArrowRight')
            assert.ok((await count()).listens <= base.listens)
        })

        //使用端於事件處理函數內即關閉面板、移除元件、銷毀元件(返回時已銷毀)或清空清單, 事件送出後之步驟不得拋錯(頁面錯誤由afterEach斷言)
        for (let way of ['close', 'remove', 'destroy', 'clear']) {
            it(`[態-8] 使用端於告知中${{ close: '關閉面板', remove: '移除元件', destroy: '銷毀元件', clear: '清空清單' }[way]}: 各操作其後之步驟皆不拋錯`, async function() {
                let acts = {
                    '新增': (p) => p.group('x', 'add').click(),
                    '刪除': (p) => p.btn('x1', 'remove').click(),
                    '拆開': async(p) => {
                        await p.btn('m', 'edit').click()
                        await p.page.getByRole('button', { name: 'Break into single slices' }).click()
                    },
                    '改名': async(p) => {
                        await p.part('x1', 'name').dblclick()
                        await p.page.keyboard.type('n')
                        await p.press('Enter')
                    },
                    '拖曳標記': async(p) => {
                        let [x, y] = await p.down(p.mark('x1', 'pos'))
                        await p.page.mouse.move(x + 40, y, { steps: 3 })
                        await p.page.mouse.up()
                    },
                    '拖曳排序': async(p) => {
                        let [x, y] = await p.down(p.part('x1', 'grip'))
                        await p.page.mouse.move(x, y + 80, { steps: 3 })
                        await p.page.mouse.up()
                    },
                    '滑桿': async(p) => {
                        await p.btn('x1', 'edit').click()
                        let range = p.page.locator('.w-threejs-slice-editor input[type="range"][aria-label="Face opacity"]') //預設100, 滑鈕在最右端, 故往左拖
                        let dx = await range.evaluate((e) => ((e.value - e.min) / (e.max - e.min) - 0.5) * (e.clientWidth - 12)) //按在滑鈕上: 按在軌道上者於瀏覽器給焦點之前即改值, 該處若隨之移除則由瀏覽器將焦點歸body
                        let [x, y] = await p.down(range, dx)
                        await p.page.mouse.move(x - 30, y, { steps: 3 })
                        await p.page.mouse.up()
                    },
                    '關閉': (p) => p.page.locator('[data-part="close"] button').click(),
                }
                for (let [name, act] of Object.entries(acts)) {
                    if (way === 'clear' && name === '關閉') { //不改變剖面
                        continue
                    }
                    let p = await open({ slices: [{ id: 'x1', type: 'x', pos: 20 }, { id: 'x2', type: 'x', pos: 60 }, { id: 'm', type: 'y', num: 2 }] })
                    await p.page.evaluate((way) => {
                        let { thr } = window.vm.$refs
                        let hit = () => {
                            window.__hits = (window.__hits || 0) + 1
                            if (window.__hits > 1) {
                                return
                            }
                            ({
                                close: () => window.vm.$set(window.vm.opt, 'useSlice', false),
                                remove: () => {
                                    window.vm.show = false
                                },
                                destroy: () => thr.$destroy(),
                                clear: () => thr.getInst().setSlices([]),
                            })[way]()
                        }
                        thr.$on('change-slices', hit)
                        thr.$on('change-slice-panel', hit)
                    }, way)
                    await act(p)
                    if (way === 'close' || way === 'remove') {
                        await p.panel.waitFor({ state: 'detached' })
                    }
                    await p.page.mouse.move(400, 300)
                    await p.flush()
                    assert.ok(await p.page.evaluate(() => window.__hits) > 0, name)
                    assert.deepEqual(cur.errs, [], name)
                    if (way === 'clear') { //面板與清單相同
                        assert.deepEqual([await p.order(), (await p.focus()).tag !== 'BODY'], [await p.ids(), true], name)
                    }
                    await cur.close()
                    cur = null
                }
            })
        }

        it('[態-8] 拖曳排序已移過鄰列時關閉面板: 視同放開而改變順序, 其後之步驟不拋錯', async function() {
            let p = await open({ slices: xs(3) })
            let [x, y] = await p.down(p.part('x1', 'grip'))
            await p.page.mouse.move(x, y + 80, { steps: 3 })
            await p.takes()
            await p.setOpt({ useSlice: false })
            await p.page.mouse.up()
            await p.flush()
            assert.equal(await p.panel.count(), 0)
            assert.notDeepEqual(await p.ids(), ['x1', 'x2', 'x3'])
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
        })

    })

    describe('使用端於告知中改動清單(4.5、畫-17)', function() {

        //於頁內掛監聽: 元件之change-slices處理函數為fun, 其後掛於getInst()者只記錄, 供比對兩者之次序與內容
        let listen = async(p, fun) => {
            await setFun(p, fun)
            await p.page.evaluate(() => {
                let { thr } = window.vm.$refs
                thr.$on('change-slices', (slices, { done }) => window.__fun(thr.getInst(), slices, done))
                window.__logs = []
                thr.getInst().on('change-slices', (slices, { done }) => window.__logs.push([slices.map((s) => `${s.id}:${s.pos}`).join(' '), done]))
            })
        }
        let logs = (p) => p.page.evaluate(() => window.__logs.splice(0))

        it('[4.5][畫-12] 使用端於@change-slices內取整後寫回: 兩種監聽收到之次序與內容相同, 最後一筆即現況', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x', pos: 20 }] })
            await listen(p, (inst, slices, done) => {
                let v = Math.round(slices[0].pos / 10) * 10
                if (done && v !== slices[0].pos) {
                    inst.updateSlice('a', { pos: v })
                }
            })
            let [x, y] = await p.down(p.mark('a', 'pos'))
            await p.page.mouse.move(x + 67, y)
            await logs(p)
            await p.takes()
            let v = (await p.get('a')).pos
            assert.notEqual(v % 10, 0)
            await p.page.mouse.up()
            let to = Math.round(v / 10) * 10
            assert.deepEqual(await logs(p), [[`a:${v}`, true], [`a:${to}`, true]])
            assert.deepEqual((await p.takes()).changes.map((c) => [`a:${c.slices[0].pos}`, c.done]), [[`a:${v}`, true], [`a:${to}`, true]])
            assert.deepEqual([(await p.get('a')).pos, await p.mark('a', 'pos').getAttribute('aria-valuenow')], [to, String(to)])
        })

        it('[4.5] 使用端每次告知皆再改動而不收斂者: 刪除鈕之操作以說明原因之錯誤結束, 頁面不停住, 其後之操作照常', async function() {
            let p = await open({ slices: xs(2) })
            await listen(p, (inst) => {
                if (window.__stop !== true) {
                    window.__n = (window.__n || 0) + 1
                    inst.updateSlice('x2', { pos: 10 + window.__n % 50 })
                }
            })
            await p.btn('x1', 'remove').click()
            await p.flush()
            let errs = cur.errs.splice(0) //取出, 其後之錯誤仍由afterEach斷言
            assert.deepEqual(errs.map((v) => v.replace(/^\[[^\]]*\] (Error: )?/, '').split('\n')[0]), ['change-slices: listeners keep causing the event, stopped after 100 times in one call'])
            assert.equal(await p.page.evaluate(() => window.__n), 100)
            await p.page.evaluate(() => {
                window.__stop = true
            })
            await p.takes()
            await p.btn('x2', 'visible').click()
            assert.deepEqual((await p.takes()).changes.map((c) => [c.done, c.slices.length, c.slices[0].visible]), [[true, 1, false]])
        })

        it('[畫-17] 刪除、拆開、套用至全部之告知中另有改動者不提供復原, 該改動不會被還原; 沒有另改者照常提供', async function() {
            for (let way of ['remove', 'explode', 'applyAll']) {
                for (let isEdit of [true, false]) {
                    let p = await open({ slices: [{ id: 'm', type: 'x', num: 2, lineWidth: 3 }, { id: 'z', type: 'y', pos: 5 }] })
                    await listen(p, isEdit ? (inst) => inst.updateSlice('z', { name: 'kept' }) : () => {})
                    if (way === 'remove') {
                        await p.btn('m', 'remove').click()
                    }
                    else {
                        await p.btn('m', 'edit').click()
                        await p.page.getByRole('button', { name: way === 'explode' ? 'Break into single slices' : 'Apply lines to all slices' }).click()
                    }
                    await p.flush()
                    assert.equal((await p.get('z')).name === 'kept', isEdit, way)
                    assert.equal(await p.page.locator('[data-part="undo"] button').count(), isEdit ? 0 : 1, `${way} ${isEdit}`)
                    await cur.close()
                    cur = null
                }
            }
        })

        it('[畫-17][態-10] 更換文字表而名稱皆不變者, 復原列仍在且可復原', async function() {
            let p = await open({ slices: xs(2) })
            let undo = p.page.locator('[data-part="undo"] button')
            await p.btn('x1', 'remove').click()
            assert.equal(await undo.count(), 1)
            await p.setOpt({ sliceTexts: { head: 'Planes' } })
            assert.equal(await p.page.locator('.w-threejs-slice-head-text').textContent(), 'Planes')
            await undo.click()
            assert.deepEqual(await p.ids(), ['x1', 'x2'])
        })

        it('[畫-20] 以顯示圖示隱藏有警告之剖面後更換模型, 不留舊模型之警告圖示', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'y' }] }, { items: [['open', '#6af']] })
            let warn = p.row('a').locator('.w-threejs-slice-warn')
            await warn.waitFor()
            await p.btn('a', 'visible').click()
            await p.flush()
            assert.equal(await warn.count(), 1) //仍為同一模型
            await p.setOpt({ items: [{ url: '/a.stl', name: 'a', color: '#6af' }] })
            assert.deepEqual(await p.page.evaluate(() => window.vm.$refs.thr.getInst().getSliceBounds().x), [0, 100])
            await p.flush()
            assert.equal(await warn.count(), 0)
        })

    })

    describe('手勢之中斷與多指(畫-12、畫-21、畫-27)', function() {

        //touch, 以瀏覽器協定送出真觸控, 每步之後等兩幀; points為[識別, x, y], 放開者只給要放開之點
        let genTouch = async(p) => {
            let cdp = await p.page.context().newCDPSession(p.page)
            return async(type, ...points) => {
                await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) })
                await p.flush()
            }
        }

        //openRange, 展開編輯區並取得線寬滑桿; 回傳其各比例處之座標
        let openRange = async(p, id = 'a') => {
            await p.btn(id, 'edit').click()
            let range = p.page.locator('.w-threejs-slice-editor input[type="range"][aria-label="Intersection lines Line width"]')
            await range.scrollIntoViewIfNeeded()
            let r = await p.rect(range)
            return { range, at: (k) => [r.left + r.width * k, r.y] }
        }

        //loseUp, 使頁面收不到下一次放開, 同於視窗外放開
        let loseUp = (p) => p.page.evaluate(() => {
            window.__lose = true
        })

        //blurWindow, 焦點移入內嵌頁框, 視窗收到真正之blur; 其後焦點移至面板外之輸入欄並記錄該欄收到之按鍵
        let blurWindow = (p) => p.page.evaluate(() => {
            let frame = document.createElement('iframe')
            frame.srcdoc = '<input>'
            let input = document.createElement('input')
            input.id = 'other'
            document.body.append(frame, input)
            window.__blurs = 0
            window.addEventListener('blur', () => window.__blurs++)
            frame.focus()
            return new Promise((resolve) => requestAnimationFrame(() => {
                window.__keys = []
                input.addEventListener('keydown', (e) => window.__keys.push([e.key, e.defaultPrevented]))
                input.focus()
                resolve(window.__blurs)
            }))
        })

        it('[畫-21] 滑桿之觸控被系統取消者還原為按下前之值, 只送一次done為true', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            let { range, at } = await openRange(p)
            let touch = await genTouch(p)
            let v = (await p.get('a')).lineWidth
            await p.takes()
            await touch('touchStart', [0, ...at(0.4)])
            for (let k of [0.5, 0.6, 0.7]) {
                await touch('touchMove', [0, ...at(k)])
            }
            let { changes } = await p.takes()
            assert.ok(changes.length > 0 && changes.every((c) => !c.done))
            assert.notEqual((await p.get('a')).lineWidth, v)
            await touch('touchCancel')
            assert.equal((await p.get('a')).lineWidth, v)
            assert.deepEqual((await p.takes()).changes.map((c) => [c.done, c.slices[0].lineWidth]), [[true, v]])
            assert.equal(await range.inputValue(), String(v))

            //其後之滑鼠操作照常
            await p.page.mouse.click(...at(0.8))
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [false, true])
        })

        it('[畫-21] 滑桿以一指拖曳時, 另一指於他處按下與放開不影響; 該指放開時才送done為true', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            let { at } = await openRange(p)
            let touch = await genTouch(p)
            await p.takes()
            let other = [1, 690, 520]
            await touch('touchStart', [0, ...at(0.4)])
            await touch('touchMove', [0, ...at(0.5)])
            await touch('touchStart', [0, ...at(0.5)], other)
            await touch('touchEnd', other)
            let { changes } = await p.takes()
            assert.ok(changes.length > 0 && changes.every((c) => !c.done), JSON.stringify(changes.map((c) => c.done)))
            await touch('touchMove', [0, ...at(0.7)])
            changes = (await p.takes()).changes
            assert.ok(changes.length > 0 && changes.every((c) => !c.done), JSON.stringify(changes.map((c) => c.done)))
            await touch('touchEnd', [0, ...at(0.7)])
            assert.deepEqual((await p.takes()).changes.map((c) => c.done), [true])
        })

        for (let kind of ['range', 'mark', 'width']) {
            it(`[畫-21][畫-27] 拖曳${{ range: '滑桿', mark: '位置標記', width: '寬度把手' }[kind]}途中視窗失焦而收不到放開者: 他處之Esc照常送達, 下一次無按鍵之移動即結束`, async function() {
                let p = await open({ slices: [{ id: 'a', type: 'x' }] })
                let [x, y] = kind === 'range' ? (await openRange(p)).at(0.4) : Object.values(await p.rect(kind === 'mark' ? p.mark('a', 'pos') : p.page.getByRole('separator'))).slice(-2)
                await p.page.mouse.move(x, y)
                await p.page.mouse.down()
                await p.page.mouse.move(x + 40, y, { steps: 2 })
                await p.takes()
                let old = [await p.get('a'), (await p.rect(p.panel)).width]
                assert.equal(await blurWindow(p), 1)
                await p.press('Escape')
                assert.deepEqual(await p.page.evaluate(() => window.__keys), [['Escape', false]])
                assert.deepEqual([await p.get('a'), (await p.rect(p.panel)).width], old)
                assert.deepEqual((await p.takes()), { changes: [], panels: [] })
                await loseUp(p)
                await p.page.mouse.up()
                await p.page.mouse.move(x + 41, y + 1)
                let { changes, panels } = await p.takes()
                assert.deepEqual([changes.map((c) => c.done), panels.length], kind === 'width' ? [[], 1] : [[true], 0])
                await p.page.mouse.move(x + 90, y)
                assert.deepEqual([await p.get('a'), (await p.rect(p.panel)).width], old)
                assert.deepEqual((await p.takes()), { changes: [], panels: [] })
            })
        }

        it('[畫-21] 滑桿收不到放開者, 下一次按下時先結束前一次, 新的拖曳照常', async function() {
            let p = await open({ slices: [{ id: 'a', type: 'x' }] })
            let { at } = await openRange(p)
            await p.page.mouse.move(...at(0.4))
            await p.page.mouse.down()
            await p.page.mouse.move(...at(0.5), { steps: 2 })
            await p.takes()
            await loseUp(p)
            await p.page.mouse.up()
            await p.page.mouse.down()
            let { changes } = await p.takes()
            assert.deepEqual(changes.filter((c) => c.done).length, 1)
            await p.page.mouse.move(...at(0.7), { steps: 2 })
            assert.ok((await p.takes()).changes.every((c) => !c.done))
            let v = (await p.get('a')).lineWidth
            await p.page.mouse.up()
            assert.deepEqual((await p.takes()).changes.map((c) => [c.done, c.slices[0].lineWidth]), [[true, v]])
        })

        it('[畫-27] 按Esc取消拖曳而仍按著者, 再按Esc照常交給列與頁面; 三種拖曳皆同', async function() {
            for (let kind of ['range', 'mark', 'grip']) {
                let p = await open({ slices: xs(2) })
                let loc = kind === 'range' ? (await openRange(p, 'x1')).range : { mark: p.mark('x1', 'pos'), grip: p.part('x1', 'grip') }[kind]
                let [x, y] = await p.down(loc)
                await p.page.mouse.move(x + 30, y + 30, { steps: 2 })
                let isFocusin = async() => (await p.focus()).id === 'x1' && (await p.focus()).part !== 'row'
                assert.ok(await isFocusin(), kind)
                await p.press('Escape')
                assert.ok(await isFocusin(), `${kind} 第一次只取消拖曳`)
                await p.press('Escape')
                assert.deepEqual([(await p.focus()).id, (await p.focus()).part], ['x1', 'row'], `${kind} 第二次由列處理`)
                await p.page.mouse.up()
                await cur.close()
                cur = null
            }
        })

        it('[畫-12] 拖曳等分之一端途中由程式改變另一端或模型範圍: 以現有之另一端與範圍為界, 不越過; 改為單一或移除者不再作用', async function() {
            let p = await open({ slices: [{ id: 'm', type: 'x', num: 3, from: 20, to: 80 }] })
            let get = async() => {
                let { from, to } = await p.get('m')
                return [from, to]
            }
            let [x, y] = await p.down(p.mark('m', 'from'))
            await p.page.mouse.move(x + 40, y)
            let [v] = await get()
            assert.ok(v > 20 && v < 50, String(v))
            await p.call('updateSlice', 'm', { to: 50 })
            await p.flush()
            await p.page.mouse.move(x + 900, y)
            assert.deepEqual(await get(), [49.9, 50])
            await p.call('updateSlice', 'm', { to: 90 })
            await p.flush()
            await p.page.mouse.move(x + 901, y)
            assert.deepEqual(await get(), [89.9, 90])
            await p.page.mouse.up()
            assert.deepEqual(await get(), [89.9, 90])

            //最後一次移動後由程式改變兩端, 未再移動即放開
            await p.call('updateSlice', 'm', { from: 20, to: 80 })
            await p.flush()
            ;[x, y] = await p.down(p.mark('m', 'from'))
            await p.page.mouse.move(x + 60, y)
            assert.ok((await get())[0] > 30)
            await p.call('updateSlice', 'm', { from: 10, to: 25 })
            await p.page.mouse.up()
            assert.deepEqual(await get(), [24.9, 25])
            await p.call('updateSlice', 'm', { from: 89.9, to: 90 })
            await p.flush()

            //模型變大, 終點以新範圍為界
            ;[x, y] = await p.down(p.mark('m', 'to'), 9)
            await p.page.mouse.move(x + 20, y)
            await p.page.evaluate(() => window.__inst().addMesh({ type: 'stl', url: '/far.stl', name: 'far', color: '#f00' }))
            await p.flush()
            await p.page.mouse.move(x + 900, y)
            assert.deepEqual(await get(), [89.9, 300])

            //途中改為單一剖面, 其後之移動與放開不再作用
            await p.call('updateSlice', 'm', { num: null, pos: 7 })
            await p.flush()
            await p.page.mouse.move(x + 100, y)
            await p.page.mouse.up()
            assert.deepEqual([(await p.get('m')).num ?? null, (await p.get('m')).pos], [null, 7])

            //途中移除
            ;[x, y] = await p.down(p.mark('m', 'pos'))
            await p.page.mouse.move(x + 20, y)
            await p.call('removeSlice', 'm')
            await p.flush()
            await p.page.mouse.move(x + 40, y)
            await p.page.mouse.up()
            assert.deepEqual(await p.slices(), [])
        })

        it('[畫-12] 拖曳等分斜剖面之起點途中由程式改變傾斜軸之高程: 標記仍跟著指標, 不沿用按下時之基準', async function() {
            let p = await open({ slices: [{ id: 'l', type: 'line', num: 3, dip: 60 }] })
            let mark = p.mark('l', 'from')
            let r = await p.rect(mark)
            let [x, y] = await p.down(mark)
            await p.page.mouse.move(x + 60, y)
            near((await p.rect(mark)).x, r.x + 60, 1)
            await p.call('updateSlice', 'l', { z: 38 })
            await p.flush()
            assert.ok(Math.abs((await p.rect(mark)).x - r.x - 60) > 5) //基準已變, 標記隨之移開
            await p.page.mouse.move(x + 80, y)
            near((await p.rect(mark)).x, r.x + 80, 1)
            await p.page.mouse.up()
            near((await p.rect(mark)).x, r.x + 80, 1)
        })

    })

    describe('輸入法組字(畫-15、畫-22、畫-27)', function() {

        //compose, 以瀏覽器協定開始組字; 其後之按鍵帶isComposing為true, 由頁面記錄證明
        let compose = async(p, text) => {
            let cdp = await p.page.context().newCDPSession(p.page)
            await p.page.evaluate(() => {
                window.__composes = []
                window.addEventListener('keydown', (e) => window.__composes.push([e.key, e.isComposing]), true)
            })
            await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
        }
        let tag = (p) => p.page.evaluate(() => [document.activeElement.tagName, document.activeElement.value])

        it('改名欄: 組字中之Esc、Enter、F2與上下鍵不移走焦點、不結束改名, 欄內文字保留', async function() {
            for (let key of ['Escape', 'Enter', 'F2', 'ArrowDown', 'Alt+ArrowDown']) {
                let p = await open({ slices: xs(2) })
                let r = await p.rect(p.part('x1', 'name'))
                await p.page.mouse.dblclick(r.left + 10, r.y)
                await p.page.keyboard.type('ab')
                await compose(p, 'ㄋ')
                assert.deepEqual(await tag(p), ['INPUT', 'abㄋ'], key)
                await p.press(key)
                assert.deepEqual((await p.page.evaluate(() => window.__composes)).at(-1), [key.split('+').at(-1), true])
                await p.flush()
                assert.equal((await tag(p))[0], 'INPUT', key)
                assert.deepEqual(await p.ids(), ['x1', 'x2'], key)
                assert.notEqual((await p.get('x1')).name, 'abㄋ', key)
                await cur.close()
                cur = null
            }
        })

        it('編輯區之名稱欄與數字欄: 組字中之Esc不收起編輯區、不移走焦點, 組字中之Enter不送出', async function() {
            for (let kind of ['text', 'number']) {
                for (let key of ['Escape', 'Enter']) {
                    let p = await open({ slices: xs(2) })
                    await p.btn('x1', 'edit').click()
                    let input = p.page.locator(`.w-threejs-slice-editor input[type="${kind}"]`).first()
                    await input.click({ clickCount: 3 })
                    await p.takes()
                    await compose(p, '7')
                    await p.press(key)
                    assert.deepEqual((await p.page.evaluate(() => window.__composes)).at(-1), [key, true])
                    await p.flush()
                    assert.equal(await p.page.locator('.w-threejs-slice-editor').count(), 1, `${kind} ${key}`)
                    assert.ok(await input.evaluate((e) => e === document.activeElement), `${kind} ${key}`)
                    assert.deepEqual((await p.takes()).changes, [], `${kind} ${key}`)
                    await cur.close()
                    cur = null
                }
            }
        })

    })

    describe('捲軸、寬度把手與焦點之歸屬(畫-5、畫-8、7.4)', function() {

        //edges, 由面板某側往內逐px列出命中者, 合併為[名稱, 起, 迄]
        let edges = (p, side) => p.page.evaluate((side) => {
            let { left, right } = document.querySelector('.w-threejs-slice-panel').getBoundingClientRect()
            let y = document.querySelector('[data-w-threejs-slice-id="x1"]').getBoundingClientRect().top + 6
            let list = document.querySelector('.w-threejs-slice-list')
            let who = (e) => e.closest('.w-threejs-slice-width') ? 'handle' : e.closest('[data-w-threejs-slice-id]') ? 'row' : list.contains(e) ? 'list' : 'bar' //清單區內不屬清單者為捲動面板之捲軸
            let vs = []
            for (let i = 0; i < 24; i++) {
                let name = who(document.elementFromPoint(side === 'left' ? left + i + 0.5 : right - i - 0.5, y))
                if (vs.length > 0 && vs.at(-1)[0] === name) {
                    vs.at(-1)[2] = i + 1
                }
                else {
                    vs.push([name, i, i + 1])
                }
            }
            return vs
        }, side)

        it('[畫-5][畫-8] 捲軸與寬度把手各自完整可按: 把手命中寬12px, 捲軸不被其蓋住; 左右停駐之列寬相同; 寬300時文字不截斷', async function() {
            let widths = {}
            for (let position of ['top-left', 'top-right']) {
                for (let width of [300, 420, 600]) {
                    let p = await open({ slices: xs(20), slicePanelPosition: position, slicePanelWidth: width }, { width: 900, height: 420, isBar: true })
                    let at = `${position} ${width}`
                    let isLeft = position === 'top-left'
                    let [handle, bar] = [await edges(p, isLeft ? 'right' : 'left'), await edges(p, 'right')]
                    assert.deepEqual([handle[0][0], handle[0][2] >= 12 && handle[0][2] <= 13], ['handle', true], `${at} ${JSON.stringify(handle)}`)
                    let hit = bar.find((v) => v[0] === 'bar')
                    assert.ok(hit && hit[2] - hit[1] >= 8, `${at} ${JSON.stringify(bar)}`)
                    assert.ok(bar.some((v) => v[0] === 'row' && v[1] >= hit[2]), `${at} ${JSON.stringify(bar)}`)
                    widths[at] = (await p.rect(p.row('x1'))).width
                    let cuts = await p.panel.evaluate((e) => [...e.querySelectorAll('.w-threejs-slice-group-text, .w-threejs-slice-name, .w-threejs-slice-head-text')].filter((v) => v.scrollWidth > v.clientWidth).length)
                    assert.equal(cuts, 0, at)
                    await cur.close()
                    cur = null
                }
            }
            for (let width of [300, 420, 600]) {
                assert.equal(widths[`top-left ${width}`], width - 26)
                assert.equal(widths[`top-right ${width}`], width - 26)
            }
        })

        for (let position of ['top-left', 'top-right']) {
            it(`[畫-5][畫-8] 停駐${position === 'top-left' ? '左' : '右'}側: 以滑鼠拖曳捲軸可捲動清單而不改變寬度; 把手上之滾輪亦捲動清單, 到底後不再攔截; 按住Ctrl者不捲`, async function() {
                let p = await open({ slices: xs(20), slicePanelPosition: position }, { width: 900, height: 420, isBar: true })
                let isLeft = position === 'top-left'
                let top = async() => (await p.rect(p.page.locator('.w-threejs-slice-list'))).top
                let t0 = await top()
                let { right, top: panelTop, width } = await p.rect(p.panel)
                let x = right - (isLeft ? 12 : 0) - 4.5
                let y = panelTop + 38 + 12
                await p.page.mouse.move(x, y)
                await p.flush()
                await p.page.mouse.down()
                await p.flush()
                for (let i = 1; i <= 5; i++) {
                    await p.page.mouse.move(x, y + i * 12)
                    await p.flush()
                }
                await p.page.mouse.up()
                await p.flush()
                let t1 = await top()
                assert.ok(t1 < t0 - 60, `${t0} ${t1}`)
                assert.equal((await p.rect(p.panel)).width, width)
                assert.deepEqual(await p.takes(), { changes: [], panels: [] })

                //把手上之滾輪
                let r = await p.rect(p.page.getByRole('separator'))
                await p.page.evaluate(() => {
                    window.__wheels = []
                    window.addEventListener('wheel', (e) => window.__wheels.push(e.defaultPrevented))
                })
                await p.page.mouse.move(r.x, r.y)
                let wheel = async(d) => {
                    let n = await p.page.evaluate(() => window.__wheels.length)
                    await p.page.mouse.wheel(0, d)
                    await p.page.waitForFunction((n) => window.__wheels.length > n, n)
                    await p.flush()
                    return p.page.evaluate(() => window.__wheels.at(-1))
                }
                assert.equal(await wheel(-60), true)
                near(await top(), t1 + 60, 1)
                await p.page.keyboard.down('Control')
                await wheel(-20)
                await p.page.keyboard.up('Control')
                near(await top(), t1 + 60, 1)
                assert.equal(await wheel(9999), true)
                let end = await top()
                assert.ok(end < t1, `${end} ${t1}`)
                near((await p.rect(p.page.locator('.w-threejs-slice-list'))).bottom, (await p.rect(p.panel)).bottom, 1)
                assert.equal(await wheel(60), false)
                assert.equal(await top(), end)
            })
        }

        it('[7.4] 確認顏色後使用端於告知中改動清單: 該列已移除者焦點移至同位置之列, 無列者移至群組之新增鈕, 仍在者回到色塊; 面板已關閉者不拋錯', async function() {
            for (let [fun, want] of [
                [(inst) => inst.removeSlice('x1'), { id: 'x2', part: 'row' }],
                [(inst) => inst.setSlices([]), { group: 'x', part: 'add' }],
                [() => {}, { id: 'x1', key: 'lineColor' }],
                [() => window.vm.$set(window.vm.opt, 'useSlice', false), { tag: 'BODY' }],
            ]) {
                let p = await open({ slices: xs(2) }, { height: 720 })
                await p.btn('x1', 'edit').click()
                await setFun(p, fun)
                await p.page.evaluate(() => {
                    let { thr } = window.vm.$refs
                    thr.$once('change-slices', () => window.__fun(thr.getInst()))
                })
                let trigger = p.page.locator('[data-key="lineColor"] [tabindex="0"]')
                await trigger.scrollIntoViewIfNeeded()
                await trigger.click()
                let pop = p.page.locator('.WPopperFix[state="opened"]')
                await pop.waitFor()
                let input = pop.locator('input[aria-label="HEX"]')
                await input.click({ clickCount: 3 })
                await p.page.keyboard.type('#336699')
                await p.press('Tab')
                await p.page.getByRole('button', { name: 'Confirm' }).click()
                await p.page.waitForFunction(() => !document.querySelector('.WPopperFix[state="opened"]'))
                if (want.tag) {
                    await p.panel.waitFor({ state: 'detached' })
                }
                await p.flush()
                let f = await p.focus()
                assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, f[k]])), want, String(fun))
                await cur.close()
                cur = null
            }
        })

        it('[畫-2][7.4] 沒有剖面選單項(不提供該項, 或選單收起)時以關閉鈕關閉: 焦點移至選單第一項而不落在body', async function() {
            for (let opt of [{ useMenuItemSlice: false }, { useSetting: false }]) {
                let p = await open({ slices: xs(1), ...opt })
                await p.page.locator('[data-part="close"] button').click()
                await p.panel.waitFor({ state: 'detached' })
                let r = await p.page.evaluate(() => {
                    let e = document.activeElement
                    return { tag: e.tagName, isFirst: e === document.querySelector('#app [tabindex="0"]') }
                })
                assert.deepEqual(r, { tag: r.tag, isFirst: true }, `${JSON.stringify(opt)} ${JSON.stringify(r)}`)
                assert.notEqual(r.tag, 'BODY')
                await cur.close()
                cur = null
            }
        })

    })

})
