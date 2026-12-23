import {createHash} from 'node:crypto';
import type {StoryFile} from './types';
export const revision = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
export function nextSlug(base: string, used: Set<string>) {
  let slug = base;
  for (let i = 2; used.has(slug); i++) slug = base + '-' + i;
  return slug;
}
function content(s: StoryFile) {
  return revision([s.title, s.idea, s.beats, s.shots, s.roles, s.genre]);
}
export function saveReview(current: StoryFile, next: StoryFile, approve: boolean): StoryFile {
  const fallbackReason =
    current.fallbackReason ||
    (current.needsReview ? current.reviewReason || 'Kịch bản mẫu cần duyệt.' : undefined);
  const needsReview =
    !!fallbackReason && !approve && (!!current.needsReview || content(current) !== content(next));
  return {
    ...next,
    slug: current.slug,
    fallbackReason,
    needsReview,
    reviewReason: needsReview ? fallbackReason : null,
  };
}
