import {useEffect, useRef, useState} from 'react';
import type {ProjectSummary, StoryFile} from '../types';
import type {Cues} from '../utils/timing';

interface Snapshot {
  story: StoryFile;
  revision: string;
  cues?: Cues;
}
interface Recovery {
  story: StoryFile;
  revision: string;
  savedAt: number;
  key: string;
}

const prefix = (slug: string) => 'factory:draft:' + encodeURIComponent(slug) + ':';

export function writeDraft(storage: Storage, story: StoryFile, revision: string, session: string) {
  const key = prefix(story.slug) + revision + ':' + session;
  const draft: Recovery = {key, revision, story, savedAt: Date.now()};
  storage.setItem(key, JSON.stringify(draft));
  return draft;
}

export function readDrafts(storage: Storage, slug: string) {
  const found: Recovery[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix(slug))) continue;
    try {
      const draft: Recovery = JSON.parse(storage.getItem(key) || '');
      if (draft.key === key && draft.story.slug === slug && Array.isArray(draft.story.beats)) found.push(draft);
    } catch { /* Leave corrupt records untouched. */ }
  }
  return found.sort((a, b) => b.savedAt - a.savedAt);
}

// A second tab may still be editing the copy the user chose to discard.
export function forgetDraft(storage: Storage, draft: Recovery) {
  if (storage.getItem(draft.key) === JSON.stringify(draft)) storage.removeItem(draft.key);
}

const same = (a: StoryFile, b: StoryFile) => JSON.stringify(a) === JSON.stringify(b);
const noStorage = 'Không thể lưu bản nháp trên trình duyệt. Hãy lưu trước khi rời Studio.';

// The editor is keyed by slug. A response from a previous mount cannot update the active project.
export function useStoryDraft(project: ProjectSummary, refresh: () => Promise<void>) {
  const {slug, hasScript} = project;
  const url = '/api/stories/' + encodeURIComponent(slug);
  const [base, setBase] = useState<Snapshot>();
  const [story, setStory] = useState<StoryFile>();
  const [recovery, setRecovery] = useState<Recovery[]>([]);
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [session] = useState(() => crypto.randomUUID());
  const local = useRef<Recovery | undefined>(undefined);
  const [conflict, setConflict] = useState(false);
  const dirty = Boolean(story && base && !same(story, base.story));
  const version = project.artifacts.audio.version;

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    const load = async () => {
      setError('');
      let snapshot: Snapshot;
      if (hasScript) {
        const response = await fetch(url, {signal});
        const data = await response.json();
        if (!response.ok || !data.story || data.story.slug !== slug) throw Error(data.error || 'Không thể đọc kịch bản.');
        snapshot = data;
      } else {
        snapshot = {story: {slug, title: project.title, beats: [], castAssignments: project.castAssignments},
          revision: project.revision};
      }
      if (signal.aborted) return;
      setBase(snapshot);
      setStory(snapshot.story);
      setConflict(false);
      local.current = undefined;
      try {
        setRecovery(readDrafts(localStorage, slug).filter(draft => !same(draft.story, snapshot.story)));
      } catch { setWarning(noStorage); }
      if (snapshot.revision !== project.revision) void refresh();
    };
    load().catch(err => {if (!signal.aborted) setError(String(err));});
    return () => controller.abort();
    // External changes must never replace the editor content silently.
  }, [slug, reload]);

  // TTS can finish while the script is open. Refresh cues only for the same revision.
  useEffect(() => {
    if (!hasScript || !base || !version || project.artifacts.audio.state !== 'current') return;
    const controller = new AbortController();
    fetch(url, {signal: controller.signal}).then(r => r.json()).then((result: Snapshot) => {
      if (controller.signal.aborted) return;
      setBase(prev => prev && prev.revision === result.revision ? {...prev, cues: result.cues} : prev);
    }).catch(() => {});
    return () => controller.abort();
  }, [version, project.artifacts.audio.state, base?.revision, url, hasScript]);

  function remove(draft?: Recovery) {
    if (!draft) return;
    try { forgetDraft(localStorage, draft); } catch { setWarning(noStorage); }
    setRecovery(prev => prev.filter(item => item.key !== draft.key));
  }

  function edit(next: StoryFile) {
    if (!base || saving) return;
    setStory(next);
    if (same(next, base.story)) {
      remove(local.current);
      local.current = undefined;
      return;
    }
    try {
      local.current = writeDraft(localStorage, next, base.revision, session);
      setWarning('');
    } catch { setWarning(noStorage); }
  }

  function restore(draft: Recovery) {
    edit(draft.story);
    if (local.current && local.current.key !== draft.key) remove(draft);
  }

  async function save(approve = false) {
    if (!story || !base || saving || conflict) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(hasScript ? url : '/api/projects/' + encodeURIComponent(slug) + '/cast', {
        method: 'PUT', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(hasScript ? {story, revision: base.revision, approve}
          : {castAssignments: story.castAssignments, revision: base.revision}),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setConflict(true);
        throw Error(result.error || 'Không thể lưu thay đổi.');
      }
      const saved = result.story ?? {...story, castAssignments: result.castAssignments};
      setBase({story: saved, revision: result.revision});
      setStory(saved);
      remove(local.current);
      local.current = undefined;
      await refresh();
      return result.revision as string;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally { setSaving(false); }
  }

  return {base, story, saving, edit, save, dirty, recovery: recovery[0], restore, remove,
    conflict: conflict || Boolean(base && !saving && base.revision !== project.revision),
    warning, error, retry() { setBase(undefined); setStory(undefined); setReload(x => x + 1); }};
}
