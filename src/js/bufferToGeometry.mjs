import get from 'lodash-es/get.js'
import isfun from 'wsemi/src/isfun.mjs'
import arraysToGeometry from './arraysToGeometry.mjs'


//bufferToGeometry, 由已下載之檔案內容(ArrayBuffer)產生BufferGeometry; calcMain為主執行緒之計算函數(calcStl或calcVtp)
//opt.calc為決定於何處計算之函數(createLoadCalc所產生), 未給則於主執行緒計算; opt.onWarn於剔除三角形時呼叫一次, 傳入{ code, count }; opt.signal中止時以其reason拋出
let bufferToGeometry = async(kind, buffer, calcMain, opt = {}) => {
    let u8 = new Uint8Array(buffer)
    let calc = get(opt, 'calc')
    let onWarn = get(opt, 'onWarn')

    let r = isfun(calc) ? await calc(kind, u8, calcMain, get(opt, 'signal')) : calcMain(u8)

    if (r.count > 0 && isfun(onWarn)) {
        onWarn({ code: 'non-finite-vertex', count: r.count })
    }
    return arraysToGeometry(r.position, r.index)
}


export default bufferToGeometry
