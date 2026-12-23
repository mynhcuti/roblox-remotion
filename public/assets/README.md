# Assets (`public/assets/`)

- **`catalog-index.json`**: Index of built-in character (**Huss** only), `imported-avatars/`, and `skyboxes/`.
- **`imported-avatars/<jobId>/model.glb`**: Rigged Roblox user avatars imported via **Model Factory** in the Admin Panel and synced automatically for Remotion rendering.
- **`skyboxes/`**: 360° painted equirectangular cloud skyboxes (`skybox-day.png`, `skybox-night.png`, `skybox-sunset.png`).

Built-in character **Huss** is procedurally constructed in `src/components/HussCharacter.tsx` and does not depend on any external GLB files.
