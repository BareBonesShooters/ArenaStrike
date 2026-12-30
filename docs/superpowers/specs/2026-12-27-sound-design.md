# Sound and music: design

Date: 2026-12-27. Status: approved by the owner, with realism added.

## Goal

Sounds are believable rather than electronic beeps (gunshots above all): real enough, not a simulation, still clean and punchy. fights sound punchier, you can tell where enemies are by ear, each map has its own atmosphere, and the music moves with the fight.

## How sound works today

- Every sound is made in code (`js/02-render-audio.js`), rendered once, then played through Howler. Each gun already has its own voice.
- World sounds pan left and right, fade with distance and muffle behind walls (`sndAt`), but only bot shots, monster roars and monster attacks use this. Front and behind sound the same.
- Bots and other players make no footsteps. No map has ambient sound (lightning thunder aside).
- Each map has its own music. It builds with the fight only in Monster Rush.
- Settings has two sliders: Volume and Music.

## Approaches

1. **All in code** (chosen by the owner): nothing to download or license, no load time added, matches what exists. Sounds stay stylised rather than realistic.
2. Code plus a few recordings: better gunshots and nature sounds, but adds downloads and licence tracking.
3. Mostly recordings: most realistic, but heavy to load and would replace the existing engine.

## Design

In build order.

1. **Guns and hits.** Gunshots are rebuilt from the parts of a real shot: a sharp crack, a muzzle blast of filtered noise, a low thump, echoes off nearby surfaces, a decaying tail and the action's mechanical clicks. No square or saw-wave beeps. Each family keeps its character (a shotgun booms, a sniper cracks and rolls, an SMG snaps). Sci-fi guns stay sci-fi but use noise and resonance, not beeps. Body hit, headshot and kill each get a distinct physical sound (thud, crack and clank, heavy thud). Punch comes from shape, not from raising the overall loudness.
2. **Everything else in the fight** (reloads, shells, bullets passing, explosions, melee, monsters, footsteps, menu clicks) gets the same treatment: textured, physical sounds in place of tones.
3. **Locating enemies.**
   - Bots, monsters and other players make footsteps you can hear from their direction, louder when close, dulled through walls. Only the 3 nearest are heard. Your own steps stay quieter than theirs.
   - Sounds from behind you are duller than sounds from in front.
   - This gives players new information, in matches against people too, equally to both sides. Bot behaviour does not change.
4. **Map atmosphere.** One quiet looping bed per map, matched to its look: wind (desert, frost, spire), birds and insects (meadow, autumn), bubbling and frogs (swamps), crackle and rumble (forge), drips (temple), low hum (neon). Only the current map's loop is held in memory. Off on the Potato quality setting.
5. **Music.** It builds with the fight in every mode: enemies close, damage dealt or taken, low health, match point; it settles between rounds. A boss entering its next phase switches to a harder version of the boss track with a crossfade.
6. **Effects slider.** A third slider, "Effects", for every sound that is not music, ambience included. It defaults to 100%, is saved like the others, and Volume stays the master.

## Limits

- No audio files and no new libraries.
- Nothing new is rendered before the game is playable, and nothing heavy during a fight.
- Mute and the low-health muffle keep working on every new sound.

## Checking it

Each new sound is measured and drawn (waveform and spectrogram): how fast it hits, how long it rings, how its weight sits between low and high, and whether any pure tone is left in it. Gunshot files are also given to the owner to listen to early. Unit tests cover these measurements and the logic: direction and behind dulling, footstep timing and the 3-nearest cap, music intensity per mode, slider levels. Whether it sounds good can only be judged by ear, so the owner listens before it goes live.

## Left to the builder

Exact frequencies and timings, how the behind dulling is routed, and whether other players' crouching is known well enough to quieten their steps.
