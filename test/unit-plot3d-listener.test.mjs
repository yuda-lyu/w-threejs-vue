import assert from 'assert/strict'
import evem from 'wsemi/src/evem.mjs'
import createGuard from '../src/js/createGuard.mjs'
import { createPlot, cube, genPanel, loadPlot3d, until } from './tools/plot3dHarness.mjs'
import { genDoc, daPts } from './tools/cmpVtpLoad.mjs'
import { createComp } from './tools/compHarness.mjs'


//規則帳本R12: 事件之監聽者拋錯、於其中銷毀圖台、於其中再呼叫公開方法時, 其後之步驟仍全部做完
//以「每個事件 × 監聽者之行為」為表, 結果一律與監聽者不作任何事之對照相比


let tick = () => new Promise((resolve) => setTimeout(resolve, 0)) //越過全部微任務


//logOf, 執行fun期間印於主控台之內容
let logOf = async(fun) => {
    let logs = []
    let org = console.log
    console.log = (...a) => logs.push(a)
    try {
        await fun()
    }
    finally {
        console.log = org
    }
    return logs
}


describe('createGuard', function() {

    let gen = () => {
        let ev = evem()
        return { ev, steps: [], ...createGuard(ev) }
    }
    let fail = (msg) => () => {
        throw new Error(msg)
    }

    it('不在任何一段內時, 監聽者之錯誤照常拋出; 全部引數皆傳給監聽者', function() {
        let { ev, emit } = gen()
        let got = []
        ev.on('a', (...a) => got.push(a))
        emit('a', 1, { b: 2 })
        assert.deepEqual(got, [[1, { b: 2 }]])
        ev.on('a', fail('x'))
        assert.throws(() => emit('a'), { message: 'x' })
    })

    it('同一事件有多個監聽者時, 前者拋錯者其後者照常收到同樣之引數, 之後拋出第一個錯誤; 在一段之內外皆同', function() {
        let { ev, emit, guard, steps } = gen()
        let got = []
        ev.on('a', (...a) => got.push(['1', ...a]))
        ev.on('a', fail('first'))
        ev.once('a', (...a) => got.push(['2', ...a]))
        ev.on('a', fail('second'))
        ev.on('a', (...a) => got.push(['3', ...a]))
        assert.throws(() => emit('a', 5, 6), { message: 'first' })
        assert.deepEqual(got, [['1', 5, 6], ['2', 5, 6], ['3', 5, 6]])
        got.length = 0
        assert.throws(() => guard(() => {
            emit('a', 7)
            steps.push(1)
        }), { message: 'first' })
        assert.deepEqual([got, steps], [[['1', 7], ['3', 7]], [1]]) //once者只一次
    })

    it('監聽者回傳之Promise被拒絕者仍為未處理之拒絕, 不吞掉亦不視為同步之錯誤', async function() {
        let { ev, emit } = gen()
        let errs = []
        let olds = process.listeners('unhandledRejection')
        process.removeAllListeners('unhandledRejection')
        process.on('unhandledRejection', (err) => errs.push(err.message))
        try {
            ev.on('a', async() => {
                throw new Error('async')
            })
            emit('a')
            await until(() => errs.length > 0, 'unhandledRejection')
            assert.deepEqual(errs, ['async'])
        }
        finally {
            process.removeAllListeners('unhandledRejection')
            olds.forEach((fun) => process.on('unhandledRejection', fun))
        }
    })

    it('guard: 監聽者拋錯者其後之步驟仍全部做完, 之後拋出第一個錯誤; 沒有錯誤者不拋', function() {
        let { ev, emit, guard, steps } = gen()
        ev.on('a', fail('first'))
        ev.on('b', fail('second'))
        assert.throws(() => guard(() => {
            steps.push(1)
            emit('a')
            steps.push(2)
            emit('b')
            steps.push(3)
        }), { message: 'first' })
        assert.deepEqual(steps, [1, 2, 3])
        guard(() => steps.push(4))
        assert.deepEqual(steps, [1, 2, 3, 4])
        assert.throws(() => emit('a'), { message: 'first' }) //該段結束後回到照常拋出
    })

    it('guard: 步驟本身拋錯者停在該處, 先前已有監聽者之錯誤者仍以其為先; 其後照常使用', function() {
        let { ev, emit, guard, steps } = gen()
        ev.on('a', fail('listener'))
        assert.throws(() => guard(() => {
            steps.push(1)
            fail('step')()
            steps.push(2)
        }), { message: 'step' })
        assert.throws(() => guard(() => {
            emit('a')
            fail('step')()
        }), { message: 'listener' })
        assert.deepEqual(steps, [1])
        assert.throws(() => emit('a'), { message: 'listener' })
    })

    it('guard: 給予先前已收集之錯誤者, 做完後拋出其第一個', function() {
        let { ev, emit, guard, steps } = gen()
        ev.on('a', fail('new'))
        assert.throws(() => guard(() => {
            emit('a')
            steps.push(1)
        }, [new Error('old')]), { message: 'old' })
        assert.throws(() => guard(() => steps.push(2), [new Error('old')]), { message: 'old' })
        assert.deepEqual(steps, [1, 2])
    })

    it('guard: 監聽者拋出undefined者亦視為拋錯', function() {
        let { ev, emit, guard } = gen()
        let reason = {}
        ev.on('a', () => {
            throw undefined // eslint-disable-line no-throw-literal
        })
        try {
            guard(() => emit('a'))
        }
        catch (err) {
            reason = err
        }
        assert.equal(reason, undefined)
    })

    it('監聽者內再呼叫之一段: 其錯誤交給該監聽者, 接住者不影響外層; 外層其後之發送仍屬外層', function() {
        let { ev, emit, guard, steps } = gen()
        let caught = []
        ev.on('inner', fail('inner'))
        ev.on('late', fail('late'))
        ev.on('outer', () => {
            for (let fun of [() => guard(() => emit('inner')), () => emit('inner')]) {
                try {
                    fun()
                }
                catch (err) {
                    caught.push(err.message)
                }
            }
        })
        guard(() => {
            emit('outer')
            steps.push(1)
        })
        assert.deepEqual([caught, steps], [['inner', 'inner'], [1]])
        assert.throws(() => guard(() => {
            emit('outer')
            emit('late')
            steps.push(2)
        }), { message: 'late' })
        assert.deepEqual(steps, [1, 2])
    })

    it('call: 使用端之函數於一段步驟內拋錯者只收集, 段外照常拋出', function() {
        let { call, guard, steps } = gen()
        assert.throws(() => call(fail('x')), { message: 'x' })
        assert.throws(() => guard(() => {
            call(fail('x'))
            steps.push(1)
        }), { message: 'x' })
        assert.deepEqual(steps, [1])
    })

    it('collect: 監聽者之錯誤加入清單而不拋, 步驟本身之錯誤照拋', function() {
        let { ev, emit, collect, steps } = gen()
        ev.on('a', fail('x'))
        let list = []
        collect(() => {
            emit('a')
            steps.push(1)
        }, list)
        assert.deepEqual([list.map((err) => err.message), steps], [['x'], [1]])
        assert.throws(() => collect(fail('step'), list), { message: 'step' })
        assert.equal(list.length, 1)
        assert.throws(() => emit('a'), { message: 'x' }) //結束後不再收集
    })

})


