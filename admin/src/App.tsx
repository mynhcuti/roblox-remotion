import {lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {
  Activity,
  CloudDownload,
  ChevronRight,
  Clapperboard,
  ScanSearch,
  FolderOpen,
  Boxes,
  LayoutGrid,
  ListVideo,
  Menu,
  Monitor,
  Plus,
  Settings2,
  X,
  Youtube,
} from 'lucide-react';
import type {PipelineState, ProjectSummary} from './types';
import {navigate} from './navigation';
import {ProjectsPage} from './pages/ProjectsPage';
import {RunsPage} from './pages/RunsPage';
import './workspace.css';

const Studio = lazy(() => import('./pages/ProductionStudioPage').then((m) => ({default: m.ProductionStudioPage})));
const Models = lazy(() => import('./pages/ModelFactoryPage').then((m) => ({default: m.ModelFactoryPage})));
const Catalog = lazy(() => import('./pages/CatalogPage'));
const ChannelAnalyzer = lazy(() => import('./pages/ChannelAnalyzerPage'));
const Market = lazy(() => import('./pages/MarketPage'));
const Analytics = lazy(() =>
  import('./pages/YouTubeAnalyticsPage').then((m) => ({default: m.YouTubeAnalyticsPage})),
);
const Settings = lazy(() => import('./pages/SettingsPage').then((m) => ({default: m.SettingsPage})));

const pages = [
  ['projects', 'Dự án', FolderOpen],
  ['studio', 'Studio', Clapperboard],
  ['channel-analyzer', 'Phân tích Kênh', ScanSearch],
  ['catalog', 'Catalog', LayoutGrid],
  ['market', 'Marketplace', CloudDownload],
  ['model-factory', 'Model Factory', Boxes],
  ['runs', 'Hàng đợi', ListVideo],
  ['analytics', 'YouTube', Youtube],
  ['settings', 'Cài đặt', Settings2],
] as const;
const initial: PipelineState = {
  runId: null,
  pending: 0,
  activeSlug: null,
  activeStep: 'idle',
  autoMode: false,
  status: 'idle',
  progress: 0,
  message: 'Sẵn sàng',
  logs: [],
  lastStillUrl: null,
  lastThumbnailUrl: null,
  lastVideoUrl: null,
};
const statuses = {
  idle: 'Sẵn sàng',
  done: 'Hoàn tất',
  cancelled: 'Đã dừng',
  error: 'Cần kiểm tra',
  running: 'Đang chạy',
};
function defaultPage() {
  try {
    return localStorage.getItem('factory:lastProject') ? 'studio' : 'projects';
  } catch {
    return 'projects';
  }
}
export function App() {
  const [search, setSearch] = useState(location.search);
  const params = new URLSearchParams(search);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [pipeline, setPipeline] = useState(initial);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const target = params.get('tab') || (ready && projects.length === 0 ? 'studio' : defaultPage());
  const [tab, label] = pages.find(([name]) => name === target) || pages[0];
  const [menu, setMenu] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++latest.current;
    try {
      const res = await fetch('/api/projects', {cache: 'no-store'});
      if (!res.ok) throw Error();
      const next = await res.json();
      if (id !== latest.current) return;
      setProjects(next.projects);
      setReady(true);
      setError('');
    } catch {
      if (id === latest.current) setError('Không tải được dự án. Kiểm tra máy chủ cục bộ.');
    }
  }, []);
  useEffect(() => {
    const change = () => {
      setSearch(location.search);
      setMenu(false);
    };
    addEventListener('popstate', change);
    return () => removeEventListener('popstate', change);
  }, []);
  useEffect(() => {
    const es = new EventSource('/api/pipeline/events');
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        setPipeline(JSON.parse(e.data));
      } catch {
        setConnected(false);
      }
    };
    return () => es.close();
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh, tab, connected, pipeline.status, pipeline.activeStep, pipeline.runId, pipeline.pending]);
  useEffect(() => {
    document.title = label + ' · Roblox Factory';
    if (tab !== 'catalog') window.scrollTo(0, 0);
  }, [tab, label]);
  useEffect(() => {
    if (menu) drawer.current?.showModal();
    else drawer.current?.close();
  }, [menu]);
  const running = pipeline.status === 'running';
  const nav = (
    <div className="rf-sidebar-inner">
      <div className="rf-brand">
        <span>
          <Clapperboard size={22} strokeWidth={2.3} />
        </span>
        Roblox Factory
        <button className="rf-mobile ml-auto" aria-label="Đóng menu" onClick={() => setMenu(false)}>
          <X />
        </button>
      </div>
      <button
        className="rf-primary"
        onClick={() => {
          setMenu(false);
          navigate({tab: 'studio', create: '1'});
        }}
      >
        <Plus size={18} /> Tạo Short
      </button>
      <nav aria-label="Điều hướng">
        {pages.map(([id, title, Icon], i) => (
          <div key={id}>
            {(i === 0 || id === 'runs') && (
              <div className="rf-section">{i === 0 ? 'Không gian làm việc' : 'Sản xuất'}</div>
            )}
            <button
              className="rf-nav"
              aria-current={id === tab ? 'page' : undefined}
              onClick={() => {
                setMenu(false);
                navigate({tab: id});
              }}
            >
              <Icon size={18} />
              {title}
              {id === 'runs' && !!pipeline.pending && <span className="rf-pill ml-auto">{pipeline.pending}</span>}
            </button>
          </div>
        ))}
      </nav>
      <div className="rf-local">
        <Monitor size={16} /> Máy cục bộ <span className="ml-auto">9:16</span>
      </div>
    </div>
  );
  return (
    <div className="rf-shell">
      <aside className="rf-sidebar">{nav}</aside>
      <dialog ref={drawer} className="rf-drawer" onClose={() => setMenu(false)}>
        {menu && nav}
      </dialog>
      <div className="rf-main">
        <header className="rf-top">
          <button className="rf-mobile" aria-label="Mở menu" onClick={() => setMenu(true)}>
            <Menu size={21} />
          </button>
          <div className="rf-breadcrumb">
            <span>Factory</span>
            <ChevronRight size={14} />
            {label}
          </div>
          <button
            className="rf-state"
            data-state={!connected ? 'offline' : pipeline.status}
            onClick={() => navigate({tab: 'runs'})}
            aria-label="Xem tiến độ và hàng đợi"
          >
            {running && connected ? <Activity size={16} /> : <i />}
            <span className="truncate" role="status">
              {!connected
                ? 'Đang kết nối lại…'
                : running
                  ? (pipeline.activeTitle || pipeline.activeSlug) + ' · ' + pipeline.activeStep.toUpperCase()
                  : statuses[pipeline.status]}
            </span>
            {running && connected && <b>{pipeline.progress}%</b>}
            <ChevronRight size={15} />
          </button>
        </header>
        <main className="rf-content">
          {error && (
            <div role="alert" className="mb-4 text-amber-200">
              {error}{' '}
              <button className="rf-action" onClick={refresh}>
                Thử lại
              </button>
            </div>
          )}
          <Suspense fallback={<p className="text-slate-400">Đang tải…</p>}>
            {tab === 'studio' ? (
              ready && <Studio projects={projects} pipeline={pipeline} onRefreshProjects={refresh} />
            ) : tab === 'channel-analyzer' ? (
              <ChannelAnalyzer />
            ) : tab === 'catalog' ? (
              <Catalog />
            ) : tab === 'market' ? (
              <Market />
            ) : tab === 'model-factory' ? (
              <>
                <h1 className="text-2xl font-semibold mb-4">Model Factory</h1>
                <Models />
              </>
            ) : tab === 'analytics' ? (
              <Analytics />
            ) : tab === 'settings' ? (
              <Settings />
            ) : tab === 'runs' ? (
              <RunsPage projects={projects} pipeline={pipeline} connected={connected} />
            ) : (
              ready && <ProjectsPage projects={projects} running={running ? pipeline.activeSlug : null} />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
