import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, Box, Mic, Youtube} from 'lucide-react';
import type {GoogleAuthStatus} from '../types';

type RobloxAuth = {configured: boolean; mode: 'cookie' | 'api_key' | null};
type Service = 'Google' | 'Roblox';
const panel = 'rounded-xl border border-slate-700 bg-slate-800/70 p-5 space-y-4';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-600 px-4 hover:bg-slate-700 disabled:opacity-50';
const primary = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-400 px-4 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-50';
const input = 'mt-1 min-h-11 w-full rounded-lg border border-slate-600 bg-slate-950 px-3';

export function googleStatus(auth: GoogleAuthStatus) {
  if (auth.lastError && !auth.connected) return 'Phiên hết hạn hoặc lỗi kết nối. Hãy đăng nhập lại.';
  if (!auth.configured) return 'Chưa cấu hình';
  if (!auth.connected) return 'Chưa đăng nhập';
  return auth.hasUploadScope ? 'Đã kết nối · Có quyền tải lên' : 'Đã kết nối · Chưa có quyền tải lên';
}

export function returnPath(params: URLSearchParams) {
  const tab = params.get('from');
  const result = new URLSearchParams({tab: tab === 'model-factory' || tab === 'analytics' ? tab : 'studio'});
  for (const key of ['job', 'project', 'step', 'role', 'item', 'q', 'category', 'source', 'state', 'sort', 'page', 'type', 'range']) {
    const value = params.get(key);
    if (value) result.set(key, value);
  }
  if (result.get('tab') === 'model-factory' && result.has('item')) result.set('from', 'catalog');
  return '?' + result;
}

function Credentials({service, configured, redirectUri, close, save, busy, error}: {
  service: Service; configured: boolean; redirectUri?: string; close: () => void;
  save: (values: Record<string, string>) => void; busy: boolean; error: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState('apiKey');
  useEffect(() => { modal.current?.showModal(); }, []);
  return (
    <dialog ref={modal} aria-labelledby="credential-title" onCancel={event => {
      event.preventDefault();
      if (!busy) close();
    }} className="m-auto w-[min(92vw,30rem)] rounded-xl border border-slate-600 bg-slate-800 p-5 text-slate-100 backdrop:bg-black/70">
      <form className="space-y-4" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        save(Object.fromEntries(Array.from(values, ([k, v]) => [k, String(v).trim()])));
      }}>
        <h3 id="credential-title" className="text-lg font-semibold">Cấu hình {service}</h3>
        {service === 'Google' ? <>
          <p className="text-slate-300">Bật YouTube Data API v3 và YouTube Analytics API trong Google Cloud. Thêm URI chuyển hướng cho ứng dụng web.</p>
          <code className="block break-all text-emerald-300">{redirectUri}</code>
          {configured && <p>Để trống trường muốn giữ nguyên. Thay Client ID sẽ ngắt phiên hiện tại.</p>}
          {['clientId', 'clientSecret'].map(name => (
            <label key={name} className="block">{name === 'clientId' ? 'Client ID' : 'Client Secret'}
              <input className={input} name={name} required={!configured} type="password" autoComplete="new-password" />
            </label>
          ))}
        </> : <>
          <label className="block">Phương thức
            <select className={input} value={mode} onChange={e => setMode(e.target.value)}>
              <option value="apiKey">Roblox API key</option><option value="cookie">Cookie phiên</option>
            </select>
          </label>
          <label className="block">{mode === 'apiKey' ? 'Khóa API' : 'Cookie phiên Roblox'}
            <input key={mode} name={mode} className={input} type="password" required pattern=".*\S.*" autoComplete="new-password" />
          </label>
          {configured && <p>Thông tin mới sẽ thay kết nối Roblox hiện tại.</p>}
        </>}
        <p className="text-slate-400">Thông tin được lưu cục bộ trong admin/.env.</p>
        {error && <p role="alert" className="text-rose-300">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className={secondary} disabled={busy} onClick={close}>Hủy</button>
          <button className={primary} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu cấu hình'}</button>
        </div>
      </form>
    </dialog>
  );
}

