//使一段須全部做完之步驟不因事件之監聽者拋錯而停在半途(內部用, 不用JSDoc以免被併入對外文件)
//監聽者同步拋錯時由emit外拋, 其後之步驟即不再執行, 例如銷毀到一半而繪圖資源、動畫與監聽未清除
import evEmit from 'wsemi/src/evEmit.mjs'


//一次最外層之呼叫內, 依序發送之事件至多之次數; 逾此者為監聽者彼此互改而不收斂
let numEmitMax = 100


//createGuard, 產生與事件物件ev相配之發送與執行函數
let createGuard = (ev) => {

    //errs, 執行中之一段步驟所收集之錯誤, 不在任何一段內時為null; 各步驟皆為同步
    let errs = null

    //call, 執行使用端之函數: 於一段步驟內拋錯者只收集, 其餘時候照常拋出; 執行期間不屬於該段, 故監聽者內再呼叫之方法, 其錯誤照常交給該監聽者
    let call = (fun) => {
        let own = errs
        errs = null
        try {
            fun()
        }
        catch (err) {
            if (own === null) {
                throw err
            }
            own.push(err)
        }
        finally {
            errs = own
        }
    }

    //send, 發送一次, 逐一呼叫監聽者: 某監聽者拋錯者, 其餘照常呼叫; 同步拋出之錯誤依序加入list
    let send = (name, args, list) => {
        let isSync = true
        evEmit(ev, name, args, {
            funError: (err) => {
                if (isSync) {
                    list.push(err)
                }
                else {
                    Promise.reject(err) //監聽者回傳之Promise被拒絕者, 維持為未處理之拒絕, 不吞掉
                }
            },
        })
        isSync = false
    }

    //emit, 發送事件, 全部監聽者皆呼叫後才拋出第一個錯誤, 其處置同call
    let emit = (name, ...args) => {
        call(() => {
            let list = []
            send(name, args, list)
            if (list.length > 0) {
                throw list[0]
            }
        })
    }

    //createEmitQueue, 產生依序發送事件name之函數: 監聽者內又引起之發送排入佇列, 待本次發送完才送, 使每個監聽者收到之次序與發生之次序相同, 最外層之呼叫返回前全部送完
    //監聽者拋錯者, 其餘監聽者與其後之發送照送, 全部送完後才拋出第一個錯誤(處置同call); 逾numEmitMax次者捨棄未送者並拋錯; isStop()為true時不再送
    let createEmitQueue = (name, isStop) => {

        //queue, 本次最外層之呼叫所受理之各次引數(含已送出者), 不在發送中時為null
        let queue = null

        let run = () => {
            let list = []
            let isOver = () => queue.length > numEmitMax
            for (let args of queue) { //發送途中加入者亦依序取得
                if (isStop() || isOver()) {
                    break
                }
                send(name, args, list)
            }
            if (isOver()) {
                throw new Error(`${name}: listeners keep causing the event, stopped after ${numEmitMax} times in one call`)
            }
            if (list.length > 0) {
                throw list[0]
            }
        }

        return (...args) => {
            if (queue !== null) {
                if (queue.length <= numEmitMax) { //至多多留1筆, 供判定已逾次數
                    queue.push(args)
                }
                return
            }
            queue = [args]
            try {
                call(run)
            }
            finally {
                queue = null
            }
        }
    }

    //collect, 執行一段步驟, 期間監聽者拋出之錯誤加入list; 步驟本身之錯誤照常拋出
    let collect = (fun, list) => {
        errs = list
        try {
            fun()
        }
        finally {
            errs = null
        }
    }

    //guard, 執行一段步驟, 全部做完後才拋出第一個錯誤; list為先前已收集之錯誤
    let guard = (fun, list = []) => {
        try {
            collect(fun, list)
        }
        catch (err) {
            list.push(err)
        }
        if (list.length > 0) {
            throw list[0]
        }
    }

    return { call, emit, createEmitQueue, collect, guard }
}


export default createGuard
