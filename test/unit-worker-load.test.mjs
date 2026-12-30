import assert from 'assert/strict'
import crypto from 'crypto'
import v8 from 'v8'
import vm from 'vm'
import { createPlot, cube, until } from './tools/plot3dHarness.mjs'
import { buildCases } from './tools/workerCases.mjs'
import { calcByVtk, cases, genFaces, quiet, sumFaces, zipCases } from './tools/cmpVtpLoad.mjs'
import { installWorker, loadProduct, workers } from './tools/nodeWorker.mjs'
import calcStl from '../src/js/calcStl.mjs'
import calcVtp from '../src/js/calcVtp.mjs'
import createFileServer from './tools/fileServer.mjs'
import createLoadCalc from '../src/js/createLoadCalc.mjs'
import createWorkerRunner, { calcTimeout, createQueue } from '../src/js/createWorkerRunner.mjs'
import { confWorker } from '../src/js/plot3dOpts.mjs'


//載入之背景計算
//規則帳本對應: sgud/rule/rulebook.md 之 R13(載入, 含背景計算之失敗處置)

let NAME = 'unit-worker-load'
let calcs = { stl: calcStl, vtp: calcVtp }


//sig, 型別陣列之型別、長度與雜湊
let sig = (ta) => `${ta.constructor.name}:${ta.length}:${crypto.createHash('sha256').update(new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength)).digest('hex')}`
let sigData = (r) => ({ position: sig(r.position), index: sig(r.index), count: r.count })

//byMain, 主執行緒之結果, 格式同workerLoad之main
let byMain = (kind, u8) => {
    try {
        return { data: sigData(calcs[kind](u8)) }
    }
    catch (err) {
        return { message: err.message }
    }
}


//setConf, 測試期間改用較小之門檻與時限, 回傳還原函數
let setConf = (vs) => {
    let olds = { ...confWorker }
    Object.assign(confWorker, vs)
    return () => Object.assign(confWorker, olds)
}


//genFake, 以替身之執行緒產生createWorkerRunner之loadGen; run為各次計算之函數(不回傳者即無回應), made記錄各執行緒之終止次數與所收之引數
let genFake = (run) => {
    let made = []
    let loadGen = async() => () => {
        let w = { nTerminate: 0, args: null, errs: [] }
        made.push(w)
        return {
            on: (name, fun) => {
                if (name === 'error') {
                    w.errs.push(fun)
                }
            },
            main: (...args) => {
                w.args = args
                return run(made.length, w, ...args)
            },
            terminate: () => {
                w.nTerminate++
            },
        }
    }
    return { loadGen, made }
}
let never = () => new Promise(() => {})
let tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))


