import calcMesh from './calcMesh.mjs'
import parseStl from './parseStl.mjs'


//calcStl, 由STL檔案內容(Uint8Array)計算{ position, index, count }; 只取頂點, 檔內之法線可能為0或反向, 故不採用
let calcStl = (u8) => calcMesh(parseStl(u8))


export default calcStl
