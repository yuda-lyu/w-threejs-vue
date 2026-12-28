//plot3d測試用之Worker產物替身: 依匯入網址之kind(load或lod)轉呼叫登記表內之產生函數, 未指定者如同不能建立Worker
let kind = new URL(import.meta.url).searchParams.get('kind')


export default () => {
    let gen = globalThis.__plot3dFakes.genWorkers[kind]
    if (!gen) {
        throw new Error('worker is not available')
    }
    return gen()
}
