//使一段須全部做完之步驟不因事件之監聽者拋錯而停在半途(內部用, 不用JSDoc以免被併入對外文件)
//監聽者同步拋錯時由emit外拋, 其後之步驟即不再執行, 例如銷毀到一半而繪圖資源、動畫與監聽未清除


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

    //emit, 發送事件, 監聽者拋錯之處置同call
    let emit = (...args) => {
        call(() => {
            ev.emit(...args)
        })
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

    return { call, emit, collect, guard }
}


export default createGuard
