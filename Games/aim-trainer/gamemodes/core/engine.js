import{THREE}from './three.js'

function camFOV(){
    const hFovRad = (103 * Math.PI)/180;
    const aspect = window.innerWidth/window.innerHeight;
    const vFovRad=2*Math.atan(Math.tan(hFovRad/2)/aspect)
    return(vFovRad*180)/Math.PI
}

export function createEngine(){
    const canvas = document.querySelector('#main-canvas');
    if(!canvas){
        console.log("no canvas")
    }

    const renderer = new THREE.WebGLRenderer({

        canvas: canvas,
        antialias: true

    });
    
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const cam=new THREE.PerspectiveCamera(
    camFOV(),
    window.innerWidth/window.innerHeight,
    0.1,
    1000,
)

window.addEventListener('resize', ()=>{
    cam.aspect = window.innerWidth/window.innerHeight
    cam.fov = camFOV()
    cam.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
});

window.addEventListener('pagehide', ()=>{
    renderer.dispose()
    renderer.forceContextLoss()
})

window.addEventListener('pageshow', (event)=>{
    if(event.persisted) window.location.reload()
})

return{renderer, cam, canvas}

}



export function createLoop({renderer, scene, cam, hud, onFrame}){


    let frameCount = 0;
    let lastTime = performance.now()
    let fpsStamp = lastTime
    let elapsed = 0
    let rafId =null

    function frame(){
    rafId = requestAnimationFrame(frame);
    frameCount++;
    const currentTime = performance.now()
    const delta = (currentTime - lastTime)/1000
    lastTime = currentTime
    elapsed += delta
    if(currentTime - fpsStamp>=1000){
        const fps = Math.round((frameCount*1000)/(currentTime-fpsStamp))
        if(hud) hud.setFps(fps);
        frameCount= 0;
        fpsStamp= currentTime;
    }
    if(onFrame) onFrame(delta, elapsed)
    renderer.render(scene, cam)
}
return{
    start(){
        if(rafId ===null) frame()
    },
    stop(){
        cancelAnimationFrame(rafId)
        rafId=null
    },
 }
}


