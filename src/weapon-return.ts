import sockets from './weapon-return-sockets.json'

const clips: Record<string,{frames:number[][];duration:number;intervals:number}>=sockets.clips

export function weaponReturnOrigin(player:{x:number;yaw:number;z:number;height:number},heading:number,clip:string,age:number) {
  const {frames,duration,intervals}=clips[clip]
  const frame=Math.min(intervals,Math.max(0,age/duration*intervals))
  const first=Math.floor(frame),fraction=frame-first
  const sample=frames[first].map((v,i)=>v+(frames[Math.min(intervals,first+1)][i]-v)*fraction)
  return weaponSocketPose(player,heading,sample)
}

export function weaponSocketPose(player:{x:number;z:number;height:number},heading:number,
    [x,y,z,qx,qy,qz,qw]:number[]){
  const yaw=Math.PI-heading, sine=Math.sin(yaw),cosine=Math.cos(yaw)
  const halfSin=Math.sin(yaw/2),halfCos=Math.cos(yaw/2),norm=Math.hypot(qx,qy,qz,qw)
  const a=(halfCos*qx+halfSin*qz)/norm,b=(halfCos*qy+halfSin*qw)/norm
  const c=(halfCos*qz-halfSin*qx)/norm,d=(halfCos*qw-halfSin*qy)/norm
  const m23=2*(b*c-a*d)
  const pitch=Math.asin(Math.max(-1,Math.min(1,-m23)))
  const upright=Math.abs(m23)<.9999999
  return {x:player.x+cosine*x+sine*z,y:player.height+y,z:player.z+sine*x-cosine*z,
    yaw:upright?Math.atan2(2*(a*c+b*d),1-2*(a*a+b*b)):Math.atan2(-2*(a*c-b*d),1-2*(b*b+c*c)),
    pitch,roll:upright?Math.atan2(2*(a*b+c*d),1-2*(a*a+c*c)):0}
}
