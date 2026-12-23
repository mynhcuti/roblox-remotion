import test from 'node:test';
import assert from 'node:assert/strict';
import {forgetDraft, readDrafts, writeDraft} from '../src/hooks/useStoryDraft';

function memoryStore(): Storage {
  const items = new Map<string, string>();
  return {
    get length() { return items.size; },
    clear: () => items.clear(),
    key: i => [...items.keys()][i] ?? null,
    removeItem: key => { items.delete(key); },
    setItem: (key, value) => { items.set(key, value); },
    getItem: key => items.get(key) ?? null,
  };
}

const story = {slug: 'episode', title: 'A', beats: [], needsReview: true, reviewReason: 'Fallback'};

test('T09: drafts remain independent across projects, browser tabs and revisions', () => {
  const store = memoryStore();
  const first = writeDraft(store, story, 'r1', 'tab1');
  writeDraft(store, {...story, title: 'B'}, 'r1', 'tab2');
  writeDraft(store, {...story, title: 'C'}, 'r2', 'tab1');
  writeDraft(store, {...story, slug: 'episode-2'}, 'r1', 'tab1');
  assert.equal(readDrafts(store, 'episode').length, 3);
  forgetDraft(store, first);
  const drafts = readDrafts(store, 'episode');
  assert.deepEqual(drafts.map(item => item.story.title).sort(), ['B', 'C']);
  assert.ok(drafts.every(draft => draft.story.needsReview && draft.story.reviewReason === 'Fallback'));
  assert.equal(readDrafts(store, 'episode-2').length, 1);
});

test('T09: rejecting a recovery cannot remove changes made in another tab since the prompt', () => {
  const store = memoryStore();
  const stale = writeDraft(store, story, 'r1', 'tab1');
  writeDraft(store, {...story, title: 'Updated'}, 'r1', 'tab1');
  forgetDraft(store, stale);
  store.setItem('factory:draft:episode:old:tab0', '{');
  assert.equal(readDrafts(store, story.slug)[0].story.title, 'Updated');
});
