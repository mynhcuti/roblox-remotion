import type {CastMap} from '../../src/assets/catalog';
export type Chapter = {slug: string; frames: number; storyPath: string};
export type Episode = {
  slug: string;
  title: string;
  castAssignments: CastMap;
  chapters: Chapter[];
  needsReview?: boolean;
};
export function validateEpisode(e: Episode): string[] {
  const issues: string[] = [];
  if (e.needsReview) issues.push('Review the script before production');
  const total = e.chapters.reduce((n, c) => n + c.frames, 0);
  if (total < 18000 || total > 36000) issues.push('Expected 10–20 minutes');
  const names = new Set<string>();
  for (const c of e.chapters) {
    if (
      !/^[a-z0-9-]+$/.test(c.slug) ||
      names.has(c.slug) ||
      !Number.isInteger(c.frames) ||
      c.frames < 1 ||
      c.frames > 5400
    )
      issues.push('Invalid chapter ' + c.slug);
    names.add(c.slug);
  }
  for (const role of ['huss', 'mimi', 'ethan', 'ryan']) {
    const a = e.castAssignments[role];
    if (
      role === 'huss'
        ? a?.kind !== 'huss'
        : a?.kind !== 'imported' || a.glbPath !== 'assets/imported-avatars/' + a.jobId + '/model.glb'
    )
      issues.push('Missing cast ' + role);
  }
  return issues;
}
