import get from 'lodash-es/get.js'
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData.js'
import vtkTriangleFilter from '@kitware/vtk.js/Filters/General/TriangleFilter.js'
import arraysToGeometry from './arraysToGeometry.mjs'
import loadArrayBuffer from './loadArrayBuffer.mjs'
import parseVtpText, { dropFolded, readVtpTags } from './parseVtpText.mjs'
import readVtpPieces from './readVtpPieces.mjs'


//triangulate, 以TriangleFilter將各面三角化, 回傳各三角形依序排列之{ points, conn }; 不足3點之面不成三角形, 不交給vtk.js
let triangulate = ({ points, offs, conn }) => {
    let cells = new Uint32Array(offs.length + conn.length) //各面依序為[點數, 各點索引]
    let n = 0
    let start = 0
    for (let end of offs) {
        if (end - start > 2) {
            cells[n++] = end - start
            cells.set(conn.subarray(start, end), n)
            n += end - start
        }
        start = end
    }
    let polyData = vtkPolyData.newInstance()
    polyData.getPoints().setData(points, 3)
    polyData.getPolys().setData(cells.subarray(0, n))
    let filter = vtkTriangleFilter.newInstance()
    filter.setInputData(polyData)
    filter.update()
    let r = filter.getOutputData(0)
    return {
        points: r.getPoints().getData(),
        conn: r.getPolys().getData().filter((v, i) => i % 4 !== 0),
    }
}


//pieceToArrays, 將一個Piece轉為{ position, index }, 全為三角形者直接採用
let pieceToArrays = (piece) => {
    let isTriangles = piece.offs.every((v, i) => v === i * 3 + 3)
    let { points, conn } = isTriangles ? piece : triangulate(piece)
    return {
        position: points instanceof Float32Array ? points : new Float32Array(points),
        index: dropFolded(conn),
    }
}


//mergeArrays, 依序合併各{ position, index }, 索引隨之位移
let mergeArrays = (vs) => {
    if (vs.length === 1) {
        return vs[0]
    }
    let position = new Float32Array(vs.reduce((s, v) => s + v.position.length, 0))
    let index = new Uint32Array(vs.reduce((s, v) => s + v.index.length, 0))
    let np = 0
    let ni = 0
    for (let v of vs) {
        position.set(v.position, np)
        for (let i = 0; i < v.index.length; i++) {
            index[ni + i] = v.index[i] + np / 3
        }
        np += v.position.length
        ni += v.index.length
    }
    return { position, index }
}


//loadVtpAsGeometry, 下載並解析VTP為BufferGeometry, 含position與index, 不含normal
//opt.onProgress為下載進度; opt.onWarn於剔除三角形時呼叫, 傳入{ code, count }; opt.signal中止時以其reason拋出
let loadVtpAsGeometry = async(url, opt = {}) => {
    let buffer = await loadArrayBuffer(url, {
        useXhr: true,
        onProgress: get(opt, 'onProgress'),
        signal: get(opt, 'signal'),
        genErr: (res) => new Error(res ? `load vtp failed[${res.status}] for url[${url}]` : `load vtp failed for url[${url}]`),
    })
    let u8 = new Uint8Array(buffer)
    let info = readVtpTags(u8)
    let { position, index } = parseVtpText(u8, info) || mergeArrays(readVtpPieces(u8, info).map(pieceToArrays))
    if (index.length === 0) {
        throw new Error('vtp has no points data')
    }
    return arraysToGeometry(position, index, { onWarn: get(opt, 'onWarn') })
}


export default loadVtpAsGeometry
