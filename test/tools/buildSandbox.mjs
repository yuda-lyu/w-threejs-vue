//建置腳本之沙箱: 於test/_tmp/<測試檔>/<案>/複製toolg與src/js, 以沙箱為工作目錄用子行程執行腳本, 不改動套件本身之檔案
//腳本之裸匯入(w-package-tools等)向上解析至套件之node_modules
import cp from 'child_process'
import fs from 'fs'
import path from 'path'


let root = path.resolve('.')


//makeSandbox, 建立一案之沙箱; edits為{ 相對路徑: 由原內容產生新內容之函數 }
let makeSandbox = (name, caseName, edits = {}) => {
    let fd = path.resolve('test/_tmp', name, caseName)
    fs.rmSync(fd, { recursive: true, force: true })
    for (let sub of ['toolg', 'src/js']) {
        fs.cpSync(path.join(root, sub), path.join(fd, sub), { recursive: true })
    }
    fs.copyFileSync(path.join(root, 'package.json'), path.join(fd, 'package.json')) //產製時讀取
    for (let [rel, fun] of Object.entries(edits)) {
        let fp = path.join(fd, rel)
        fs.writeFileSync(fp, fun(fs.readFileSync(fp, 'utf8')))
    }
    return fd
}


//runSandbox, 執行沙箱內之腳本, 回傳{ code, stdout, stderr }; 以非同步子行程執行, 可同時跑多案
let runSandbox = (fd, rel) => new Promise((resolve, reject) => {
    let child = cp.spawn(process.execPath, [path.join(fd, rel)], { cwd: fd, windowsHide: true, timeout: 170000 })
    let r = { stdout: '', stderr: '' }
    for (let k of Object.keys(r)) {
        child[k].on('data', (b) => {
            r[k] += b
        })
    }
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, ...r }))
})


//removeSandbox, 刪除一個測試檔之全部沙箱
let removeSandbox = (name) => {
    fs.rmSync(path.resolve('test/_tmp', name), { recursive: true, force: true })
}


export {
    makeSandbox,
    runSandbox,
    removeSandbox
}
