import assert from 'assert/strict'
import logDiag from '../src/js/logDiag.mjs'
import { createPlot, cube, until } from './tools/plot3dHarness.mjs'
import { createComp } from './tools/compHarness.mjs'
import { genStlUrl } from './tools/sliceScene.mjs'
import { box } from './tools/sliceCases.mjs'
import leakForms from './tools/leakForms.mjs'
import { scanText, scanDirs } from './tools/scanConsole.mjs'
/* eslint-disable no-template-curly-in-string -- 站點表所列為原始碼之樣板原文, 其中之${}不是漏寫 */


//規則帳本對應: sgud/rule/rulebook_render.md 之 R24(所接住之錯誤之提示出口)


let pre = 'w-threejs-vue: '
let tick = () => new Promise((resolve) => setTimeout(resolve, 0))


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


describe('logDiag', function() {

    let secret = 'Zx9Qm7Lk5Wv2'
    let genErr = () => Object.assign(new TypeError(`get https://usr:${secret}@example.com/a.stl?token=${secret} failed`), { code: 'ECONNREFUSED' })

    it('[R24] 預設只輸出固定文字與錯誤類型、代碼, 不帶內容; 沒有錯誤者只輸出文字; logDetail非恰為true者亦同', async function() {
        for (let opt of [{}, undefined, null, { logDetail: false }, { logDetail: 'true' }, { logDetail: 1 }, { funLog: 'x' }]) {
            let logs = await logOf(() => {
                logDiag(opt, 'a', genErr())
                logDiag(opt, 'b', 'text')
                logDiag(opt, 'c')
            })
            assert.deepEqual(logs, [['a', { errType: 'TypeError', errCode: 'ECONNREFUSED' }], ['b', { errType: 'string' }], ['c']], JSON.stringify(opt))
        }
    })

    it('[R24] logDetail為true者改輸出錯誤內容, 網址內之帳密遮蔽; 已由error事件發出者仍只輸出類型', async function() {
        let logs = await logOf(() => {
            logDiag({ logDetail: true }, 'a', genErr())
            logDiag({ logDetail: true }, 'b', genErr(), true)
        })
        assert.equal(logs.length, 2)
        let [msg, err] = logs[0]
        assert.deepEqual([msg, err instanceof Error, /example\.com\/a\.stl/.test(err.message)], ['a', true, true])
        assert.deepEqual(leakForms(err, [secret]), [])
        assert.deepEqual(logs[1], ['b', { errType: 'TypeError', errCode: 'ECONNREFUSED' }])
    })

    it('[R24] 有funLog者只交給它, 內容為第三個引數且已遮蔽; 已由error事件發出者與沒有錯誤者沒有該引數; 其拋錯者不外拋', async function() {
        let gots = []
        let logs = await logOf(() => {
            for (let logDetail of [undefined, true]) {
                let opt = { logDetail, funLog: (...a) => gots.push(a) }
                logDiag(opt, 'a', genErr())
                logDiag(opt, 'b', genErr(), true)
                logDiag(opt, 'c')
            }
            logDiag({
                funLog: () => {
                    throw new Error('bad')
                },
            }, 'd', genErr())
        })
        assert.deepEqual(logs, [])
        assert.equal(gots.length, 6)
        let brief = { errType: 'TypeError', errCode: 'ECONNREFUSED' }
        for (let [a, b, c] of [gots.slice(0, 3), gots.slice(3)]) {
            assert.deepEqual([a.length, a[0], a[1], a[2] instanceof Error], [3, 'a', brief, true])
            assert.deepEqual(leakForms(a[2], [secret]), [])
            assert.deepEqual(b, ['b', brief])
            assert.equal(c[0], 'c')
            assert.ok(c.length < 3, String(c.length))
        }
    })

})


