import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStatus, filterProjects} from '../src/utils/projectStatus';
import type {ProjectSummary} from '../src/types';
test('T08 projects and overlapping filters', () => {
  const p = {
    title: 'Đêm thứ hai',
    slug: 'night',
    missingRoles: [{id: 'hero'}],
    hasVideo: true,
    hasScript: true,
    artifacts: {video: {state: 'stale'}},
  } as ProjectSummary;
  assert.equal(projectStatus(p, 'night').step, 'cast');
  assert.deepEqual(filterProjects([], '', 'all', null), []);
  for (const key of ['cast', 'video', 'running'])
    assert.equal(filterProjects(Array(100).fill(p), 'dem', key, 'night').length, 100);
  assert.equal(filterProjects(Array(5).fill(p), '', 'review', 'night').length, 0);
});
