//比對兩版@kitware/vtk.js發布包: 自本套件用到之進入檔(XMLPolyDataReader、TriangleFilter)展開相對import之遞移封閉集, 逐檔比對內容(升版影響表之依據, 規則帳本R08)
//用法: node test/tools/vtkClosureDiff.mjs <舊包package根> <新包package根> <輸出json>
//取包: npm pack @kitware/vtk.js@<版> --pack-destination <暫存夾>, 解壓後各取其package夾
//注意: JSDoc型別註解內之import('...')會被掃到而無法解析, 列於unresolved(皆為型別引用, 非執行期相依), 須人工確認其來源檔皆為註解
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

let [oldRoot, newRoot, outFp] = process.argv.slice(2)
if (!oldRoot || !newRoot || !outFp) {
    throw new Error('usage: node test/tools/vtkClosureDiff.mjs <oldPackageRoot> <newPackageRoot> <out.json>')
}
let entries = ['IO/XML/XMLPolyDataReader.js', 'Filters/General/TriangleFilter.js']

let sha = (fp) => crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex')

let importsOf = (fp) => {
    let src = fs.readFileSync(fp, 'utf8')
    let re = /(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g
    let rel = []
    let bare = []
    let m
    while ((m = re.exec(src))) {
        let s = m[1] || m[2]
        if (s.startsWith('.')) {
            rel.push(s)
        }
        else {
            bare.push(s)
        }
    }
    return { rel, bare }
}

let walk = (root) => {
    let seen = new Map() //相對根之路徑 -> { bare, by, missing }
    let stack = entries.map((e) => [e, '(entry)'])
    while (stack.length) {
        let [rp, by] = stack.pop()
        if (seen.has(rp)) {
            continue
        }
        let fp = path.join(root, rp)
        if (!fs.existsSync(fp)) {
            seen.set(rp, { missing: true, bare: [], by })
            continue
        }
        let { rel, bare } = importsOf(fp)
        seen.set(rp, { bare, by })
        for (let r of rel) {
            let t = path.posix.normalize(path.posix.join(path.posix.dirname(rp), r))
            if (!t.endsWith('.js')) {
                t += '.js'
            }
            stack.push([t, rp])
        }
    }
    return seen
}

let a = walk(oldRoot)
let b = walk(newRoot)
let all = [...new Set([...a.keys(), ...b.keys()])].sort()
let rows = []
let bareSet = new Set()
for (let rp of all) {
    let inA = a.has(rp) && !a.get(rp).missing
    let inB = b.has(rp) && !b.get(rp).missing
    let same = inA && inB && sha(path.join(oldRoot, rp)) === sha(path.join(newRoot, rp))
    rows.push({ file: rp, inOld: inA, inNew: inB, same, unresolved: !inA && !inB, by: (a.get(rp) || b.get(rp) || {}).by })
    for (let x of (a.get(rp) || { bare: [] }).bare) {
        bareSet.add(x)
    }
    for (let x of (b.get(rp) || { bare: [] }).bare) {
        bareSet.add(x)
    }
}
let out = {
    entries,
    nFiles: rows.length,
    nResolved: rows.filter((r) => !r.unresolved).length,
    nSame: rows.filter((r) => r.same).length,
    differ: rows.filter((r) => !r.same && !r.unresolved),
    unresolved: rows.filter((r) => r.unresolved),
    bareImports: [...bareSet].sort(),
    rows,
}
fs.mkdirSync(path.dirname(path.resolve(outFp)), { recursive: true })
fs.writeFileSync(outFp, JSON.stringify(out, null, 2))
console.log(`closure files=${out.nFiles} resolved=${out.nResolved} same=${out.nSame} differ=${out.differ.length} unresolved=${out.unresolved.length}`)
console.log('differ:', JSON.stringify(out.differ))
console.log('unresolved:', JSON.stringify(out.unresolved.map((r) => `${r.file} <- ${r.by}`)))
console.log('bare imports:', out.bareImports.join(', '))
