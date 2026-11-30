export const singleWaveWarningLead = .5
export const singleWaveWarningDiameter = 5.2

export function singleWaveWarningPose(age) {
  const onset = Math.max(0,1-age/.28)
  const pulse = (age/.68)%1
  return {
    outerScale:1-.13*onset*onset, outerAlpha:.83+.17*onset,
    innerScale:.46+.48*pulse, innerAlpha:.95*(1-pulse)**.72
  }
}
