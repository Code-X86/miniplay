import{THREE, PALETTES, createEngine, createLoop, createRoom, createControls, createHud, createMatch, createCountdown, trackfx}from './core/index.js'

const MODE = 'strafe'
const DURATION = 60
const TARGET_SPEED = 7
const MODE_CFG = {
    radius: 0.4,
    length: 2,
    xRange: 6.5,
    y: 5.5,
    z: -7.5,
    scoreRate: 10,

}

const hud = createHud()
const {renderer, cam, canvas} = createEngine()

const scene = new THREE.Scene()
createRoom(scene, cam)
const targetGeo = new THREE.CapsuleGeometry(
    MODE_CFG.radius,
    MODE_CFG.length,
    8,
    24
)
const targetMat = new THREE.MeshLambertMaterial({
    color: PALETTES.light.target,
    emissive: PALETTES.light.targetGlow,
    emissiveIntensity: 0.7

})

const target = new THREE.Mesh(targetGeo, targetMat)
target.castShadow = true
target.position.set(
    (Math.random()*2 - 1) * MODE_CFG.xRange,
    MODE_CFG.y,
    MODE_CFG.z
)
scene.add(target)

let waypointX = 0

function pickWaypointX(){
    do {
        waypointX = (Math.random()*2 - 1) * MODE_CFG.xRange
    } while (Math.abs(waypointX - target.position.x) < 1.5)
}

function moveTarget(delta){
    const dx = waypointX - target.position.x

    if(Math.abs(dx) < 0.1){
        pickWaypointX()
        return
    }

    const stepX = Math.sign(dx) * TARGET_SPEED * delta

    if(Math.abs(stepX) >= Math.abs(dx)){
        target.position.x = waypointX
        pickWaypointX()
        return
    }

    target.position.x += stepX
}

pickWaypointX()


let holding = false
let timeOnTarget = 0
let elapsed = 0
let hudTick = 0
let lockTime = 0
let trackTick = 0


const match = createMatch({
    mode: MODE,
    duration: DURATION,
    hud,
    getResults(){
        return {
            score: Math.floor(timeOnTarget * MODE_CFG.scoreRate),
            accuracy: elapsed > 0
                ? Math.round((timeOnTarget/elapsed)*100)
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

document.addEventListener('mousedown', (event)=>{
    if(event.button === 0 && match.isRunning()) holding = true
})

document.addEventListener('mouseup', (event)=>{
    if(event.button === 0) holding = false
})

const controls = createControls({
    canvas,
    cam,
    hud,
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

        hudTick += delta
        if(hudTick >= 0.1){
            hudTick = 0
            hud.setScore(Math.floor(timeOnTarget * MODE_CFG.scoreRate))
            hud.setAccuracy(elapsed > 0 ? Math.round((timeOnTarget/elapsed)*100) : 0)
        }


    }
})

loop.start()
