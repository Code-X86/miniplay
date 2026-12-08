export function createCountdown({ hud, seconds = 3, onDone }){
    let left = seconds
    let showing = false

    function begin(){
        if(showing) return
        showing = true
        left = seconds;
        hud.setCountdown(Math.ceil(left))
    }

    function update(delta){
        if(!showing) return

        left -= delta
        if(left > 0){
            hud.setCountdown(Math.ceil(left))
            return
        }

        showing = false
        hud.clearCountdown()
        if(onDone) onDone();
    }

    function cancel(){
        if(!showing) return
        showing = false
        hud.clearCountdown()
    }

    return{
        begin,
        update,
        cancel,
        isShowing: ()=> showing,
    }
}