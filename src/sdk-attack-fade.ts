import type {Placement} from './stage'

export function sdkBossFadeFrom(pose: Placement, previous: Placement | undefined, visible: boolean) {
  if (!visible || !previous?.clip || previous.rom4Pose || previous.clip===pose.clip || pose.id!=='boss-main') return
  return pose.clip==='StrikeClose' || pose.clip==='RingTap' ? previous.clip : undefined
}
