import {lazy, Suspense, useEffect, useState} from 'react';
import {Box, Check, Plus, UserRound, X} from 'lucide-react';
import type {CastMap, CastOption, ProjectSummary} from '../types';
import {navigate} from '../navigation';

const Viewer = lazy(() => import('./Model3DViewer').then(module => ({default: module.Model3DViewer})));
const name = (ref: CastMap[string]) => !ref ? 'Chưa gán' : ref.kind === 'huss' ? 'Huss' : ref.name;

interface Props {
  project: ProjectSummary;
  cast: CastMap;
  role?: string;
  select: (role: string) => void;
  assign: (cast: CastMap) => void;
}

export function AvatarPicker({project, cast, role, select, assign}: Props) {
  const [options, setOptions] = useState<CastOption[]>([]);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState('');
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const active = project.roles.find(r => r.id === role) ?? project.roles.find(r => !cast[r.id]) ?? project.roles[0];
  const current = cast[active?.id];
  const visible = options.filter(o => (o.label + ' ' + o.subtitle + ' ' + o.key).toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cast/options', {signal: controller.signal}).then(r => r.json()).then(data => {
      if (!Array.isArray(data.options)) throw Error();
      setOptions(data.options);
      setState('ready');
    }).catch(() => {if (!controller.signal.aborted) setState('error');});
    return () => controller.abort();
  }, [retry]);
  if (!active) return <p>Tập này không cần phân vai.</p>;
  return <section className="space-y-3">
    <div className="grid grid-cols-2 gap-2">
      {project.roles.map(r => <button key={r.id} type="button" data-testid={'cast-select-' + r.id}
        className="studio-row text-left py-2" data-selected={r.id === active.id}
        aria-pressed={r.id === active.id} onClick={() => select(r.id)}>
        <span className="block truncate text-xs text-slate-300">{r.label}</span>
        <span className={'block truncate font-medium ' + (cast[r.id] ? 'text-white' : 'text-amber-300')}>{name(cast[r.id])}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-semibold mr-auto">Gán cho {active.label}</h3>
      {current && <button className="studio-btn" type="button" onClick={() => assign({...cast, [active.id]: null})}>Bỏ gán</button>}
      <button className="studio-btn" type="button" onClick={() => navigate({tab: 'model-factory', project: project.slug, role: active.id})}>
        <Plus size={16}/>Nhập avatar
      </button>
    </div>
    <label className="studio-field">Thư viện đã xác nhận
      <input type="search" placeholder="Tìm tên hoặc ID Roblox" value={query} onChange={e => setQuery(e.target.value)}/>
    </label>
    {preview && <>
      <button className="studio-btn" type="button" onClick={() => setPreview('')}><X size={15}/>Đóng 3D</button>
      <Suspense fallback={<p>Đang mở mô hình…</p>}>
        <Viewer jobId={preview} glbUrl={'/api/model-factory/files/' + encodeURIComponent(preview) + '/model.glb'}
          onError={() => {}} onLoaded={() => {}}/>
      </Suspense>
    </>}
    {state === 'loading' ? <p>Đang tải avatar…</p> : state === 'error'
      ? <button className="studio-btn" type="button" onClick={() => setRetry(n => n + 1)}>Tải lại thư viện</button>
      : !visible.length && <p>Không tìm thấy avatar phù hợp.</p>}
    <div className="grid sm:grid-cols-2 gap-2">
      {visible.map(({key, ref, label, subtitle, thumbnailUrl}) => {
        const selected = ref.kind === 'huss' ? current?.kind === 'huss' : current?.kind === 'imported' && current.jobId === ref.jobId;
        return <div key={key} className="studio-row flex items-center gap-1 !px-2" data-selected={selected}>
          <button type="button" className="flex flex-1 min-w-0 text-left py-2 items-center gap-2"
            aria-label={'Gán ' + label + ' cho ' + active.label} aria-pressed={selected}
            onClick={() => {select(active.id); assign({...cast, [active.id]: ref});}}>
            {thumbnailUrl ? <img className="size-10 rounded bg-slate-900" loading="lazy" alt="" src={thumbnailUrl}
              onError={e => {e.currentTarget.hidden = true;}}/> : <UserRound className="text-slate-400 shrink-0" size={28}/>}
            <span className="truncate">{label}<span className="block text-xs text-slate-400 truncate">{subtitle}</span></span>
            {selected && <Check className="text-emerald-300 shrink-0" size={16}/>}
          </button>
          {ref.kind === 'imported' && <button type="button" className="studio-btn !px-2" aria-label={'Xem 3D ' + label}
            onClick={() => setPreview(ref.jobId)}><Box size={16}/></button>}
        </div>;
      })}
    </div>
  </section>;
}
