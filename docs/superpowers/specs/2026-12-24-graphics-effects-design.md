# Graphics effects - design (approved by the owner 2026-12-24)

Goal: a richer look without slowing phones. Keep the flat low-poly Lambert style and the current renderer (vendored Three.js r187, global T).

Add:
1. ACES filmic tone mapping, Medium and up, exposure retuned per map so brightness stays close to today.
2. Procedural noise detail on the ground (all maps that lack the grass detail today), Medium and up.
3. Normal map on the ground only, High and Ultra, derived from the same noise.
4. Sun backlight (fake subsurface) on flags, grass and vines, Medium and up; the gate flags wave.
5. Sky sheen (Fresnel + sun glint) on the swamp bog, Medium and up.

Already in the game, unchanged: soft shadows, character rim light, bloom (High/Ultra), ground contact occlusion (all levels; bakeGround) and GTAO (Ultra), mist/haze/shafts.
Skipped: planar reflections (second scene draw), caustics (no clear water), roughness maps (needs PBR materials), true volumetric fog.

Low and Potato: no visual or cost change.
Approaches: (A, chosen) targeted additions to the current materials; (B) switch to PBR everywhere - much heavier on phones, every map re-tuned.
