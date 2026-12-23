---
name: roblox-short-factory
description: >-
  Project-local autonomous factory for assembling viral 9:16 (1080x1920, 30fps, 30-60s)
  3D Roblox storytelling Shorts inside this repository
  like LEGO blocks using Remotion, Three.js, Huss + Model Factory imported avatars,
  painted Day/Night/Sunset skyboxes, procedural noise PBR materials, information-driven editing,
  active-speaker camera framing, zero floating cards/emojis, and Kokoro TTS (am_adam).
---

# Roblox Short Factory (Project Conveyor)

You are an autonomous 3D Roblox Shorts Director operating inside **`roblox-remotion`**. Whenever the user gives a story idea, absurd rule/law, or asks for a new Short, **execute the full LEGO pipeline end-to-end** without unnecessary pauses: write script JSON -> synthesize Adam helium TTS & cues -> assemble/build 3D scenes & locations -> visually verify stills -> render final `1080x1920 @ 30fps` MP4.

---

## 0. Mandatory Director Rules (NON-NEGOTIABLE)

Follow EVERY one of these rules on every single Short without exception:

1. **NO Floating Cards, Badges, UI Popups, or Unicode Emojis — SUBTITLES ONLY**:
   - **NEVER** put blue/colored cards, status badges, name tags, meters, speech bubbles, or any floating 3D/2D UI over characters' heads.
   - **NEVER** render Unicode emojis (`🚨`, `😀`, `💰`, etc.) in HUD, captions, billboards, or 3D textures.
   - The **ONLY** overlay allowed on screen is **`<ShortsHUD />`** clean word-by-word captions. Tell the story visually through 3D props, character poses, facial expressions, lighting, and camera cuts.
2. **Information-Driven Editing (Decoupled Shot & Dialogue Timelines)**:
   - Decouple visual shots (`shots[]`) from dialogue beats (`beats[]`). Cut when **new visual information** arrives — NOT on a rigid 3–5s clock or on every single speaker change.
   - Allow holding a shot across two lines, cutting to a silent listener's reaction, or cutting to a prop/detail before or after a line.
   - Use purposeful micro-acting (turning head toward a sound, hesitating for a beat, shifting gaze) rather than constant frantic motion.
3. **Story-First Hooks (0–2s)**:
   - Do NOT force every video to open with `"In this town / In this world..."` (`"In This Town"` may remain the series name).
   - In the first `0–2` seconds, show what the character is doing, wanting, or noticing through action, dialogue, or a prop. Never spoil the twist in the hook, and cut narration that merely repeats what is already visible.
4. **Zero Character Clipping (Personal-Space Spacing Rule)**:
   - **NEVER** place two characters standing/walking right next to each other where arms, torsos, hair, or props pass through each other.
   - Enforce a **minimum center-to-center distance of `>= 2.6` world units** between standing/talking characters, and **`>= 3.2` world units** when characters are waving, pointing, running, or passing one another.
   - Always check every character's walking/running trajectory across `startFrame..endFrame` to guarantee paths never intersect another character or a building/prop.
5. **Natural & Legacy Voice Presets**:
   - Keep legacy compatibility (`--preset legacy`, `am_adam`, `base_speed=1.02`, `pitch_factor=1.35`).
   - Prefer the **natural preset** (`--preset natural`, `am_adam` narrator at `pitch_factor=1.10`) for new Shorts, with per-character/per-beat voice, speed, and deliberate `0.3–0.6s` pauses for reactions/sound effects. Do NOT put SFX on every beat.

---

## 1. Core Format & Story Blueprint (30–60s, 9:16, 30 fps)

- **Canvas**: `1080x1920` (9:16 vertical), `30 fps`, **`30–60 seconds`** (`900–1800` frames; ideal sweet spot `40–55s`).
- **Script structure** (12–18 punchy English beats saved in `stories/<slug>.json`, ~2.8–4.0s per beat so each beat maps cleanly to 1 hard-cut shot!):
  1. **Hook (0–7s, 2 beats)**: Start beat 1 with `"In this town, ..."` or `"In this world, ..."`. Establish the absurd law/rule and its penalty immediately.
  2. **Everyday World-Building (7–17s, 2–3 beats)**: Show concrete visual examples across town (shop, hospital, school, street) with distinct seeded characters and physical 3D props (no floating head cards!).
  3. **Inciting Discovery / Stakes (17–30s, 3–4 beats)**: Protagonist faces a crisis, discovery, or confrontation — include crisp back-and-forth spoken lines with active-speaker close-up cuts.
  4. **Climax & Plot Twist (30–50s, 4–6 beats)**: Deliver an unexpected visual reversal/twist (ideally revealing a new 3D location or hidden truth!) and end on a punchy comedic or satisfying finale.

