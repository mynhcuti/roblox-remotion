import {useEffect, useRef, useState} from 'react';
import {Trash2, X} from 'lucide-react';
import type {ProjectSummary} from '../types';
import {navigate} from '../navigation';

interface Props {
  project: ProjectSummary;
  close: () => void;
  refresh: () => Promise<void>;
}

export function ProjectCleanup({project, close, refresh}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'media' | 'all'>('media');
  const [files, setFiles] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endpoint = '/api/projects/' + encodeURIComponent(project.slug) + '/cleanup';
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setFiles(undefined);
    fetch(endpoint + '?mode=' + mode, {signal: controller.signal}).then(r => r.json()).then(data => {
      if (!data.files) throw Error(data.error || 'Không đọc được danh sách tệp.');
      if (!controller.signal.aborted) setFiles(data.files);
    }).catch(err => {if (!controller.signal.aborted) setError(String(err));});
    return () => controller.abort();
  }, [endpoint, mode]);
  async function remove() {
    setBusy(true);
    try {
      const response = await fetch(endpoint, {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({mode, revision: project.revision, files})});
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Không thể dọn tệp.');
      if (mode === 'all') navigate({tab: 'projects'});
      await refresh();
      close();
    } catch (err) { setError(String(err)); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} onCancel={e => {e.preventDefault(); if (!busy) close();}} aria-labelledby="cleanup-title"
    className="studio-panel m-auto p-5 w-[min(92vw,480px)] text-slate-100 backdrop:bg-slate-950/80">
    <fieldset className="space-y-4" disabled={busy}>
      <div className="flex justify-between gap-2 items-center">
        <h2 id="cleanup-title" className="font-semibold text-lg break-words">Quản lý {project.title}</h2>
        <button type="button" aria-label="Đóng" className="studio-btn" onClick={close}><X size={16}/></button>
      </div>
      <label className="studio-field">Thao tác
        <select value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
          <option value="media">Dọn tệp đã xuất, giữ kịch bản</option>
          <option value="all">Xóa cả dự án và phân vai</option>
        </select>
      </label>
      {error && <p role="alert" className="studio-alert">{error}</p>}
      {files ? <div>
        <p className="text-sm text-slate-300">{files.length} tệp sẽ bị xóa. Thao tác này không thể hoàn tác.</p>
        <ul className="text-xs font-mono break-all max-h-52 overflow-auto leading-6">
          {files.map(file => <li key={file}>{file}</li>)}
        </ul>
      </div> : !error && <p>Đang lấy danh sách tệp…</p>}
      <div className="flex flex-wrap gap-2 justify-end">
        <button type="button" className="studio-btn" onClick={close}>Hủy</button>
        <button type="button" className="studio-btn !bg-rose-700 !border-rose-500" onClick={remove}
          disabled={!files || (!files.length && mode === 'media') || busy}>
          <Trash2 size={16}/>{mode === 'media' ? 'Xác nhận dọn tệp' : 'Xác nhận xóa dự án'}
        </button>
      </div>
    </fieldset>
  </dialog>;
}
