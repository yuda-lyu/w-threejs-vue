//由座標陣列產生本套件載入後之幾何: 經與載入相同之剔除與合併, 供不經檔案而直接建立模型之測試使用
import arraysToGeometry from '../../src/js/arraysToGeometry.mjs'
import calcMesh from '../../src/js/calcMesh.mjs'


let soupToGeometry = (position, index = null) => {
    let r = calcMesh(position, index)
    return arraysToGeometry(r.position, r.index)
}


export default soupToGeometry
