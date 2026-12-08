import{THREE, PALETTES, createEngine, createLoop, createRoom, createControls, createHud, createMatch, createCountdown, trackfx}from './core/index.js'

const MODE='tracking'
const DURATION = 60;

const MODE_CFG = {
  radius: 0.45,
  xRange: 6.5,
  yRange: 2.2,
  yMid: 5.5,
  z: -7.5,
  speed: 4.5,
  scoreRate: 10
}

const hud = createHud()
const {renderer, cam, canvas} = createEngine()

const scene = new THREE.Scene()
createRoom(scene, cam)

const targetGeo = new THREE.SphereGeometry(MODE_CFG.radius, 32, 32)
const targetMat = new THREE.MeshLambertMaterial({
  color: PALETTES.light.target,
  emissive: PALETTES.light.targetGlow,
  emissiveIntensity: 0.63
})

const target = new THREE.Mesh(targetGeo, targetMat)
target.castShadow = true;
target.position.set(0, MODE_CFG.yMid, MODE_CFG.z)
scene.add(target)

const waypoint = new THREE.Vector3();
const step = new THREE.Vector3()

function pickWaypoint(){
  waypoint.set(
    (Math.random()*2 - 1) * MODE_CFG.xRange,
    MODE_CFG.yMid + (Math.random()*2 - 1) * MODE_CFG.yRange,
    MODE_CFG.z
  )
}

function moveTarget(delta){
  step.copy(waypoint).sub(target.position);

  if(step.length() < 0.25){
    pickWaypoint()
    return
  }

  step.normalize().multiplyScalar(MODE_CFG.speed * delta)
  target.position.add(step)
}

pickWaypoint()

let holding = false
let timeOnTarget = 0
let elapsed = 0
let hudTick = 0;
let lockTime = 0
let trackTick = 0

document.addEventListener('mousedown',(event)=>{
  if(event.button === 0 && match.isRunning()) holding = true;
})

document.addEventListener('mouseup',(event)=>{
  if(event.button === 0) holding = false
})

const match = createMatch({
  mode: MODE,
  duration: DURATION,
  hud,
  getResults(){
    return {
      score: Math.floor(timeOnTarget * MODE_CFG.scoreRate),
      accuracy: elapsed > 0
        ? Math.round((timeOnTarget / elapsed) * 100)
        : 0
    }
  }
})

const countdown = createCountdown({
  hud,
  seconds: 3,
  onDone(){
    if(match.isOver()) return
    if(match.isPaused()) match.resume()
    else match.start()
  }
})

const controls = createControls({ canvas, cam, hud,
  onlock(){
    countdown.begin()
  },
  onpause(){
    holding = false
    lockTime = 0
    trackTick = 0
    match.pause()
  }
})

const loop = createLoop({
  renderer,
  scene,
  cam,
  hud,
  onFrame(delta){
    countdown.update(delta)

    if(!match.isRunning()) return
    if(match.isOver()) return

    elapsed += delta
    moveTarget(delta)

    const onTarget = controls.aim([target]).length > 0

    if(holding && onTarget){
      timeOnTarget += delta
      lockTime += delta
      trackTick += delta

      if(trackTick >= 0.11){
        trackTick = 0
        trackfx(Math.min(lockTime / 2, 1))
      }
    }else{
      lockTime = 0
      trackTick = 0
    }

    hudTick += delta;
    if(hudTick >= 0.1){
      hudTick = 0;
      hud.setScore(Math.floor(timeOnTarget * MODE_CFG.scoreRate))
      hud.setAccuracy(Math.round((timeOnTarget / elapsed) * 100))
    }
  }
})

loop.start()