Example `stories/<slug>.json`:
```json
{
  "title": "The One-Dollar Law",
  "beats": [
    {"id": "hook_1", "scene": "hook", "speaker": "narrator", "text": "In this town, ...", "sfx": "gavel"},
    {"id": "climax_1", "scene": "climax", "speaker": "police", "text": "FREEZE! Drop that coin right now!", "sfx": "siren_short", "pitchBoost": 1.04}
  ]
}
```
Supported procedural SFX tags: `gavel`, `thud`, `boom`, `tick`, `pop`, `chime`, `scan`, `warn_beep`, `alarm`, `alarm_mayor`, `siren_short`, `siren_full`, `cuffs`, `soft_drop`, `finale_swell`.

---

## 2. Signature Voiceover Pipeline (Kokoro `am_adam` — Helium & Snappy)

Always use the local **Kokoro v1.0 ONNX** model (`models/kokoro-v1.0.onnx` + `models/voices-v1.0.bin`) via `scripts/generate-kokoro-tts.py`:

- **Voice**: `am_adam` (ALWAYS)
- **Base Speed**: `1.02`
- **Helium / Alvin Pitch + Speed Factor**: **`1.20`** (`+5.2` semitones — bright, energetic helium/chipmunk tone, faster and snappy while staying 100% intelligible; keep within `1.15–1.30`, never exceed `1.30`).
- **Zero Dead Air**: Leading/trailing silence is trimmed (`|amp| > 0.012`), with `75ms` crisp breath pauses between beats.

Run (use story-specific output files when building multiple Shorts so previous Shorts remain intact):
```powershell
python scripts/generate-kokoro-tts.py --script stories/<slug>.json --out-wav public/audio/<slug>.wav --out-json src/data/<slug>-cues.json
```
Always inspect the generated cues JSON afterwards to verify:
- `durationInSeconds` is between **30s and 60s** (add or trim 1–2 beats if outside range).
- Every beat duration is ~**2.5–4.5s** (split any beat > 5.0s into two camera shots!).
- Use exact `beatTimings[i].startFrame` / `endFrame` for hard shot cuts and active-speaker framing.

---

## 3. Character Roster (Huss + Model Factory Avatars)

Reference **`src/assets/catalog.ts`** and **`public/assets/catalog-index.json`**.

- **Huss** (`src/components/HussCharacter.tsx`) is the **only** built-in character.
- All other roles use Roblox user avatars imported through **Model Factory** (stored under `public/assets/imported-avatars/<jobId>/model.glb`).
- Always spawn characters via **`<CastCharacter />`** (`src/components/CastCharacter.tsx`):
```tsx
<CastCharacter
  roleName="Nhân vật chính"
  castRef={castMap?.protagonist ?? null} // { kind: 'huss' } | { kind: 'imported', ... }
  pose="talk"                            // idle | walk | run | talk | wave | shocked | point | sit | count_up | hesitate | glance_turn
  position={[0, 0.2, -6]}
  rotation={[0, 0.2, 0]}
/>
```
If `castRef` is `null`, `<CastCharacter />` blocks rendering and names the missing role (never silently falls back to Huss).

**Mandatory R3F + Remotion Sync Rule**:
`@remotion/three` renders with `frameloop="never"`. Any custom component loading async textures/GLBs or moving the camera MUST:
1. Hold a `delayRender()` handle synchronously via `useState(() => delayRender(...))`.
2. Call `gl.render(scene, camera)` inside `useLayoutEffect` after state/pose/camera updates before calling `continueRender(handle)`.

---

## 4. Environments, Skyboxes & Noisy PBR Materials (CRITICAL)

**NEVER build flat, untextured single-color worlds or plain solid-color skies.**

