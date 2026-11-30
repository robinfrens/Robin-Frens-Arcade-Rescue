import {
  Animator,GltfContainerLoadingState,GltfNodeModifiers,LoadingState,Material,
  MaterialTransparencyMode,Transform,VisibilityComponent
} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {rom4VfxAssets,sdkRom4Gltf,type Rom4World} from './sdk-rom4-shell'
import {preloadSdkTextures} from './sdk-texture-loading'
import manifest from './conduit-tube-frames.json'

type TubeName=keyof typeof manifest.tubes
const names=Object.keys(manifest.tubes) as TubeName[]
const [red,green,blue]=manifest.emissiveTint
const emissiveColor=Color3.create(red,green,blue)
const texturePath=(name:string,frame:number)=>`${rom4VfxAssets}conduit-${name}-${frame}.png`

function conduitMaterial(path:string) {
  const texture=Material.Texture.Common({src:path})
  return {texture,emissiveTexture:texture,emissiveColor,emissiveIntensity:manifest.emissiveGain,
    albedoColor:Color4.create(0,0,0,1),metallic:0,roughness:1,specularIntensity:0,
    castShadows:false,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND}
}

export function prepareConduitTubes(at:Rom4World) {
  const paths=[...new Set(names.flatMap(name=>{
    const {texture,frames}=manifest.tubes[name]
    return Array.from({length:frames},(_,i)=>texturePath(texture,i))
  }))]
  const materials=new Map(paths.map(path=>[path,conduitMaterial(path)]))
  const ready=preloadSdkTextures(paths)

  function createTube(name:TubeName) {
    const spec=manifest.tubes[name]
    const entity=sdkRom4Gltf(`conduit-${name}`)
    Animator.create(entity,{states:[]})
    let visible=false,pose=-1,textureFrame=-1

    function conceal() {
      if(!visible)return
      VisibilityComponent.getMutable(entity).visible=visible=false
    }

    function draw(from:Vector3,to:Vector3,age:number) {
      if(age<=0||age>=spec.lifetime){conceal();return}
      const delta=Vector3.subtract(to,from),length=Vector3.length(delta)
      if(length<.01){conceal();return}
      if(!visible&&GltfContainerLoadingState.getOrNull(entity)?.currentState!==LoadingState.FINISHED)return
      const index=Math.min(spec.frames-1,Math.floor(age*manifest.sampleRate))
      if(index!==pose) {
        Animator.createOrReplace(entity,{states:[{
          clip:`Phase${index}`,playing:true,loop:false,shouldReset:true,speed:1,weight:1
        }]})
        pose=index
      }
      const path=texturePath(spec.texture,index)
      const material=materials.get(path)
      if(index!==textureFrame&&material&&ready(path)){
        GltfNodeModifiers.createOrReplace(entity,{modifiers:[{
          path:'',castShadows:false,
          material:{material:{$case:'pbr',pbr:material}}
        }]})
        textureFrame=index
      }
      const axis=Vector3.scale(delta,1/length)
      const seed=Math.abs(axis.y)>.99?Vector3.Forward():Vector3.Up()
      const side=Vector3.normalize(Vector3.cross(seed,axis)),up=Vector3.cross(axis,side)
      const transform=Transform.getMutable(entity)
      transform.position=at(from.x,from.y,from.z)
      transform.rotation=Quaternion.lookRotation(axis,up)
      transform.scale=Vector3.create(1,1,length)
      if(!visible)VisibilityComponent.getMutable(entity).visible=visible=true
    }

    return {draw,conceal}
  }

  return {first:createTube('first'),bridge:createTube('bridge'),core:createTube('core'),
    braids:[createTube('braid-a'),createTube('braid-b')]}
}
