import isestr from 'wsemi/src/isestr.mjs'
import maskDiagHttpUrl from 'wsemi/src/maskDiagHttpUrl.mjs'
import maskDiagText from 'wsemi/src/maskDiagText.mjs'
import getDiagSecrets from 'wsemi/src/getDiagSecrets.mjs'


//下載失敗之錯誤內之網址只留來源與路徑, 不帶查詢參數、片段與帳密; 樣式與秘密清單一律取自wsemi


//base, 相對網址解析所用之固定來源, 只供取出其查詢值
let base = 'http://localhost/'


/**
 * 網址去除查詢參數、片段與帳密, 只留來源與路徑
 *
 * @param {String} url 輸入網址字串, 可為相對網址
 * @returns {String} 回傳網址字串, 沒有查詢參數、片段與帳密者原樣, 相對網址維持相對, 不為http(s)者只留協定名稱, 無法解析者為'(invalid-url)'
 * @example
 *
 * console.log(maskUrl('https://u:pw@example.com/a/b.stl?v=2#c'))
 * // => 'https://example.com/a/b.stl'
 *
 * console.log(maskUrl('./b.stl?v=2'))
 * // => './b.stl'
 *
 */
let maskUrl = (url) => {
    if (!isestr(url) || !/[?#@]/.test(url)) {
        return url
    }
    if (/^\s*[a-z][a-z0-9+.-]*:/i.test(url)) {
        return maskDiagHttpUrl(url, { keepPath: true })
    }
    if (/^\s*[\\/]{2}/.test(url)) { //省略協定者
        return maskDiagHttpUrl(`http:${url.trim()}`, { keepPath: true }).replace(/^http:/, '')
    }
    return url.replace(/[?#].*$/s, '')
}


/**
 * 下載所得之外來錯誤訊息去除網址之查詢參數、片段與帳密, 該網址之查詢值與密碼(只有帳號者為其帳號)單獨出現者亦遮蔽
 *
 * @param {String} msg 輸入訊息字串
 * @param {String} url 輸入該次下載之網址字串
 * @returns {String} 回傳訊息字串
 * @example
 *
 * console.log(maskUrlText('can not get https://u:pw@example.com/b.stl?key=k1 (k1)', 'https://u:pw@example.com/b.stl?key=k1'))
 * // => 'can not get https://example.com/b.stl (***)'
 *
 */
let maskUrlText = (msg, url) => {
    let urls = [url]
    let values = []
    try {
        let u = new URL(url, base)
        urls = [u.href]
        if (u.username !== '' && u.password === '') { //只有帳號者, 帳號即憑證
            values = [u.username]
        }
    }
    catch (err) {} //無法解析者以原字串交給wsemi, 由其整串遮蔽
    let r = msg.split(url).join(maskUrl(url)).replace(/https?:[^\s"<>]+/gi, maskUrl)
    return maskDiagText(r, getDiagSecrets({ urls, values }, { queryValues: 'all', keepHttpHost: true }).reject)
}


export {
    maskUrlText
}
export default maskUrl
