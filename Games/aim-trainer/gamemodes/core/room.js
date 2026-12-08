import{THREE}from './three.js'

export const PALETTES={
  light:{
    bg: 0x1b2027,
    fogNear: 18,
    fogFar: 52,
    shell: 0x59636e,
    shellDark: 0x252b33,
    shellFloor: 0x3b434d,
    shellFloorLit: 0x59636f,
    ceiling: 0x23282f,
    frame: 0x97a3b1,
    prop: 0x4a535e,
    accent: 0x9fe4ff,
    lamp: 0xffe9c8,
    lampPanel: 0xa8a08e,
    grid: 0x5f6d7d,
    target: 0x00c2ff,
    targetGlow: 0x009dff
  }
}

export function createRoom(scene, cam, palette = PALETTES.light){
  scene.background = new THREE.Color(palette.bg)
  scene.fog = new THREE.Fog(palette.bg, palette.fogNear, palette.fogFar)

  const arena = new THREE.Group()
  scene.add(arena);

  const shellGeo = new THREE.BoxGeometry(31, 16, 30)
  paintShell(shellGeo, palette)
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.BackSide
  }))
  shell.position.set(0, 8, 0)
  arena.add(shell)



const grid= new THREE.GridHelper(32, 32, palette.grid, palette.grid)
grid.position.y= 0.02
arena.add(grid)

grid.material.transparent= true
grid.material.opacity = 0.2
grid.material.depthWrite= false

const backGrid= new THREE.GridHelper(32, 32, palette.grid, palette.grid)
backGrid.rotation.x= Math.PI/2
backGrid.position.set(0, 7.5, -14.9)
backGrid.scale.y= 0.5
backGrid.material.transparent = true
backGrid.material.opacity = 0.2
backGrid.material.depthWrite = false
arena.add(backGrid)


  const frameMat = new THREE.MeshLambertMaterial({color: palette.frame})
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(22, 11, 0.6), frameMat)
  backFrame.position.set(0, 7.5, -14.3)
  backFrame.castShadow = true
  backFrame.receiveShadow = true
  arena.add(backFrame)

  const lampMat = new THREE.MeshBasicMaterial({color: palette.lampPanel})
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.1, 0.4), lampMat, 9)
  const dummy = new THREE.Object3D()
  for(let i=0; i<9; i++){
    const col = i % 3
    const row = (i / 3) | 0
    dummy.position.set(-9 + col*9, 15.2, -8 + row*8)
    dummy.rotation.set(0,0,0)
    dummy.updateMatrix()
    lamps.setMatrixAt(i, dummy.matrix)
  }
  lamps.instanceMatrix.needsUpdate = true
  arena.add(lamps);

  const ribs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 15, 0.5),
    new THREE.MeshLambertMaterial({color: palette.shellDark}),
    10
  )
  for(let i=0; i<10; i++){
    const side = i<5 ? -1 : 1
    const k = (i % 5)*7.5 - 15
    dummy.position.set(side*15.2, 7.5, k)
    dummy.updateMatrix();
    ribs.setMatrixAt(i, dummy.matrix)
  }
  ribs.instanceMatrix.needsUpdate = true
  ribs.castShadow = true
  ribs.receiveShadow = true
  arena.add(ribs)

  const propMat = new THREE.MeshLambertMaterial({color: palette.prop})
  const props = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 3.2, 2.4), propMat, 3)
  const spots = [[-12.5, -6.5], [10.5, -6.5], [-8, -12]]
  for(let i = 0; i < 3; i++){
    dummy.position.set(spots[i][0], 1.6, spots[i][1])
    dummy.updateMatrix()
    props.setMatrixAt(i, dummy.matrix)
  }
  props.instanceMatrix.needsUpdate = true;
  props.castShadow = true
  props.receiveShadow = true
  arena.add(props)


  const hemi = new THREE.HemisphereLight(palette.lamp, palette.shellFloor, 0.6)
  scene.add(hemi)
  const key = new THREE.DirectionalLight(palette.lamp, 2.4)
  key.position.set(6, 14, 8)
  key.castShadow = true
  key.shadow.mapSize.width = 1024
  key.shadow.mapSize.height = 1024
  key.shadow.radius = 3
  key.shadow.camera.near = 0.5 
  key.shadow.camera.far = 60
  key.shadow.camera.left = -20
  key.shadow.camera.right = 20
  key.shadow.camera.top = 20
  key.shadow.camera.bottom = -20
  key.shadow.bias = -0.0003
  scene.add(key)




  if(cam){
    cam.position.set(0, 5.5, 5)
    cam.lookAt(0, 5.5, -8)
  }

  return arena
}

function paintShell(geo, palette){
  const pos = geo.attributes.position
  const nrm = geo.attributes.normal
  const colors = new Float32Array(pos.count * 3)

  const floorCol = new THREE.Color(palette.shellFloor)
  const floorLit = new THREE.Color(palette.shellFloorLit)
  const wallCol = new THREE.Color(palette.shell)
  const wallLow = new THREE.Color(palette.shellDark)
  const ceilCol = new THREE.Color(palette.ceiling)
  const tmp = new THREE.Color()

  for(let i=0; i<pos.count; i++){
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ny = nrm.getY(i)

    if(ny < -0.5){
      const d = Math.hypot(x, z+4)/16
      tmp.copy(floorLit).lerp(floorCol, Math.min(d, 1))
    } else if(ny > 0.5){
      tmp.copy(ceilCol)
    } else {
      const t = Math.min(Math.max((y+8)/16, 0), 1)
      tmp.copy(wallLow).lerp(wallCol, Math.pow(t, 0.6))
    }

    colors[i*3] = tmp.r
    colors[i*3+1] = tmp.g
    colors[i*3+2] = tmp.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}