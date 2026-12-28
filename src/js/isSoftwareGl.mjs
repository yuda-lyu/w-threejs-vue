import isestr from 'wsemi/src/isestr.mjs'


//getGlDevice, 取得WebGL內容之繪圖裝置名稱; 瀏覽器不提供WEBGL_debug_renderer_info者改讀RENDERER, 取不到者為空字串
let getGlDevice = (gl) => {
    try {
        let ext = gl.getExtension('WEBGL_debug_renderer_info')
        let name = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        return isestr(name) ? name : ''
    }
    catch (err) {
        return ''
    }
}


//isSoftwareDevice, 由裝置名稱判定是否以軟體繪圖(無顯示卡), 沒有名稱者視為有顯示卡
let isSoftwareDevice = (name) => /swiftshader|llvmpipe|softpipe|basic render/i.test(name)


//createGl, 以暫時畫布建立WebGL內容, 不能建立者為null
let createGl = () => {
    try {
        let canvas = document.createElement('canvas')
        return canvas.getContext('webgl2') || canvas.getContext('webgl')
    }
    catch (err) {
        return null
    }
}


//isSoftwareGl, 本頁是否以軟體繪圖; 只判定一次, 其後沿用, 不能建立WebGL者視為有顯示卡且不沿用
let result = null
let isSoftwareGl = () => {
    if (result !== null) {
        return result
    }
    let gl = createGl()
    if (!gl) {
        return false
    }
    result = isSoftwareDevice(getGlDevice(gl))

    //瀏覽器對同時存在之WebGL內容數有上限, 故立即釋放
    let ext = gl.getExtension('WEBGL_lose_context')
    if (ext) {
        ext.loseContext()
    }
    return result
}


export {
    getGlDevice,
    isSoftwareDevice
}

export default isSoftwareGl
