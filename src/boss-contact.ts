import type { Point } from './battle'

type Body = Point & {yaw:number;height:number}

// Ground profiles in metres at the campaign scale (.8), facing +Z.
// The rear shoulders trace the cape rather than filling a rectangular box.
const standing: readonly (readonly [number,number])[] = [
  [-.42,.91],[.42,.91],[.69,.49],[.91,-.19],[1.01,-.62],[.78,-.94],
  [.46,-1.05],[-.46,-1.05],[-.78,-.94],[-1.01,-.62],[-.91,-.19],[-.69,.49]
]
const kneeling: readonly (readonly [number,number])[] = [
  [-.39,.48],[.39,.48],[.54,.19],[.54,-.39],[.34,-.53],[-.34,-.53],[-.54,-.39],[-.54,.19]
]
function edges(profile: typeof standing) {
  return profile.map(([x,z],i)=>{
    const [a,b]=profile[(i+1)%profile.length]
    const length=Math.hypot(a-x,b-z)
    const nx=(z-b)/length,nz=(a-x)/length
    return {nx,nz,extent:nx*x+nz*z}
  })
}
const standingEdges=edges(standing),kneelingEdges=edges(kneeling)

export function separateFromBoss(player:Body,previous:Point,boss:Body,knee:boolean,
    legal:(candidate:Point)=>boolean) {
  // The suspended boss can be walked under.
  if(player.height+.91<=boss.height||player.height>=boss.height+(knee?1.34:1.96))return
  if(Math.abs(player.x-boss.x)>1.6||Math.abs(player.z-boss.z)>1.6)return
  const sin=Math.sin(boss.yaw),cos=Math.cos(boss.yaw)
  const local=(p:Point)=>({x:(p.x-boss.x)*cos-(p.z-boss.z)*sin,z:(p.x-boss.x)*sin+(p.z-boss.z)*cos})
  const current=local(player),before=local(previous)
  const angle=player.yaw-boss.yaw,side=Math.cos(angle),ahead=Math.sin(angle)
  const options=(knee?kneelingEdges:standingEdges).map(({nx,nz,extent})=>{
    const margin=Math.hypot(.28*(nx*side-nz*ahead),.21*(nx*ahead+nz*side))
    const boundary=extent+margin
    const depth=boundary-nx*current.x-nz*current.z
    const from=nx*before.x+nz*before.z-boundary
    // Slide along the face the movement entered first, including approaches at a corner.
    return {nx,nz,depth,from,enter:from>=0?from/(from+Math.max(depth,1e-7)):-1}
  })
  if(options.some(edge=>edge.depth<=1e-7))return
  const entered=options.filter(edge=>edge.from>=0)
  const candidates=entered.length?entered:options
  candidates.sort((a,b)=>b.enter-a.enter||a.depth-b.depth)
  for(const {nx,nz,depth} of candidates){
    const d=depth+1e-5
    const p={x:player.x+d*(nx*cos+nz*sin),z:player.z+d*(nz*cos-nx*sin)}
    if(!legal(p))continue
    Object.assign(player,p)
    return
  }
  if(entered.length&&legal(previous))Object.assign(player,previous)
}
