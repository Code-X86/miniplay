import{THREE, createEngine, createLoop, createRoom, createControls, createTargets, createHud, createMatch, createCountdown, killfx}from './core/index.js'

const MODE = 'gridshot'
const DURATION = 60;

const MODE_CFG = {
    cols: 5,
    rows: 3,
    count: 3,
    radius: 0.7,
    spacing: 2.2,
    centerY: 5.5,
    z: -7.5
}

const hud = createHud()
const {renderer, cam, canvas} = createEngine()

const scene = new THREE.Scene()
createRoom(scene, cam)

let score = 0
let shotsFired = 0
let shotsHit = 0;

const targets = createTargets({
    scene,
    ...MODE_CFG,
    onHit: () => {
        killfx()
    }
})

const match = createMatch({
    mode: MODE,
    duration: DURATION,
    hud,
    getResults(){
        return {score, accuracy: Math.round((shotsHit / (shotsFired || 1))*100)}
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

const controls = createControls({
    canvas,
    cam,
    hud,
    onlock(){
        countdown.begin()
    },
    onpause(){
        match.pause()
    },
    onshoot(){
        if(match.isOver()) return
        if(!match.isRunning()) return

        shotsFired++
        const hit = targets.shoot(controls.aim(targets.meshes))

        if(hit) shotsHit++
        score = shotsHit

        hud.setScore(score)
        hud.setAccuracy(Math.round((shotsHit/shotsFired)*100));
    }
})

const loop = createLoop({
    renderer,
    scene,
    cam,
    hud,
    onFrame(delta){
        countdown.update(delta)
        targets.update(delta)
    }
})

loop.start()