describe('plot3d 之監聽者(Node替身)', function() {

    let genVtp = (name, pts) => ({ type: 'vtp', name, color: '#0000ff', url: `data:application/xml;base64,${Buffer.from(genDoc({ pts: daPts(pts) })).toString('base64')}` })
    let item = (name) => ({ ...cube(), name })
    let far = (name) => genVtp(name, '5 5 5 9 5 5 9 9 5 5 9 9')
    let part = (name) => genVtp(name, '0 0 0 1 0 0 1 1 0 0 nan 0') //剔除一個三角形, 發warn
    let bad = (name) => ({ type: 'vtp', name, url: `data:application/xml;base64,${Buffer.from('<html></html>').toString('base64')}` })
    let items = () => [item('a'), far('b')]

    //ops, [事件, 觸發該事件之操作, { opt, base, reject }]; base為掛上監聽者前之準備, reject為操作本身應拋出之錯誤訊息
    let click = (p) => {
        p.lookAtMesh()
        p.pointer('pointerdown')
        p.pointer('pointerup')
    }
    let ops = [
        ['prog', 'addMesh', (p) => p.ev.addMesh(far('n'))],
        ['prog', 'setMeshs', (p) => p.ev.setMeshs([far('n')])],
        ['error', 'addMesh失敗', (p) => p.ev.addMesh(bad('n')), { reject: 'invalid vtp: must be a VTKFile of type PolyData' }],
        ['error', 'addMeshs部分失敗', (p) => p.ev.addMeshs([bad('n'), far('m'), bad('k')])],
        ['error', 'setMeshs部分失敗', (p) => p.ev.setMeshs([bad('n'), far('m')])],
        ['warn', 'addMesh', (p) => p.ev.addMesh(part('n'))],
        ['warn', 'addMeshs', (p) => p.ev.addMeshs([part('n'), part('m')])],
        ['warn', '不封閉模型之剖面', (p) => {
            p.ev.setOptSlices([{ id: 's', type: 'x', pos: 6 }])
            p.ev.render()
        }],
        ['mesh-change', 'addMesh', (p) => p.ev.addMesh(far('n'))],
        ['mesh-change', 'addMeshs', (p) => p.ev.addMeshs([bad('n'), part('m')])],
        ['mesh-change', 'setMeshs', (p) => p.ev.setMeshs([far('n')])],
        ['mesh-change', 'cleanMeshs', (p) => p.ev.cleanMeshs()],
        ['mesh-change', 'setMeshVisible', (p) => p.ev.setMeshVisible(1, false)],
        ['mesh-change', 'setMeshColor', (p) => p.ev.setMeshColor(1, '#00ff00')],
        ['mesh-change', 'setMeshLabelText', (p) => p.ev.setMeshLabelText(1, 'T')],
        ['mesh-change', 'setMeshLabelVisible', (p) => p.ev.setMeshLabelVisible(1, false)],
        ['mesh-change', 'setMeshLabelTextColor', (p) => p.ev.setMeshLabelTextColor(1, 'red')],
        ['change-view-angle', 'setCameraViewAngle', (p) => p.ev.setCameraViewAngle(10, 20)],
        ['change-view-angle', 'setCameraAzimuthAngle', (p) => p.ev.setCameraAzimuthAngle(10)],
        ['change-view-angle', 'resetView', (p) => p.ev.resetView(), { base: (p) => p.ev.setCameraViewAngle(10, 20) }],
        ['change-view-angle', '自動旋轉之一格', (p) => p.frame(), { opt: { useAutoRotate: true } }],
        ['config-change', 'setUseAxis', (p) => p.ev.setUseAxis(false)],
        ['config-change', 'setUseHelperGrid', (p) => p.ev.setUseHelperGrid(false)],
        ['config-change', 'setUseHelperAxes', (p) => p.ev.setUseHelperAxes(false)],
        ['config-change', 'setUseAutoRotate', (p) => p.ev.setUseAutoRotate(true)],
        ['config-change', 'setCameraType', (p) => p.ev.setCameraType('orthographic')],
        ['config-change', '批次更新', (p) => {
            p.ev.beginBatchUpdate()
            try {
                p.ev.setUseAxis(false)
            }
            finally {
                p.ev.endBatchUpdate()
            }
        }],
        ['click-mesh', '點選', click],
        ['change-slices', 'addSlice', (p) => p.ev.addSlice({ id: 's', type: 'x', pos: 0 })],
        ['change-slices', 'updateSlice', (p) => p.ev.updateSlice('s', { pos: 0.5 }), { base: (p) => p.ev.setOptSlices([{ id: 's', type: 'x', pos: 0 }]) }],
        ['change-slices', 'removeSlice', (p) => p.ev.removeSlice('s'), { base: (p) => p.ev.setOptSlices([{ id: 's', type: 'x', pos: 0 }]) }],
        ['change-slices', 'setSlices', (p) => p.ev.setSlices([{ id: 's', type: 'line', num: 3 }])],
    ]

    //run, 以監聽者handler執行一項操作; 回傳操作拋出之錯誤、印於主控台者、各事件之次數與其後之狀態
    let run = async([name, , fun, { opt = {}, base = () => {} } = {}], handler) => {
        let p = await createPlot({ useAxis: true, logDetail: true, ...opt }, { items: items() })
        base(p)
        await tick()
        let counts = {}
        for (let key of ['prog', 'error', 'warn', 'mesh-change', 'change-view-angle', 'config-change', 'click-mesh', 'change-slices', 'dispose']) {
            p.ev.on(key, () => {
                counts[key] = (counts[key] || 0) + 1
            })
        }
        let n = 0
        p.ev.on(name, (...a) => handler(p, ++n, ...a))
        let err = null
        let logs = await logOf(async() => {
            try {
                await fun(p)
            }
            catch (e) {
                err = e
            }
            await tick()
        })
        return { p, err, logs: logs.map((a) => a.map((v) => v instanceof Error ? v.message : v)), counts: { ...counts }, n }
    }

    //read, 場景、相機、控制器、模型、剖面之狀態
    let read = (p) => ({ ...p.signature(), infor: p.ev.getMeshsInfor(), slices: p.ev.getSlices() })

    //residue, 銷毀後之殘留: 畫布與標註層之DOM、其監聽、是否已釋放, 以及再執行一格時所登記之下一格
    let residue = (p) => {
        let { raf } = globalThis.__plot3dFakes
        let n = raf.length
        p.frame()
        return {
            children: p.panel.children.length,
            listeners: p.renderer.domElement.countListeners() + p.rendererLabels.domElement.countListeners(),
            disposed: p.renderer.disposed,
            raf: raf.length - n,
            controls: p.controls().disposed === true,
        }
    }
    let none = { children: 0, listeners: 0, disposed: true, raf: 0, controls: true }

    //same, 比對read之結果; 內容多, 不同時只列出各鍵之前三處
    let same = (got, want) => {
        let diffs = []
        for (let key of Object.keys(want)) {
            let [a, b] = [got[key], want[key]].map((v) => [v].flat().map((x) => JSON.stringify(x)))
            let ds = Array.from({ length: Math.max(a.length, b.length) }, (v, i) => i).filter((i) => a[i] !== b[i])
            diffs.push(...ds.slice(0, 3).map((i) => `${key}[${i}] got ${String(a[i]).slice(0, 150)} want ${String(b[i]).slice(0, 150)}`))
        }
        assert.ok(diffs.length === 0, diffs.join('\n'))
    }

    //載入類方法於監聽者拋錯時, 比照其他錯誤另發一次error並reject
    let isLoad = (label) => /^(addMeshs?|setMeshs)(?![A-Z])/.test(label)

    it('全部事件皆在表內', async function() {
        let names = new Set(ops.map((op) => op[0]))
        assert.deepEqual([...names].sort(), ['change-slices', 'change-view-angle', 'click-mesh', 'config-change', 'error', 'mesh-change', 'prog', 'warn']) //init、dispose另列
    })

    for (let op of ops) {
        let [name, label, , { reject = null } = {}] = op

        it(`[R12] ${name}(${label}) 之監聽者拋錯: 其後之步驟全部做完, 狀態與各事件之次數同未拋錯者, 之後拋出第一個錯誤`, async function() {
            let ref = await run(op, () => {})
            assert.ok(ref.n > 0, '須有發出該事件')
            assert.equal(ref.err === null ? null : ref.err.message, reject)
            assert.deepEqual(ref.logs, [])
            let want = read(ref.p)
            ref.p.ev.dispose()

            let got = await run(op, (p, n) => {
                throw new Error(`listener ${n}`)
            })
            let nError = (ref.counts.error || 0) + (isLoad(label) && name !== 'prog' && reject === null ? 1 : 0)
            assert.deepEqual({ error: 0, ...got.counts }, { ...ref.counts, error: nError })
            if (name === 'prog') { //下載途中沒有可接錯誤之呼叫端, 故印出, 該檔照常載入
                assert.deepEqual([got.err, got.logs.length > 0, got.logs[0]], [null, true, ['w-threejs-vue: a listener of prog failed', 'listener 1']])
            }
            else if (label === '自動旋轉之一格') { //由動畫執行, 同上
                assert.deepEqual([got.err, got.logs], [null, [['w-threejs-vue: failed to update a frame', 'listener 1']]])
            }
            else {
                assert.equal(got.err.message, reject === null ? 'listener 1' : reject)
                assert.deepEqual(got.logs, [])
            }
            same(read(got.p), want)

            //其後之操作照常
            got.p.ev.off(name)
            await got.p.ev.addMesh(item('z'))
            assert.equal(got.p.ev.getMeshsInfor().at(-1).labelText, 'z')
            got.p.ev.dispose()
            assert.deepEqual(residue(got.p), none)
        })

        it(`[R12] ${name}(${label}) 之監聽者內銷毀圖台: 不拋錯, 無殘留`, async function() {
            let got = await run(op, (p) => p.ev.dispose())
            assert.ok(got.n > 0)
            assert.deepEqual([got.err === null ? null : got.err.message, got.logs], [name === 'error' ? reject : null, []])
            assert.equal(got.counts.dispose, 1)
            assert.deepEqual(residue(got.p), none)
        })

        it(`[R12] ${name}(${label}) 之監聽者內再呼叫公開方法: 結果同${name === 'prog' ? '操作前' : '操作完成後'}即呼叫者`, async function() {
            let more = (p) => {
                p.ev.setMeshColor(0, '#123456')
                p.ev.setAxisXTickNum(5)
                p.ev.resetView()
                p.ev.setSlices([{ id: 't', type: 'y', pos: 0 }])
            }
            let ref = null
            if (name === 'prog') { //下載途中模型尚未更換
                ref = await run([name, label, (p) => {
                    more(p)
                    return op[2](p)
                }, op[3]], () => {})
            }
            else {
                ref = await run(op, () => {})
                more(ref.p)
                await tick()
            }
            let want = read(ref.p)
            ref.p.ev.dispose()
            let got = await run(op, (p, n) => {
                if (n === 1) {
                    more(p)
                }
            })
            assert.equal(got.err === null ? null : got.err.message, reject)
            assert.deepEqual(got.logs, [])
            same(read(got.p), want)
            got.p.ev.dispose()
            assert.deepEqual(residue(got.p), none)
        })

    }

    it('[R12] 監聽者內再呼叫之方法, 其事件之監聽者拋錯者交給該監聽者, 不混入外層之操作', async function() {
        let p = await createPlot({}, { items: items() })
        let caught = []
        p.ev.on('mesh-change', () => {
            throw new Error('mesh')
        })
        p.ev.on('config-change', () => {
            assert.throws(() => p.ev.setMeshColor(0, '#00ff00'), { message: 'mesh' })
            caught.push(1)
        })
        p.ev.setUseAxis(true)
        assert.deepEqual(caught, [1])
        p.ev.dispose()
    })

    it('[R12] dispose之監聽者拋錯: 動畫、繪圖資源、畫布、監聽皆清除, 之後拋出該錯誤; 再次呼叫不動作', async function() {
        let p = await createPlot({ useAxis: true, useLightPoint: true }, { items: items() })
        p.ev.addSlice({ type: 'x', pos: 0 })
        p.ev.render()
        let { scene } = p.renderer
        let live = new Set()
        scene.traverse((o) => {
            for (let r of [o.geometry, ...[o.material].flat()]) {
                if (r) {
                    live.add(r)
                    r.addEventListener('dispose', () => live.delete(r))
                }
            }
        })
        assert.ok(live.size > 10)
        let { rafCanceled } = globalThis.__plot3dFakes
        let nCanceled = rafCanceled.length
        let n = 0
        p.ev.on('dispose', () => {
            n++
            throw new Error('listener')
        })
        assert.throws(() => p.ev.dispose(), { message: 'listener' })
        assert.deepEqual(residue(p), none)
        assert.equal(live.size, 0)
        assert.equal(rafCanceled.length, nCanceled + 1)
        assert.equal(scene.children.length, 0)
        p.ev.dispose()
        assert.equal(n, 1)
        assert.deepEqual(residue(p), none)
    })

    it('[R12] dispose之監聽者內再次銷毀或呼叫公開方法: 只銷毀一次, 不拋錯, 無殘留', async function() {
        for (let fun of [(p) => p.ev.dispose(), (p) => p.ev.resetView(), (p) => p.ev.setMeshColor(0, '#00ff00'), (p) => p.ev.render(), (p) => p.ev.addMesh(item('n')), (p) => p.ev.setUseAxis(true)]) {
            let p = await createPlot({}, { items: items() })
            let n = 0
            p.ev.on('dispose', () => {
                n++
                fun(p)
            })
            p.ev.dispose()
            await tick()
            assert.equal(n, 1)
            assert.deepEqual(residue(p), none)
        }
    })

    describe('初始化期間', function() {

        //open, 建立圖台並於初始化完成前掛上監聽者; 依序記錄各事件
        let open = async(name, handler, its = [item('a'), bad('b'), part('c')]) => {
            let plot3d = await loadPlot3d()
            let reg = globalThis.__plot3dFakes
            let [nRaf, panel] = [reg.raf.length, genPanel()]
            let ev = await plot3d(its, { domPanel: panel, useAxis: true })
            let evs = []
            for (let key of ['mesh-change', 'change-view-angle', 'init', 'error', 'warn', 'dispose']) {
                ev.on(key, (msg) => evs.push(key === 'error' ? `error ${msg.message}` : key))
            }
            let p = { ev, panel, renderer: reg.webgl.at(-1), rendererLabels: reg.css2d.at(-1), controls: () => reg.controls.at(-1), frame: () => reg.raf[nRaf]() }
            ev.on(name, () => handler(p))
            await until(() => ev.getReady() || p.renderer.disposed, 'ready')
            await tick()
            await tick()
            return { p, evs: [...evs] } //其後之銷毀不計
        }
        let texts = (p) => {
            let r = []
            p.renderer.scene.traverse((o) => {
                if (o.isCSS2DObject) {
                    r.push(o.element.textContent)
                }
            })
            return r.sort()
        }
        let errBad = 'error invalid vtp: must be a VTKFile of type PolyData'

        for (let name of ['change-view-angle', 'mesh-change', 'init', 'warn']) {

            it(`[R12] ${name}之監聽者拋錯: 正規化、標註、座標軸、init與補發之提示皆照常, 之後以error告知該錯誤`, async function() {
                let ref = await open(name, () => {})
                assert.deepEqual(ref.evs.filter((v) => v === 'init').length, 1)
                assert.deepEqual(ref.evs.slice(ref.evs.indexOf('init')), ['init', errBad, 'warn'])
                let want = texts(ref.p)
                ref.p.ev.dispose()
                let n = 0
                let got = await open(name, () => {
                    throw new Error(`listener ${++n}`)
                })
                assert.deepEqual(got.evs, [...ref.evs, 'error listener 1'])
                assert.equal(got.p.ev.getReady(), true)
                assert.deepEqual(texts(got.p), want)
                assert.ok(got.p.renderer.nRender > 0)
                got.p.ev.dispose()
                assert.deepEqual(residue(got.p), none)
            })

        }

        for (let name of ['change-view-angle', 'mesh-change', 'init', 'warn', 'error']) {

            it(`[R12] ${name}之監聽者內銷毀圖台: 不發錯誤, 無殘留, 其後不補發提示`, async function() {
                let got = await open(name, (p) => p.ev.dispose())
                assert.deepEqual(residue(got.p), none)
                let i = got.evs.indexOf('dispose')
                assert.ok(i > 0)
                assert.deepEqual(got.evs.slice(i + 1).filter((v) => v.startsWith('error') || v === 'warn'), [])
            })

            it(`[R12] ${name}之監聽者內再呼叫公開方法: 標註與座標軸只有一份, init發一次`, async function() {
                let ref = await open(name, () => {})
                ref.p.ev.setAxisXTickNum(5)
                ref.p.ev.resetView()
                let want = texts(ref.p)
                ref.p.ev.dispose()
                let isDone = false
                let got = await open(name, ({ ev }) => {
                    if (!isDone) {
                        isDone = true
                        ev.setAxisXTickNum(5)
                        ev.resetView()
                    }
                })
                assert.deepEqual(texts(got.p), want)
                assert.equal(got.evs.filter((v) => v === 'init').length, 1)
                assert.equal(got.evs.filter((v) => v.startsWith('error')).length, 1)
                got.p.ev.dispose()
            })

        }

    })

})


