import path from 'path'
import rollupWorkerCore from 'w-package-tools/src/rollupWorkerCore.mjs'


let fdSrc = './src/js/'
let fdTar = './src/js/'

async function core() {

    //workerLoad, 模型檔之解析、剔除、頂點合併
    await rollupWorkerCore({
        name: 'workerLoad',
        type: 'function',
        execFunctionByInstance: false, //回傳可由外部終止之執行緒物件
        funNames: ['main'],
        fpSrc: path.resolve(fdSrc, 'workerLoad.mjs'), //原始檔案路徑
        fpTar: path.resolve(fdTar, 'workerLoad.wk.umd.js'), //檔案輸出路徑
        runin: 'browser', //於瀏覽器以Web Worker執行
        formatOut: 'es',
        bMinify: true,
    })

    //workerLod, 移動中所用之簡化模型; 含WebAssembly, 故與載入者分開
    await rollupWorkerCore({
        name: 'workerLod',
        type: 'function',
        execFunctionByInstance: false,
        funNames: ['main'],
        fpSrc: path.resolve(fdSrc, 'workerLod.mjs'),
        fpTar: path.resolve(fdTar, 'workerLod.wk.umd.js'),
        runin: 'browser',
        formatOut: 'es',
        bMinify: true,
    })

}
core()
    .catch((err) => {
        //產製失敗須以非0結束, 發布流程以離開碼判定成敗; 明設離開碼, 不依賴Node之unhandled-rejections模式
        console.error(err)
        process.exitCode = 1
    })

//node toolg/gDistRollupWorkerFuncs.mjs
