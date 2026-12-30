//相機之起始位置與角度之預設; 角度單位為度, 極角由z軸正向起算, 方位角0度為由-y側朝+y看, 朝+x側增加
let defPos = [1, 1, 1]
let defAngles = { azimuthAngle: 130, polarAngle: 50 }


/**
 * 由opt.cameraPos計算相機之起始位置, 與未給方位角、極角時所用之角度
 *
 * 給有效位置者, 角度為由原點看向該位置之方向; 在z軸上者方位角不定, 取0(畫面右側為+x, 同選單之XY平面視角); 位於原點者沒有方向, 取預設角度
 * 未給位置者, 位置與角度皆取預設, 此時角度不由預設位置算出
 *
 * @param {Array|null} pos 輸入已正規化之相機位置[x,y,z], 未給之元素視為0, 未給或無效者為null
 * @returns {Object} 回傳{ pos, azimuthAngle, polarAngle }, 角度單位為度
 * @example
 *
 * console.log(calcCameraView([3, 0, 0]))
 * // => { pos: [ 3, 0, 0 ], azimuthAngle: 90, polarAngle: 90 }
 *
 * console.log(calcCameraView(null))
 * // => { pos: [ 1, 1, 1 ], azimuthAngle: 130, polarAngle: 50 }
 *
 */
let calcCameraView = (pos) => {
    if (pos === null) {
        return { pos: defPos, ...defAngles }
    }
    let [x, y = 0, z = 0] = pos
    let r = Math.hypot(x, y)
    if (r === 0 && z === 0) {
        return { pos, ...defAngles }
    }
    let toDeg = 180 / Math.PI
    return {
        pos,
        azimuthAngle: r === 0 ? 0 : Math.atan2(x, -y) * toDeg,
        polarAngle: Math.atan2(r, z) * toDeg,
    }
}


export default calcCameraView
