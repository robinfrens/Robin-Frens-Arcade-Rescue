import {rom4FloorAcross,rom4FloorMarkUvs} from './rom4-floor-lines'
import {engine,GltfContainer,GltfNodeModifiers,Material,MaterialTransparencyMode,MeshRenderer,TextureFilterMode,TextureWrapMode,Transform,VisibilityComponent} from '@dcl/sdk/ecs'
import {Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {runeSpots} from './design-challenges'
import {floorWaveSpeed} from './rom4-timing.mjs'
import layout from './rom4-deck-layout.json'
import {rom4Visible,type Rom4World} from './sdk-rom4-shell'

type XZ={x:number;z:number}
const {edge,minX,minZ,rows,columns,halfOpening}=layout
const levelTextures=Array.from({length:9},(_,level)=>Material.Texture.Common({
  src:level===0?'assets/models/rom4-single-deck-0.png':'assets/ui/rom4-single-deck-'+level+'.png',filterMode:TextureFilterMode.TFM_POINT,wrapMode:TextureWrapMode.TWM_REPEAT}))
const trackHalf=.19,frontStart=-.25-trackHalf,frontEnd=1.60+trackHalf
const deckBase=Quaternion.fromEulerDegrees(0,180,0)
const deckInverse={x:-deckBase.x,y:-deckBase.y,z:-deckBase.z,w:deckBase.w}
const floorTrack={x:Quaternion.lookRotation(Vector3.Up(),Vector3.Backward()),z:Quaternion.lookRotation(Vector3.Up(),Vector3.Right())}
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const ease=(n:number)=>{const k=unit(n);return k*k*(3-2*k)}

export function rom4FallingTile(age:number,x:number,z:number,impact:XZ) {
  const local=age-(Math.abs(x-impact.x)+Math.abs(z-impact.z)+edge)/floorWaveSpeed
  const fall=Math.max(0,local-.17), tilt=Math.min(fall,.34)*Math.sin(x*5-z)
  // deckBase rotates both horizontal axes by 180°, so its local tilt has the opposite sign.
  return {drop:Math.min(18,10*fall*fall),pitch:Math.atan(-tilt*.22),roll:Math.atan(-tilt*.54),drain:ease(local/.19)}
}

type Seam={fixed:number;from:number;to:number;low:number;high:number;axis:'x'|'z'}

function deckSeams() {
  const seams:Seam[]=[]
  for(const axis of ['x','z'] as const){
    const parallel=axis==='x'?columns:rows
    const perpendicular=axis==='x'?rows:columns
    const start=axis==='x'?minX:minZ, cross=axis==='x'?minZ:minX
    for(let i=0;i<=parallel;i++){
      const fixed=start+i*edge
      const holes=runeSpots.map(p=>axis==='x'?[p.x-fixed,-p.z]:[-p.z-fixed,p.x])
        .filter(([side])=>Math.abs(side)<halfOpening+trackHalf)
      const end=cross+perpendicular*edge
      const edges=[...new Set([cross,end,...holes.flatMap(([,along])=>[along-halfOpening,along+halfOpening])])]
        .filter(at=>at>=cross&&at<=end).sort((a,b)=>a-b)
      for(let j=1;j<edges.length;j++){
        const from=edges[j-1],to=edges[j],span=(from+to)/2
        const covered=holes.filter(([,along])=>Math.abs(along-span)<halfOpening)
        if(covered.some(([side])=>Math.abs(side)<halfOpening))continue
        let low=Math.max(-trackHalf,start-fixed),high=Math.min(trackHalf,start+parallel*edge-fixed)
        for(const [side] of covered){
          if(side<0)low=Math.max(low,side+halfOpening)
          else high=Math.min(high,side-halfOpening)
        }
        if(high>low)seams.push({fixed,from,to,low,high,axis})
      }
    }
  }
  return seams
}

const seams=deckSeams()
const tileTolerance=.004

function supportTile(along:number,across:number,axis:Seam['axis']) {
  const x=axis==='x'?across:along,z=axis==='x'?along:across
  const col=Math.max(0,Math.min(columns-1,Math.floor((x-minX)/edge)))
  const row=Math.max(0,Math.min(rows-1,Math.floor((z-minZ)/edge)))
  return row*columns+col
}

// The source material lights a short section of each deck seam at the moving Manhattan-distance front.
export function rom4FrontSegments(age:number,impact:XZ) {
  if(age<0||age>=4.5)return []
  const sections:{a:XZ;b:XZ;width:number;length:number;axis:Seam['axis'];u0:number;u1:number;v0:number;v1:number;tile:number}[]=[]
  const poses:ReturnType<typeof rom4FallingTile>[]=[]
  function pose(tile:number){
    const [x,z]=layout.tiles[tile]
    return poses[tile]??(poses[tile]=rom4FallingTile(age,Number(x),-Number(z),impact))
  }
  function separates(from:number,to:number){
    if(from===to)return false
    const first=pose(from),second=pose(to)
    return Math.abs(first.drop-second.drop)>tileTolerance||Math.abs(first.pitch-second.pitch)>tileTolerance||
      Math.abs(first.roll-second.roll)>tileTolerance
  }
  for(const {fixed,from,to,low:bottom,high:top,axis} of seams){
    const side=fixed-(axis==='x'?impact.x:-impact.z)
    for(const {low,high,far} of rom4FloorAcross(bottom,top,-side)){
      const outward=age*floorWaveSpeed-far*side
      const peak=axis==='x'?-impact.z:impact.x
      const inner=Math.max(0,outward-frontEnd),outer=Math.max(0,outward-frontStart)
      if(outer<=0)continue
      for(const sign of [-1,1]){
        const a=Math.max(from,peak+(sign<0?-outer:inner))
        const b=Math.min(to,peak+(sign<0?-inner:outer))
        if(b-a<.008)continue
        const u=(offset:number)=>unit(.5+far*offset/(2*trackHalf))
        const v=(along:number)=>unit((outward-Math.abs(along-peak)-frontStart)/(frontEnd-frontStart))
        const support=fixed+(far>0?high*.6+low*.4:low*.6+high*.4)
        const across=fixed+(low+high)*.5
        const origin=axis==='x'?minZ:minX, ends=[a]
        for(let line=origin+(Math.floor((a-origin)/edge)+1)*edge;line<b-.008;line+=edge){
          if(line-a>=.008&&separates(supportTile(line-.001,support,axis),supportTile(line+.001,support,axis)))ends.push(line)
        }
        ends.push(b)
        for(let i=1;i<ends.length;i++){
          const from=ends[i-1],to=ends[i],middle=(from+to)*.5
          sections.push({a:axis==='x'?{x:across,z:-from}:{x:from,z:-across},b:axis==='x'?{x:across,z:-to}:{x:to,z:-across},
            width:high-low,length:to-from,axis,u0:u(axis==='x'?low:high),u1:u(axis==='x'?high:low),v0:v(from),v1:v(to),
            tile:supportTile(middle,support,axis)})
        }
      }
    }
  }
  return sections
}

export function createSdkRom4Deck(at:Rom4World) {
  const track=Material.Texture.Common({src:'assets/ui/rom4-floor-front.png',filterMode:TextureFilterMode.TFM_BILINEAR})
  const tiles=layout.tiles.map(([rawX,rawZ,name])=>{
    const x=Number(rawX),z=-Number(rawZ)
    const entity=engine.addEntity()
    GltfContainer.create(entity,{src:`assets/models/sdk-rom4-fall-${name}.glb`,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    Transform.create(entity,{position:at(x,-.0525,z),rotation:deckBase})
    VisibilityComponent.create(entity,{visible:false})
    return {entity,x,z,drain:0,drop:0,pitch:0,roll:0}
  })
  const marks:ReturnType<typeof mark>[]=[]
  function mark(){
    const entity=engine.addEntity()
    Transform.create(entity)
    VisibilityComponent.create(entity,{visible:false})
    Material.setPbrMaterial(entity,{texture:track,albedoColor:Color4.White(),
      castShadows:false,metallic:0,roughness:1,specularIntensity:0,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
    return {entity,uv:[] as number[]}
  }
  let idle=true,visibleMarks=0
  return (age:number,impact:XZ)=>{
    const down=age>=0&&age<4.5
    if(!down&&idle)return
    // Do the same reset before the next collapse, with a bounded number of hidden writes.
    let resetBudget=6,resetPending=false
    for(const tile of tiles){
      const {entity,x,z}=tile
      const {drop,pitch,roll,drain}=down?rom4FallingTile(age,x,z,impact):{drop:0,pitch:0,roll:0,drain:0}
      const visible=down&&drop<4.35
      rom4Visible(entity,visible)
      if(!visible){
        if(down||(!tile.drop&&!tile.pitch&&!tile.roll&&!tile.drain))continue
        if(resetBudget===0){resetPending=true;continue}
        resetBudget--
      }
      if(drop!==tile.drop||pitch!==tile.pitch||roll!==tile.roll){
        const tr=Transform.getMutable(entity)
        tr.position=at(x,-.0525-drop,z)
        tr.rotation=Quaternion.multiply(deckBase,Quaternion.fromRotationYawPitchRoll(0,pitch,roll))
        tile.drop=drop;tile.pitch=pitch;tile.roll=roll
      }
      const level=Math.round(drain*8)
      if(level===tile.drain)continue
      tile.drain=level
      GltfNodeModifiers.createOrReplace(entity,{modifiers:[{path:'DeckFace',castShadows:false,material:{material:{$case:'pbr',
        pbr:{texture:levelTextures[level],albedoColor:Color4.White(),metallic:0,roughness:1,specularIntensity:0}}}}]})
    }
    const signals=rom4FrontSegments(age,impact)
    let shown=0
    for(const {a,b,width,length,axis,u0,u1,v0,v1,tile} of signals){
      const support=tiles[tile]
      if(!VisibilityComponent.get(support.entity).visible)continue
      const item=marks[shown]??(marks[shown]=mark()),tr=Transform.getMutable(item.entity)
      const floor=Transform.get(support.entity),rotation=Quaternion.multiply(floor.rotation,deckInverse)
      const offset={x:(a.x+b.x)*.5-support.x,y:.0545,z:(a.z+b.z)*.5-support.z}
      tr.position=Vector3.add(floor.position,Vector3.rotate(offset,rotation))
      tr.rotation=Quaternion.multiply(rotation,floorTrack[axis])
      tr.scale={x:width,y:length,z:1}
      const uv=rom4FloorMarkUvs(u0,v0,u1,v1).map(value=>Math.round(value*4096)/4096)
      if(!uv.every((value,i)=>value===item.uv[i])){
        MeshRenderer.setPlane(item.entity,uv);item.uv=uv
      }
      rom4Visible(item.entity,true)
      shown++
    }
    for(let i=shown;i<visibleMarks;i++)rom4Visible(marks[i].entity,false)
    visibleMarks=shown
    idle=!down&&!resetPending
  }
}
