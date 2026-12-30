import assert from 'assert/strict'
import fs from 'fs'


//示範頁各產製方式所載入之樣式表
//圖示可給字型圖示之類名(例如'mdi mdi-cog'), 由頁面載入其字型樣式表才看得到, 故各頁須一致


//getStyles, 取頁面原始碼中已啟用之樣式表網址(屬性名為_href者為停用)
let getStyles = (s) => [...s.matchAll(/<link\s[^>]*?\shref="([^"]+)"[^>]*>|<link\shref="([^"]+)"[^>]*>/g)]
    .filter((m) => m[0].includes('rel="stylesheet"'))
    .map((m) => m[1] || m[2])
let read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')


describe('unit-demo-page', function() {

    it('取樣式表網址之方式: 停用者不計, 屬性順序不拘', function() {
        assert.deepEqual(getStyles('<link href="a.css" rel="stylesheet"><link _href="b.css" rel="stylesheet"><link rel="stylesheet" href="c.css"><link href="d.png" rel="icon">'), ['a.css', 'c.css'])
    })

    it('開發頁、發布之單頁與各範例頁載入相同之樣式表, 含兩種圖示字型', function() {
        let want = getStyles(read('public/index.html'))
        assert.equal(want.length, 2)
        assert.ok(want.some((v) => v.includes('fontawesome')) && want.some((v) => v.includes('@mdi/font')), want.join())
        for (let name of ['toolg/gDistApp.mjs', 'toolg/gExtractHtml.mjs']) {
            assert.deepEqual(getStyles(read(name)), want, name)
        }
    })

})
