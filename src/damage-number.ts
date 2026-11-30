type Point = {x:number;y:number}
type WorldPoint = Point & {z:number}
type View = {eye:WorldPoint;look:WorldPoint}

export const damageNumber = {
  version:1,
  scale:.75,
  offset:{x:.045992,y:-.065106},
  duration:.82,
  seriesGap:1.3,
  spread:true,
  series:[[0,0],[14,-9],[-11,-5],[8,8]]
} as const

export function damageFontSize(width:number,scale:number=damageNumber.scale) {
  return Math.max(26,Math.min(41,width*.033))*scale
}

export function placeDamageNumber(head:Point,width:number,height:number,series:number) {
  if(head.x < -24 || head.x > width+24 || head.y < -24 || head.y > height+24)return
  const [dx,dy]=damageNumber.series[series%damageNumber.series.length]
  const size=damageFontSize(width)
  return {
    x:Math.max(size,Math.min(width-size,head.x+width*damageNumber.offset.x+dx)),
    y:Math.max(size/2,Math.min(height-size/2,head.y+height*damageNumber.offset.y+dy))
  }
}

export function projectDamageHead(target:WorldPoint,view:View,width:number,height:number) {
  const fx=view.look.x-view.eye.x,fy=view.look.y-view.eye.y,fz=view.look.z-view.eye.z
  const length=Math.hypot(fx,fy,fz),flat=Math.hypot(fx,fz)
  if(!length || !flat || width<=0 || height<=0)return
  const x=target.x-view.eye.x,y=target.y-view.eye.y,z=target.z-view.eye.z
  const depth=(x*fx+y*fy+z*fz)/length
  if(depth<.06)return
  const right=(x*fz-z*fx)/flat
  const up=(y*flat-(x*fx+z*fz)*fy/flat)/length
  const scale=height/(2*Math.tan(28*Math.PI/180)*depth)
  return {x:width/2+right*scale,y:height/2-up*scale}
}