describe('WThreejsVue 之圖台監聽者拋錯(真Vue實例)', function() {

    let k = null
    afterEach(function() {
        if (k) {
            k.vm.$destroy()
            k = null
        }
    })
    let item = (name) => ({ ...cube(), name })
    let open = async() => {
        k = await createComp({ width: 800, height: 600, items: [item('a')] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
    }

    it('[R12] 使用端以getInst()掛於dispose之監聽者拋錯: 元件照常銷毀, 圖台無殘留, 只輸出提示', async function() {
        await open()
        let renderer = globalThis.__plot3dFakes.webgl.at(-1)
        k.vm.getInst().on('dispose', () => {
            throw new Error('listener')
        })
        let logs = await logOf(async() => {
            k.vm.$destroy()
            await k.tick()
        })
        assert.deepEqual(logs, [['w-threejs-vue: a listener of dispose failed', { errType: 'Error' }]])
        assert.deepEqual([k.vm.ev, k.panel.children.length, renderer.disposed], [null, 0, true])
        k = null
    })

    it('[R12] 使用端以getInst()掛於mesh-change之監聽者拋錯: 同次更新之其他設定仍套用, 其後之更新照常', async function() {
        await open()
        k.vm.getInst().on('mesh-change', () => {
            throw new Error('listener')
        })
        let logs = await logOf(() => k.change((opt) => {
            opt.items = [item('b')]
            k.Vue.set(opt, 'backgroundColor', '#ff0000')
        }))
        assert.deepEqual(logs, [['w-threejs-vue: failed to replace the models, see the error event', { errType: 'Error' }]])
        assert.deepEqual(k.events.filter((e) => e[0] === 'error').map((e) => e[1].message), ['listener']) //內容由error事件交出
        let { scene } = globalThis.__plot3dFakes.webgl.at(-1)
        assert.equal(scene.background.getHexString(), 'ff0000')
        assert.deepEqual(k.vm.meshs.map((m) => m.labelText), ['b'])
        await logOf(() => k.change((opt) => {
            opt.items = [item('c')]
            k.Vue.set(opt, 'backgroundColor', '#0000ff')
        }))
        assert.equal(scene.background.getHexString(), '0000ff')
        assert.deepEqual(k.vm.meshs.map((m) => m.labelText), ['c'])
    })

})
