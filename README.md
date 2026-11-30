# Robin Frens: Arcade Rescue

[Play in Decentraland](https://decentraland.org/jump?realm=adamg.dcl.eth) · World `adamg.dcl.eth` · [Game Over 2026](https://itch.io/jam/game-over-2026)

Play as Ash and rescue five kittens from a giant claw machine. Find the cartridges, learn each round’s weapon, and defeat the hammer-wielding WEB 3000. This repository contains the complete SDK7 scene source and runtime assets for v0.99.1. This update adds positional footsteps, a recurring capsule reminder, separate rune activation and impact sounds, and revised combat and effects levels.

## How to play

Pick up the first cartridge and insert it with **E**. Press **E** to close a lesson when you are ready, then take the weapon from the hatch. Watch the arena for warnings and follow the on-screen prompts.

| Input | Action |
|---|---|
| WASD / mouse | Move / look and aim |
| Left click | Attack or fire |
| Space | Jump |
| E | Pick up, interact, close a lesson or activate a ready rune |
| F | Place or return to a staff mark |
| 4 | Start a fresh run |

## Source and local preview

- `src/index.ts` connects the game, controls and renderer to Decentraland SDK7.
- `src/battle.ts` handles combat, health, progression and restarts.
- `src/stage.ts`, `src/effects.ts`, `src/rom5/` and the SDK helpers stage the arena, characters and feedback.
- `src/tutorial-monitor.ts` and `src/tutorial-atlas-renderer.ts` display the in-game lessons.
- `scene.json` describes the scene and `package-lock.json` pins the build dependencies.

To preview the scene locally, install Node.js and npm and run the following commands from this folder.

```sh
npm ci
npm run build
npm start
```

You can also import this folder into Creator Hub and choose Preview.

## Credits and license

Created by **Adam G (Robin Frens)** for Game Over 2026. The game was built with Decentraland SDK7 and Blender, with AI assistance for development and visual production. The audio includes original effects and credited third-party recordings. See [Audio credits](AUDIO-CREDITS.md) for sources and licenses.

The original game code is available under the [MIT license](LICENSE), including for commercial use. Dependencies retain their own licenses.

### Art, models and sound for fan projects

Adam G (Robin Frens) licenses the following original work from **Robin Frens: Arcade Rescue v0.99** under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/).

| Material | Where to find it |
| --- | --- |
| Ash’s in-game character artwork, including his coat and markings, and the original modeling, rigging and animation contributed by Robin Frens to his base game model | [Ash model](assets/models/ash.glb) and [coat texture](assets/models/shared-74f123f8faf99f3cc460921e742787c3aed4fce73f109023bec9f9c35517a19a.png) |
| The five rescued kittens’ in-game designs, including their original colors and markings, and the original modeling, rigging and animation contributed by Robin Frens to their game models | [Base kitten](assets/models/kitten.glb), [forest](assets/models/kitten-forest-nine-lives.glb), [midnight](assets/models/kitten-midnight-cheeky.glb), [plum](assets/models/kitten-plum-glhf.glb) and [rose](assets/models/kitten-rose-pixel-heart.glb) |
| The 16 original synthesized game sounds released in v0.99 | The original v0.99 recordings and their unchanged copies in this version, listed in [Audio credits](AUDIO-CREDITS.md) |

You can share or adapt this material in a noncommercial fan game, illustration or animation. Credit **Adam G (Robin Frens)**, link to the source and the license, and identify any changes you made. For example, a credit for recolored artwork could read “Ash artwork from *Robin Frens: Arcade Rescue* by Adam G (Robin Frens), used under CC BY-NC 4.0. Colors adapted.” Include the source and license links with that credit. Commercial use of this material requires separate permission.

This grant covers the rights Adam G (Robin Frens) holds in the listed material. Third-party recordings in the v0.99.1 mix retain the licenses listed in [Audio credits](AUDIO-CREDITS.md). It does not extend to third-party contributions, logos or trademark rights, other collection artwork, the boss, or unlisted game assets.
