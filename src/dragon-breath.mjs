export const shotSpec=Object.freeze({length:.636,speed:13,impactScale:1.3,endTime:.30})
export const dragonCapacity=16

const Y={x:0,y:1,z:0}, X={x:1,y:0,z:0}
const shift=(p,v,s)=>({x:p.x+v.x*s,y:p.y+v.y*s,z:p.z+v.z*s})
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
function unit(v){const m=Math.hypot(v.x,v.y,v.z);return {x:v.x/m,y:v.y/m,z:v.z/m}}
function plane(n){
  const side=unit(cross(Math.abs(n.y)>.92?X:Y,n))
  return [side,cross(n,side)]
}
export function dragonFlight(tail,dir,age,emit){
  if(age<0)return
  const [side,up]=plane(dir),reach=Math.min(.56,age*shotSpec.speed)
  const p=(back,across,lift)=>shift(shift(shift(tail,dir,-back),side,across),up,lift)
  const hot=Math.max(0,1-age/.075)
  if(hot)emit(p(0,0,-.028*hot),p(0,0,.032*hot),.055*hot,0xffbb52)
  if(!reach)return
  emit(tail,p(reach*.46,0,0),.023,0xfff3c3)
  emit(p(reach*.46,0,0),p(reach,0,0),.015,0xffaa40)
  for(let i=0;i<3;i++){
    const t=(age*4+i/3)%1,sign=i===1?-1:1
    const a=p(reach*t,sign*.048*t,.034*t*t)
    emit(a,shift(a,dir,-.028*(1-t)),.014*(1-.5*t),0xff9a39)
  }
}

export function dragonImpact(point,outward,age,emit){
  if(age<0||age>=shotSpec.endTime)return
  // Match each silhouette's longest projected span to the reference contact flash.
  const size=shotSpec.impactScale*1.05
  const [side,up]=plane(outward),face=shift(point,outward,.014)
  const p=(x,y,z=0)=>shift(shift(shift(face,side,x*size),up,y*size),outward,z*size)
  const segment=(a,b,width,color)=>emit(a,b,width*size,color)
  const k=Math.max(0,1-age/.145)
  if(k){
    for(const s of [-1,1]){
      const bend=(1-k)*.038
      const height=s===1?.124:.088
      const base=p(0,0),belly=p(s*.066*k,-.012*k,bend)
      const curl=p(s*.105*k,.043*k,bend),tip=p(s*.116*k,height*k,bend)
      segment(base,belly,.039*k,0xe74a1d)
      segment(belly,curl,.043*k,0xff6e1b)
      segment(curl,tip,.018*k,0xffb643)
      segment(p(0,0,.024),p(s*.064*k,-.004*k,.026+bend),.021*k,0xfff4bd)
      segment(p(s*.064*k,-.004*k,.026+bend),p(s*.099*k,.041*k,.026+bend),.015*k,0xffce70)
    }
  }
  const t=Math.max(0,(age-.045)/.255)
  if(age>=.045)for(const [x,y] of [[-.08,.08],[.09,.09],[-.1,-.065],[.105,-.047],[-.04,.109],[.03,.06]]){
    const q=1-t,a=p(x*(.45+.78*t),y*(.45+.78*t)+.04*t-.075*t*t,.042*t)
    segment(a,shift(a,up,.023*q*size),.019*q,t<.45?0xffc05c:0xe45b25)
  }
}
