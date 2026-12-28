import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { makeSandbox, removeSandbox, runSandbox } from './tools/buildSandbox.mjs'


//背景計算之產物與匯入界線, 於沙箱以子行程執行產製腳本
//規則帳本對應: sgud/rule/rulebook.md 之 R21(Worker產物與原始檔同步)、R22(主執行緒之匯入界線)、R06(vtk.js用法)

let NAME = 'unit-worker-build'


//getImports, 由進入檔遞迴取得本套件內之靜態匯入(re-export同), 回傳{ files, bares }; 動態匯入另列於dynamics
let getImports = (fpIn) => {
    let files = new Set()
    let bares = new Set()
    let dynamics = new Set()
    let walk = (fp) => {
        if (files.has(fp)) {
            return
        }
        files.add(fp)
        let code = fs.readFileSync(fp, 'utf8').replace(/^\s*\/\/.*$/gm, '')
        for (let [, s] of code.matchAll(/^\s*(?:import\s*|(?:import|export)\b[^'"]*?\bfrom\s*)['"]([^'"\n]+)['"]/gm)) {
            if (s.startsWith('.')) {
                walk(path.resolve(path.dirname(fp), s))
            }
            else {
                bares.add(s)
            }
        }
        for (let [, s] of code.matchAll(/\bimport\(\s*(?:\/\*.*?\*\/\s*)?['"]([^'"]+)['"]/g)) {
            dynamics.add(s)
            if (s.endsWith('.mjs')) { //同屬主執行緒
                walk(path.resolve(path.dirname(fp), s))
            }
        }
    }
    walk(path.resolve(fpIn))
    return { files: [...files].map((fp) => path.basename(fp)), bares: [...bares], dynamics: [...dynamics] }
}


describe(NAME, function() {
    this.timeout(180000)

    after(function() {
        removeSandbox(NAME)
    })

    it('[R21] 兩個Worker產物與原始檔一致: 於暫存處重新產製者與版控內者相同', async function() {
        let fd = makeSandbox(NAME, 'same', { //先清空, 使未寫出者不會誤判為相同
            'src/js/workerLoad.wk.umd.js': () => '',
            'src/js/workerLod.wk.umd.js': () => '',
        })
        let r = await runSandbox(fd, 'toolg/gDistRollupWorkerFuncs.mjs')
        assert.equal(r.code, 0, r.stderr)
        for (let name of ['workerLoad', 'workerLod']) {
            let [a, b] = [path.join(fd, 'src/js'), 'src/js'].map((dir) => fs.readFileSync(path.join(dir, `${name}.wk.umd.js`), 'utf8').replaceAll('\r\n', '\n'))
            assert.ok(a.length > 10000, name)
            assert.ok(a === b, `${name}.wk.umd.js 與原始檔不一致, 須執行 node toolg/gDistRollupWorkerFuncs.mjs`)
        }
    })

    it('[R21] 產製失敗者以非0結束並輸出原因; 原始檔改動者產物隨之不同', async function() {
        let bad = makeSandbox(NAME, 'bad', { 'src/js/workerLoad.mjs': (s) => `${s}\nlet = = 1\n` })
        let changed = makeSandbox(NAME, 'changed', { 'src/js/weldArrays.mjs': (s) => s.replace('export default', 'globalThis.zzz = 1234567\nexport default') })
        let rs = await Promise.all([bad, changed].map((fd) => runSandbox(fd, 'toolg/gDistRollupWorkerFuncs.mjs')))
        assert.notEqual(rs[0].code, 0)
        assert.match(rs[0].stderr, /workerLoad/)
        assert.equal(rs[1].code, 0, rs[1].stderr)
        let read = (fd) => fs.readFileSync(path.join(fd, 'src/js/workerLoad.wk.umd.js'), 'utf8')
        assert.ok(read(changed) !== read('.').replaceAll('\r\n', '\n'))
    })

    it('[R21][R22] 匯入界線: 背景計算之原始檔不匯入three本體; 主執行緒不匯入簡化程式庫與背景計算之原始檔, 產物只以動態匯入載入', function() {
        let load = getImports('src/js/workerLoad.mjs')
        assert.deepEqual(load.bares.filter((s) => s.startsWith('three')), ['three/examples/jsm/libs/fflate.module.js'])
        assert.ok(['calcStl.mjs', 'calcVtp.mjs', 'calcMesh.mjs', 'weldArrays.mjs', 'parseStl.mjs', 'decodeVtpArray.mjs'].every((f) => load.files.includes(f)), String(load.files))
        assert.ok(!load.files.includes('arraysToGeometry.mjs'))

        let main = getImports('src/js/plot3d.mjs')
        assert.ok(main.files.includes('addVtp.mjs') && main.files.includes('atLod.mjs') && main.files.length > 30, String(main.files)) //走訪範圍有效
        assert.deepEqual(main.bares.filter((s) => s.includes('meshopt')), [])
        assert.deepEqual(main.files.filter((f) => f.startsWith('worker')), [])
        assert.deepEqual(main.dynamics.sort(), ['./addStl.mjs', './addVtp.mjs', './workerLoad.wk.umd.js', './workerLod.wk.umd.js'])

        //走訪確實看得到簡化程式庫
        assert.deepEqual(getImports('src/js/workerLod.mjs').bares, ['three/examples/jsm/libs/meshopt_simplifier.module.js'])
    })

    it('[R06] vtk.js只用於三角化, 不帶入其XML讀取器', function() {
        let { bares } = getImports('src/js/plot3d.mjs')
        assert.deepEqual(bares.filter((s) => s.startsWith('@kitware')).sort(), ['@kitware/vtk.js/Common/DataModel/PolyData.js', '@kitware/vtk.js/Filters/General/TriangleFilter.js'])
    })

})
