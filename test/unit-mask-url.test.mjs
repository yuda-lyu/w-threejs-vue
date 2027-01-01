import assert from 'assert/strict'
import http from 'http'
import maskUrl, { maskUrlText } from '../src/js/maskUrl.mjs'
import addStl from '../src/js/addStl.mjs'
import loadVtpAsGeometry from '../src/js/loadVtpAsGeometry.mjs'
import leakForms from './tools/leakForms.mjs'


//規則帳本對應: sgud/rule/rulebook_load.md 之 R23(下載失敗之錯誤內之網址)
//下載失敗之錯誤: 網址只留來源與路徑, 查詢值與帳密於inspect、JSON、message、stack皆查不到(原字串與百分比編碼), 主機與路徑仍可辨認
//伺服器只聽127.0.0.1


//假權杖: 含須編碼之字元; 參數名一者在憑證名稱之內(sig), 一者不在(pq)
let T1 = 'Zx9/Qm+7Lk=Wv2'
let T2 = 'Hy6Tn4Rb8Kd'
let PW = 'Vb3:Gf/8Jm'
let UK = 'Uk5Pw7Sd2Lc'
let FR = 'Fr4Gm9Ts1Qz'
let marks = [T1, T2, PW, UK, FR]
let qs = `sig=${encodeURIComponent(T1)}&pq=${T2}#${FR}`
let noLeak = (v, msg) => assert.deepEqual(leakForms(v, marks), [], msg)


//各下載函數; addStl以fetch下載, loadVtpAsGeometry於沒有XMLHttpRequest之環境亦同
let loads = {
    stl: (url, opt = {}) => addStl({ emit: () => {} }, url, opt),
    vtp: (url, opt = {}) => loadVtpAsGeometry(url, opt),
}


let catchOf = (pm) => pm.then(() => null, (err) => err)


describe('maskUrl', function() {

    it('只留來源與路徑; 沒有查詢參數、片段與帳密者原樣, 相對網址維持相對', function() {
        let rows = [
            ['https://u:pw@example.com:8443/a/b.stl?v=2&sig=x#top', 'https://example.com:8443/a/b.stl'],
            ['https://u@example.com/b.stl', 'https://example.com/b.stl'],
            ['http://example.com/b.stl#a', 'http://example.com/b.stl'],
            [' HTTPS://example.com/b.stl?v=2', 'https://example.com/b.stl'],
            ['//u:pw@example.com/b.stl?v=2', '//example.com/b.stl'],
            ['./b.stl?v=2', './b.stl'],
            ['../a/b.stl#c?d', '../a/b.stl'],
            ['/a/@b/c.stl?v=2\n3', '/a/@b/c.stl'],
            ['?v=2', ''],
            ['/a/@b/c.stl', '/a/@b/c.stl'],
            ['https://example.com/@b/c.stl', 'https://example.com/@b/c.stl'],
            ['b.stl', 'b.stl'],
            ['中文 a.stl', '中文 a.stl'],
            ['', ''],
        ]
        assert.deepEqual(rows.map(([url]) => [url, maskUrl(url)]), rows)
        for (let v of [undefined, null, 5]) {
            assert.equal(maskUrl(v), v)
        }
    })

    it('不為http(s)者只留協定名稱, 無法解析者不輸出其內容', function() {
        assert.deepEqual(['ftp://u:pw@h/a.stl', 'data:model/stl;base64,QUJD#a', 'http://h:99999/a.stl?v=2'].map(maskUrl), ['ftp:', 'data:', '(invalid-url)'])
        assert.equal(maskUrl('blob:http://h/1-2'), 'blob:http://h/1-2')
    })

    it('maskUrlText: 訊息內之該網址、他網址, 與單獨出現之查詢值與帳密', function() {
        let url = `https://usr:${encodeURIComponent(PW)}@h.example/p/a.stl?${qs}`
        assert.equal(maskUrlText(`h.example/p/a.stl ${url} ${T1} ${T2} ${PW} https://o.example/b?c=1`, url), 'h.example/p/a.stl https://h.example/p/a.stl *** *** *** https://o.example/b')
        assert.equal(maskUrlText(`bad ${UK} h.example`, `https://${UK}@h.example/a.stl`), 'bad *** h.example')
        assert.equal(maskUrlText('a k9%40x2 k9@x2 k9%zzx2 b', 'https://k9%40x2@h.example/a.stl'), 'a *** *** k9%zzx2 b')
        assert.equal(maskUrlText('a k9%zzx2 b', 'https://k9%zzx2@h.example/a.stl'), 'a *** b')
        assert.equal(maskUrlText('login k9x2 rejected', 'https://k9x2:pw77@h.example/a.stl'), 'login k9x2 rejected') //有密碼者, 單獨之帳號不是憑證
        assert.equal(maskUrlText(`bad ./a.stl?${qs} ${T2}`, `./a.stl?${qs}`), 'bad ./a.stl ***')
        assert.equal(maskUrlText(`bad //u7:${T2}@h.example/a.stl?v=1`, `//u7:${T2}@h.example/a.stl?v=1`), 'bad //h.example/a.stl') //省略協定者仍可辨認主機與路徑
        assert.equal(maskUrlText(`connect h.example:8443 /p/a.stl ${T2}`, `https://h.example:8443/p/a.stl?v=${T2}`), 'connect h.example:8443 /p/a.stl ***')
    })

})


