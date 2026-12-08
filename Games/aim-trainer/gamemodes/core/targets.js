import{THREE}from './three.js'
import{PALETTES}from './room.js'

const stillMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const POP_RATE = 5.5
const FLASH_RATE = 7

function popScale(t){
  const c1 = 1.7;
  const c3 = c1+1
  const x = t - 1
  return 1 + c3*x*x*x + c1*x*x
}

export function createTargets({
    scene,
    palette = PALETTES.light,
    cols = 4,
    rows = 3,
    count = 3,
    radius = 0.7,
    spacing = 2.2,
    centerY = 5.5,
    z = -7.5,
    material = null,
    onHit,
    onMiss,
}){
    const geometry = new THREE.SphereGeometry(radius, 32, 32)
    const hot = new THREE.Color(0xffffff)

    function makeMaterial(){
      if(material) return material.clone()
      return new THREE.MeshLambertMaterial({
        color: palette.target,
        emissive: palette.targetGlow,
        emissiveIntensity: 0.6
      })
    }

    const startX = -((cols-1)*spacing)/2;
    const startY = centerY - ((rows - 1) * spacing) / 2

    const slots = []
    for(let r = 0; r < rows; r++){
        for(let c=0; c<cols; c++){
            slots.push({x: startX + c*spacing, y: startY + r*spacing, z: z, occupied: false})
        }
    }

    function place(target){
        const free = slots.filter(slot => !slot.occupied)
        if(free.length===0) return false;

        const slot = free[Math.floor(Math.random()*free.length)]
        slot.occupied = true;
        target.userData.slot = slot
        target.position.set(slot.x, slot.y, slot.z)
        target.userData.pop = stillMotion ? 1 : 0
        target.userData.flash = 0
        target.visible = true
        target.scale.setScalar(stillMotion ? 1 : 0.4)
        return true
    }

    function release(target){
        const slot = target.userData.slot
        if(slot) slot.occupied = false
        target.userData.slot = null
    }

    const meshes = []
    for(let i = 0; i < count; i++){
        const target = new THREE.Mesh(geometry, makeMaterial())
        target.userData.baseEmissive = target.material.emissive.clone()
        target.castShadow = true;
        target.receiveShadow = false
        target.visible = false
        scene.add(target);
        meshes.push(target)
        place(target)
    }

    function hit(target){
        target.userData.flash = stillMotion ? 0 : 1
        if(onHit) onHit(target)
        release(target);
        place(target)
    }

    function shoot(hits){
        if(hits && hits.length > 0){
            hit(hits[0].object)
            return true
        }
        if(onMiss) onMiss()
        return false;
    }

    function update(delta){
        if(stillMotion) return
        const dt = Math.min(delta, 0.05)

        for(const target of meshes){
            const data = target.userData

            if(data.pop < 1){
                data.pop = Math.min(1, data.pop + dt*POP_RATE)
                target.scale.setScalar(0.4 + 0.6*popScale(data.pop))
            }

            if(data.flash > 0){
                data.flash = Math.max(0, data.flash - dt * FLASH_RATE)
                target.material.emissive.copy(data.baseEmissive).lerp(hot, data.flash)
            }
        }
    }

    function clear(){
      for(const target of meshes){
        release(target)
        target.visible = false
      }
    }

    return{
        meshes,
        slots,
        place,
        shoot,
        update,
        clear,
    }
}