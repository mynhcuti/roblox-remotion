import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readCatalog} from '../server/catalog';
import {addJobToCharacterLibrary, listCompletedUserAvatars} from '../server/modelFactory';

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'local-catalog-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const write = (file: string, data: unknown) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data));
  };
  const list = (name: string, items: unknown[]) => write(`public/assets/${name}/catalog.json`, {items});
  const job = (jobId: string, fields: object = {}, glb?: Buffer) => {
    const dir = 'admin/data/model-factory/jobs/' + jobId;
    write(dir + '/job.json', {
      jobId, robloxId: '1028606', kind: 'item', status: 'completed', normalizedUrl: 'https://www.roblox.com/catalog/1028606',
      name: 'Red Baseball Cap', glbFileName: 'model.glb', assetTypeName: 'Hat', ...fields,
    });
    if (glb) write(dir + '/model.glb', glb);
  };
  for (const name of ['accessories', 'faces', 'animations']) list(name, []);
  return {write, list, job, admin: path.join(root, 'admin'), scan: () => readCatalog(path.join(root, 'admin'))};
}

function glb() {
  const json = JSON.stringify({asset: {version: '2.0'}, meshes: [{primitives: [{}]}]});
  const buffer = Buffer.alloc(20 + json.length);
  buffer.write('glTF');
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(buffer.length, 8);
  buffer.writeUInt32LE(json.length, 12);
  buffer.write('JSON', 16);
  buffer.write(json, 20);
  return buffer;
}

test('Marketplace taxonomy survives deduplication and stays searchable by parent category', async t => {
  const {list, scan} = fixture(t);
  const row = {id: '123', name: 'Suit', url: 'https://www.roblox.com/catalog/123'};
  list('marketplace', [{...row, categories: ['Trang phục / Bodysuit']}]);
  list('accessories', [{...row, kind: 'ShirtAccessory'}]);
  const {items, warnings} = await scan();
  assert.deepEqual(warnings, []);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0].categories, ['Trang phục / Bodysuit', 'Trang phục']);
  assert.deepEqual(items[0].versions.map(v => v.source), ['marketplace', 'accessories']);
  assert.equal(items[0].state, 'metadata');
});

test('keeps marketplace kinds distinct and merges categories, jobs and references without inflating counts', async t => {
  const {list, job, scan} = fixture(t);
  const hat = {id: '1028606', url: 'https://www.roblox.com/catalog/1028606', name: 'Red Baseball Cap', kind: 'Hat'};
  list('accessories', [hat]);
  list('faces', [{...hat, kind: 'FaceItem'}]);
  const bundle = {kind: 'bundle', normalizedUrl: 'https://www.roblox.com/bundles/1028606',
    bundleItems: [{type: 'Asset', id: 1028606, name: 'Red Baseball Cap'}, {type: 'Asset', id: 2}]};
  job('a', {}, glb());
  job('b', bundle, glb());
  job('c', {...bundle, status: 'error'});
  job('d', {kind: 'user', sourceOrigin: 'crafted', wornAssets: [{id: 1028606, assetType: 'Bundle · DynamicHead'}, {id: 1, assetType: 'Hat'}]});
  job('e', {normalizedUrl: 'https://create.roblox.com/store/asset/11223344', robloxId: '11223344'}, glb());
  job('f', {normalizedUrl: 'https://www.roblox.com/catalog/44', robloxId: '55'}, glb());
  job('g', {kind: 'place'}, glb());
  const first = await scan();
  assert.deepEqual(first.warnings, []);
  assert.equal(first.items.length, 2);
  const cap = first.items.find(i => i.key === 'asset:1028606')!;
  assert.deepEqual(cap.categories, ['Phụ kiện / Mũ', 'Phụ kiện', 'Khuôn mặt']);
  assert.equal(cap.versions.length, 3);
  assert.equal(cap.state, 'available');
  assert.equal(cap.inBundles?.length, 1);
  const pack = first.items.find(i => i.key === 'bundle:1028606')!;
  assert.equal(pack.versions.length, 1);
  assert.equal(pack.avatars?.[0].jobId, 'd');
  job('h', {}, glb());
  const next = await scan();
  assert.equal(next.items.length, 2);
  assert.equal(next.items.find(i => i.key === cap.key)?.versions.filter(v => v.glbUrl).length, 2);
});

test('isolates corrupt lists and invalid, empty or missing GLB files, recovers legacy CSV', async t => {
  const {write, job, scan} = fixture(t);
  write('public/assets/faces/catalog.json', '{');
  write('roblox-faces.csv', '"id","name","kind","creator","price","url","thumbnailUrl"\n"888","Green, ""new""","FaceItem","Joe","50","https://www.roblox.com/catalog/888",""');
  job('a');
  job('b', {}, Buffer.from('bad'));
  job('c', {}, Buffer.alloc(0));
  job('d', {glbFileName: '../model.glb'}, glb());
  write('admin/data/model-factory/jobs/model.glb', glb());
  const {items, warnings} = await scan();
  assert.equal(warnings.length, 1);
  assert.equal(items.length, 2);
  assert.equal(items[0].name, 'Green, "new"');
  assert.equal(items[0].state, 'metadata');
  assert.equal(items[1].state, 'missing');
  assert.equal(items[1].versions.length, 4);
  assert.ok(items[1].versions.every(v => !v.glbUrl));
});

test('exact raw references need processing, unrelated props and suggested clips do not count', async t => {
  const {write, list, scan} = fixture(t);
  const emote = (id: string) => ({id, kind: 'Emote', url: 'https://www.roblox.com/catalog/' + id, suggestedLocalClip: 'stand'});
  const rawFile = 'admin/data/animations-raw/emote-1.rbxm';
  write(rawFile, 'raw');
  write('public/assets/props/stand.glb', glb());
  write('public/assets/animations/clips/stand.json', {id: 'stand'});
  list('animations', [{...emote('1'), rawFile}, {...emote('2'), rawFile}, emote('3'),
    {...emote('4'), rawFile: 'admin/data/animations-raw/emote-4.rbxm'}]);
  const {items} = await scan();
  assert.deepEqual(items.map(item => item.state), ['raw', 'metadata', 'metadata', 'missing']);
});

test('only confirmed completed user imports and user crafts can be cast, not BodyParts bundles', t => {
  const {admin, job} = fixture(t);
  job('body', {kind: 'bundle', bundleType: 'BodyParts'}, glb());
  job('failed', {kind: 'user', status: 'error'}, glb());
  job('avatar', {kind: 'user'}, glb());
  job('craft', {kind: 'user', sourceOrigin: 'crafted'}, glb());
  assert.equal(addJobToCharacterLibrary(admin, 'body').ok, false);
  assert.equal(addJobToCharacterLibrary(admin, 'failed').ok, false);
  assert.equal(listCompletedUserAvatars(admin).length, 0);
  assert.equal(addJobToCharacterLibrary(admin, 'craft').ok, true);
  assert.equal(addJobToCharacterLibrary(admin, 'avatar').ok, true);
  assert.deepEqual(listCompletedUserAvatars(admin).map(it => it.jobId), ['avatar', 'craft']);
  job('craft', {kind: 'user', status: 'running'});
  assert.deepEqual(listCompletedUserAvatars(admin).map(it => it.jobId), ['avatar']);
});
