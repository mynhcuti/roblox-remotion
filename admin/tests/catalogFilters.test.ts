import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterCatalog, readFilters, writeFilters, type CatalogItem} from '../src/utils/catalogFilters';

function sample(id: string, name: string, importedAt: string | null): CatalogItem {
  return {id, key: `asset:${id}`, name, creator: 'Đỗ Bé', categories: ['Mũ'], importedAt, state: 'metadata',
    versions: [{source: 'accessories', importedAt, state: 'metadata'}]};
}

test('accent-independent search, state counts by source and category, unknown dates sorted last', () => {
  const items = [sample('5', 'Mũ xanh', null), sample('3', 'Mũ đỏ', '2026-01-01'), sample('4', 'Mũ vàng', '2026-12-13')];
  items[1].state = 'available';
  items[1].versions.push({source: 'factory', importedAt: null, state: 'available'});
  const filters = readFilters(new URLSearchParams('q=DO+be'));
  assert.deepEqual(filterCatalog(items, filters).matches.map(i => i.id), ['4', '3', '5']);
  assert.deepEqual(filterCatalog(items, {...filters, sort: 'oldest'}).matches.map(i => i.id), ['3', '4', '5']);
  for (const q of ['3', 'mu do', 'MŨ ĐỎ']) assert.deepEqual(filterCatalog(items, {...filters, q}).matches, [items[1]]);
  assert.equal(filterCatalog(items, {...filters, category: 'Tóc'}).counts.all, 0);
  assert.equal(filterCatalog(items, {...filters, source: 'factory'}).counts.all, 1);
  const available = filterCatalog(items, {...filters, state: 'available'});
  assert.equal(available.counts.metadata, 2);
  assert.equal(available.matches.length, 1);
  assert.deepEqual(readFilters(writeFilters(new URLSearchParams(), filters)), filters);
});

test('4,000 cards remain searchable without fetching thumbnails or GLBs', () => {
  const rows = Array.from({length: 4000}, (_, i) => sample(String(i), 'Vật phẩm ' + i, null));
  assert.deepEqual(filterCatalog(rows, readFilters(new URLSearchParams('q=vat+pham+3999'))).matches, [rows[3999]]);
});
