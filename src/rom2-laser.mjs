// Geometry and sizes selected in the VFX Beam viewer. Coordinates use metres.
export const boltProfile = [[0,-.5],[.032,-.28],[.053,.18],[0,.5]]
export const aimDash = {thickness:2,length:.184,gap:.13,chunk:8}
export const eyeFlashDuration=.25
export const eyeGlowOffset=.065
export const lensSurface = [{x:-.087,y:2.586,z:.2684},{x:.113,y:2.586,z:.2712}]

export function eyeFlash(time,releasedAt) {
  return releasedAt===undefined?0:Math.max(0,Math.min(1,1-(time-releasedAt)/eyeFlashDuration))
}

export function eyeBoltPose(flight) {
  const shot=flight.eyeShot
  if(!shot)return
  const travel=Math.hypot(flight.x-shot.from.x,flight.y-shot.from.y,flight.z-shot.from.z)
  if(travel<.001)return
  const {x:dx,y:dy,z:dz}=flight.velocity
  const speed=Math.hypot(dx,dy,dz)
  const length=Math.min(travel,shot.flank?.92:.804)
  const width=shot.flank?1:.0792/.053
  const half=length/(2*speed)
  // The outer streak starts at the nearer lens, then joins the actual flight.
  const lens=shot.flank ?? shot.from
  const blend=Math.max(0,1-travel/.9)
  return {x:flight.x+(lens.x-shot.from.x)*blend-dx*half,
    y:flight.y+(lens.y-shot.from.y)*blend-dy*half,
    z:flight.z+(lens.z-shot.from.z)*blend-dz*half,
    yaw:Math.PI-Math.atan2(dx,dz),pitch:Math.atan2(Math.hypot(dx,dz),dy),sx:width,sy:length,sz:width}
}

export function aimDashPlacements(ray,shelter) {
  const span=ray.range*Math.hypot(ray.direction.x,ray.direction.z)
  const step=aimDash.length+aimDash.gap
  const heading=Math.atan2(ray.direction.x,ray.direction.z)
  const dx=Math.sin(heading),dz=Math.cos(heading)
  const yAt=distance=>{
    const x=ray.from.x+distance*dx,z=ray.from.z+distance*dz
    return shelter&&Math.abs(x-shelter.x)<=shelter.halfX&&Math.abs(z-shelter.z)<=shelter.halfZ?shelter.y+.022:.022
  }
  const poses=[]
  for(let at=aimDash.gap/2;at<span-.002;){
    const y=yAt(at+aimDash.length/2)
    const chunkLength=(aimDash.chunk-1)*step+aimDash.length
    const chunkFits=at+chunkLength<=span&&Array.from({length:aimDash.chunk-1},(_,i)=>i+1)
      .every(i=>yAt(at+i*step+aimDash.length/2)===y)
    const length=chunkFits?chunkLength:Math.min(aimDash.length,span-at)
    const center=at+length/2
    poses.push({model:chunkFits?'rom2-aim-strip':'rom2-aim-dash',x:ray.from.x+center*dx,z:ray.from.z+center*dz,y,
      yaw:Math.PI-heading,sz:chunkFits?1:length/aimDash.length})
    at+=step*(chunkFits?aimDash.chunk:1)
  }
  return poses
}
