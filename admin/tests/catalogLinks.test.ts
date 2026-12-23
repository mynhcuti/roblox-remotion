import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogLink, craftLink, factoryLink, marketplaceKey, marketplaceUrl, returnToCast} from '../src/utils/catalogLinks';

test('links only map Roblox Marketplace catalog assets and bundles with exact string IDs', () => {
  assert.equal(marketplaceKey('https://www.roblox.com/bundles/94120922002117788/name'), 'bundle:94120922002117788');
  assert.equal(marketplaceUrl('asset:1028606'), 'https://www.roblox.com/catalog/1028606');
  assert.equal(marketplaceKey('https://www.roblox.com/catalog/1028606?id=84'), 'asset:1028606');
  assert.equal(marketplaceKey('https://create.roblox.com/store/asset/6456'), null);
  assert.equal(marketplaceKey('https://roblox.com.example.org/catalog/888'), null);
  assert.equal(marketplaceUrl('bundle:1/../../other'), '');
});

test('round trip keeps catalog search and casting context but drops import job on return', () => {
  const p = new URLSearchParams({q: 'đỏ', category: 'Mũ', page: '2', state: 'available', role: 'shop keeper', project: 'project-a'});
  const factory = new URLSearchParams(factoryLink('asset:1028606', 'mf-import-1', p));
  assert.equal(factory.get('job'), 'mf-import-1');
  const catalog = new URLSearchParams(catalogLink(factory.get('item'), factory));
  for (const [k, v] of p) assert.equal(catalog.get(k), v);
  assert.equal(catalog.get('item'), 'asset:1028606');
  assert.equal(catalog.get('job'), null);
  assert.equal(returnToCast(factory), '?tab=studio&project=project-a&step=cast&role=shop+keeper');
  const craft = new URLSearchParams(craftLink('bundle:555', factory));
  assert.equal(craft.get('mode'), 'craft');
  assert.equal(craft.get('job'), null);
  assert.equal(marketplaceUrl(craft.get('item')), 'https://www.roblox.com/bundles/555');
  assert.equal(returnToCast(craft), returnToCast(factory));
});
