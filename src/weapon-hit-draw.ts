import type { Battle } from './battle'
import type { BossImpact, HitSurface, Point3 } from './boss-hit'
import { bowFlights } from './design-challenges'
import { dragonFlight, dragonImpact } from './dragon-breath.mjs'
import bowRelease from './bow-release.json'

type Emit=(a:Point3,b:Point3,width:number,color:number)=>void
const sparks=[[-.43,.18],[-.24,.55],[.08,.66],[.43,.33],[.52,-.12],[-.12,-.36]]

function surfaceSparks(point:Point3,normal:Point3,age:number,hammer:boolean,emit:Emit) {
  const t=age/(hammer ? .27:.22)
  if(t<0||t>=1)return
  const horizontal=Math.hypot(normal.x,normal.z)
  const sx=horizontal>.01?normal.z/horizontal:1,sz=horizontal>.01?-normal.x/horizontal:0
  const up={x:normal.y*sz,y:normal.z*sx-normal.x*sz,z:-normal.y*sx}
  const spread=(hammer ? .88:.6)*(.22+.78*t)
  const p=(right:number,lift:number,out:number)=>({
    x:point.x+sx*right+up.x*lift+normal.x*out,
    y:point.y+up.y*lift+normal.y*out,
    z:point.z+sz*right+up.z*lift+normal.z*out
  })
  const depth=.04+.20*t,fade=1-t,length=.11*fade
  if(t<.48)emit(p(-length,0,.045),p(length,0,.045),.064*fade,hammer?0xffecba:0xe2fff4)
  for(const [x,y] of sparks){
    emit(p(x*spread,y*spread,depth),p(x*(spread+length),y*(spread+length),depth+.3*length),
      .034*fade,hammer?0xffb955:0x64ebc0)
  }
}

export function drawWeaponHits(b:Battle,emit:Emit,surface?:(hit:BossImpact)=>HitSurface|undefined,staffEmit=emit) {
  for(const flight of bowFlights(b)){
    const v=flight.velocity,speed=Math.hypot(v.x,v.y,v.z)
    dragonFlight(flight,{x:v.x/speed,y:v.y/speed,z:v.z/speed},bowRelease.range/speed-flight.life,emit)
  }
  for(const hit of b.bossImpacts){
    const d=hit.direction,age=b.time-hit.at
    const {point,normal}=surface?.(hit)??hit.cape??{point:hit.point,normal:{x:-d.x,y:-d.y,z:-d.z}}
    if(hit.kind==='arrow')dragonImpact(point,normal,age,emit)
    else surfaceSparks(point,normal,age,hit.kind==='hammer',hit.kind==='staff'?staffEmit:emit)
  }
}
