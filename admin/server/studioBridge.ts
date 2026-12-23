import fs from 'node:fs';
import path from 'node:path';
import type {StoryFile} from './types';
import {buildDirectorLuau} from '../../scripts/roblox-studio/generate-director-luau';

export interface StudioClipEntry {
  filename: string;
  publicPath: string;
  url: string;
  sizeBytes: number;
  updatedAt: string;
}

export function studioClipsDir(root: string, slug: string): string {
  return path.join(root, 'public', 'assets', 'studio-clips', slug);
}

export function listStudioClips(root: string, slug: string): StudioClipEntry[] {
  const dir = studioClipsDir(root, slug);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(mp4|webm|mov)$/i.test(f))
    .map((filename) => {
      const full = path.join(dir, filename);
      const stat = fs.statSync(full);
      return {
        filename,
        publicPath: `assets/studio-clips/${slug}/${filename}`,
        url: `/media/assets/studio-clips/${slug}/${filename}`,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function generateAndSaveDirectorLuau(root: string, story: StoryFile): {
  filePath: string;
  relativePath: string;
  luau: string;
  shotCount: number;
} {
  const luau = buildDirectorLuau(story);
  const outDir = path.join(root, 'out', 'roblox-studio');
  fs.mkdirSync(outDir, {recursive: true});
  const filePath = path.join(outDir, `${story.slug}-director.luau`);
  fs.writeFileSync(filePath, luau, 'utf8');
  return {
    filePath,
    relativePath: `out/roblox-studio/${story.slug}-director.luau`,
    luau,
    shotCount: story.shots?.length ?? 0,
  };
}
