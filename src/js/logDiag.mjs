import getDiag from 'wsemi/src/getDiag.mjs'


/**
 * 圖台與元件所接住、沒有呼叫端可交出之錯誤之提示出口, 輸出時才讀取設定之現值
 *
 * 預設於主控台只輸出固定文字與錯誤類型; 要錯誤內容者給opt.logDetail或opt.funLog, 內容內之帳密由wsemi之getDiag遮蔽
 * 本套件之src不得另以console輸出
 *
 * @param {Object} opt 輸入設定物件, 只讀其funLog與logDetail
 * @param {String} msg 輸入提示文字字串, 須為固定文字或只含設定鍵之名稱
 * @param {*} [err] 輸入錯誤, 未給者只輸出文字
 * @param {Boolean} [isEmitted=false] 輸入該錯誤是否已由error事件交出布林值, 是者不附內容, 預設false
 * @example
 *
 * logDiag({}, 'w-threejs-vue: failed to draw', new TypeError('abc'))
 * // console.log('w-threejs-vue: failed to draw', { errType: 'TypeError' })
 *
 */
let logDiag = (opt, msg, err, isEmitted = false) => {
    let diag = getDiag(opt)
    if (err === undefined) {
        diag(msg)
        return
    }
    diag(msg, diag.brief(err), isEmitted ? undefined : () => err)
}


export default logDiag