describe('所接住之錯誤之提示(真plot3d與真元件)', function() {

    let k = null
    afterEach(function() {
        globalThis.__plot3dFakes.onRender = null
        if (k) {
            k.vm.$destroy()
            k = null
        }
    })
    let failDraw = (msg) => {
        globalThis.__plot3dFakes.onRender = () => {
            throw new Error(msg)
        }
    }

    it('[R24] 圖台: 每次輸出時才讀logDetail與funLog, 執行期間改變即生效', async function() {
        let opt = { logDetail: false, funLog: null }
        let p = await createPlot({
            get logDetail() {
                return opt.logDetail
            },
            get funLog() {
                return opt.funLog
            },
        })
        let n = 0
        let draw = () => { //訊息與前一次相同者不再輸出, 故每次不同
            failDraw(`draw ${++n}`)
            p.ev.render()
        }
        let gots = []
        let logs = await logOf(() => {
            draw()
            opt.logDetail = true
            draw()
            opt.logDetail = false
            draw()
            opt.funLog = (...a) => gots.push(a)
            draw()
        })
        let msg = `${pre}failed to draw`
        assert.deepEqual(logs.map(([m, v]) => [m, v instanceof Error ? v.message : v]), [[msg, { errType: 'Error' }], [msg, 'draw 2'], [msg, { errType: 'Error' }]])
        assert.deepEqual(gots.map(([m, v, err]) => [m, v, err.message]), [[msg, { errType: 'Error' }, 'draw 4']])
        globalThis.__plot3dFakes.onRender = null
        p.ev.dispose()
    })

    it('[R24] 剖面: 切割時拋錯者由圖台之同一出口提示', async function() {
        let p = await createPlot({ logDetail: true }, { items: [{ type: 'stl', url: genStlUrl(box(0, 100, 0, 40, 0, 20, 2, 2, 2)), name: 'a', color: 'red' }] })
        p.ev.render()

        //模型之頂點於切割時才讀取
        let { position } = p.meshs()[0].geometry.attributes
        let { array } = position
        Object.defineProperty(position, 'array', {
            configurable: true,
            get: () => {
                throw new Error('bad array')
            },
        })
        let logs = await logOf(() => {
            p.ev.setSlices([{ type: 'x', pos: 30 }])
            p.ev.render()
        })
        Object.defineProperty(position, 'array', { value: array, writable: true, configurable: true })
        assert.deepEqual(logs.map(([msg, err]) => [msg, err.message]), [[`${pre}failed to cut a model`, 'bad array']])
        p.ev.dispose()
    })

    it('[R24] 元件: 圖台與元件自身之提示皆依opt.logDetail與opt.funLog之現值; logDetail為已知之鍵', async function() {
        k = await createComp({ width: 800, height: 600, items: [cube()] })
        await until(() => k.count('init') === 1, 'init')
        await k.idle()
        let { ev } = k.vm
        let setBackgroundColor = ev.setBackgroundColor
        let color = 0
        let n = 0
        let fail = async(fun = () => {}) => { //一次更新: 元件套用設定時拋錯, 其後之繪製亦拋錯
            ev.setBackgroundColor = () => {
                throw new Error('apply')
            }
            await k.change((opt) => {
                fun(opt)
                k.Vue.set(opt, 'backgroundColor', `#00000${++color}`)
            })
            ev.setBackgroundColor = setBackgroundColor
            failDraw(`draw ${++n}`)
            ev.render()
            globalThis.__plot3dFakes.onRender = null
            await tick()
        }
        let msgs = [`${pre}failed to apply opt.backgroundColor`, `${pre}failed to draw`]
        let gots = []
        let read = (rows) => rows.map((a) => a.map((v) => v instanceof Error ? v.message : v))
        let brief = { errType: 'Error' }

        assert.deepEqual(read(await logOf(() => fail())), [[msgs[0], brief], [msgs[1], brief]])
        assert.deepEqual(read(await logOf(() => fail((opt) => k.Vue.set(opt, 'logDetail', true)))), [[msgs[0], 'apply'], [msgs[1], 'draw 2']])
        assert.deepEqual(await logOf(() => fail((opt) => k.Vue.set(opt, 'funLog', (...a) => gots.push(a)))), [])
        assert.deepEqual(read(gots), [[msgs[0], brief, 'apply'], [msgs[1], brief, 'draw 3']])
    })

})


