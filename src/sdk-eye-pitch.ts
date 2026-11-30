import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Placement} from './stage'

export const sdkEyePitchClips = Array.from({length:17},(_,index)=>`EyePitch${index}`)

export function usesSdkEyePitch(pose: Placement): pose is Placement & {eyePitch: number} {
  return pose.model === 'boss-combat' && pose.clip === 'Idle' && pose.eyePitch !== undefined &&
    (pose.id === 'eye-boss' || /^trial-eye-copy-[12]-boss$/.test(pose.id))
}

export function drawSdkEyePitch(entity: Entity, pitch: number) {
  const index = Math.max(0,Math.min(16,Math.round((pitch+.24)/.06)))
  const clip = sdkEyePitchClips[index]
  const current = Animator.getClip(entity,clip)
  if (current.playing) return
  Animator.playSingleAnimation(entity,clip,true)
  const playing = Animator.getClip(entity,clip)
  playing.speed = 0
  playing.weight = 1
}
