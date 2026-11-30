import type {Point3} from './boss-hit'

const dot=(a:Point3,b:Point3)=>a.x*b.x+a.y*b.y+a.z*b.z
const delta=(a:Point3,b:Point3)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
export const distanceSquared=(a:Point3,b:Point3)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2

function edge(point:Point3,a:Point3,b:Point3){
  const segment=delta(b,a),length=dot(segment,segment)
  const t=length?Math.max(0,Math.min(1,dot(delta(point,a),segment)/length)):0
  return {x:a.x+t*segment.x,y:a.y+t*segment.y,z:a.z+t*segment.z}
}

export function closestTrianglePoint(point:Point3,a:Point3,b:Point3,c:Point3):Point3 {
  const ab=delta(b,a),ac=delta(c,a),ap=delta(point,a)
  const aa=dot(ab,ab),cc=dot(ac,ac),cross=dot(ab,ac)
  const determinant=aa*cc-cross**2
  if(determinant>1e-18){
    const x=dot(ab,ap),y=dot(ac,ap)
    const u=(x*cc-y*cross)/determinant,v=(y*aa-x*cross)/determinant
    if(u>=0&&v>=0&&u+v<=1){
      return {x:a.x+ab.x*u+ac.x*v,y:a.y+ab.y*u+ac.y*v,z:a.z+ab.z*u+ac.z*v}
    }
  }
  let best=edge(point,a,b),score=distanceSquared(point,best)
  for(const next of [edge(point,b,c),edge(point,c,a)]){
    const distance=distanceSquared(point,next)
    if(distance<score){best=next;score=distance}
  }
  return best
}
