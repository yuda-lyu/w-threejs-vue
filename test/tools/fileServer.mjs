//測試用之本機檔案伺服器: 只聽127.0.0.1, 可指定狀態碼, 可扣住回應(hold)至release才送出; 記錄各檔之請求數、已送完數與中斷數
import http from 'http'


let createFileServer = async() => {

    let files = new Map() //name => { body, status, hold }
    let waits = new Map() //name => 已收到而扣住之回應
    let logs = []

    let send = (res, f) => {
        res.statusCode = f.status || 200
        res.setHeader('content-type', 'application/octet-stream')
        res.setHeader('access-control-allow-origin', '*')
        res.end(f.body)
    }

    let server = http.createServer((req, res) => {
        let name = decodeURIComponent(req.url.split('?')[0].slice(1))
        let log = { name, state: 'open' }
        logs.push(log)
        res.on('finish', () => {
            log.state = 'done'
        })
        res.on('close', () => {
            if (log.state === 'open') {
                log.state = 'aborted'
            }
        })
        let f = files.get(name)
        if (!f) {
            send(res, { status: 404, body: 'not found' })
            return
        }
        if (f.hold) {
            waits.set(name, [...(waits.get(name) || []), { res, f }])
            return
        }
        send(res, f)
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    let base = `http://127.0.0.1:${server.address().port}`

    //set, 登記一檔; hold為真時收到請求後不回應, 至release才送出
    let set = (name, body, opt = {}) => {
        files.set(name, { body, ...opt })
        return `${base}/${name}`
    }

    let release = (name) => {
        let f = files.get(name)
        if (f) {
            f.hold = false
        }
        for (let w of waits.get(name) || []) {
            send(w.res, w.f)
        }
        waits.delete(name)
    }

    //count, 某檔之請求數; 給state時只計該狀態(open進行中, done已送完, aborted由用戶端中斷)
    let count = (name, state = null) => {
        return logs.filter((v) => (name === null || v.name === name) && (state === null || v.state === state)).length
    }

    let close = async() => {
        server.closeAllConnections()
        await new Promise((resolve) => server.close(resolve))
    }

    return { base, set, release, count, close }
}


export default createFileServer