describe(NAME, function() {
    this.timeout(180000)

    describe('兩條路之結果', function() {

        //產物於另一執行緒真正執行
        let restore = null
        let worker = null
        before(async function() {
            restore = installWorker()
            worker = (await loadProduct('workerLoad'))()
        })
        after(async function() {
            worker.terminate()
            await until(() => workers.every((w) => w.terminated))
            restore()
        })

        let byWorker = async(kind, u8) => {
            let r = await worker.main(kind, u8)
            return r.data ? { data: sigData(r.data) } : r
        }
        let check = async(name, kind, u8) => {
            let a = await quiet(() => byMain(kind, u8))
            assert.deepEqual(await byWorker(kind, u8), a, name)
            return a
        }

        it('[載-13] VTP對照集91案與壓縮案: 背景與主執行緒逐位相同, 失敗者訊息相同', async function() {
            let ns = { good: 0, bad: 0 }
            for (let [name, ab] of [...cases, ...zipCases]) {
                let r = await check(name, 'vtp', new Uint8Array(ab))
                ns[r.data ? 'good' : 'bad']++
            }
            assert.equal(cases.length, 91)
            assert.deepEqual(ns, { good: 80, bad: 155 })
        })

        it('[載-13] STL與較大之模型: 背景與主執行緒逐位相同', async function() {
            let ns = { good: 0, bad: 0, cull: 0 }
            for (let [name, kind, u8] of buildCases(20000)) {
                let r = await check(name, kind, u8)
                ns[r.data ? 'good' : 'bad']++
                ns.cull += r.data && r.data.count > 0 ? 1 : 0
            }
            assert.deepEqual(ns, { good: 9, bad: 3, cull: 2 })
        })

        it('[載-13] 產物之結果與vtk.js之結果相同', async function() {
            let [, , u8] = buildCases(20000).find((c) => c[0] === 'zip')
            let { data } = await worker.main('vtp', u8)
            assert.deepEqual(sumFaces(genFaces(data.position, data.index)), await calcByVtk(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)))
        })

        it('[敗-1] 非固定訊息之錯誤視為執行緒之失敗, 不當成檔案有錯', async function() {
            await assert.rejects(worker.main('obj', new Uint8Array(9)), TypeError)
        })

        it('[載-13] 送往背景之內容為副本, 原有之內容於其後仍可用', async function() {
            let [, kind, u8] = buildCases(2000)[0]
            let h = sig(u8)
            await worker.main(kind, u8)
            assert.equal(sig(u8), h)
        })

    })

    describe('執行與失敗', function() {
        this.timeout(10000) //皆為替身, 無回應者於數秒內轉紅

        let restore = () => {}
        beforeEach(function() {
            restore = setConf({ timeout: 40, timeoutPer10MB: 0 })
        })
        afterEach(function() {
            restore()
        })

        it('[敗-2] 時限為30秒加每10 MB 10秒, 連續失敗上限為2次', function() {
            restore()
            assert.deepEqual([0, 1e7, 5e7].map(calcTimeout), [30000, 40000, 80000])
            assert.equal(confWorker.numFailMax, 2)
            assert.deepEqual(confWorker.sizeMin, { stl: 1000000, vtp: 100000 })
        })

        it('[敗-2] 成功者回傳其值並終止執行緒, 引數照傳', async function() {
            let { loadGen, made } = genFake(async(i, w, a, b) => a + b)
            let { run } = createWorkerRunner(loadGen, createQueue(1))
            assert.deepEqual(await run([1, 2]), { value: 3 })
            assert.deepEqual(made.map((w) => [w.args, w.nTerminate]), [[[1, 2], 1]])
        })

        it('[敗-1][敗-2] 逾時、拋錯、不能建立、不能取得產物者回傳null, 已建立者皆終止', async function() {
            for (let [name, fun, n] of [['逾時', never, 1], ['拒絕', () => Promise.reject(new Error('x')), 1], ['拋錯', () => {
                throw new Error('x')
            }, 1]]) {
                let { loadGen, made } = genFake(fun)
                assert.equal(await createWorkerRunner(loadGen, createQueue(1)).run([]), null, name)
                assert.deepEqual(made.map((w) => w.nTerminate), [n], name)
            }
            for (let loadGen of [async() => null, () => Promise.reject(new Error('x')), async() => () => {
                throw new Error('x')
            }]) {
                assert.equal(await createWorkerRunner(loadGen, createQueue(1)).run([]), null)
            }
        })

        it('[敗-2] 時限隨送入之位元組數增加, 於建立執行緒前即起算', async function() {
            confWorker.timeoutPer10MB = 400
            let { loadGen, made } = genFake(async() => {
                await tick(120)
                return 1
            })
            assert.deepEqual(await createWorkerRunner(loadGen, createQueue(1)).run([], { size: 1e7 }), { value: 1 })
            assert.equal(await createWorkerRunner(loadGen, createQueue(1)).run([], { size: 0 }), null)
            assert.deepEqual(made.map((w) => w.nTerminate), [1, 1])
            assert.equal(await createWorkerRunner(never, createQueue(1)).run([]), null) //取得產物無回應
        })

        it('[敗-2] 成功與失敗者皆於結束時清除時限之計時器', async function() {
            confWorker.timeout = 54321 //據以辨識時限之計時器
            let { setTimeout: set, clearTimeout: clear } = globalThis
            let ons = new Set()
            let n = 0
            globalThis.setTimeout = (fun, ms, ...args) => {
                let t = set(fun, ms, ...args)
                if (ms === 54321) {
                    ons.add(t)
                    n++
                }
                return t
            }
            globalThis.clearTimeout = (t) => {
                ons.delete(t)
                clear(t)
            }
            try {
                for (let fun of [async() => 1, () => Promise.reject(new Error('x'))]) {
                    await createWorkerRunner(genFake(fun).loadGen, createQueue(1)).run([])
                }
            }
            finally {
                Object.assign(globalThis, { setTimeout: set, clearTimeout: clear })
                ons.forEach((t) => clear(t))
            }
            assert.deepEqual([n, ons.size], [2, 0])
        })

        it('[敗-2] 等待產物期間已逾時者, 產物到達後不再起執行緒', async function() {
            let { loadGen, made } = genFake(async() => 1)
            let late = async() => {
                await tick(90)
                return loadGen()
            }
            assert.equal(await createWorkerRunner(late, createQueue(1)).run([]), null)
            await tick(120)
            assert.equal(made.length, 0)
        })

        it('[敗-1] 執行緒之error事件不成為頁面之未處理錯誤; 沒有preventDefault者亦不拋錯', async function() {
            let n = 0
            let { loadGen } = genFake((i, w) => {
                w.errs.forEach((fun) => {
                    fun({ preventDefault: () => n++ })
                    fun('message')
                    fun(null)
                })
                return Promise.reject(new Error('x'))
            })
            assert.equal(await createWorkerRunner(loadGen, createQueue(1)).run([]), null)
            assert.equal(n, 1)
        })

        it('[敗-2] 連續2次失敗後不再嘗試; 其間成功者重新計數', async function() {
            let oks = [false, true, false, false, true]
            let { loadGen, made } = genFake(async(i) => {
                if (!oks[i - 1]) {
                    throw new Error('x')
                }
                return i
            })
            let { run } = createWorkerRunner(loadGen, createQueue(1))
            let rs = []
            for (let i = 0; i < 6; i++) {
                rs.push(await run([]))
            }
            assert.deepEqual(rs, [null, { value: 2 }, null, null, null, null])
            assert.equal(made.length, 4)
        })

        it('[敗-2] 已停用後, 先前起跑者才成功: 仍為停用', async function() {
            confWorker.timeout = 5000
            let finish = null
            let { loadGen, made } = genFake((i, w, kind) => {
                if (kind !== 'slow') {
                    return Promise.reject(new Error('x'))
                }
                return new Promise((resolve) => {
                    finish = resolve
                })
            })
            let { run } = createWorkerRunner(loadGen, createQueue(2))
            let pm = run(['slow'])
            await until(() => finish !== null)
            assert.deepEqual([await run([]), await run([])], [null, null])
            finish('ok')
            assert.deepEqual(await pm, { value: 'ok' })
            assert.equal(await run([]), null)
            assert.equal(made.length, 3)
        })

        it('[載-12] 排隊中被中止者, 所送之內容不因其工作仍在佇列而留在記憶體', async function() {
            confWorker.timeout = 60000
            v8.setFlagsFromString('--expose-gc')
            let gc = vm.runInNewContext('gc')
            let finish = null
            let { loadGen } = genFake(() => new Promise((resolve) => {
                finish = resolve
            }))
            let { run } = createWorkerRunner(loadGen, createQueue(1))
            let pm = run([])
            await until(() => finish !== null)
            let ac = new AbortController()
            let wait = () => { //另一函數內建立, 使本案不留參照
                let u8 = new Uint8Array(4 * 1024 * 1024)
                return [new WeakRef(u8), run([u8], { signal: ac.signal }).catch((err) => err)]
            }
            let [ref, pmWait] = wait()
            await tick()
            gc()
            assert.ok(ref.deref() !== undefined, '尚未中止者仍須留著')
            ac.abort('stop')
            assert.equal(await pmWait, 'stop')
            for (let i = 0; i < 20 && ref.deref() !== undefined; i++) {
                await tick(5)
                gc()
            }
            assert.ok(ref.deref() === undefined, '中止後仍留在記憶體')
            finish(1)
            assert.deepEqual(await pm, { value: 1 })
        })

        it('[敗-2] 同時排隊者: 前面已連續失敗2次時, 其後者不再起執行緒', async function() {
            let { loadGen, made } = genFake(() => Promise.reject(new Error('x')))
            let { run } = createWorkerRunner(loadGen, createQueue(1))
            assert.deepEqual(await Promise.all([run([]), run([]), run([]), run([])]), [null, null, null, null])
            assert.equal(made.length, 2)
        })

        it('[LW5] 同時執行之個數有上限, 其餘依序', async function() {
            let on = 0
            let max = 0
            let { loadGen, made } = genFake(async(i) => {
                on++
                max = Math.max(max, on)
                await tick(5)
                on--
                return i
            })
            let queue = createQueue(2)
            let runners = [createWorkerRunner(loadGen, queue), createWorkerRunner(loadGen, queue)] //不同圖台共用同一佇列
            let rs = await Promise.all(Array.from({ length: 6 }, (v, i) => runners[i % 2].run([])))
            assert.deepEqual(rs.map((r) => r.value), [1, 2, 3, 4, 5, 6])
            assert.equal(max, 2)
            assert.ok(made.every((w) => w.nTerminate === 1))
        })

        it('[載-12][LW8] 計算中被中止者立即終止執行緒並以其原因拋出; 排隊中者不再起; 中止不計入失敗', async function() {
            confWorker.timeout = 5000
            let { loadGen, made } = genFake((i, w, v) => v === 'hang' ? never() : Promise.resolve(v))
            let { run } = createWorkerRunner(loadGen, createQueue(1))
            for (let k = 0; k < 3; k++) { //逾失敗上限之次數
                let [a, b] = [new AbortController(), new AbortController()]
                let n = made.length
                let pms = [run(['hang'], { signal: a.signal }), run(['hang'], { signal: b.signal })].map((pm) => pm.then(() => 'done', (err) => err))
                await until(() => made.length === n + 1 && made[n].args !== null)
                b.abort('second') //排隊中
                assert.equal(await pms[1], 'second')
                assert.equal(made[n].nTerminate, 0)
                a.abort('first')
                assert.equal(made[n].nTerminate, 0) //終止於本次同步程式之後
                assert.equal(await pms[0], 'first')
                await tick()
                assert.equal(made[n].nTerminate, 1)
                assert.equal(made.length, n + 1)
            }
            assert.deepEqual(await run(['v']), { value: 'v' })
            let c = new AbortController()
            c.abort('before')
            await assert.rejects(run(['v'], { signal: c.signal }), (err) => err === 'before')
            assert.equal(made.length, 4)
        })

        it('[載-12] 完成後不留下對signal之監聽', async function() {
            let ac = new AbortController()
            let n = 0
            for (let [k, d] of [['addEventListener', 1], ['removeEventListener', -1]]) {
                let old = ac.signal[k]
                ac.signal[k] = function(...args) {
                    n += d
                    return old.apply(this, args)
                }
            }
            for (let fun of [async() => 1, () => Promise.reject(new Error('x'))]) {
                await createWorkerRunner(genFake(fun).loadGen, createQueue(1)).run([], { signal: ac.signal })
            }
            assert.equal(n, 0)
        })

    })

    describe('載入之計算', function() {
        this.timeout(10000)

        let restore = () => {}
        beforeEach(function() {
            restore = setConf({ timeout: 40, timeoutPer10MB: 0, sizeMin: { stl: 10, vtp: 20 } })
        })
        afterEach(function() {
            restore()
        })

        //open, 以替身執行緒建立計算函數, 回傳{ calc, made, mains, nFallback }
        let open = (run) => {
            let { loadGen, made } = genFake(run)
            let o = { made, mains: [], nFallback: 0, signals: [] }
            let calc = createLoadCalc((signal) => {
                o.nFallback++
                o.signals.push(signal)
            }, loadGen)
            o.calc = (kind, u8, signal) => calc(kind, u8, (u) => {
                o.mains.push(u)
                return 'main'
            }, signal)
            return o
        }

        it('[LW6] 小於門檻者直接於主執行緒計算, 不起執行緒也不告知; 門檻依格式而異', async function() {
            let o = open(async() => ({ data: 'worker' }))
            assert.equal(await o.calc('stl', new Uint8Array(9)), 'main')
            assert.equal(await o.calc('vtp', new Uint8Array(19)), 'main')
            assert.deepEqual([o.made.length, o.nFallback, o.mains.length], [0, 0, 2])
            assert.equal(await o.calc('stl', new Uint8Array(10)), 'worker')
            assert.equal(await o.calc('vtp', new Uint8Array(20)), 'worker')
            assert.deepEqual([o.made.length, o.nFallback, o.mains.length], [2, 0, 2])
            assert.deepEqual(o.made.map((w) => [w.args[0], w.args[1].length]), [['stl', 10], ['vtp', 20]])
        })

        it('[LW5] 同時載入之執行緒整頁至多2個, 其餘依序', async function() {
            confWorker.timeout = 5000
            let ends = []
            let os = Array.from({ length: 4 }, () => open(() => new Promise((resolve) => ends.push(resolve)))) //不同圖台
            let pms = os.map((o) => o.calc('stl', new Uint8Array(30)))
            for (let n of [2, 3, 4]) {
                await until(() => ends.length === n, String(n))
                await tick(20)
                assert.equal(ends.length, n)
                ends[n - 2]({ data: n })
            }
            ends[3]({ data: 5 })
            assert.deepEqual(await Promise.all(pms), [2, 3, 4, 5])
        })

        it('[敗-2] 時限隨檔案大小增加', async function() {
            let o = open(async() => {
                await tick(150)
                return { data: 'worker' }
            })
            confWorker.timeoutPer10MB = 1e8 //每100位元組加1秒
            assert.equal(await o.calc('stl', new Uint8Array(100)), 'worker')
            confWorker.timeoutPer10MB = 0
            assert.equal(await o.calc('stl', new Uint8Array(100)), 'main')
        })

        it('[敗-1][LW7] 不能以背景計算者以同一份內容於主執行緒計算, 每次皆以該次之signal告知; 連續2次後不再嘗試', async function() {
            let o = open(() => Promise.reject(new Error('x')))
            let u8s = [30, 31, 32, 33].map((n) => new Uint8Array(n))
            let signals = u8s.map(() => new AbortController().signal)
            for (let [i, u8] of u8s.entries()) {
                assert.equal(await o.calc('stl', u8, signals[i]), 'main')
            }
            assert.ok(o.mains.every((u, i) => u === u8s[i])) //同一份, 不是副本
            assert.deepEqual([o.made.length, o.nFallback], [2, 4])
            assert.ok(o.signals.every((v, i) => v === signals[i]))
        })

        it('[敗-2] 檔案內容有錯者直接以原訊息拋出, 不重算、不告知、不計入失敗', async function() {
            let o = open(async() => ({ message: 'invalid stl' }))
            for (let i = 0; i < 4; i++) {
                await assert.rejects(o.calc('stl', new Uint8Array(30)), { name: 'Error', message: 'invalid stl' })
            }
            assert.deepEqual([o.made.length, o.nFallback, o.mains.length], [4, 0, 0])
        })

        it('[載-12] 中止者以其原因拋出, 不改以主執行緒計算', async function() {
            let o = open(never)
            let ac = new AbortController()
            let pm = o.calc('stl', new Uint8Array(30), ac.signal)
            await until(() => o.made.length === 1)
            ac.abort(new Error('stop'))
            await assert.rejects(pm, { message: 'stop' })
            assert.deepEqual([o.nFallback, o.mains.length], [0, 0])
        })

    })

    describe('圖台', function() {

        let server = null
        let restore = () => {}
        let gens = globalThis.__plot3dFakes.genWorkers
        before(async function() {
            server = await createFileServer()
        })
        after(async function() {
            await server.close()
        })
        beforeEach(function() {
            restore = setConf({ sizeMin: { stl: 0, vtp: 0 } })
        })
        afterEach(function() {
            restore()
            delete gens.load
        })

        let u8s = Object.fromEntries(buildCases(2000).map(([name, , u8]) => [name, u8]))
        let item = (name, kind) => ({ type: kind, url: server.set(`${name}.${kind}`, Buffer.from(u8s[name])), name })
        let track = () => {
            let evs = []
            return { evs, on: { warn: (msg) => evs.push(['warn', msg]), error: (err) => evs.push(['error', err.message]) } }
        }
        let faces = (p) => p.meshs().map((m) => sigData({ position: m.geometry.getAttribute('position').array, index: m.geometry.getIndex().array, count: 0 }))

        //viaSource, 以原始檔之main作為執行緒之計算
        let viaSource = async() => {
            let { default: gen } = await import('../src/js/workerLoad.mjs')
            let n = 0
            gens.load = () => {
                n++
                return { on: () => {}, terminate: () => {}, main: async(...args) => gen().main(...args) }
            }
            return () => n
        }

        it('[R13] 未給type者由網址之副檔名判定格式: 可帶查詢字串與錨點, 大小寫皆可; 給有效type者以type為準; 沒有副檔名而未給type者照舊報錯', async function() {
            let put = (name, from) => server.set(name, Buffer.from(u8s[from]))
            let [stl, vtp, up, odd] = [put('type-a.stl', 'stl'), put('type-b.vtp', 'zip'), put('TYPE-C.STL', 'stl'), put('type-d', 'stl')]
            let load = async(v) => { //載入者回傳逐面之摘要, 格式判定錯誤者內容無法解析而回傳錯誤訊息
                let { evs, on } = track()
                let p = await createPlot({}, { items: [], on })
                await p.ev.addMesh({ ...v, name: 'a' }).catch(() => {})
                let r = p.meshs().length === 1 ? faces(p) : evs.filter((e) => e[0] === 'error').map((e) => e[1])
                p.ev.dispose()
                return r
            }
            let wants = { stl: await load({ url: stl, type: 'stl' }), vtp: await load({ url: vtp, type: 'vtp' }) }
            assert.ok(wants.stl[0].position && wants.vtp[0].position)
            assert.equal(typeof (await load({ url: stl, type: 'vtp' }))[0], 'string') //對照: 格式不符者載入失敗
            assert.equal(typeof (await load({ url: vtp, type: 'stl' }))[0], 'string')
            let rows = [
                [stl, 'stl'],
                [`${stl}?v=2`, 'stl'],
                [`${stl}?v=1.0.2`, 'stl'],
                [`${vtp}?a=b.stl`, 'vtp'],
                [`${vtp}#top`, 'vtp'],
                [`${vtp}?v=2#a.stl`, 'vtp'],
                [`${vtp}#a?b=c.stl`, 'vtp'],
                [`${up}?v=2`, 'stl'],
                [`${odd}?name=a.stl`, 'stl'],
            ]
            for (let [url, kind] of rows) {
                assert.deepEqual(await load({ url }), wants[kind], url)
            }
            assert.deepEqual(await load({ url: `${stl}?name=a.vtp`, type: 'STL' }), wants.stl)
            assert.deepEqual(await load({ url: odd, type: 'stl' }), wants.stl)
            for (let [url, type] of [[odd, ''], [`${odd}?v=2`, ''], ['blob:nodedata:0123', ''], ['a.OBJ?v=2', 'obj']]) { //訊息帶所判定之格式
                assert.deepEqual(await load({ url }), [`invalid mesh type[${type}], support stl/vtp only`], url)
            }
        })

        it('[敗-1] 不能使用背景執行緒者照常顯示, 發一次worker-fallback, 內容只有code; 各檔只下載一次', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { items: [item('stl', 'stl'), item('text', 'vtp')], on })
            await p.ev.addMesh(item('zip', 'vtp'))
            assert.deepEqual(evs, [['warn', { code: 'worker-fallback' }]])
            assert.equal(p.meshs().length, 3)
            assert.deepEqual(['stl.stl', 'text.vtp', 'zip.vtp'].map((s) => server.count(s)), [1, 1, 1])
            p.ev.dispose()
        })

        it('[敗-1] worker-fallback於該次載入完成時發出: 監聽者拋錯者, 模型已加入後才拋出該錯誤; 於其中清空或銷毀者照常; 該檔失敗者先於error發出', async function() {
            confWorker.sizeMin = { stl: 1e5, vtp: 0 } //cube於主執行緒計算, 使首次改用發生於init之後
            let list = [item('text', 'vtp'), cube()]
            let play = async(fun, call) => {
                let evs = []
                let on = {
                    warn: (msg) => {
                        evs.push([msg.code, p.meshs().length])
                        fun(p)
                    },
                    error: (err) => evs.push(['error', err.message]),
                }
                let p = await createPlot({}, { items: [cube()], on })
                let err = await call(p).then(() => null, (e) => e)
                evs.push(p.meshs().length, err && err.message)
                p.ev.dispose()
                return evs
            }
            let boom = () => {
                throw new Error('listener')
            }
            assert.deepEqual(await play(() => {}, (p) => p.ev.setMeshs(list)), [['worker-fallback', 2], 2, null])
            assert.deepEqual(await play(boom, (p) => p.ev.setMeshs(list)), [['worker-fallback', 2], ['error', 'listener'], 2, 'listener'])
            assert.deepEqual(await play(boom, (p) => p.ev.addMesh(list[0])), [['worker-fallback', 2], ['error', 'listener'], 2, 'listener'])
            assert.deepEqual(await play((p) => p.ev.setMeshs([]), (p) => p.ev.setMeshs(list).then(() => tick(20))), [['worker-fallback', 2], 0, null])
            assert.deepEqual(await play((p) => p.ev.dispose(), (p) => p.ev.setMeshs(list)), [['worker-fallback', 2], 0, null])

            //較早之事件之監聽者已銷毀圖台者不發
            let codes = []
            let q = await createPlot({}, { items: [cube()], on: { warn: (msg) => codes.push(msg.code) } })
            q.ev.on('mesh-change', () => q.ev.dispose())
            await q.ev.setMeshs(list)
            assert.deepEqual(codes, [])

            //該檔內容有錯
            let bad = { type: 'vtp', url: server.set('bad.vtp', Buffer.from('<x/>')), name: 'bad' }
            let evs = await play(() => {}, (p) => p.ev.addMesh(bad))
            assert.deepEqual(evs.map((v) => Array.isArray(v) ? v[0] : v).slice(0, 3), ['worker-fallback', 'error', 1])
        })

        it('[敗-1][LW7] 改用主執行緒計算之載入被中止者不發, 其後不需執行緒之載入亦不代為發出; 之後第一次改用者仍發一次, 再後不再發', async function() {
            confWorker.sizeMin = { stl: 1e5, vtp: 0 } //cube於主執行緒計算
            let nTry = 0
            gens.load = () => {
                nTry++
                return { on: () => {}, main: () => Promise.reject(new Error('x')), terminate: () => {} }
            }
            let { evs, on } = track()
            let p = await createPlot({}, { items: [cube()], on })
            let held = { type: 'vtp', url: server.set('held.vtp', Buffer.from(u8s.text), { hold: true }), name: 'held' }
            let pm = p.ev.setMeshs([item('text', 'vtp'), held])
            await until(() => nTry === 1 && server.count('held.vtp') === 1, 'fallback')
            await tick(50) //首檔已於主執行緒算完
            await p.ev.setMeshs([cube()])
            await pm
            await p.ev.addMesh(cube())
            assert.deepEqual(evs, [])
            await p.ev.addMesh(item('text', 'vtp'))
            assert.deepEqual(evs, [['warn', { code: 'worker-fallback' }]])
            await p.ev.addMesh(item('zip', 'vtp'))
            await p.ev.setMeshs([item('text', 'vtp')])
            assert.equal(evs.length, 1)
            p.ev.dispose()
        })

        it('[敗-1] 逾時者亦不重新下載, 執行緒已終止', async function() {
            Object.assign(confWorker, { timeout: 60, timeoutPer10MB: 0 })
            let n = 0
            gens.load = () => ({ on: () => {}, main: never, terminate: () => n++ })
            let { evs, on } = track()
            let it1 = item('stl', 'stl')
            let n0 = server.count('stl.stl')
            let p = await createPlot({}, { items: [it1], on })
            assert.deepEqual(evs, [['warn', { code: 'worker-fallback' }]])
            assert.equal(server.count('stl.stl') - n0, 1)
            assert.equal(n, 1)
            assert.equal(p.meshs().length, 1)
            p.ev.dispose()
        })

        it('[載-13] 背景計算者與主執行緒計算者之模型逐位相同, 不發警告; 剔除之三角形仍提示', async function() {
            let list = () => [item('stl', 'stl'), item('text', 'vtp'), item('zip', 'vtp'), item('stl nan', 'stl')]
            let rs = []
            for (let isWorker of [false, true]) {
                let count = isWorker ? await viaSource() : () => 0
                confWorker.sizeMin = isWorker ? { stl: 0, vtp: 0 } : { stl: 1e9, vtp: 1e9 }
                let { evs, on } = track()
                let p = await createPlot({}, { items: list(), on })
                assert.equal(count(), isWorker ? 4 : 0)
                assert.deepEqual(evs, [['warn', { code: 'non-finite-vertex', index: 3, count: 1 }]])
                rs.push(faces(p))
                p.ev.dispose()
            }
            assert.deepEqual(rs[1], rs[0])
        })

        it('[敗-2] 檔案內容有錯者發error而不發worker-fallback', async function() {
            await viaSource()
            let { evs, on } = track()
            let bad = { type: 'stl', url: server.set('bad.stl', Buffer.from('solid x')), name: 'bad' }
            let p = await createPlot({}, { items: [cube(), bad], on })
            assert.deepEqual(evs, [['error', 'invalid stl: must be a complete binary or ASCII STL with triangles']])
            p.ev.dispose()
        })

        it('[載-12][LW8] 計算中被setMeshs取代或銷毀者, 其執行緒立即終止', async function() {
            let made = []
            gens.load = () => {
                let w = { nTerminate: 0 }
                made.push(w)
                return { on: () => {}, main: never, terminate: () => w.nTerminate++ }
            }
            confWorker.sizeMin = { stl: 1e5, vtp: 0 } //cube於主執行緒計算
            let { evs, on } = track()
            let p = await createPlot({}, { on })
            let pm = p.ev.addMesh(item('text', 'vtp')).catch(() => {})
            let pm1 = p.ev.setMeshs([item('text', 'vtp')]).catch(() => {})
            await until(() => made.length === 2)
            await p.ev.setMeshs([cube()])
            await pm1
            assert.deepEqual(made.map((w) => w.nTerminate).sort(), [0, 1])
            p.ev.dispose()
            await pm
            await until(() => made.every((w) => w.nTerminate === 1))
            assert.deepEqual(evs, [])
        })

    })

})
