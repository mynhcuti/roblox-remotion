import type {ModelFactoryJob, ProjectSummary} from '../types';
import {normalized} from './catalogFilters';

export function matchesCharacter(entry: {name: string; username?: string | null; robloxId: string; jobId: string}, query: string) {
  const q = normalized(query);
  return !q || normalized([entry.name, entry.username, entry.robloxId, entry.jobId].join(' ')).includes(q);
}

export function filterJobs(jobs: ModelFactoryJob[], query: string, status: string) {
  return jobs.filter(job => (!status || job.status === status) && matchesCharacter(job, query));
}

export function usingCharacter(projects: Pick<ProjectSummary, 'castAssignments' | 'title' | 'slug'>[], jobId: string) {
  return projects.filter(p => Object.values(p.castAssignments || {}).some(ref => ref?.kind === 'imported' && ref.jobId === jobId))
    .map(p => p.title + ' (' + p.slug + ')');
}