export function SettingsPage() {
  const [google, setGoogle] = useState<GoogleAuthStatus>();
  const [roblox, setRoblox] = useState<RobloxAuth>();
  const [editing, edit] = useState<Service>();
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [voice, setVoice] = useState(() => localStorage.getItem('factory:voicePreset') === 'legacy' ? 'legacy' : 'natural');
  const params = new URLSearchParams(location.search);
  const oauthResult = params.has('oauthError') || params.has('connected');
  const [back] = useState(() => {
    const previous = oauthResult && sessionStorage.getItem('factory:oauthBack');
    return previous ? returnPath(new URLSearchParams(previous)) : returnPath(params);
  });
  const [notice, setNotice] = useState(params.has('oauthError') ?
    (params.get('oauthError') === 'access_denied' ? 'Đã hủy đăng nhập Google.' : 'Đăng nhập Google thất bại. Kiểm tra cấu hình và thử lại.') : '');
  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    const load = async (path: string) => {
      const response = await fetch(path, {signal: abort.signal});
      if (!response.ok) throw new Error();
      return response.json();
    };
    Promise.all([
      load('/api/auth/google/status').then(setGoogle),
      load('/api/model-factory/auth/status').then(setRoblox),
    ]).catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [revision]);

  async function post(path: string, body: Record<string, string>, msg: string) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const response = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
      if (!response.ok) throw new Error();
      edit(undefined);
      setNotice(msg);
      reload(v => v + 1);
    } catch {
      setError('Không thể cập nhật kết nối. Kiểm tra thông tin và thử lại.');
    } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-4xl space-y-5 text-sm">
      <a className={secondary} href={back}><ArrowLeft size={16}/>Quay lại {back.includes('tab=analytics') ? 'YouTube' : back.includes('tab=model-factory') ? 'Model Factory' : 'Studio'}</a>
      <h1 className="text-xl font-bold">Kết nối và giọng đọc</h1>
      {failed && <p role="alert" className="text-amber-300">Không tải được trạng thái kết nối. <button className="underline" onClick={() => reload(v => v + 1)}>Thử lại</button></p>}
      {!editing && error && <p role="alert" className="text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-slate-200">{notice}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <section className={panel}>
          <h3 className="flex items-center gap-2 text-base font-semibold"><Youtube className="text-emerald-400" />Google · YouTube</h3>
          <p className="text-slate-300">{google ? googleStatus(google) : failed ? 'Chưa rõ trạng thái' : 'Đang kiểm tra…'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={google?.configured ? secondary : primary} disabled={!google || busy} onClick={() => {setError(''); edit('Google');}}>Cấu hình OAuth</button>
            {google?.configured && (!google.connected || !google.hasUploadScope) &&
              <a href="/api/auth/google/start?returnTab=settings" className={primary} onClick={() => sessionStorage.setItem('factory:oauthBack', location.search)}>
                {google.connected ? 'Cấp quyền tải lên' : 'Đăng nhập Google'}
              </a>}
            {google?.connected && <button className={secondary} disabled={busy} onClick={() => {
              if (confirm('Đăng xuất Google trên máy này?')) void post('/api/auth/google/logout', {}, 'Đã đăng xuất Google.');
            }}>Đăng xuất</button>}
          </div>
        </section>
        <section className={panel}>
          <h3 className="flex items-center gap-2 text-base font-semibold"><Box className="text-emerald-400" />Roblox · Model Factory</h3>
          <p className="text-slate-300">{roblox ? roblox.configured ? 'Đã cấu hình · ' + (roblox.mode === 'cookie' ? 'Cookie phiên' : 'Khóa API') : 'Chưa cấu hình' : failed ? 'Chưa rõ trạng thái' : 'Đang kiểm tra…'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={roblox?.configured ? secondary : primary} disabled={!roblox || busy} onClick={() => {setError(''); edit('Roblox');}}>{roblox?.configured ? 'Đổi kết nối' : 'Cấu hình Roblox'}</button>
            {roblox?.configured && <button className={secondary} disabled={busy} onClick={() => {
              if (confirm('Xóa thông tin kết nối Roblox đã lưu trên máy này?')) void post('/api/model-factory/auth/config', {apiKey: '', cookie: ''}, 'Đã gỡ kết nối Roblox.');
            }}>Gỡ kết nối</button>}
          </div>
        </section>
      </div>
      <section className={panel}>
        <h3 className="flex items-center gap-2 text-base font-semibold"><Mic className="text-emerald-400" />Giọng mặc định</h3>
        <label className="block max-w-md">Dùng khi tạo tập mới trên trình duyệt này
          <select className={input} value={voice} onChange={event => {
            localStorage.setItem('factory:voicePreset', event.target.value);
            setVoice(event.target.value);
          }}>
            <option value="natural">Adam Natural · 1,10</option><option value="legacy">Adam Helium · 1,35</option>
          </select>
        </label>
      </section>
      {editing && <Credentials service={editing} busy={busy} error={error} redirectUri={google?.redirectUri}
        configured={Boolean(editing === 'Google' ? google?.configured : roblox?.configured)}
        close={() => {edit(undefined); setError('');}}
        save={values => void post(editing === 'Google' ? '/api/auth/google/config' : '/api/model-factory/auth/config', values, 'Đã lưu cấu hình ' + editing + '.')} />}
    </div>
  );
}
