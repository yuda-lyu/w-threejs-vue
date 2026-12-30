import assert from 'assert/strict'
import calcCameraView from '../src/js/calcCameraView.mjs'


//規則見README〈相機〉與sgud/rule/rulebook.md之R10: 極角由+z起算; 方位角0度為由-y側看向原點, 往+x側增加
describe('calcCameraView 起始視角', function() {

    //toPos, 由角度(度)與距離反算位置, 依上列定義另寫, 用以核對
    let toPos = ({ azimuthAngle, polarAngle }, r) => {
        let [a, p] = [azimuthAngle, polarAngle].map((v) => v * Math.PI / 180)
        return [r * Math.sin(p) * Math.sin(a), -r * Math.sin(p) * Math.cos(a), r * Math.cos(p)]
    }
    let near = (a, b, msg) => assert.ok(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9), `${msg}: ${a} | ${b}`)

    it('[R10] 給位置者, 位置照原值, 角度為由原點看向該處之方向: 各軸向、各象限', function() {
        for (let [pos, azimuthAngle, polarAngle] of [
            [[0, -2, 0], 0, 90],
            [[3, 0, 0], 90, 90],
            [[0, 4, 0], 180, 90],
            [[-5, 0, 0], -90, 90],
            [[1, -1, 0], 45, 90],
            [[0, -1, 1], 0, 45],
            [[0, -1, -1], 0, 135],
        ]) {
            let r = calcCameraView(pos)
            assert.deepEqual(r.pos, pos)
            near([r.azimuthAngle, r.polarAngle], [azimuthAngle, polarAngle], String(pos))
        }
        for (let x of [-2, 0, 3]) {
            for (let y of [-1, 0, 4]) {
                for (let z of [-5, 0, 0.5]) {
                    if (x !== 0 || y !== 0) {
                        near(toPos(calcCameraView([x, y, z]), Math.hypot(x, y, z)), [x, y, z], `${x},${y},${z}`)
                    }
                }
            }
        }
    })

    it('[R10] 在z軸上者方位角取0, 極角為0或180; 少給之元素視為0; 距離遠近不影響角度', function() {
        assert.deepEqual(calcCameraView([0, 0, 5]), { pos: [0, 0, 5], azimuthAngle: 0, polarAngle: 0 })
        assert.deepEqual(calcCameraView([0, 0, -5]), { pos: [0, 0, -5], azimuthAngle: 0, polarAngle: 180 })
        near(Object.values(calcCameraView([7])).slice(1), [90, 90], '[7]')
        near(Object.values(calcCameraView([0, 7])).slice(1), [180, 90], '[0,7]')
        let angles = (k) => Object.values(calcCameraView([1 * k, 2 * k, 3 * k])).slice(1)
        near(angles(1e-3), angles(1e3), '距離')
    })

    it('[R10] 未給位置者為位置[1,1,1]、方位角130度、極角50度; 位於原點者沒有方向, 位置照原值而角度取130與50度', function() {
        assert.deepEqual(calcCameraView(null), { pos: [1, 1, 1], azimuthAngle: 130, polarAngle: 50 })
        assert.deepEqual(calcCameraView([0, 0, 0]), { pos: [0, 0, 0], azimuthAngle: 130, polarAngle: 50 })
        assert.deepEqual(calcCameraView([0]), { pos: [0], azimuthAngle: 130, polarAngle: 50 })
    })

})
