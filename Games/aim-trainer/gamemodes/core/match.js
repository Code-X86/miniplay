export function createMatch({ mode, duration = 60, hud, getResults}){

let tLeft= duration
let tRunning = false
let tInterval = null
let isGOver= false
let isPaused= false
let startTime= 0
let elapsedBefore= 0

function endGame(){
    clearInterval(tInterval)
    tRunning=false
    isGOver = true;
    if(document.exitPointerLock){
        document.exitPointerLock()
    }
    setTimeout(()=>{
        const{
            score,
            accuracy
        } = getResults()
        const runId= crypto.randomUUID();


        window.location.href= `results.html?mode=${mode}&score=${score}&accuracy=${accuracy}&run=${runId}`
    }, 50)

}

function tick(){
    const elapse = (performance.now()- startTime)/1000 + elapsedBefore
    tLeft = Math.max(0, duration-elapse)
    if(hud) hud.setTimer(tLeft.toFixed(1))
    if(hud) hud.setUrgency(tLeft <= 10)
    if (tLeft <=0) endGame()
}

function start (){
    if(tRunning) return
    tRunning = true;
    isPaused = false;
    elapsedBefore= 0
    startTime= performance.now()

    tInterval=setInterval(tick,100)
}

function pause(){
    if(!tRunning || isPaused) return
    clearInterval(tInterval)
    tInterval = null;
    elapsedBefore += (performance.now()- startTime)/1000
    isPaused = true;
    tLeft = Math.max(0, duration-elapsedBefore)
    if(hud) hud.setTimer(tLeft.toFixed(1))
}

function resume(){
    if(!tRunning || !isPaused) return
    isPaused = false
    startTime= performance.now();
    tInterval=setInterval(tick,100)
}

return{

    start,
    pause,
    resume,
    endGame,
    isRunning: ()=> tRunning && !isPaused,
    isPaused: ()=> isPaused,
    isOver: ()=> isGOver,
}


}