/**
 * 監看拖曳期間之Esc: 按下時執行fun一次即結束監看, 該次按鍵不交給頁面其他元素; 輸入法組字中者不算
 * 於window之捕獲階段攔截, 故不得留到拖曳之後: 視窗失去焦點時(可能收不到放開)亦結束監看, 使其後之Esc照常交給頁面
 *
 * @param {Function} fun 輸入按Esc時執行之函數
 * @returns {Function} 回傳結束監看之函數, 可重複呼叫
 */
let watchEsc = (fun) => {
    let onKeydown = (e) => {
        if (e.key === 'Escape' && !e.isComposing) {
            e.preventDefault()
            e.stopPropagation()
            unwatch()
            fun()
        }
    }
    let unwatch = () => {
        window.removeEventListener('keydown', onKeydown, true)
        window.removeEventListener('blur', unwatch)
    }
    window.addEventListener('keydown', onKeydown, true)
    window.addEventListener('blur', unwatch)
    return unwatch
}


export default watchEsc
