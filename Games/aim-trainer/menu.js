import{ uifx }from './gamemodes/core/audio.js'

const MODES = {
    gridshot: {name: "GRIDSHOT", desc: "3 targets on 5x3 grid. wide flicks. big targets", stats: "TARGETS: 03 / SIZE: BIG / TIME: 60s"},

    sixshot: {name: "SIXSHOT", desc: "6 Targets on 7x3 grid. micro flicks. small targets", stats: "TARGETS: 06 / SIZE: SMALL / TIME: 60s"},

    tracking: {name: "TRACKING", desc: "1 moving target. hold fire and stay on it", stats: "TARGETS: 01 / SIZE: MED / TIME: 60s"},

    precision: {name: "PRECISION", desc: "1 tiny target. anywhere in the bay. pure accuracy", stats: "TARGETS: 01 / SIZE: TINY / TIME: 60s"},

    reactionShot: {name: "REACTION", desc: "1 target, 1.2s window. flick before it vanishes", stats: "TARGETS: 01 / SIZE: SMALL / TIME: 60s"},

    strafe: {name: "STRAFE", desc: "1 capsule strafing left and right. hold fire and stay on it", stats: "TARGETS: 01 / SIZE: TALL / TIME: 60s"},
};
let current = "gridshot";

const STAGE_IMG={
    gridshot: "GRIDSHOT.png",
    sixshot: "SIXSHOT.png",
    tracking: "TRACKING.png",
    precision: "PRECISION.png",
    reactionShot: "REACTION.png",
    strafe: "STRAFE.png",
};

const rows = Array.from(document.querySelectorAll(".mode-row"));
const previewInner = document.getElementById("preview-inner");
const stageImg = document.getElementById("stage-img");

function selectMode(mode) {
    const changed = mode !== current;
    current = mode;
    const data = MODES[mode];

    rows.forEach(row => {
        const active = row.dataset.mode === mode;
        row.classList.toggle("active", active);
        row.setAttribute("aria-pressed", String(active));
    });

    document.getElementById("pv-name").textContent = data.name;
    document.getElementById("pv-desc").textContent = data.desc;
    document.getElementById("pv-stats").textContent = data.stats;
    stageImg.src = `assets/img/${STAGE_IMG[mode]}`;
    previewInner.classList.remove("swap");
    void previewInner.offsetWidth;
    previewInner.classList.add("swap");

    if(changed && !bgm.muted) uifx();
}

rows.forEach(row => {
    row.addEventListener("click", () => selectMode(row.dataset.mode));
});

function step(delta) {
    const i = rows.findIndex(row => row.dataset.mode === current);
    const next = rows[(i + delta + rows.length) % rows.length];
    selectMode(next.dataset.mode);
}

function launchGame() {
    const next = `game.html?mode=${current}`;

    window.location.href = next;
}

document.getElementById("deploy-btn").addEventListener("click", launchGame);

const overlay = document.getElementById("settings-overlay");
const settingsBtn = document.getElementById("settings-btn");
const settingsClose = document.getElementById("settings-close");
const sensiRange = document.getElementById("sensi-range");
const sensiVal = document.getElementById("sensi-val");
const savedSensi = localStorage.getItem("sensi");
if (savedSensi !== null) {
    sensiRange.value = savedSensi;
}

sensiVal.textContent = Number(sensiRange.value).toFixed(2);

function openSettings() {
    overlay.classList.remove("hidden");
    settingsClose.focus();
}

function closeSettings() {
    overlay.classList.add("hidden");
    settingsBtn.focus();
}

settingsBtn.addEventListener("click", openSettings);
settingsClose.addEventListener("click", closeSettings);
sensiRange.addEventListener("input", () => {
    const val = Number(sensiRange.value).toFixed(2);
    sensiVal.textContent = val;
    localStorage.setItem("sensi", val);
});

document.addEventListener("keydown", (event) => {
    if (!overlay.classList.contains("hidden")) {
        if (event.key === "Escape") {
            event.preventDefault();
            closeSettings();
        }
        return;
    }

    const key = event.key.toLowerCase();

    if (key === "w" || key === "arrowup") {
        event.preventDefault();
        step(-1);
    } else if (key === "s" || key === "arrowdown") {
        event.preventDefault();
        step(1);
    } else if (event.key === "Enter" && document.activeElement === document.body) {
        event.preventDefault();
        launchGame();
    }
});

const bgm = document.getElementById("bgm");
bgm.volume = 0.4;

function startBgm() {
    bgm.play().catch(() => {});
    document.removeEventListener("click", startBgm);
    document.removeEventListener("keydown", startBgm);
}

document.addEventListener("click", startBgm);
document.addEventListener("keydown", startBgm);

const muteBtn = document.getElementById("mute-btn");
const savedMuted = localStorage.getItem("muted") === "true";
bgm.muted = savedMuted;
muteBtn.textContent = savedMuted ? "MUTED" : "SOUND";
muteBtn.addEventListener("click", () => {
    bgm.muted = !bgm.muted;
    muteBtn.textContent = bgm.muted ? "MUTED" : "SOUND";
    localStorage.setItem("muted", bgm.muted);
});
