const PREFIX = 'highscore_'

function readBest(mode){
    try{
        const raw = localStorage.getItem(PREFIX + mode)
        if(!raw) return null

        const parsed = JSON.parse(raw)
        const score = Number(parsed.score)
        const accuracy = Number(parsed.accuracy)

        if(!Number.isFinite(score)) return null

        return {score, accuracy: Number.isFinite(accuracy) ? accuracy : 0}
    } catch {
        return null
    }
}

export function getBest(mode){
    if(!mode) return null
    return readBest(mode)
}

export function saveBest(mode, score, accuracy){
    if(!mode) return false

    const s = Number(score)
    if(!Number.isFinite(s)) return false

    const current = readBest(mode)
    if(current && s <= current.score) return false

    try{
        localStorage.setItem(PREFIX + mode, JSON.stringify({
            score: s,
            accuracy: Number(accuracy) || 0,
        }))
        return true
    } catch {
        return false
    }
}