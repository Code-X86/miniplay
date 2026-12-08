import{getBest, saveBest} from './gamemodes/core/scores.js'

const bgm = document.getElementById("bgm");
bgm.volume = 0.4;
bgm.muted = localStorage.getItem("muted") === "true";
function startBgm(){
    bgm.play().catch(()=>{});
    document.removeEventListener("click", startBgm);
    document.removeEventListener("keydown", startBgm);
}
document.addEventListener("click", startBgm);
document.addEventListener("keydown", startBgm);

const params = new URLSearchParams(window.location.search);

const mode = params.get("mode") || "";
const score = Number(params.get("score")) || 0;
const accuracy = Number(params.get("accuracy")) || 0;
const modeEl = document.getElementById("mode");
const scoreEl = document.getElementById("score");
modeEl.textContent = mode.toUpperCase() || "-";
modeEl.classList.toggle("is-long", mode.length > 9);
scoreEl.textContent = score;
scoreEl.classList.toggle("is-long", String(score).length > 4);
document.getElementById("accuracy").textContent = accuracy + "%";

const isNew = saveBest(mode, score, accuracy)
const best = getBest(mode)
const bestRow = document.getElementById("best-row");

if (best) {
    document.getElementById("best").textContent = `${best.score} / ${best.accuracy}%`
}

if (isNew && best) {
    bestRow.classList.add("is-new-best")
    document.getElementById("best-label").textContent = "NEW BEST"
}

document.getElementById("retry").addEventListener("click", ()=>{

    window.location.href = `game.html?mode=${mode || "gridshot"}`;
});

document.getElementById("menu").addEventListener("click", ()=> {
    window.location.href = "index.html";
});