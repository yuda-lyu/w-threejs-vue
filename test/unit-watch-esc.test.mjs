import assert from 'assert/strict'
import watchEsc from '../src/js/watchEsc.mjs'


//規則帳本R19: 拖曳期間之Esc只取消該次拖曳, 監看於取消、結束、視窗失焦時即結束, 不攔截其後之按鍵
//以Node之EventTarget代替window: 事件之派發、preventDefault與移除監聽時須給相同capture之規則與瀏覽器相同; 沒有父子元素, 故另記掛上時之capture


describe('watchEsc', function() {

    let org = globalThis.window
    let win = null
    let regs = [] //目前掛著之監聽[事件名, capture]

    beforeEach(function() {
        win = new EventTarget()
        regs = []
        let { addEventListener, removeEventListener } = win
        let funs = []
        win.addEventListener = (name, fun, isCapture = false) => {
            funs.push([name, fun, isCapture])
            regs.push([name, isCapture])
            addEventListener.call(win, name, fun, isCapture)
        }
        win.removeEventListener = (name, fun, isCapture = false) => {
            let i = funs.findIndex((v) => v[0] === name && v[1] === fun && v[2] === isCapture)
            if (i >= 0) {
                funs.splice(i, 1)
                regs.splice(i, 1)
            }
            removeEventListener.call(win, name, fun, isCapture)
        }
        globalThis.window = win
    })

    afterEach(function() {
        globalThis.window = org
    })

    //press, 送出一次按鍵, 回傳[是否已取消預設動作, 是否已停止傳遞]
    let press = (key, isComposing = false) => {
        let e = Object.assign(new Event('keydown', { bubbles: true, cancelable: true }), { key, isComposing })
        let isStop = false
        let { stopPropagation } = e
        e.stopPropagation = () => {
            isStop = true
            stopPropagation.call(e)
        }
        win.dispatchEvent(e)
        return [e.defaultPrevented, isStop]
    }

    it('按Esc執行一次並攔下該次按鍵, 其後之Esc不再攔截; 於捕獲階段監看, 結束後不留監聽', function() {
        let n = 0
        watchEsc(() => n++)
        assert.deepEqual(regs, [['keydown', true], ['blur', false]])
        assert.deepEqual(press('Escape'), [true, true])
        assert.deepEqual([n, regs], [1, []])
        assert.deepEqual(press('Escape'), [false, false])
        assert.equal(n, 1)
    })

    it('其他按鍵與輸入法組字中之Esc不作用亦不攔截, 監看仍在', function() {
        let n = 0
        watchEsc(() => n++)
        assert.deepEqual(press('Enter'), [false, false])
        assert.deepEqual(press('Escape', true), [false, false])
        assert.equal(n, 0)
        assert.deepEqual(press('Escape'), [true, true])
        assert.equal(n, 1)
    })

    it('視窗失去焦點即結束監看而不執行', function() {
        let n = 0
        watchEsc(() => n++)
        win.dispatchEvent(new Event('blur'))
        assert.deepEqual(regs, [])
        assert.deepEqual(press('Escape'), [false, false])
        assert.equal(n, 0)
    })

    it('以回傳之函數結束監看, 可重複呼叫, 不影響其後另起之監看', function() {
        let ns = []
        let unwatch = watchEsc(() => ns.push('a'))
        unwatch()
        assert.deepEqual(regs, [])
        watchEsc(() => ns.push('b'))
        unwatch()
        assert.deepEqual(press('Escape'), [true, true])
        assert.deepEqual(ns, ['b'])
    })

    it('執行fun時監看已結束: 其內另起監看者不被清除', function() {
        let n = 0
        watchEsc(() => {
            assert.deepEqual(regs, [])
            watchEsc(() => n++)
        })
        press('Escape')
        assert.deepEqual([n, regs.length], [0, 2])
        press('Escape')
        assert.deepEqual([n, regs], [1, []])
    })

})
