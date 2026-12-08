export function createHud()
{

const scoreEl = document.querySelector('#score')
const accuracyEl = document.querySelector('#accuracy')
const timerEl = document.querySelector('#timer')
const fpsEl = document.querySelector('#fps-counter span')
const sensiEl = document.querySelector('#sensi')
const countdownEl = document.querySelector('#countdown')


return{
    setScore(value){
        if(scoreEl) scoreEl.textContent= value;
    },
    setAccuracy(percent){
        if(accuracyEl) accuracyEl.textContent= `${percent}%`
    },
    setTimer(value){
        if(timerEl) timerEl.textContent = value;
    },
    setUrgency(on){
        if(timerEl) timerEl.classList.toggle('urgent', !!on)
    },
    setFps(value){
        if(fpsEl) fpsEl.textContent = value
    },
    setSensi(value){
        if(sensiEl) sensiEl.textContent =value
    },
    setCountdown(value){
        if(countdownEl){
            countdownEl.textContent = value;
            countdownEl.classList.add('show')
        }
    },
    clearCountdown(){
        if(countdownEl){
            countdownEl.textContent = '';
            countdownEl.classList.remove('show')
        }
    },
};

}