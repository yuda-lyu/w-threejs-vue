import * as THREE from 'three'


//arraysToGeometry, 由calcMesh所得之頂點座標與索引產生BufferGeometry, 含position、index與範圍, 不含normal
let arraysToGeometry = (position, index) => {
    let geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
}


export default arraysToGeometry