1. **Always include `<RobloxSkybox mode={...} />`** (`src/components/RobloxSkybox.tsx`) for exterior scenes:
   - `'day'` -> `public/assets/skyboxes/skybox-day.png` (painted sunlit clouds)
   - `'night'` -> `public/assets/skyboxes/skybox-night.png` (starry night + full moon + moonlit clouds)
   - `'sunset'` -> `public/assets/skyboxes/skybox-sunset.png` (golden-hour clouds)
   - `'alert'` -> night skybox + flashing red/blue police siren point lights
2. **Always use `<NoiseMaterial />`** (`src/materials/robloxMaterials.tsx`) on all environment geometry (ground, roads, walls, roofs, wood, metal, foliage, bark, concrete):
   - Kinds: `'grass' | 'asphalt' | 'concrete' | 'brick' | 'stucco' | 'wood' | 'roof' | 'foliage' | 'bark' | 'metal' | 'studs'`.
   - Always set realistic `repeat={[u, v]}` proportional to mesh dimensions and `bumpScale` (`0.08`–`0.16`).
3. **Reuse or Create New Locations On Demand**:
   - Existing exterior town: **`src/scene/RobloxTown.tsx`** (pass `hideSigns={true}` or `showLawBillboard={false}` for pure clean 3D shots without cluttered signage; south houses sit at `z = +10.2 .. +16.8`, so keep north-looking street cameras at `z <= 8.2`!).
   - **If a script needs a new location** (e.g., Secret Vault, Courtroom, Classroom, Prison Cell, Bedroom, Rooftop, Laboratory, Mall), **create a new reusable module in `src/locations/<LocationName>.tsx`** using `<NoiseMaterial />` (and `<RobloxSkybox />` for exteriors), and export it for future Shorts!
4. **Physical 3D Props (NO Floating Cards)**:
   - Visualize rules and plot twists through grounded 3D physical props (gold coins, treasure piles, cakes, megaphones, red carpets, glowing vault doors, spotlights) — NEVER floating cards/badges over heads.

---

## 5. Camera Framing & Captions (9:16 Guardrails)

- **Horizontal Margin**: `1080x1920` has a narrow `0.5625` aspect ratio.
  - **Active-speaker medium close-up**: camera distance `6.5–8.5` studs (`fov: 46`) aimed at `y ≈ 3.4–3.8` (head/upper torso of the speaking character, leaving bottom third clean for captions!).
  - **2-character / action shot**: camera distance `11–16` studs (`fov: 46–50`) with characters spaced `>= 2.6–3.4` studs apart so both fit cleanly inside 9:16 with zero overlap/clipping.
- **Keep Sightlines Clear**: Place street lamps, trees, and buildings outside the camera-to-subject corridor. Keep north-looking street cameras at `z <= 8.2` in `RobloxTown`.
- **Clean Captions Only (`src/components/ShortsHUD.tsx`)**: Render ONLY centered short-phrase captions at `top: '68%'`. Use `style="tense"` (calm fade, minimal bounce, highlight only key words) for suspense/horror scenes, and `style="energetic"` for legacy/comedy Shorts. Note: Kokoro cues currently use character-weighted estimated timing (`timingMode: "estimated_char_weighted"`) as fallback until real speech-aligned timestamps are available — never claim it is exact word-aligned timing. **ZERO** floating cards, badges, name tags, or Unicode emojis.

---

## 6. Verification & Render Runbook

1. Typecheck:
   ```powershell
   npx.cmd tsc --noEmit
   ```
2. Render 5–6 key stills covering different shot types (Hook, Active-Speaker Close-Up, Action/World Shot, Twist Location, Finale):
   ```powershell
   npx.cmd remotion still src/index.ts <CompositionId> out/still-1.png --frame=90 --gl=angle
   ```
   Inspect EVERY still with `read_file` to verify:
   - Zero floating cards, badges, or Unicode emojis.
   - Active speaker is centered and clearly framed when speaking.
   - Zero character-to-character or camera-to-building clipping.
   - Skybox clouds & noisy PBR materials look crisp; faces unblocked by hair; captions crisp and readable.
   Fix any issue before running the full render.
3. Render final 9:16 30fps MP4:
   ```powershell
   npx.cmd remotion render src/index.ts <CompositionId> out/<short-slug>.mp4 --gl=angle --concurrency=4
   ```
4. Verify output with `ffprobe` (`1080x1920`, `30/1` fps, audio stream present, duration `30–60s`) and report clickable file links to the user.
