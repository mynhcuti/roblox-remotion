/**
 * Active Character Catalog — Huss is the ONLY built-in character.
 * All other roles are assigned to Roblox user avatars imported via Model Factory.
 */

export interface HussCastRef {
  kind: 'huss';
}

export interface ImportedAvatarCastRef {
  kind: 'imported';
  jobId: string;
  name: string;
  /** Path relative to public/, e.g. 'assets/imported-avatars/<jobId>/model.glb' */
  glbPath: string;
  robloxId?: string;
  modelVersion?: string | null;
}

export type CastRef = HussCastRef | ImportedAvatarCastRef;

export type CastMap = Record<string, CastRef | null | undefined>;

export const BUILTIN_CHARACTERS = {
  huss: {
    id: 'huss',
    name: 'Huss',
    description: 'Nhân vật có sẵn duy nhất của Roblox Factory (hoodie hồng, mũ len sao vàng, mặt ^D^).',
  },
} as const;

export const SKYBOXES = {
  day: 'assets/skyboxes/skybox-day.png',
  night: 'assets/skyboxes/skybox-night.png',
  sunset: 'assets/skyboxes/skybox-sunset.png',
} as const;
