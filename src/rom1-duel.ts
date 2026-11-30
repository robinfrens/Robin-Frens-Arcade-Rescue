// Campaign ROM 1 is the laser duel (the ship round has a separate schedule).
export const rom1Duel = {
  soloTargets: 2,
  targetSets: 2,
  targetsPerSet: 3,
  cloneCastRate: 2,
  hammerCastRate: 2,
  laserRate: 2,
  laserVolleyInterval: 1.5,
  clonesAppearInClip: 24/30,
  cloneCastEndInClip: 64/30,
  eyeCharge: 1.02,
  wallEyeLead: .64
} as const

export const rom1GroupTargets = rom1Duel.targetSets*rom1Duel.targetsPerSet
export const rom1TotalTargets = rom1Duel.soloTargets+rom1GroupTargets
