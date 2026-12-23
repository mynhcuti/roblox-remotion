import type {ProjectSummary} from '../types';
export const filters = {
  all: 'Tất cả',
  review: 'Cần duyệt',
  cast: 'Thiếu vai',
  running: 'Đang chạy',
  video: 'Có MP4',
  error: 'Gặp lỗi',
};
export function projectStatus(p: ProjectSummary, running: string | null) {
  const tags: string[] = [];
  if (p.needsReview) tags.push('review');
  if (p.missingRoles.length) tags.push('cast');
  if (p.slug === running) tags.push('running');
  if (p.hasVideo) tags.push('video');
  if (['error', 'blocked', 'interrupted'].includes(p.lastRunStatus || '')) tags.push('error');
  const [step, cta] = p.needsReview
    ? ['script', 'Duyệt kịch bản']
    : p.missingRoles.length
      ? ['cast', 'Gán vai']
      : !p.hasScript
        ? ['check', 'Kiểm tra']
        : !p.hasAudio || p.artifacts.audio.state === 'stale'
          ? ['voice', 'Tạo giọng']
          : p.hasVideo && p.artifacts.video.state !== 'stale'
            ? ['publish', 'Xem bản xuất']
            : ['check', 'Kiểm tra'];
  return {tags, step, cta};
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
export function filterProjects(projects: ProjectSummary[], query: string, key: string, running: string | null) {
  return projects.filter(
    (p) =>
      norm(p.title + ' ' + p.slug).includes(norm(query.trim())) &&
      (key === 'all' || projectStatus(p, running).tags.includes(key)),
  );
}
