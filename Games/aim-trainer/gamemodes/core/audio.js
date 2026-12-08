let audioCtx = null

function ctx(){
    if(!audioCtx){
        audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    }
    if(audioCtx.state === 'suspended'){
        audioCtx.resume()
    }
    return audioCtx
}

function muted(){
    return localStorage.getItem('muted') === 'true'
}

export function trackfx(level = 0){
    if(muted()) return

    const audio = ctx()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const pitch = 1650 + Math.min(Math.max(level, 0), 1) * 700

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(pitch, now)
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.82, now + 0.04)

    gain.gain.setValueAtTime(0.035, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045)

    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.05)
}

export function killfx(){
    if(muted()) return

    const audio = ctx()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()

    osc.type = 'square'
    osc.frequency.setValueAtTime(1200, now)
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.04)

    gain.gain.setValueAtTime(0.1, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045)

    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.05)
}

export function uifx(){
    if(muted()) return

    const audio = ctx()
    const now = audio.currentTime
    const osc = audio.createOscillator()
    const gain = audio.createGain()

    osc.type = 'square'
    osc.frequency.setValueAtTime(880, now)
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.05)

    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)

    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + 0.05)
}
