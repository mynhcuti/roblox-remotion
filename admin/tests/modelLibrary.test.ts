import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import {createModelFactoryRouter} from '../server/modelFactory';
import type {ModelFactoryJob, CastRef} from '../src/types';
import {filterJobs, usingCharacter} from '../src/utils/modelLibrary';

test('history retains repeated jobs and usage matches assigned jobs only', () => {
  const jobs = Array.from({length: 55}, (_, i) => ({
    name: 'Mèo', robloxId: '44123', jobId: 'mf-' + i, status: i === 2 ? 'error' : 'completed',
  })) as ModelFactoryJob[];
  assert.equal(filterJobs(jobs, 'meo', 'completed').length, 54);
  assert.equal(filterJobs(jobs, '44123', 'error')[0].jobId, 'mf-2');
  assert.equal(filterJobs(jobs, 'mf-50', '').length, 1);
  const projects = jobs.map(job => ({
    title: 'Episode', slug: 'episode-' + job.jobId,
    castAssignments: {lead: {kind: 'imported', jobId: job.jobId} as CastRef, extra: null},
  }));
  assert.deepEqual(usingCharacter(projects, 'mf-2'), ['Episode (episode-mf-2)']);
});

test('Roblox settings report only mode, clear old mode and reject multiline input in a temporary project', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-settings-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const admin = path.join(root, 'admin');
  const server = express().use(express.json()).use(createModelFactoryRouter(admin)).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port + '/auth/';
  const save = (body: unknown) => fetch(base + 'config', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  assert.deepEqual(await (await save({apiKey: 'fixture-key'})).json(), {ok: true, configured: true, mode: 'api_key'});
  assert.deepEqual(await (await fetch(base + 'status')).json(), {configured: true, mode: 'api_key'});
  assert.equal((await save({apiKey: 'bad\nvalue'})).status, 400);
  assert.equal((await save({})).status, 400);
  assert.deepEqual(await (await save({cookie: 'fixture-cookie'})).json(), {ok: true, configured: true, mode: 'cookie'});
  assert.deepEqual(await (await save({apiKey: '', cookie: ''})).json(), {ok: true, configured: false, mode: null});
});
