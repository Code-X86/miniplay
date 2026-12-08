import{THREE, PALETTES, createEngine, createLoop, createRoom, createControls, createHud, createMatch, createCountdown, killfx}from './core/index.js'

const MODE = 'reactionShot'
const DURATION = 60

const MODE_CFG = {
    radius: 0.45,
    Xrange: 6.5,
    Yrange: 2.2,
    Ymid: 5.5,
    z: -7.5,
    lifetime: 1.2
}

const stillMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const POP_RATE= 5.5



function popScale(t)
{
  const c1 =1.7
  const c3 = c1 +1
  const x= t-1
  return 1+c3*x*x*x + c1*x*x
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

const baseEmissive= targetMat.emissive.clone()

const target = new THREE.Mesh(targetGeo, targetMat)
target.castShadow = true
scene.add(target)

let age = 0
let pop = 1
function place(animate = true){
    target.position.set(
        (Math.random()*2 - 1)*MODE_CFG.Xrange,
        MODE_CFG.Ymid + (Math.random()*2 - 1)*MODE_CFG.Yrange,
        MODE_CFG.z
    )
    age = 0

    const animatePop = animate && !stillMotion
    pop = animatePop ? 0 : 1
    target.scale.setScalar(animatePop ? 0.4 : 1)

    targetMat.emissive.copy(baseEmissive)
    targetMat.emissiveIntensity = 0.63
}

place(false)
function animateTarget(delta){
    const dt = Math.min(delta, 0.05)

    if(pop < 1){
        pop = Math.min(1, pop + dt*POP_RATE)
        target.scale.setScalar(0.4 + 0.6*popScale(pop))
    }
}




let score = 0
let shotsFired = 0
let shotsHit = 0

const match = createMatch({
    mode: MODE, duration: DURATION, hud,
    getResults(){
      return {score, accuracy: Math.round((shotsHit/(shotsFired || 1))*100)}
    }
})




const countdown = createCountdown({
    hud, seconds: 3,
    onDone(){
      if(match.isOver()) return
      if(match.isPaused()) match.resume()
      else match.start()
    }
})

const controls = createControls({
    canvas, cam, hud,
    onlock(){ countdown.begin() },
    onpause(){ match.pause() },
    onshoot(){
      if(match.isOver()) return;
      if(!match.isRunning()) return

      shotsFired++
      if(controls.aim([target]).length > 0){
        shotsHit++
        const left = Math.max(0, 1 - age/MODE_CFG.lifetime)
        score += 100 + Math.round(100*left)
        killfx()
        place()
      }

      hud.setScore(score)
      hud.setAccuracy(Math.round((shotsHit/shotsFired)*100))
    }
})

const loop = createLoop({ renderer, scene, cam, hud,
onFrame(delta){
      countdown.update(delta)

      if(!match.isRunning()) return

      age += delta
      if(age >= MODE_CFG.lifetime) place()

      animateTarget(delta)
    }
})

loop.start()
