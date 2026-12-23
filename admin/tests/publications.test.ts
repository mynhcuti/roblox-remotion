import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import type {AddressInfo} from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test, {type TestContext} from 'node:test';
import express from 'express';
import {createYoutubeRouter} from '../server/publications';
import {scheduledTime, vietnamTime} from '../src/utils/publications';

async function setup(t: TestContext) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publication-'));
  const historyPath = path.join(outDir, 'history.json');
  const project = {
    slug: 'episode', title: 'Same title', videoFileName: 'dedicated.mp4', thumbnailFileName: 'episode-thumbnail.jpg',
    artifacts: {video: {state: 'stale' as const, version: 'render-1'}},
  };
  fs.writeFileSync(path.join(outDir, 'episode.mp4'), 'wrong file');
  fs.writeFileSync(path.join(outDir, project.videoFileName), 'right file');
  fs.writeFileSync(path.join(outDir, project.thumbnailFileName), 'image');
  const calls = {puts: 0, schedule: '', thumbnail: 0};
  const request: typeof fetch = async (url, args) => {
    const pathname = new URL(String(url)).pathname;
    if (pathname.endsWith('/channels')) return Response.json({items: [{id: 'channel', snippet: {title: 'My channel'}}]});
    if (pathname.startsWith('/youtube/') && pathname.endsWith('/videos')) return Response.json({items: [{
      id: 'legacyvideo', snippet: {channelId: 'channel', title: project.title, publishedAt: '2026-12-01T00:00:00Z'},
      status: {privacyStatus: 'public'},
    }]});
    if (pathname.endsWith('/videos')) {
      calls.schedule = JSON.parse(String(args?.body)).status.publishAt;
      await new Promise(resolve => setTimeout(resolve, 40));
      return new Response(null, {headers: {location: 'https://example.invalid/upload'}});
    }
    if (pathname === '/upload') {
      assert.equal(String(args?.body), 'right file');
      calls.puts++;
      return Response.json({id: 'new-video01'});
    }
    if (pathname.endsWith('/thumbnails/set')) {
      calls.thumbnail++;
      assert.equal(JSON.parse(fs.readFileSync(historyPath, 'utf8'))[0].videoId, 'new-video01');
      throw new Error('connection lost');
    }
    throw new Error('Unexpected request');
  };
  async function start() {
    const app = express().use(express.json()).use(createYoutubeRouter({
      outDir, historyPath, projects: () => [project], request, token: async () => 'mock',
    }));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    t.after(() => { server.close(); });
    return async (route: string, body?: unknown) => {
      const res = await fetch(base + route, body ? {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
      } : {});
      return {status: res.status, data: await res.json()};
    };
  }
  t.after(() => fs.rmSync(outDir, {recursive: true, force: true}));
  const api = await start();
  const {data: expected} = await api('/upload-context?slug=episode');
  const payload = {
    slug: project.slug, expected, title: project.title, useThumbnail: true, acceptOlder: true,
    privacyStatus: 'private', publishAt: scheduledTime('2099-01-01T00:03'),
  };
  return {api, start, outDir, project, payload, calls};
}

test('One MP4 per channel and digest even across overlapping requests, failed thumbnail and restart', async t => {
  const {api, start, payload, calls, outDir} = await setup(t);
  const results = await Promise.all([api('/upload', payload), api('/upload', payload)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const success = results.find(r => r.status === 200)!.data;
  assert.match(success.thumbnailWarning, /ảnh bìa/);
  assert.equal(calls.thumbnail, 1);
  assert.equal(calls.schedule, '2098-12-31T17:03:00.000Z');
  assert.match(vietnamTime(calls.schedule), /01\/01\/2099/);
  const restarted = await start();
  const {data} = await restarted('/publications');
  assert.deepEqual(data.publications, [success.publication]);
  const [receipt] = data.publications;
  assert.equal(receipt.channelId, 'channel');
  assert.equal(receipt.fileName, 'dedicated.mp4');
  assert.equal(receipt.version, 'render-1');
  assert.equal(receipt.publishAt, calls.schedule);
  assert.equal(receipt.thumbnail, 'failed');
  assert.equal(receipt.privacyStatus, 'private');
  fs.mkdirSync(path.join(outDir, 'versions', 'episode'), {recursive: true});
  fs.linkSync(path.join(outDir, 'dedicated.mp4'), path.join(outDir, 'versions', 'episode', 'render-1.mp4'));
  assert.equal((await restarted('/publications')).data.publications[0].archiveUrl, '/media/versions/episode/render-1.mp4');
  assert.equal((await restarted('/upload-context?slug=episode')).data.duplicate.videoId, receipt.videoId);
  assert.equal((await restarted('/upload', payload)).status, 409);
  assert.equal(calls.puts, 1);
});

test('Recheck stale file consent, explicit timezone and exact MP4 bytes on submit', async t => {
  const {api, payload, calls, outDir, project} = await setup(t);
  assert.equal((await api('/upload', {...payload, acceptOlder: false})).status, 409);
  assert.equal((await api('/upload', {...payload, publishAt: '2099-01-01T00:03'})).status, 400);
  assert.equal((await api('/upload', {...payload, privacyStatus: 'public'})).status, 400);
  fs.writeFileSync(path.join(outDir, project.videoFileName), 'updated');
  assert.equal((await api('/upload', payload)).status, 409);
  assert.equal(calls.puts, 0);
});

test('Manual links use a verified ID and preserve unknown MP4 version for legacy videos', async t => {
  const {api, project, calls} = await setup(t);
  const link = {videoId: 'legacyvideo', slug: project.slug};
  assert.deepEqual((await api('/publications')).data.publications, []);
  assert.equal((await api('/publications/link', {...link, slug: 'missing'})).status, 404);
  const response = await api('/publications/link', link);
  assert.equal(response.status, 200);
  assert.equal(response.data.version, null);
  assert.equal(response.data.digest, null);
  assert.equal(response.data.source, 'manual');
  assert.equal((await api('/publications/link', link)).status, 409);
  assert.equal(calls.puts, 0);
});
