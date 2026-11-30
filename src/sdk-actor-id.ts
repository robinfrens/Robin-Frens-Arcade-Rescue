// Stage identifies both actor and costume. Variant preparation uses the actor identity.
export function sdkActorId(id: string) {
  if (/^ash-ash-(?:hammer|bow|staff|dagger)$/.test(id)) return 'ash'
  if (id === 'boss-ship-cast' || /^eye-boss(?:-clone-cast|-boss-combat)?$/.test(id)) return 'boss-main'
  return id.replace(/^(trial-eye-copy-[12]-boss)-boss-combat$/, '$1')
}
