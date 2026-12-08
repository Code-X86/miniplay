import{THREE}from './three.js'

export function createControls({
    canvas, cam, hud, onshoot, onlock, onpause
}){
    let sensi = Number(localStorage.getItem('sensi')) || 1
    let sensitivity = sensi * (0.07 * (Math.PI/180))
    if(hud) hud.setSensi(sensi.toFixed(2))

    document.addEventListener('sensi-change', (event)=>{
        const value = Number(event.detail)
        if(!Number.isFinite(value) || value <= 0) return
        sensi = value;
        sensitivity = sensi * (0.07 * (Math.PI/180))
        if(hud) hud.setSensi(sensi.toFixed(2))
    })

    let isLocked = false;
    let yaw = 0;
    let pitch=0;

    function applyRotation(){
        cam.rotation.set(pitch, yaw, 0, 'YXZ')
    }

    canvas.addEventListener('click',()=>{

        if(!isLocked){
            canvas.requestPointerLock()
        }else if(onshoot){

            onshoot();
        }})

    document.addEventListener('pointerlockchange', ()=>{
        const locked = (document.pointerLockElement === canvas)
        const wasLocked = isLocked
        isLocked = locked

        if(locked && onlock) onlock()

        if(!locked && wasLocked && onpause) onpause()
    })

    document.addEventListener('mousemove',(event)=>{
        if(!isLocked) return;

        const movementX = event.movementX || 0;
        const movementY = event.movementY || 0;

        yaw -= movementX * sensitivity;
        pitch -= movementY * sensitivity;

        const maxPitch = Math.PI/2 - 0.005;
        pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch));

        applyRotation()
    })

    const raycaster = new THREE.Raycaster()
    const screenCenter = new THREE.Vector2(0,0)

    function aim(targets){
        raycaster.setFromCamera(screenCenter, cam)
        return raycaster.intersectObjects(targets, false)
    }
    return{
        aim,
        isLocked: ()=> isLocked,
        getSensi: ()=> sensi,
        getYaw: ()=> yaw,
        getPitch: ()=> pitch,
    }
}