describe('下載失敗之錯誤', function() {

    let server = null
    let host = ''
    let hostDead = ''

    before(async function() {
        server = http.createServer((req, res) => {
            res.statusCode = 404
            res.end('not found')
        })
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
        host = `127.0.0.1:${server.address().port}`

        //沒有服務之埠
        let s = http.createServer()
        await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
        hostDead = `127.0.0.1:${s.address().port}`
        await new Promise((resolve) => s.close(resolve))
    })

    after(async function() {
        await new Promise((resolve) => server.close(resolve))
    })

    it('狀態碼非2xx: 訊息之網址只留來源與路徑, 不附回應物件', async function() {
        let url = `http://${host}/a/b.stl`
        let a = await catchOf(loads.stl(`${url}?${qs}`))
        assert.equal(a.message, `fetch for "${url}" responded with 404: Not Found`)
        assert.equal('response' in a, false)
        let b = await catchOf(loads.vtp(`${url}?${qs}`))
        assert.equal(b.message, `load vtp failed[404] for url[${url}]`)
        noLeak(a, 'stl')
        noLeak(b, 'vtp')
    })

    it('連線被拒、帶帳密、只帶帳號、無法解析: 皆不帶出網址之查詢值與帳密', async function() {
        let rows = [
            [`http://${hostDead}/a/b.stl?${qs}`, /./],
            [`http://usr:${encodeURIComponent(PW)}@${host}/a/b.stl?${qs}`, new RegExp(`http://${host}/a/b\\.stl`)],
            [`http://${UK}@${host}/a/b.stl`, new RegExp(`http://${host}/a/b\\.stl`)],
            [`http://h.invalid:99999/a/b.stl?${qs}`, /invalid-url/],
        ]
        for (let [url, re] of rows) {
            for (let [name, load] of Object.entries(loads)) {
                let err = await catchOf(load(url))
                assert.ok(err instanceof TypeError, `${name} ${err}`)
                assert.match(err.message, re)
                noLeak(err, `${name} ${maskUrl(url)}`)
            }
        }
    })

    it('fetch之錯誤訊息內單獨出現之查詢值亦遮蔽', async function() {
        let org = globalThis.fetch
        globalThis.fetch = async(url) => {
            throw new Error(`boom ${url} ${T1} ${encodeURIComponent(T1)} ${T2}`)
        }
        try {
            for (let load of Object.values(loads)) {
                let err = await catchOf(load(`https://h.example/a/b.stl?${qs}`))
                assert.equal(err.message, 'boom https://h.example/a/b.stl *** *** ***')
                noLeak(err)
            }
        }
        finally {
            globalThis.fetch = org
        }
    })

    it('網址沒有可去除之部分者, fetch之錯誤原樣拋出', async function() {
        for (let load of Object.values(loads)) {
            let err = await catchOf(load(`http://${hostDead}/a/b.stl`))
            assert.equal(err.cause?.code, 'ECONNREFUSED')
        }
    })

    it('中止者以signal之reason拋出, 不改其內容', async function() {
        for (let load of Object.values(loads)) {
            let ac = new AbortController()
            let reason = new Error('stop')
            let pm = catchOf(load(`http://${host}/a/b.stl?${qs}`, { signal: ac.signal }))
            ac.abort(reason)
            assert.equal(await pm === reason, true)
        }
    })

    it('以XMLHttpRequest下載之連線失敗: 訊息之網址只留來源與路徑', async function() {
        globalThis.XMLHttpRequest = class {
            open() {}

            send() {
                this.onerror()
            }
        }
        try {
            let url = 'https://h.example/a/b.vtp'
            let err = await catchOf(loads.vtp(`${url}?${qs}`))
            assert.equal(err.message, `load vtp failed for url[${url}]`)
            noLeak(err)
        }
        finally {
            delete globalThis.XMLHttpRequest
        }
    })

})
