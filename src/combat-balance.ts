// Balance for the campaign's ship and staff rounds (ROM 2–4).
export const shipDropInterval = 1.1
export const waveRepeatPause = 4
export const staffHitsPerRound = 6
export const rom4HitsPerShield = 7

export function shipArrowDamage(head: boolean) {
  return head ? 10 : 7
}
