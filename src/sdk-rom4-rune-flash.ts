import type {Placement} from './stage'
import type {SdkRuneFinish} from './sdk-runes'
import type {rom4RuneLinkFrame} from './sdk-rom4-link'
import {preloadSdkTextures} from './sdk-texture-loading'
import recipe from './rom4-rune-flash.json'
import firstRecipe from './rom4-rune-flash-first.json'

type Link = ReturnType<typeof rom4RuneLinkFrame>

const file = (number:number,frame:number) => `assets/rom4-rune-flash/rune-${number}-${frame}.png`
const firstFile = (number:number,frame:number) => `assets/rom4-first-rune/rune-${number}-${frame}.png`
const texturePaths = Array.from({length: recipe.runes}, (_,i) => [
  ...recipe.phases.map((_,frame) => file(i+1,frame)),
  ...firstRecipe.frames.map((_,frame) => firstFile(i+1,frame))
]).flat()

export function rom4RuneFlashFrame(age:number,state:string) {
  if(age<0||age>=recipe.cutoff||(state!=='ready'&&state!=='discharge'))return -1
  const ready=state==='ready'
  let best=-1,delta=Infinity
  for(const [frame,phase] of recipe.phases.entries()){
    if((phase<recipe.switch)!==ready)continue
    const distance=Math.abs(age-phase)
    if(distance<delta){best=frame;delta=distance}
  }
  return best
}

export function firstRuneFlashFrame(flow:number,flash:number,ember:number,state:string) {
  if(flash+ember<.008)return -1
  const [flowWeight,flashWeight,emberWeight]=firstRecipe.weights
  let best=-1,delta=Infinity
  for(const [i,phase] of firstRecipe.frames.entries()){
    if(phase.state!==state)continue
    const distance=flowWeight*(flow-phase.flow)**2+flashWeight*(flash-phase.flash)**2+emberWeight*(ember-phase.ember)**2
    if(distance<delta){best=i;delta=distance}
  }
  return best
}

export function createSdkRom4RuneFlash() {
  const ready=preloadSdkTextures(texturePaths)
  return (pose:Placement,base:SdkRuneFinish|undefined,link:Link):SdkRuneFinish|undefined => {
    if(!base||!pose.rom4Rune||!link)return base
    if(pose.model===`rune-${link.first+1}`){
      const frame=firstRuneFlashFrame(link.firstFlow,link.firstFlash,link.firstEmber,pose.runeState??'')
      if(frame<0)return base
      const emissive=firstFile(link.first+1,frame)
      if(!ready(emissive))return {...base,glow:base.glow+Math.round((link.firstFlash*.5+link.firstEmber*.42)*8)/8}
      return {...base,emissive,glow:firstRecipe.gain}
    }
    if(pose.model!==`rune-${link.second+1}`)return base
    const frame=rom4RuneFlashFrame(link.discharge,pose.runeState??'')
    if(frame<0)return base
    const emissive=file(link.second+1,frame)
    // The ordinary rune map is already on the GLB. Amplify it while the flash map loads.
    if(!ready(emissive))return {...base,glow:base.glow+Math.round(link.secondFlash*4)/8}
    return {...base,emissive,glow:recipe.gain}
  }
}