describe('src不直接輸出於主控台', function() {

    //calls, 提示出口之全部站點: 檔對各呼叫之「名稱(其餘引數): 提示文字」; 增減時須同步規則帳本R24之站點全集
    let calls = {
        'src/components/WThreejsVue.vue': [
            `logDiag(vo.optNow, err, true): ${pre}failed to initialize, see the error event`,
            `logDiag(vo.optNow, err): ${pre}failed to apply opt.\${k}`,
            'logDiag(vo.optNow): 尚未建置 ${k} 之 set 函數',
            `logDiag(vo.optNow, err, true): ${pre}failed to replace the models, see the error event`,
            `logDiag(vo.optNow, err): ${pre}failed to apply the changes of opt`,
            `logDiag(vo.optNow, err): ${pre}failed to update`,
            `logDiag(vo.optNow, err): ${pre}a listener of dispose failed`,
            'logDiag(vo.optNow): invalid id[${id}]',
        ],
        'src/js/atSlices.mjs': [
            `logError(err): ${pre}failed to cut a model`,
            `logError(err): ${pre}failed to update a slice`,
        ],
        'src/js/plot3d.mjs': [
            'logDiag(opt, err): (msg)',
            `genLogError(logError): ${pre}failed to draw`,
            `logError(): ${pre}an axis object has neither a line nor a label`,
            `genLogError(logError): ${pre}a listener of prog failed`,
            `logError(err): ${pre}failed to show or hide a model`,
            `logError(err): ${pre}failed to show or hide a label`,
            `logError(err): ${pre}failed to change the color of a model`,
            `logError(err): ${pre}failed to change the text of a label`,
            `logError(err): ${pre}failed to change the style of a label`,
            `genLogError(logError): ${pre}failed to update a frame`,
            `logError(err): ${pre}failed to release the WebGL context`,
        ],
    }

    it('[R24] 元件與src/js內沒有console; 提示出口之站點與文字同所列者(示範頁不在此限)', async function() {
        let r = await scanDirs(['src/components', 'src/js'], (v) => v.endsWith('.wk.umd.js')) //產物內之console出自打包之getDiag, 其原始檔workerLoad.mjs、workerLod.mjs在掃描之內
        let names = Object.keys(r)
        for (let name of ['src/components/WThreejsVue.vue', 'src/components/slice/SlicePanel.vue', 'src/js/plot3d.mjs', 'src/js/workerLoad.mjs', 'src/js/workerLod.mjs']) {
            assert.ok(names.includes(name), name)
        }
        assert.ok(names.length >= 55, String(names.length))
        let pick = (kind) => Object.fromEntries(names.map((v) => [v, r[v].filter((m) => m[1] === kind).map((m) => m[2])]).filter((m) => m[1].length > 0))
        assert.deepEqual(pick('console'), {})
        assert.deepEqual(pick('call'), calls)
    })

    it('[R24] 掃描認得別名、括號存取、解構、模板內與已停用檢查者, 註解與字串內文不算; CRLF之檔列號相同', async function() {
        let rows = [
            ['a.mjs', 'let f = () => 1\nconsole.log(f)\n', [2]],
            ['a.mjs', 'let c = console\nc.log(1)\n', [1]],
            ['a.mjs', 'globalThis[\'console\'].log(1)\nglobalThis["console"].log(1)\nglobalThis[`console`].log(1)\n', [1, 2, 3]],
            ['a.mjs', 'let { console: c } = globalThis\nlet { \'console\': d } = globalThis\n', [1, 2]],
            ['a.mjs', '/* eslint-disable */\nwindow.console?.error(1) // eslint-disable-line\n', [2]],
            ['a.mjs', '//console.log(1)\n/* console.log(2) */\nlet s = \'see the console\'\n', []],
            ['a.vue', '<template>\n<div @click="console.log(1)">console</div>\n</template>\n<script>\nexport default { mounted() {\n//console.log(1)\nconsole.warn(1)\n} }\n</script>\n', [2, 7]],
        ]
        for (let [name, text, lines] of rows) {
            for (let t of [text, text.replaceAll('\n', '\r\n')]) {
                let r = await scanText(t, name)
                assert.deepEqual(r.map((m) => [m[0], m[1]]), lines.map((v) => [v, 'console']), JSON.stringify(t))
            }
        }
    })

    it('[R24] 掃描取出提示文字, 不是字串者以原始碼表示; 無法解析之檔拋錯而非視為沒有', async function() {
        let r = await scanText('logDiag(opt, \'a\', err)\nlogError(`b ${k}`)\ngenLogError(f, err.message)\nlogDiag(opt)\no.logDiag(1, 2)\n', 'a.mjs')
        assert.deepEqual(r, [[1, 'call', 'logDiag(opt, err): a'], [2, 'call', 'logError(): b ${k}'], [3, 'call', 'genLogError(f): (err.message)'], [4, 'call', 'logDiag(opt): ()']])
        await assert.rejects(scanText('let = (', 'a.mjs'), /can not parse a\.mjs/)
    })

})
