import {AssetLoad,AssetLoadLoadingState,engine,LoadingState,Material,MaterialTransparencyMode,
  MeshRenderer,Transform,VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import baked from './rom4-contact-bake.json'

export type Rom4ShellContactInput={age:number;surface:Vector3;normal:Vector3}
type Projection={position:Vector3;rotation:Quaternion;diameter:number}
type Skin={projection:Projection;eye:Vector3;opacity:number}
export const rom4ShellContactTextures=baked.files
const images=rom4ShellContactTextures.map(src=>Material.Texture.Common({src}))
const white=Color3.White()
const diameterFactor=2

export function rom4LocalBreakAt(age:number) {
  if(age<=baked.start||age>=baked.end)return
  const frame=Math.round((age-baked.start)/(baked.end-baked.start)*(baked.frames.length-1))
  if(frame===0||frame===baked.frames.length-1)return
  const [pressure,opening,wave]=baked.frames[frame]
  return {frame,pressure,opening,wave}
}

export function rom4ContactSlot(frame:number,radius:number) {
  let band=0
  for(let i=1;i<baked.radii.length;i++){
    if(Math.abs(baked.radii[i]-radius)<Math.abs(baked.radii[band]-radius))band=i
  }
  const index=frame*baked.radii.length+band,capacity=baked.rows*baked.columns
  return {sheet:Math.floor(index/capacity),tile:index%capacity,band}
}

export function rom4ContactUvs(tile:number) {
  const {tile:width,pad,columns,size}=baked
  const x=tile%columns*width,y=Math.floor(tile/columns)*width,inset=pad+.5
  const left=(x+inset)/size,right=(x+width-inset)/size
  const bottom=1-(y+width-inset)/size,top=1-(y+inset)/size
  // The atlas was projected diametrically opposite the impact in the Bevy
  // preview. Rotate the sampled tile while preserving the world-space aim.
  const front=[right,top,left,top,left,bottom,right,bottom]
  return [...front,...front]
}

export function rom4LocalContactProjection(skin:Skin,input:Rom4ShellContactInput) {
  const {projection,eye}=skin,{surface,normal}=input
  const toEye=Vector3.subtract(eye,surface)
  if(Vector3.dot(normal,Vector3.normalize(toEye))<=.03)return
  const forward=Vector3.normalize(Vector3.subtract(eye,projection.position))
  const planeDepth=Vector3.dot(Vector3.subtract(eye,projection.position),forward)
  const factor=planeDepth/Math.max(.01,Vector3.dot(toEye,forward))
  const point=Vector3.subtract(eye,Vector3.scale(toEye,factor))
  const radial=Vector3.subtract(point,projection.position),length=Vector3.length(radial)
  const radius=length/projection.diameter*diameterFactor
  if(radius>1.012)return
  if(length<.001)return {radius,rotation:projection.rotation}
  const right=Vector3.scale(radial,1/length)
  // The atlas encodes the aperture along positive local X, then applies the
  // same quarter-turn correction as the regular Bevy shell texture.
  return {radius,rotation:Quaternion.lookRotation(forward,Vector3.cross(forward,right))}
}

function requestTextures() {
  const request=engine.addEntity(),pending=new Set(rom4ShellContactTextures)
  AssetLoad.create(request,{assets:rom4ShellContactTextures})
  return (path:string)=>{
    if(pending.has(path)){
      for(const {asset,currentState} of AssetLoadLoadingState.get(request))
        if(currentState===LoadingState.FINISHED)pending.delete(asset)
    }
    return !pending.has(path)
  }
}

export function createSdkRom4ShellContact(textureReady=requestTextures()) {
  const entity=engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  let previousTile=-1,previousSheet=-1,previousAlpha=-1
  function visible(show:boolean) {
    if(VisibilityComponent.get(entity).visible!==show)VisibilityComponent.getMutable(entity).visible=show
    return show
  }
  return (skin?:Skin,input?:Rom4ShellContactInput)=>{
    const live=input&&rom4LocalBreakAt(input.age)
    if(!skin||!input||!live)return visible(false)
    const aligned=rom4LocalContactProjection(skin,input)
    if(!aligned)return visible(false)
    const {sheet,tile}=rom4ContactSlot(live.frame,aligned.radius)
    if(!textureReady(rom4ShellContactTextures[sheet]))return visible(false)
    const alpha=skin.opacity,{projection}=skin,transform=Transform.getMutable(entity)
    transform.position=projection.position
    transform.scale=Vector3.create(projection.diameter,projection.diameter,projection.diameter)
    transform.rotation=aligned.rotation
    if(previousTile!==tile){previousTile=tile;MeshRenderer.setPlane(entity,rom4ContactUvs(tile))}
    if(previousSheet!==sheet||previousAlpha!==alpha){
      const texture=images[sheet]
      Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:white,emissiveIntensity:.93,
        albedoColor:Color4.create(0,0,0,alpha),metallic:0,roughness:1,castShadows:false,
        transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
      previousSheet=sheet
      previousAlpha=alpha
    }
    return visible(true)
  }
}
