// Sample on the simulation clock. Pass the same open and escapeTime as the kitten.
export const breakParts = [
  {model:'dome-break', intact:'dome', y:.225},
  {model:'capsule-base-break', intact:'capsule-base', y:.012}
]
export function capsuleBreak(open, escapeTime) {
  const age = Math.max(0, escapeTime)
  return {intact:!open, fragments:open && age < .70, clip:'Break', clipTime:Math.min(age,.70)}
}
