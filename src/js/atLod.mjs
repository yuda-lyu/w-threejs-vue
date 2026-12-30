import * as THREE from 'three'
import createWorkerRunner, { createQueue } from './createWorkerRunner.mjs'
import { getOriginal } from './atTransform.mjs'
import { confLod, confWorker } from './plot3dOpts.mjs'


let queue = createQueue(confWorker.numLodMax)


let loadGen = async() => {
    let mod = await import(/* webpackChunkName: "w-threejs-vue-worker-lod" */ './workerLod.wk.umd.js')
    return mod.default
}


//calcLodNums, 由各模型之三角形數分配簡化後之三角形數, 不須簡化者為null: 總數不逾numTotal者皆不簡化; 否則不逾numMin之模型保留原樣, 其餘依比例分配所餘之額度, 各至少numMin
let calcLodNums = (ns) => {
    let { numTotal, numMin } = confLod
    let sum = (vs) => vs.reduce((s, v) => s + v, 0)
    if (sum(ns) <= numTotal) {
        return ns.map(() => null)
    }
    let bigs = sum(ns.filter((n) => n > numMin))
    let rest = numTotal - (sum(ns) - bigs)
    return ns.map((n) => n > numMin ? Math.max(Math.floor(n / bigs * rest), numMin) : null)
}


//createLods, 管理各模型之簡化模型, 只供移動中之繪製使用, 其他讀取一律為完整模型(規則帳本R20); getMeshs為取得現有各模型之函數
//簡化模型為另一份幾何, 不與完整模型共用任何緩衝, 釋放時各自釋放
let createLods = (getMeshs, gen = loadGen) => {
    let runner = createWorkerRunner(gen, queue)

    //lods, 模型對{ num, ac, geometry, map }: num為所要求之三角形數, ac供中止其計算, geometry與map於算完後才有
    let lods = new Map()
    let enabled = false
    let dirty = false //模型或啟用狀態已改變而尚未重新分配
    let timer = null //flush所排定之重新分配

    //syncOne, 由完整模型之現值更新簡化模型之頂點
    let syncOne = (mesh, { geometry, map }) => {
        let from = mesh.geometry.getAttribute('position').array
        let attr = geometry.getAttribute('position')
        for (let i = 0; i < map.length; i++) {
            attr.array[i * 3] = from[map[i] * 3]
            attr.array[i * 3 + 1] = from[map[i] * 3 + 1]
            attr.array[i * 3 + 2] = from[map[i] * 3 + 2]
        }
        attr.needsUpdate = true
        geometry.boundingSphere = mesh.geometry.boundingSphere.clone()
    }

    //sync, 完整模型之頂點重新正規化後呼叫
    let sync = () => {
        lods.forEach((lod, mesh) => {
            if (lod.geometry) {
                syncOne(mesh, lod)
            }
        })
    }

    //drop, 中止一個模型之計算並釋放其簡化模型
    let drop = (mesh) => {
        let lod = lods.get(mesh)
        if (!lod) {
            return
        }
        lods.delete(mesh)
        lod.ac.abort()
        if (lod.geometry) {
            lod.geometry.dispose()
        }
    }

    //calc, 計算一個模型之簡化模型, 未能取得者移動中仍畫完整模型
    let calc = async(mesh, num) => {
        let ac = new AbortController()
        let lod = { num, ac, geometry: null, map: null }
        lods.set(mesh, lod)
        let { positions } = getOriginal(mesh)
        let index = mesh.geometry.index.array
        let conf = { ratioRange: confLod.ratioRange, numKeep: confLod.numKeep }
        let r = await runner.run([positions, index, num, conf], { size: positions.byteLength + index.byteLength, signal: ac.signal })
        if (r === null || r.value.data === null || ac.signal.aborted) { //算完後至此之間仍可能被中止(drop), 其後不再有人釋放
            return
        }
        let geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(r.value.data.map.length * 3), 3))
        geometry.setIndex(new THREE.BufferAttribute(r.value.data.index, 1))
        lod.map = r.value.data.map
        lod.geometry = geometry
        syncOne(mesh, lod)
    }

    //update, 依現有模型重新分配並計算, 所分配者未變之模型沿用
    let update = () => {
        dirty = false
        let meshs = enabled ? getMeshs() : []
        let nums = calcLodNums(meshs.map((mesh) => mesh.geometry.index.count / 3))
        let news = new Map(meshs.map((mesh, i) => [mesh, nums[i]]).filter(([, num]) => num !== null))
        let olds = [...lods.keys()]
        olds.forEach((mesh) => {
            if (news.get(mesh) !== lods.get(mesh).num) {
                drop(mesh)
            }
        })
        news.forEach((num, mesh) => {
            if (!lods.has(mesh)) {
                calc(mesh, num)
                    .catch(() => {}) //中止者
            }
        })
    }

    //touch, 模型增減後呼叫; 已移除者立即釋放, 其餘待完整模型畫出後才重新分配
    let touch = () => {
        let meshs = getMeshs()
        let olds = [...lods.keys()]
        olds.forEach((mesh) => {
            if (!meshs.includes(mesh)) {
                drop(mesh)
            }
        })
        dirty = enabled
    }

    //setEnabled, 停用者立即釋放, 已排定之重新分配一併取消
    let setEnabled = (b) => {
        enabled = b
        dirty = b
        if (!b) {
            clearTimeout(timer)
            timer = null
            update()
        }
    }

    //flush, 完整模型畫出後呼叫, 有待分配者於其後之工作才開始, 使簡化不延後該次之顯示
    let flush = () => {
        if (!dirty || timer !== null) {
            return
        }
        timer = setTimeout(() => {
            timer = null
            if (dirty) {
                update()
            }
        }, 0)
    }

    //draw, 執行繪製函數fun, 期間各模型換為其簡化模型, 尚無者維持完整模型; 回傳是否有換用而顯示者
    let draw = (fun) => {
        let olds = []
        try {
            lods.forEach((lod, mesh) => {
                if (lod.geometry) {
                    olds.push([mesh, mesh.geometry])
                    mesh.geometry = lod.geometry
                }
            })
            fun()
        }
        finally {
            olds.forEach(([mesh, geometry]) => {
                mesh.geometry = geometry
            })
        }
        return olds.some(([mesh]) => mesh.visible)
    }

    return {
        isEnabled: () => enabled,
        setEnabled,
        touch,
        sync,
        flush,
        draw,
        dispose: () => {
            setEnabled(false)
        },
    }
}


export {
    calcLodNums
}

export default createLods
