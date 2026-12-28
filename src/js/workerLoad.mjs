import calcStl from './calcStl.mjs'
import calcVtp from './calcVtp.mjs'


//本檔為背景執行緒程式之原始檔, 其產物為workerLoad.wk.umd.js; 本檔或其匯入者改動後須執行node toolg/gDistRollupWorkerFuncs.mjs


let calcs = {
    stl: calcStl,
    vtp: calcVtp,
}


//workerLoad, main於背景執行緒計算一個檔案, 回傳{ data }; 檔案內容有錯者(以Error拋出固定訊息)回傳{ message }, 其他錯誤視為執行緒之失敗而照常拋出
let workerLoad = () => ({
    main: (kind, u8) => {
        try {
            return { data: calcs[kind](u8) }
        }
        catch (err) {
            if (err.constructor !== Error) {
                throw err
            }
            return { message: err.message }
        }
    },
})


export default workerLoad
