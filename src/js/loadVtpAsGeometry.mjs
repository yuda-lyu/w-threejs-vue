import get from 'lodash-es/get.js'
import bufferToGeometry from './bufferToGeometry.mjs'
import calcVtp from './calcVtp.mjs'
import loadArrayBuffer from './loadArrayBuffer.mjs'
import maskUrl from './maskUrl.mjs'


//loadVtpAsGeometry, 下載並解析VTP為BufferGeometry, 含position與index, 不含normal
//opt.onProgress為下載進度; opt.onWarn、opt.signal、opt.calc同bufferToGeometry
let loadVtpAsGeometry = async(url, opt = {}) => {
    let buffer = await loadArrayBuffer(url, {
        useXhr: true,
        onProgress: get(opt, 'onProgress'),
        signal: get(opt, 'signal'),
        genErr: (res) => new Error(res ? `load vtp failed[${res.status}] for url[${maskUrl(url)}]` : `load vtp failed for url[${maskUrl(url)}]`),
    })
    return bufferToGeometry('vtp', buffer, calcVtp, opt)
}


export default loadVtpAsGeometry
