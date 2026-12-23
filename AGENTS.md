# Roblox Remotion Factory (`roblox-remotion`)

This repository is a modular **9:16 (`1080x1920 @ 30fps`, `30–60s`) 3D Roblox Storytelling Shorts Factory** built with Remotion, Three.js (`@remotion/three`), rigged Roblox Toolbox assets, procedural noise PBR materials, 360° painted cloud skyboxes, and local Kokoro TTS (`am_adam` helium voice).

## Agent Instructions
- Whenever asked to create, edit, or render a Roblox Short video, **always load and follow the project-local skill**:
  `.agents/skills/roblox-short-factory/SKILL.md`
- **Hard Production Rules**:
  - **NO floating cards, head badges, UI popups, or Unicode emojis** — render ONLY clean captions (`<ShortsHUD />`).
  - **Information-driven editing (decoupled shot & dialogue timelines)**: cut when new visual information arrives (not on a rigid 3–5s timer or every speaker change). Allow holding a shot across two lines, cutting to listener reactions, or cutting to props before/after dialogue.
  - **Story-first hooks (0–2s)**: show what the character is doing, wanting, or noticing immediately via action, dialogue, or prop — do NOT force `"In this town / In this world"` openers, do NOT spoil the twist in the hook, and cut narration that merely repeats what is already visible. (`"In This Town"` may remain the series title.)
  - **Zero character clipping**: keep characters spaced **`>= 2.6` units** apart (`>= 3.2` when moving/gesturing) so bodies/arms never clip through each other.
  - **Voice presets**: support both legacy (`am_adam`, `pitch_factor=1.35`) and natural (`am_adam` narrator, `pitch_factor=1.10`, per-character/per-beat voice, speed, and deliberate `0.3–0.6s` reaction pauses). Do not place SFX at the start of every beat.
  - **Fallback review gate**: if automated script generation falls back to a generic template, mark `needsReview: true` with a clear reason and do NOT auto-run TTS/render without user approval.
  - **Character roster (Huss + Model Factory ONLY)**: **Huss** (`src/components/HussCharacter.tsx`) is the ONLY built-in character in the repository. All other characters MUST be Roblox user avatars imported via **Model Factory** (synced into `public/assets/imported-avatars/`) and rendered through `<CastCharacter />` (`src/components/CastCharacter.tsx`). Never substitute Huss for a role that was not explicitly assigned Huss; block rendering if any role is unassigned.
  - **Contextual facial expressions & realistic actions**: Characters' facial expressions (`faceExpression`: `happy` | `focused` | `shocked` | `deadpan` | `angry` | `scared`) and actions/poses MUST adapt naturally to each beat's context, emotion, and environment like real life — never freeze a single static smile across tense, painful, scared, or focused moments.
- Consult `public/assets/catalog-index.json` and `src/assets/catalog.ts` for built-in Huss metadata, imported avatar types, and skyboxes.
- If a script requires a setting beyond `RobloxTown`, build a new reusable 3D location inside `src/locations/` using `<RobloxSkybox />` (for exteriors) and `<NoiseMaterial />` (never flat untextured boxes or flat solid-color skies).
- Always use `npx.cmd` / `npm.cmd` on Windows PowerShell.
