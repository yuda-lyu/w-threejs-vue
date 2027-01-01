//掃描原始碼內之主控台輸出與提示出口之呼叫(規則帳本R24): 以eslint解析後看詞彙與語法樹, 註解不計
//  console: 識別字console, 或內容恰為console之字串(括號存取、解構之鍵、交給他處取用者); .vue之<script>與<template>皆含
//  call: logDiag、logError、genLogError之呼叫, 記為「名稱(提示文字以外之引數): 提示文字」; 提示文字須為字串或樣板, 其他寫法記為其原始碼
//盲點: 字串拼接(window['con'+'sole'])、以跳脫字元寫成之識別字
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { ESLint } from 'eslint'


let dirRoot = fileURLToPath(new URL('../../', import.meta.url))


//idxMsg, 各出口之提示文字為第幾個引數
let idxMsg = {
    logDiag: 1,
    logError: 0,
    genLogError: 1,
}


let rule = {
    create(context) {
        let code = context.getSourceCode()
        let send = (node, kind, text) => context.report({ loc: node.loc, message: JSON.stringify([kind, text]) })
        let onCall = (node) => {
            if (node.callee.type === 'Identifier' && idxMsg[node.callee.name] !== undefined) {
                let i = idxMsg[node.callee.name]
                let arg = node.arguments[i]
                let others = node.arguments.filter((v, j) => j !== i).map((v) => code.getText(v)).join(', ')
                let isStr = arg && arg.type === 'Literal' && typeof arg.value === 'string'
                let isTpl = arg && arg.type === 'TemplateLiteral'
                let text = isStr ? arg.value : isTpl ? code.getText(arg).slice(1, -1) : `(${arg ? code.getText(arg) : ''})`
                send(node, 'call', `${node.callee.name}(${others}): ${text}`)
            }
        }
        return {
            'Program'(ast) {
                let tokens = [...ast.tokens, ...(ast.templateBody ? ast.templateBody.tokens : [])]
                for (let t of tokens.filter((v) => !v.type.startsWith('HTML'))) { //模板之純文字、標籤與屬性名稱不是程式
                    if (t.value === 'console' || ((t.type === 'String' || t.type === 'Template') && t.value.slice(1, -1) === 'console')) {
                        send(t, 'console', t.type)
                    }
                }
            },
            'CallExpression': onCall,
        }
    },
}


let linter = new ESLint({
    cwd: dirRoot,
    useEslintrc: false,
    ignore: false,
    allowInlineConfig: false, //檔內之停用註解不得使其漏掉
    plugins: { own: { rules: { scan: rule } } },
    overrideConfig: {
        extends: ['plugin:vue/base'],
        plugins: ['own'],
        parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
        rules: { 'own/scan': 'error' },
    },
})


/**
 * 掃描一段原始碼
 *
 * @param {String} text 輸入原始碼字串
 * @param {String} name 輸入檔名字串, 依副檔名決定是否為Vue單檔元件
 * @returns {Promise} 回傳Promise, resolve為陣列, 各元素為[列號, 'console'或'call', 文字]; 無法解析者reject
 */
let scanText = async(text, name) => {
    let [r] = await linter.lintText(text, { filePath: path.join(dirRoot, 'src', name) })
    let bad = r.messages.find((m) => m.fatal)
    if (bad) {
        throw new Error(`can not parse ${name}: ${bad.message}`)
    }
    return r.messages.filter((m) => m.ruleId === 'own/scan').map((m) => [m.line, ...JSON.parse(m.message)])
}


/**
 * 掃描資料夾內之.mjs、.js、.vue(含各層子資料夾)
 *
 * @param {Array} dirs 輸入相對於專案根之資料夾陣列
 * @param {Function} [isSkip=()=>false] 輸入是否略過某檔之函數, 引數為相對於專案根而以/分隔之路徑
 * @returns {Promise} 回傳Promise, resolve為物件, 鍵為相對路徑, 值為scanText之結果
 */
let scanDirs = async(dirs, isSkip = () => false) => {
    let out = {}
    for (let dir of dirs) {
        let names = fs.readdirSync(path.join(dirRoot, dir), { recursive: true }).map((v) => `${dir}/${String(v).replaceAll('\\', '/')}`)
        for (let name of names.filter((v) => /\.(mjs|js|vue)$/.test(v) && !isSkip(v)).sort()) {
            out[name] = await scanText(fs.readFileSync(path.join(dirRoot, name), 'utf8'), name)
        }
    }
    return out
}


export {
    scanText,
    scanDirs
}
