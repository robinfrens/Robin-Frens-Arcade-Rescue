export type Point3 = {x:number;y:number;z:number}
export type BossPose = {x:number;z:number;height:number;yaw:number}
export type HitSurface = {point:Point3;normal:Point3}
export type BossImpact = {
  id:number;owner:number;at:number;kind:'arrow'|'staff'|'hammer'
  point:Point3;direction:Point3;cape?:HitSurface
}

export function bossContactFrame(boss:BossPose,point:Point3) {
  const c=Math.cos(boss.yaw),s=Math.sin(boss.yaw)
  const dx=point.x-boss.x,dz=point.z-boss.z
  return {c,s,side:dx*c-dz*s,front:dx*s+dz*c}
}

export function rearOfBoss(boss:BossPose,source:Point3) {
  const {side,front}=bossContactFrame(boss,source)
  return front<-.28&&-front>Math.abs(side)*.45
}

// Outside envelope of the animated cape at the campaign scale.
const capeDepthByHeight=[[.29,.87],[.60,.99],[.85,.88],[1.15,.62],[1.28,.58],[1.56,.43],[1.72,.34]]

export function capeSurface(boss:BossPose,point:Point3,kneeling=false):HitSurface {
  const {c,s,side}=bossContactFrame(boss,point)
  const y=Math.max(.29,point.y-boss.height)
  const next=capeDepthByHeight.findIndex(([height])=>height>=y)
  const [lo,loDepth]=capeDepthByHeight[Math.max(0,next-1)]
  const [hi,hiDepth]=capeDepthByHeight[next<0?capeDepthByHeight.length-1:next]
  const depth=next<=0?hiDepth:loDepth+(hiDepth-loDepth)*(y-lo)/(hi-lo)
  const width=kneeling ? .48:.76,back=kneeling ? .48:depth,curve=kneeling ? .09:.045
  const x=Math.max(-width,Math.min(width,side))
  const z=-back+curve*(x/width)**2
  const rise=2*curve*x/(width*width),length=Math.hypot(rise,1)
  return {
    point:{x:boss.x+x*c+z*s,y:boss.height+y,z:boss.z-x*s+z*c},
    normal:{x:(rise*c-s)/length,y:0,z:(-rise*s-c)/length}
  }
}
