import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Box,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Model3DViewer,
  type LiveAttachmentTransform,
  type ViewerLoadedPayload,
} from '../components/Model3DViewer';
import {CatalogWardrobePanel} from '../components/CatalogWardrobePanel';
import {bouncePop, useFlipList, useStaggerReveal, wiggleError} from '../hooks/useGsap';
import {catalogLink, marketplaceKey, marketplaceUrl, returnToCast, wornKey} from '../utils/catalogLinks';
import {filterJobs, matchesCharacter, usingCharacter} from '../utils/modelLibrary';
import type {
  CharacterLibraryEntry,
  CraftBodyColors,
  CraftBodyScale,
  CraftSlotItem,
  ModelFactoryJob,
  ModelKind,
} from '../types';

interface ClientDetectedLink {
  kind: ModelKind;
  label: string;
  idOrUser: string;
}

/** Client-side instant link detection preview (backend always re-validates strictly) */
function detectRobloxLinkClient(raw: string): ClientDetectedLink | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('@')) {
    const u = trimmed.slice(1).trim();
    if (/^[A-Za-z0-9_]{3,20}$/.test(u)) {
      return {kind: 'user', label: 'Nhân vật (User @username)', idOrUser: `@${u}`};
    }
    return null;
  }

  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    if (!['roblox.com', 'www.roblox.com', 'web.roblox.com', 'create.roblox.com'].includes(host)) {
      return null;
    }
    const p = url.pathname;
    const u = p.match(/^\/users\/(\d+)(?:\/profile)?\/?$/i);
    if (u) return {kind: 'user', label: 'Nhân vật (User Profile)', idOrUser: `ID ${u[1]}`};
    const pl = p.match(/^\/games\/(\d+)(?:\/[^/]*)*\/?$/i);
    if (pl) return {kind: 'place', label: 'Bối cảnh (Place)', idOrUser: `Place ID ${pl[1]}`};
    const bdl = p.match(/^\/bundles\/(\d+)(?:\/[^/]*)*\/?$/i);
    if (bdl) return {kind: 'bundle', label: 'Gói Roblox (Bundle)', idOrUser: `Bundle ID ${bdl[1]}`};
    const cat = p.match(/^\/catalog\/(\d+)(?:\/[^/]*)*\/?$/i);
    if (cat) return {kind: 'item', label: 'Vật phẩm (Marketplace)', idOrUser: `Asset ID ${cat[1]}`};
    const st = p.match(/^\/(?:store\/asset|library)\/(\d+)(?:\/[^/]*)*\/?$/i);
    if (st) return {kind: 'item', label: 'Vật phẩm (Creator Store)', idOrUser: `Asset ID ${st[1]}`};
  } catch {
    return null;
  }
  return null;
}

function kindLabelVi(job: ModelFactoryJob): string {
  if (job.kind === 'user') return 'Nhân vật (User)';
  if (job.kind === 'place') return 'Bối cảnh (Place)';
  if (job.kind === 'bundle') return job.bundleType ? `Bundle · ${job.bundleType}` : 'Gói Roblox (Bundle)';
  if (job.itemCategory) return `Item · ${job.itemCategory}`;
  return 'Vật phẩm (Item)';
}

function statusBadge(status: ModelFactoryJob['status']) {
  switch (status) {
    case 'completed':
      return {text: 'Hoàn tất', cls: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'};
    case 'ready_for_viewer':
      return {text: 'Chờ xem', cls: 'bg-sky-400/10 text-sky-300 border-sky-400/30'};
    case 'needs_source':
      return {text: 'Cần file nguồn', cls: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35'};
    case 'error':
      return {text: 'Lỗi', cls: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'};
    default:
      return {text: 'Đang xử lý', cls: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35'};
  }
}

const CRAFT_SLOT_LABEL: Record<CraftSlotItem['slot'], string> = {
  body_parts: 'Bộ thân (BodyParts)',
  shirt: 'Áo (Shirt)',
  pants: 'Quần (Pants)',
  dynamic_head: 'Đầu động (DynamicHead)',
  classic_face: 'Mặt 2D (Face)',
  hair: 'Tóc (Hair)',
  hat: 'Mũ (Hat)',
  face_acc: 'Phụ kiện mặt',
  neck: 'Cổ (Neck)',
  shoulder: 'Vai (Shoulder)',
  front: 'Trước ngực',
  back: 'Sau lưng',
  waist: 'Eo (Waist)',
  jacket: 'Áo / Giáp 3D',
  pants_3d: 'Quần / Giày 3D',
  accessory: 'Phụ kiện 3D',
};

const DEFAULT_BODY_COLORS: CraftBodyColors = {
  head: '#F5DEC9',
  torso: '#334155',
  leftArm: '#F5DEC9',
  rightArm: '#F5DEC9',
  leftLeg: '#1E293B',
  rightLeg: '#1E293B',
};

const DEFAULT_BODY_SCALE: CraftBodyScale = {
  height: 1.0,
  width: 1.0,
  head: 1.0,
  proportions: 0.0,
  bodyType: 0.0,
};

// Official Roblox Avatar Editor Skin Tone & BrickColor swatch palette (6 rows x 10)
const ROBLOX_COLOR_PALETTE: string[] = [
  // Row 1: Warm skin & browns
  '#564236', '#694028', '#7C5C46', '#8C6E63', '#A6806A', '#BC9B5D', '#D7C59A', '#D98880', '#A34B4B', '#AA5500',
  // Row 2: Light skins, oranges, yellows
  '#9F6843', '#CC8E69', '#EAB892', '#F5CD9A', '#DA8541', '#D5733D', '#F59E0B', '#F5CD30', '#FFE46B', '#FFF59D',
  // Row 3: Greens & navies
  '#1F801D', '#27462D', '#287F47', '#3A7D44', '#4B974B', '#5B9A4C', '#7C9C6B', '#A1C45A', '#002060', '#2154B9',
  // Row 4: Blues, teals, cyans
  '#0D69AC', '#1B6CA8', '#527CAE', '#6E99CA', '#008F9C', '#04AFEC', '#66E0D8', '#00FFFF', '#0989CF', '#00B0FF',
  // Row 5: Purples & reds
  '#6E99CA', '#9FF3E9', '#6B327C', '#8C5B9F', '#AA6CA9', '#AA00AA', '#6225D1', '#A472F5', '#B4A7D6', '#C4281C',
  // Row 6: Pinks, olives, grayscale
  '#FF0000', '#FF00BF', '#FF66CC', '#FF98DC', '#F4C2C2', '#5A4C42', '#A0844F', '#B5A642', '#9DC183', '#635F62',
  // Row 7: Brights & neutrals
  '#6E7F80', '#74869D', '#00FF00', '#C1F5B0', '#FFFF00', '#FFFFCC', '#111111', '#1B2A35', '#635F62', '#A3A2A5',
  '#CDCDCD', '#E5E4DF', '#F8F8F8', '#FFFFFF',
];

type SkinTargetPart = 'all' | keyof CraftBodyColors;

const SKIN_PART_OPTIONS: Array<{key: SkinTargetPart; label: string}> = [
  {key: 'all', label: 'Tất cả (All)'},
  {key: 'head', label: 'Đầu (Head)'},
  {key: 'torso', label: 'Thân (Torso)'},
  {key: 'leftArm', label: 'Tay trái'},
  {key: 'rightArm', label: 'Tay phải'},
  {key: 'leftLeg', label: 'Chân trái'},
  {key: 'rightLeg', label: 'Chân phải'},
];

export const ModelFactoryPage: React.FC = () => {
  const pageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const craftNameInputRef = useRef<HTMLInputElement>(null);
  const importLinkInputRef = useRef<HTMLInputElement>(null);
  const craftListRef = useRef<HTMLDivElement>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);
  const libraryToastRef = useRef<HTMLSpanElement>(null);
  const params = new URLSearchParams(window.location.search);
  const role = params.get('role');
  const studioUrl = returnToCast(params);
  const catalogItem = params.get('item');
  const settings = new URLSearchParams(params);
  settings.set('tab', 'settings');
  settings.set('from', 'model-factory');
  const viewerRef = useRef<HTMLElement>(null);
  const [catalogKeys, setCatalogKeys] = useState<Set<string>>(new Set());
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');

  const [factoryMode, setFactoryMode] = useState<'import' | 'craft'>(() =>
    new URLSearchParams(window.location.search).get('mode') === 'craft' ? 'craft' : 'import',
  );

  // Character Crafter state
  const [craftName, setCraftName] = useState('Nhân vật mới');
  const [craftLinkInput, setCraftLinkInput] = useState(() => factoryMode === 'craft' ? marketplaceUrl(catalogItem) : '');
  const [craftItems, setCraftItems] = useState<CraftSlotItem[]>([]);
  const [craftColors, setCraftColors] = useState<CraftBodyColors>(DEFAULT_BODY_COLORS);
  const [craftBodyScale, setCraftBodyScale] = useState<CraftBodyScale>(DEFAULT_BODY_SCALE);
  const [bakedBodyScale, setBakedBodyScale] = useState<CraftBodyScale>(DEFAULT_BODY_SCALE);
  const [bodyCustomizerTab, setBodyCustomizerTab] = useState<'scale' | 'color'>('scale');
  const [activeSkinPart, setActiveSkinPart] = useState<SkinTargetPart>('all');
  const [hexColorInput, setHexColorInput] = useState('#F5DEC9');
  const [craftRigType, setCraftRigType] = useState<'R15' | 'R6'>('R15');
  const [craftResolving, setCraftResolving] = useState(false);
  const [craftBuilding, setCraftBuilding] = useState(false);
  const [craftJobId, setCraftJobId] = useState<string | null>(null);
  const [craftTransformsDirty, setCraftTransformsDirty] = useState(false);
  const [craftWarnings, setCraftWarnings] = useState<string[]>([]);
  const [expandedAdjustId, setExpandedAdjustId] = useState<string | null>(null);

  const [linkInput, setLinkInput] = useState(() => marketplaceUrl(catalogItem));
  const [submitting, setSubmitting] = useState(false);
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedStudioCmd, setCopiedStudioCmd] = useState(false);

  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    mode: 'api_key' | 'cookie' | null;
  }>({configured: false, mode: null});

  const [jobs, setJobs] = useState<ModelFactoryJob[]>([]);
  const [libraryItems, setLibraryItems] = useState<CharacterLibraryEntry[]>([]);
  const [libraryNameInput, setLibraryNameInput] = useState('');
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [libraryToast, setLibraryToast] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('job'),
  );

  const matchingJobs = useMemo(() => filterJobs(jobs, historyQuery, historyStatus), [jobs, historyQuery, historyStatus]);
  const [groups, setGroups] = useState<Record<string,string>>({});
  const [fitted, setFitted] = useState<string[]>([]);
  const [filter, setFilter] = useState('all');
  const [notice, setNotice] = useState('');
  const labels = {auto:'Tự động', walk:'Đi đường', chat:'Trò chuyện', off:'Tắt vai NPC'};
  const matchGroup = (id:string, key:string) => {
    const group = groups[id] ?? 'off';
    if (key === 'npc') return group !== 'off';
    if (key === 'check') return group !== 'off' && !fitted.includes(id);
    return key === 'all' || key === group;
  };
  const matchingLibrary = libraryItems.filter(item => matchesCharacter(item, libraryQuery) && matchGroup(item.jobId,filter));
  const showHuss = filter === 'all' && (!libraryQuery.trim() || 'huss'.includes(libraryQuery.trim().toLowerCase()));
  const changeGroup = async (id:string, group:string, name:string) => {
    setSavingLibrary(true);
    try {
      const response = await fetch('/api/cast/library/'+encodeURIComponent(id)+'/crowd',{
        method:'PUT', headers:{'Content-Type':'application/json'},body:JSON.stringify({group})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setGroups(data.groups);
      setNotice('Đã lưu '+name+' · '+labels[group as keyof typeof labels]);
    } catch(e) { setNotice(e instanceof Error ? e.message : 'Không lưu được phân loại.'); }
    finally { setSavingLibrary(false); }
  };
  const detected = useMemo(() => detectRobloxLinkClient(linkInput), [linkInput]);

  useStaggerReveal(pageRef, '[data-stagger]', []);

  const craftListKey = `${craftItems.map((i) => i.id).join('|')}::${expandedAdjustId || ''}`;
  const captureCraftFlip = useFlipList(craftListRef, '[data-craft-card]', craftListKey);

  useEffect(() => {
    if (formError) wiggleError(formErrorRef.current);
  }, [formError]);

  useEffect(() => {
    if (libraryToast) bouncePop(libraryToastRef.current);
  }, [libraryToast]);

  // Keep ?job=<jobId> and ?mode=craft synced in URL so reload / tab switch restores exact state
  const switchFactoryMode = useCallback((mode: 'import' | 'craft') => {
    setFactoryMode(mode);
    const url = new URL(window.location.href);
    if (mode === 'craft') url.searchParams.set('mode', 'craft');
    else url.searchParams.delete('mode');
    window.history.replaceState(history.state, '', url.toString());
  }, []);

  const selectJob = useCallback((jobId: string | null) => {
    setSelectedJobId(jobId);
    const url = new URL(window.location.href);
    if (jobId) url.searchParams.set('job', jobId);
    else url.searchParams.delete('job');
    window.history.replaceState(history.state, '', url.toString());
  }, []);

  // Load persisted jobs, Roblox 3D auth status + subscribe to dedicated Model Factory SSE stream
  useEffect(() => {
    let active = true;
    fetch('/api/model-factory/auth/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setAuthStatus(d);
      })
      .catch(() => {});

    fetch('/api/cast/library')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.items)) {
          setLibraryItems(d.items);
          setGroups(d.groups ?? {});
          setFitted(d.fitted ?? []);
        }
      })
      .catch(() => {});

    let snapshotReceived = false;
    fetch('/api/model-factory/jobs')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || snapshotReceived || !data?.jobs) return;
        setJobs(data.jobs);
      })
      .catch(() => { if (active && !snapshotReceived) setFormError('Không tải được lịch sử xử lý.'); });

    const es = new EventSource('/api/model-factory/events');
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as
          | {type: 'snapshot'; jobs: ModelFactoryJob[]}
          | {type: 'job_update'; job: ModelFactoryJob};
        if (msg.type === 'snapshot') {
          snapshotReceived = true;
          setJobs(msg.jobs);
        } else if (msg.type === 'job_update') {
          setJobs((prev) => {
            const idx = prev.findIndex((j) => j.jobId === msg.job.jobId);
            if (idx === -1) return [msg.job, ...prev];
            const next = [...prev];
            next[idx] = msg.job;
            return next;
          });
        }
      } catch {
        // ignore
      }
    };
    return () => {
      active = false;
      es.close();
    };
  }, []);

  const activeJob = useMemo(
    () => (selectedJobId ? jobs.find((j) => j.jobId === selectedJobId) || null : null),
    [jobs, selectedJobId],
  );

  const currentKey = marketplaceKey(activeJob?.normalizedUrl);
  useEffect(() => {
    if (!activeJob?.wornAssets?.length && !activeJob?.bundleItems?.length) return;
    const controller = new AbortController();
    const keys = [...(activeJob.wornAssets||[]).map(wornKey), ...(activeJob.bundleItems||[]).map(it=>'asset:'+it.id)];
    fetch('/api/catalog/contains?keys='+encodeURIComponent(keys.join(',')), {signal: controller.signal})
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.keys && !controller.signal.aborted) setCatalogKeys(new Set(data.keys)); })
      .catch(() => {});
    return () => controller.abort();
  }, [activeJob?.jobId, activeJob?.status]);

  const inspect = (id: string) => {
    selectJob(id);
    viewerRef.current?.scrollIntoView({block: 'start'});
  };

  const handleNewModel = useCallback(() => {
    selectJob(null);
    setCraftJobId(null);
    setCraftItems([]);
    setCraftName('Nhân vật mới');
    setCraftLinkInput('');
    setCraftColors(DEFAULT_BODY_COLORS);
    setCraftBodyScale(DEFAULT_BODY_SCALE);
    setBakedBodyScale(DEFAULT_BODY_SCALE);
    setCraftRigType('R15');
    setCraftTransformsDirty(false);
    setCraftWarnings([]);
    setExpandedAdjustId(null);
    setLinkInput('');
    setFormError(null);
    setLibraryToast(null);
    setTimeout(() => {
      if (factoryMode === 'craft') craftNameInputRef.current?.focus();
      else importLinkInputRef.current?.focus();
    }, 30);
  }, [factoryMode, selectJob]);

  const canAddActiveToLibrary = Boolean(
    activeJob &&
      activeJob.status === 'completed' &&
      activeJob.kind === 'user',
  );

  const activeLibraryEntry = useMemo(
    () => (activeJob ? libraryItems.find((it) => it.jobId === activeJob.jobId) || null : null),
    [activeJob, libraryItems],
  );

  useEffect(() => {
    if (activeJob) {
      setLibraryNameInput(activeLibraryEntry?.name || activeJob.name);
      setLibraryToast(null);
    }
  }, [activeJob?.jobId, activeLibraryEntry?.name, activeJob?.name]);

  const liveViewerTransforms = useMemo<LiveAttachmentTransform[] | undefined>(() => {
    if (!activeJob || !craftJobId || activeJob.jobId !== craftJobId) return undefined;
    return craftItems
      .filter((it) => it.slot !== 'body_parts' && it.slot !== 'shirt' && it.slot !== 'pants' && it.slot !== 'classic_face')
      .map((it) => ({
        nodeName: `Attach_${it.slot}_${it.id}`,
        offset: it.offset,
        scale: it.scale,
        rotYDeg: it.rotYDeg,
      }));
  }, [activeJob, craftJobId, craftItems]);

  const handleConfirmAddToLibrary = async () => {
    if (!activeJob) return;
    setSavingLibrary(true);
    setFormError(null);
    setLibraryToast(null);
    try {
      // If user adjusted real-time craft sliders since last bake, bake into model.glb first (fast from cache!)
      if (craftTransformsDirty && craftJobId && activeJob.jobId === craftJobId) {
        const bakeResp = await fetch('/api/model-factory/craft/build', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            name: libraryNameInput.trim() || craftName.trim() || activeJob.name,
            rigType: craftRigType,
            bodyColors: craftColors,
            bodyScale: craftBodyScale,
            items: craftItems,
            existingJobId: craftJobId,
          }),
        });
        if (bakeResp.ok) {
          setBakedBodyScale({...craftBodyScale});
          setCraftTransformsDirty(false);
        }
      }
      const resp = await fetch('/api/cast/library', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          jobId: activeJob.jobId,
          name: libraryNameInput.trim() || activeJob.name,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không thể thêm vào thư viện nhân vật.');
      if (Array.isArray(data.items)) setLibraryItems(data.items);
      setLibraryToast(`Đã thêm "${data.entry?.name || activeJob.name}" vào thư viện nhân vật!`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingLibrary(false);
    }
  };

  const handleRemoveFromLibrary = async (jobId: string) => {
    setSavingLibrary(true);
    setFormError(null);
    try {
      const check = await fetch('/api/projects', {cache: 'no-store'});
      const projects = check.ok ? (await check.json()).projects : null;
      if (!Array.isArray(projects)) throw new Error('Không thể kiểm tra dự án đang dùng. Đã giữ lại nhân vật.');
      const name = libraryItems.find(it => it.jobId === jobId)?.name || jobId;
      const inUse = usingCharacter(projects, jobId);
      if (inUse.length) {
        window.alert(`“${name}” đang dùng trong ${inUse.length} dự án. Hãy đổi phân vai trước khi gỡ.\n\n${inUse.join('\n')}`);
        return;
      }
      if (!window.confirm(`Gỡ “${name}” khỏi thư viện? Không có dự án nào đang dùng. Tệp GLB đã đồng bộ sẽ bị xóa. Lịch sử nhập vẫn được giữ.`)) return;
      const resp = await fetch(`/api/cast/library/${encodeURIComponent(jobId)}`, {method: 'DELETE'});
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không thể xóa nhân vật khỏi thư viện.');
      if (Array.isArray(data.items)) setLibraryItems(data.items);
      setLibraryToast('Đã gỡ khỏi thư viện nhân vật.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingLibrary(false);
    }
  };

  const handleAddCraftItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!craftLinkInput.trim()) return;
    setCraftResolving(true);
    setFormError(null);
    try {
      const resp = await fetch('/api/model-factory/craft/resolve', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({input: craftLinkInput.trim()}),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không lấy được thông tin món đồ từ Roblox.');
      const resolved = data.item as CraftSlotItem;
      captureCraftFlip();
      setCraftItems((prev) => {
        // Single-occupancy slots replace previous item in that slot
        if (resolved.slot === 'body_parts' || resolved.slot === 'shirt' || resolved.slot === 'pants') {
          return [...prev.filter((p) => p.slot !== resolved.slot), resolved];
        }
        if (resolved.slot === 'dynamic_head' || resolved.slot === 'classic_face') {
          return [...prev.filter((p) => p.slot !== 'dynamic_head' && p.slot !== 'classic_face'), resolved];
        }
        return [...prev, resolved];
      });
      setCraftLinkInput('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setCraftResolving(false);
    }
  };

  const handleUpdateCraftItem = (id: string, patch: Partial<CraftSlotItem>) => {
    setCraftItems((prev) => prev.map((it) => (it.id === id ? {...it, ...patch} : it)));
    if (craftJobId) {
      setCraftTransformsDirty(true);
    }
  };

  const handleApplyBodyColor = (rawHex: string) => {
    const clean = rawHex.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return;
    const hex = `#${clean.toUpperCase()}`;
    setHexColorInput(hex);
    setCraftColors((prev) =>
      activeSkinPart === 'all'
        ? {head: hex, torso: hex, leftArm: hex, rightArm: hex, leftLeg: hex, rightLeg: hex}
        : {...prev, [activeSkinPart]: hex},
    );
    if (craftJobId) setCraftTransformsDirty(true);
  };

  const handleUpdateBodyScale = (patch: Partial<CraftBodyScale>) => {
    setCraftBodyScale((prev) => ({...prev, ...patch}));
    if (craftJobId) setCraftTransformsDirty(true);
  };

  const handleBuildCraftedAvatar = async () => {
    setCraftBuilding(true);
    setFormError(null);
    setCraftWarnings([]);
    try {
      const resp = await fetch('/api/model-factory/craft/build', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: craftName.trim() || 'Nhân vật mới',
          rigType: craftRigType,
          bodyColors: craftColors,
          bodyScale: craftBodyScale,
          items: craftItems,
          existingJobId: craftJobId || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không thể ghép nhân vật.');
      const created = data.job as ModelFactoryJob;
      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        setCraftWarnings(data.warnings);
      }
      setCraftJobId(created.jobId);
      setBakedBodyScale({...craftBodyScale});
      setCraftTransformsDirty(false);
      setJobs((prev) => [created, ...prev.filter((j) => j.jobId !== created.jobId)]);
      selectJob(created.jobId);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setCraftBuilding(false);
    }
  };

  const handleCreatePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInput.trim()) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const resp = await fetch('/api/model-factory/jobs', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({input: linkInput.trim()}),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không thể tạo job preview.');
      const created = data.job as ModelFactoryJob;
      setJobs((prev) => [created, ...prev.filter((j) => j.jobId !== created.jobId)]);
      selectJob(created.jobId);
      setLinkInput('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryJob = async () => {
    if (!activeJob) return;
    setRetrying(true);
    setFormError(null);
    try {
      const resp = await fetch(`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/retry`, {
        method: 'POST',
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Không thể chạy lại job.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setRetrying(false);
    }
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error(`Không đọc được file ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleUpload3dFiles = async (fileList: FileList | File[]) => {
    if (!activeJob) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setFormError(null);

    const glbFile = files.find((f) => f.name.toLowerCase().endsWith('.glb'));
    const objFile = files.find((f) => f.name.toLowerCase().endsWith('.obj'));

    if (!glbFile && !objFile) {
      setFormError('Vui lòng chọn file .glb, HOẶC chọn cùng lúc các file .obj + .mtl + ảnh .png/.jpg xuất từ Roblox Studio.');
      return;
    }

    const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
    if (totalBytes > 50 * 1024 * 1024) {
      setFormError('Tổng dung lượng file vượt quá giới hạn 50 MB.');
      return;
    }

    setUploadingGlb(true);
    try {
      if (glbFile && !objFile) {
        const resp = await fetch(`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/upload-glb`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-File-Name': encodeURIComponent(glbFile.name),
          },
          body: glbFile,
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Tải lên file GLB thất bại.');
      } else {
        const encoded = await Promise.all(
          files.map(async (f) => ({name: f.name, base64: await readFileAsBase64(f)})),
        );
        const resp = await fetch(`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/upload-obj-bundle`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({files: encoded}),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Chuyển đổi gói OBJ/MTL sang GLB thất bại.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingGlb(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Notify backend ONLY after Three.js viewer confirms real GLB loaded!
  const handleViewerLoaded = useCallback(
    async (payload: ViewerLoadedPayload) => {
      if (!activeJob || !activeJob.glbUrl) return;
      if (activeJob.status !== 'ready_for_viewer') return;
      await fetch(`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/viewer-status`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ok: true, ...payload}),
      }).catch(() => {});
    },
    [activeJob],
  );

  const handleViewerError = useCallback(
    async (message: string) => {
      if (activeJob?.status !== 'ready_for_viewer') return;
      await fetch(`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/viewer-status`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ok: false, error: message}),
      }).catch(() => {});
    },
    [activeJob],
  );

  return (
    <div ref={pageRef} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="min-w-0 xl:col-span-5 space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-[var(--color-card)] px-4 py-2 text-sm">
          <span className="inline-flex items-center gap-2">
            <KeyRound size={16} className={authStatus.configured ? 'text-emerald-300' : 'text-amber-300'} />
            Roblox 3D · {authStatus.configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
          </span>
          <a className="inline-flex min-h-11 items-center text-emerald-300 hover:underline" href={'?' + settings}>Cài đặt</a>
          <a className="inline-flex min-h-11 items-center text-emerald-300 hover:underline"
            href={catalogLink(catalogItem, params)}>
            {params.get('from') === 'catalog' ? 'Về Catalog' : 'Mở Catalog'}
          </a>
          {role && <a href={studioUrl} className="flex min-h-11 w-full items-center rounded-lg bg-emerald-400 px-3 font-semibold text-slate-950">
            Trở về phân vai · {role}
          </a>}
        </section>

        {/* MODE SWITCHER + NEW MODEL BUTTON */}
        <div data-stagger className="flex items-stretch gap-2">
          <div className="flex-1 grid grid-cols-2 rounded-xl bg-[#1B2336] border border-[#334155] p-1 gap-1">
            <button
              type="button"
              data-testid="mode-tab-import"
              onClick={() => switchFactoryMode('import')}
              className={`cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                factoryMode === 'import'
                  ? 'bg-[#22C55E] text-[#0F172A]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Nhập link Roblox
            </button>
            <button
              type="button"
              data-testid="mode-tab-craft"
              onClick={() => switchFactoryMode('craft')}
              className={`cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                factoryMode === 'craft'
                  ? 'bg-[#22C55E] text-[#0F172A]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Craft nhân vật
            </button>
          </div>
          <button
            type="button"
            data-testid="new-model-btn"
            onClick={handleNewModel}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#1B2336] hover:bg-[#22C55E]/15 border border-[#22C55E]/40 hover:border-[#22C55E] px-3.5 py-2 text-xs font-semibold text-[#22C55E] transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tạo model mới
          </button>
        </div>

        {/* CHARACTER CRAFTER WORKSPACE */}
        {factoryMode === 'craft' && (
          <section
            data-stagger
            data-testid="craft-workspace"
            className="rounded-xl bg-[#1B2336] border border-[#22C55E]/40 p-5 space-y-4 shadow-lg shadow-black/20"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center text-[#22C55E]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#F8FAFC]">Xưởng Craft nhân vật Roblox</h2>
                  <p className="text-xs text-[#94A3B8]">
                    Dán link / ID Marketplace (Áo, Quần, Tóc, Mũ, Mặt/DynamicHead, Phụ kiện) → ghép thành avatar R15/R6 có đủ 4 tư thế
                  </p>
                </div>
              </div>
              {(craftJobId || craftItems.length > 0 || activeJob) && (
                <button
                  type="button"
                  onClick={handleNewModel}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-2.5 py-1 text-[11px] text-[#CBD5E1] shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Tạo mới
                </button>
              )}
            </div>

            {/* Character Name */}
            <label className="block space-y-1 text-xs">
              <span className="text-[#CBD5E1] font-medium">Tên nhân vật</span>
              <input
                ref={craftNameInputRef}
                type="text"
                data-testid="craft-name-input"
                value={craftName}
                onChange={(e) => setCraftName(e.target.value)}
                placeholder="VD: Chiến binh Ulquiorra, Cảnh sát trưởng..."
                className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
              />
            </label>

            {/* Body Rig Type Selector: R15 vs R6 */}
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0F172A]/80 border border-[#334155] px-3 py-2">
              <div>
                <span className="text-xs text-[#CBD5E1] font-medium block">Khung cơ thể (Skin Rig)</span>
                <span className="text-[11px] text-[#64748B]">
                  {craftRigType === 'R15'
                    ? '15 khớp linh hoạt (gập khuỷu tay, đầu gối, xoay eo)'
                    : '6 khớp cổ điển Roblox Blocky'}
                </span>
              </div>
              <div className="inline-flex rounded-lg bg-[#1B2336] border border-[#334155] p-0.5 text-xs">
                {(['R15', 'R6'] as const).map((rig) => (
                  <button
                    key={rig}
                    type="button"
                    data-testid={`rig-toggle-${rig}`}
                    onClick={() => setCraftRigType(rig)}
                    className={`cursor-pointer rounded-md px-3 py-1 font-semibold transition-colors ${
                      craftRigType === rig
                        ? 'bg-[#22C55E] text-[#0F172A]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {rig}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto-Wardrobe from 225K Crawled Catalog */}
            <CatalogWardrobePanel
              actionLabel="Nạp bộ trang bị này vào Xưởng Craft"
              onApplyLinks={async (links, suggestedName) => {
                setCraftResolving(true);
                setFormError(null);
                try {
                  const resolved: CraftSlotItem[] = [];
                  for (const link of links) {
                    const resp = await fetch('/api/model-factory/craft/resolve', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({input: link}),
                    });
                    if (resp.ok) {
                      const data = await resp.json();
                      if (data.item) resolved.push(data.item as CraftSlotItem);
                    }
                  }
                  if (!resolved.length) throw new Error('Không phân giải được vật phẩm nào từ Catalog.');
                  captureCraftFlip();
                  setCraftItems(resolved);
                  if (!craftName.trim() || craftName.trim() === 'Nhân vật mới') {
                    setCraftName(suggestedName);
                  }
                } finally {
                  setCraftResolving(false);
                }
              }}
            />

            {/* Add Marketplace Item / Bundle Link */}
            <form onSubmit={handleAddCraftItem} className="space-y-2">
              {catalogItem && !craftItems.length && <p className="text-sm text-emerald-300">
                Đây là bản Craft mới. Bấm “Thêm món” để thử vật phẩm từ Catalog.
              </p>}
              <span className="text-xs text-[#CBD5E1] font-medium block">
                Dán link Item / Bundle Roblox (hoặc Asset ID) để gắn vào nhân vật
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="craft-item-input"
                  aria-label="Liên kết vật phẩm cho bản Craft"
                  value={craftLinkInput}
                  onChange={(e) => {
                    setCraftLinkInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="https://www.roblox.com/catalog/... hoặc /bundles/... hoặc Asset ID"
                  className="flex-1 min-w-0 rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#22C55E]"
                />
                <button
                  type="submit"
                  data-testid="craft-add-item-btn"
                  disabled={craftResolving || !craftLinkInput.trim()}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#334155] disabled:opacity-50 border border-[#22C55E]/50 px-3 py-2 text-xs font-semibold text-[#22C55E] shrink-0"
                >
                  {craftResolving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Thêm món
                </button>
              </div>
            </form>

            {/* Equipped Items List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span className="font-medium">Trang bị đã chọn ({craftItems.length})</span>
                <span className="text-[11px] text-[#64748B]">Tự nhận diện Áo / Quần / Tóc / Mũ / Mặt / Phụ kiện</span>
              </div>

              {craftItems.length === 0 ? (
                <div className="rounded-lg bg-[#0F172A]/60 border border-dashed border-[#334155] p-3 text-center text-xs text-[#64748B]">
                  Chưa gắn món nào. Dán link Áo, Quần, Tóc, Mũ, Mặt 2D hoặc Bundle DynamicHead ở trên rồi bấm <strong>+ Thêm món</strong>.
                </div>
              ) : (
                <div ref={craftListRef} className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {craftItems.map((it) => {
                    const isAdjustable =
                      it.slot !== 'body_parts' &&
                      it.slot !== 'shirt' &&
                      it.slot !== 'pants' &&
                      it.slot !== 'classic_face';
                    const isExpanded = expandedAdjustId === it.id;
                    return (
                      <div
                        key={it.id}
                        data-craft-card
                        data-testid={`craft-slot-${it.robloxId}`}
                        className="rounded-lg bg-[#0F172A] border border-[#334155] p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2.5">
                          {it.thumbnailUrl ? (
                            <img
                              src={it.thumbnailUrl}
                              alt={it.name}
                              className="w-10 h-10 rounded bg-[#1B2336] border border-[#334155] object-contain shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded bg-[#1B2336] border border-[#334155] flex items-center justify-center text-[#64748B] shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#F8FAFC] truncate">{it.name}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30">
                                {CRAFT_SLOT_LABEL[it.slot]}
                              </span>
                              <span className="text-[10px] font-mono-num text-[#64748B]">
                                ID {it.robloxId}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isAdjustable && (
                              <button
                                type="button"
                                onClick={() => {
                                  captureCraftFlip();
                                  setExpandedAdjustId(isExpanded ? null : it.id);
                                }}
                                title="Chỉnh vị trí & kích thước 3D"
                                className={`cursor-pointer rounded border p-1.5 ${
                                  isExpanded
                                    ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                                    : 'bg-[#1B2336] border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                                }`}
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                captureCraftFlip();
                                setCraftItems((prev) => prev.filter((p) => p.id !== it.id));
                              }}
                              title="Bỏ món này"
                              className="cursor-pointer rounded bg-[#EF4444]/10 hover:bg-[#EF4444]/25 border border-[#EF4444]/35 p-1.5 text-[#FCA5A5]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isAdjustable && isExpanded && (
                          <div className="pt-2 border-t border-[#1E293B] space-y-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[10px] text-[#22C55E]">
                                {craftJobId && activeJob?.jobId === craftJobId
                                  ? 'Cập nhật trực tiếp trên khung 3D (Real-time)'
                                  : 'Ghép 3D 1 lần rồi kéo thanh trượt để căn trực tiếp'}
                              </span>
                              <div className="flex items-center gap-1">
                                {[
                                  {label: '-90°', delta: -90},
                                  {label: '+90°', delta: 90},
                                  {label: 'Lật 180°', delta: 180},
                                ].map((btn) => (
                                  <button
                                    key={btn.label}
                                    type="button"
                                    onClick={() => {
                                      let next = ((it.rotYDeg + btn.delta + 180) % 360) - 180;
                                      if (next < -180) next += 360;
                                      handleUpdateCraftItem(it.id, {rotYDeg: next});
                                    }}
                                    className="cursor-pointer rounded bg-[#1B2336] hover:bg-[#334155] border border-[#334155] px-1.5 py-0.5 text-[10px] text-[#CBD5E1]"
                                  >
                                    {btn.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateCraftItem(it.id, {offset: [0, 0, 0], scale: 1, rotYDeg: 0})
                                  }
                                  className="cursor-pointer rounded bg-[#1B2336] hover:bg-[#334155] border border-[#334155] px-1.5 py-0.5 text-[10px] text-[#94A3B8]"
                                >
                                  Đặt lại
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Gắn vào khớp (cần ghép lại)</span>
                                <select
                                  value={it.attachBone}
                                  onChange={(e) =>
                                    handleUpdateCraftItem(it.id, {attachBone: e.target.value as 'Head' | 'Torso'})
                                  }
                                  className="w-full rounded bg-[#1B2336] border border-[#334155] px-2 py-1 text-[#F8FAFC]"
                                >
                                  <option value="Head">Đầu (Head)</option>
                                  <option value="Torso">Thân (Torso)</option>
                                </select>
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Tỷ lệ: {it.scale.toFixed(2)}x</span>
                                <input
                                  type="range"
                                  min={0.3}
                                  max={2.2}
                                  step={0.05}
                                  value={it.scale}
                                  onChange={(e) => handleUpdateCraftItem(it.id, {scale: Number(e.target.value)})}
                                  className="w-full accent-[#22C55E]"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Dịch X (Trái/Phải): {it.offset[0].toFixed(2)}</span>
                                <input
                                  type="range"
                                  data-testid={`slider-x-${it.robloxId}`}
                                  min={-2.0}
                                  max={2.0}
                                  step={0.05}
                                  value={it.offset[0]}
                                  onChange={(e) =>
                                    handleUpdateCraftItem(it.id, {offset: [Number(e.target.value), it.offset[1], it.offset[2]]})
                                  }
                                  className="w-full accent-[#22C55E]"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Dịch Y (Cao/Thấp): {it.offset[1].toFixed(2)}</span>
                                <input
                                  type="range"
                                  data-testid={`slider-y-${it.robloxId}`}
                                  min={-2.0}
                                  max={2.0}
                                  step={0.05}
                                  value={it.offset[1]}
                                  onChange={(e) =>
                                    handleUpdateCraftItem(it.id, {offset: [it.offset[0], Number(e.target.value), it.offset[2]]})
                                  }
                                  className="w-full accent-[#22C55E]"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Dịch Z (Trước/Sau): {it.offset[2].toFixed(2)}</span>
                                <input
                                  type="range"
                                  data-testid={`slider-z-${it.robloxId}`}
                                  min={-2.0}
                                  max={2.0}
                                  step={0.05}
                                  value={it.offset[2]}
                                  onChange={(e) =>
                                    handleUpdateCraftItem(it.id, {offset: [it.offset[0], it.offset[1], Number(e.target.value)]})
                                  }
                                  className="w-full accent-[#22C55E]"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#94A3B8]">Xoay ngang: {it.rotYDeg}°</span>
                                <input
                                  type="range"
                                  data-testid={`slider-rot-${it.robloxId}`}
                                  min={-180}
                                  max={180}
                                  step={5}
                                  value={it.rotYDeg}
                                  onChange={(e) => handleUpdateCraftItem(it.id, {rotYDeg: Number(e.target.value)})}
                                  className="w-full accent-[#22C55E]"
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Roblox-style Body Customizer: Scale (5 sliders) & Skin Tone by Body Parts */}
            <div
              data-testid="body-customizer-panel"
              className="rounded-lg bg-[#0F172A]/85 border border-[#334155] p-3 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#F8FAFC] font-semibold">Tùy chỉnh cơ thể (như Roblox)</span>
                <div className="inline-flex rounded-lg bg-[#1B2336] border border-[#334155] p-0.5 text-[11px]">
                  <button
                    type="button"
                    data-testid="body-tab-scale"
                    onClick={() => setBodyCustomizerTab('scale')}
                    className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                      bodyCustomizerTab === 'scale'
                        ? 'bg-[#22C55E] text-[#0F172A]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Tỷ lệ (Scale)
                  </button>
                  <button
                    type="button"
                    data-testid="body-tab-color"
                    onClick={() => setBodyCustomizerTab('color')}
                    className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                      bodyCustomizerTab === 'color'
                        ? 'bg-[#22C55E] text-[#0F172A]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Màu da (Skin Tone)
                  </button>
                </div>
              </div>

              {bodyCustomizerTab === 'scale' ? (
                <div className="space-y-2.5">
                  {(
                    [
                      {
                        key: 'height',
                        label: 'Chiều cao (Height)',
                        min: 70,
                        max: 120,
                        step: 5,
                        val: Math.round(craftBodyScale.height * 100),
                        onChange: (pct: number) => handleUpdateBodyScale({height: pct / 100}),
                      },
                      {
                        key: 'width',
                        label: 'Độ rộng (Width)',
                        min: 70,
                        max: 120,
                        step: 5,
                        val: Math.round(craftBodyScale.width * 100),
                        onChange: (pct: number) => handleUpdateBodyScale({width: pct / 100}),
                      },
                      {
                        key: 'head',
                        label: 'Đầu (Head)',
                        min: 70,
                        max: 130,
                        step: 5,
                        val: Math.round(craftBodyScale.head * 100),
                        onChange: (pct: number) => handleUpdateBodyScale({head: pct / 100}),
                      },
                      {
                        key: 'proportions',
                        label: 'Tỷ lệ thân (Proportions)',
                        min: 0,
                        max: 100,
                        step: 5,
                        val: Math.round(craftBodyScale.proportions * 100),
                        onChange: (pct: number) => handleUpdateBodyScale({proportions: pct / 100}),
                      },
                      {
                        key: 'bodyType',
                        label: 'Dáng người (Body Type)',
                        min: 0,
                        max: 100,
                        step: 5,
                        val: Math.round(craftBodyScale.bodyType * 100),
                        onChange: (pct: number) => handleUpdateBodyScale({bodyType: pct / 100}),
                      },
                    ] as const
                  ).map((row) => (
                    <label key={row.key} className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#CBD5E1]">{row.label}</span>
                        <span className="font-mono-num text-[#22C55E] font-semibold">{row.val}%</span>
                      </div>
                      <input
                        type="range"
                        data-testid={`body-scale-${row.key}`}
                        min={row.min}
                        max={row.max}
                        step={row.step}
                        value={row.val}
                        onChange={(e) => row.onChange(Number(e.target.value))}
                        className="w-full accent-[#22C55E]"
                      />
                    </label>
                  ))}
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] text-[#64748B]">
                      {craftJobId && activeJob?.jobId === craftJobId
                        ? 'Xem thay đổi trực tiếp trên 3D · bấm "Lưu thay đổi vào GLB" để đóng gói'
                        : 'Áp dụng ngay khi ghép nhân vật 3D'}
                    </span>
                    <button
                      type="button"
                      data-testid="body-scale-reset"
                      onClick={() => {
                        setCraftBodyScale(DEFAULT_BODY_SCALE);
                        if (craftJobId) setCraftTransformsDirty(true);
                      }}
                      className="cursor-pointer rounded bg-[#1B2336] hover:bg-[#334155] border border-[#334155] px-2 py-0.5 text-[10px] text-[#CBD5E1]"
                    >
                      Đặt lại tỷ lệ
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-[122px_minmax(0,1fr)] gap-3 items-start">
                    {/* Left: Roblox-style Skin Tone by Body Parts selector */}
                    <div className="space-y-1">
                      {SKIN_PART_OPTIONS.map((opt) => {
                        const swatchHex = opt.key === 'all' ? craftColors.head : craftColors[opt.key];
                        const isSel = activeSkinPart === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            data-testid={`skin-part-${opt.key}`}
                            onClick={() => {
                              setActiveSkinPart(opt.key);
                              setHexColorInput(swatchHex);
                            }}
                            className={`cursor-pointer w-full flex items-center justify-between gap-1.5 rounded-md px-2 py-1 text-left text-[11px] border transition-colors ${
                              isSel
                                ? 'bg-[#22C55E]/15 border-[#22C55E]/60 text-[#F8FAFC] font-medium'
                                : 'bg-[#1B2336]/70 border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                              style={{backgroundColor: swatchHex}}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Right: Official Roblox BrickColor Swatch Grid */}
                    <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5">
                      {ROBLOX_COLOR_PALETTE.map((hex, idx) => {
                        const curHex = activeSkinPart === 'all' ? craftColors.head : craftColors[activeSkinPart];
                        const isPicked = curHex.toUpperCase() === hex.toUpperCase();
                        return (
                          <button
                            key={`${hex}-${idx}`}
                            type="button"
                            data-testid={`color-swatch-${hex.slice(1)}`}
                            title={hex}
                            onClick={() => handleApplyBodyColor(hex)}
                            className={`cursor-pointer w-5 h-5 rounded-full border transition-transform hover:scale-110 ${
                              isPicked ? 'ring-2 ring-[#22C55E] border-white scale-110' : 'border-white/25'
                            }`}
                            style={{backgroundColor: hex}}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Hex Color Input + Native Picker (like Roblox Avatar Editor Advanced) */}
                  <div className="flex items-center gap-2 pt-1 border-t border-[#1E293B]">
                    <span className="text-[11px] text-[#94A3B8] shrink-0">Hex Color:</span>
                    <input
                      type="color"
                      aria-label="Chọn màu tùy ý"
                      value={/^#[0-9a-fA-F]{6}$/.test(hexColorInput) ? hexColorInput : '#F5DEC9'}
                      onChange={(e) => handleApplyBodyColor(e.target.value)}
                      className="w-6 h-6 rounded border border-[#475569] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      data-testid="skin-hex-input"
                      value={hexColorInput}
                      onChange={(e) => {
                        setHexColorInput(e.target.value);
                        handleApplyBodyColor(e.target.value);
                      }}
                      placeholder="#FFF000 hoặc FFF000"
                      className="flex-1 min-w-0 rounded bg-[#1B2336] border border-[#334155] px-2.5 py-1 text-xs font-mono-num text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCraftColors(DEFAULT_BODY_COLORS);
                        setHexColorInput(DEFAULT_BODY_COLORS.head);
                        if (craftJobId) setCraftTransformsDirty(true);
                      }}
                      className="cursor-pointer rounded bg-[#1B2336] hover:bg-[#334155] border border-[#334155] px-2 py-1 text-[10px] text-[#94A3B8] shrink-0"
                    >
                      Mặc định
                    </button>
                  </div>
                </div>
              )}
            </div>

            {craftWarnings.length > 0 && (
              <div className="rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/40 p-2.5 text-[11px] text-[#FDE68A]">
                Lưu ý: {craftWarnings.join(' · ')}
              </div>
            )}

            <button
              type="button"
              data-testid="craft-build-btn"
              disabled={craftBuilding}
              onClick={() => void handleBuildCraftedAvatar()}
              className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors shadow-md shadow-[#22C55E]/20"
            >
              {craftBuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {craftBuilding ? 'Đang ghép nhân vật 3D từ Roblox...' : 'Ghép & Xem Preview 3D (Đứng/Đi/Vẫy/Nói)'}
            </button>

            {formError && (
              <div
                data-testid="model-factory-error"
                className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 px-3.5 py-2.5 text-xs text-[#FCA5A5] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
          </section>
        )}

        {/* LINK INPUT CARD */}
        {factoryMode === 'import' && (
        <section data-stagger className="rounded-xl bg-[#1B2336] border border-[#334155] p-5 space-y-3.5 shadow-lg shadow-black/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center text-[#22C55E]">
              <Box className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F8FAFC]">Nhập link Roblox</h2>
              <p className="text-xs text-[#94A3B8]">
                Hỗ trợ User (`/users/id/profile`, `@username`), Place (`/games/id`), Item (`/catalog/id`, `/store/asset/id`), và Bundle (`/bundles/id`)
              </p>
            </div>
          </div>

          <form onSubmit={handleCreatePreview} className="space-y-3">
            <div className="relative">
              <Link2 className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={importLinkInputRef}
                aria-label="Liên kết Roblox hoặc tên người dùng"
                type="text"
                value={linkInput}
                onChange={(e) => {
                  setLinkInput(e.target.value);
                  setFormError(null);
                }}
                placeholder="Dán link Roblox hoặc @username (VD: @ZipSoCute, /bundles/99555316546468/..., /catalog/1028606, /games/1818)..."
                className="w-full rounded-lg bg-[#0F172A] border border-[#334155] pl-9 pr-3 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#22C55E] transition-colors"
              />
            </div>

            {/* Instant Detected Type Indicator BEFORE Running */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-h-[26px] flex items-center">
                {linkInput.trim() ? (
                  detected ? (
                    <span
                      data-testid="detected-link-badge"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#22C55E]/15 border border-[#22C55E]/40 px-2.5 py-1 text-xs font-medium text-[#22C55E]"
                    >
                      {detected.kind === 'user' ? (
                        <User className="w-3.5 h-3.5" />
                      ) : detected.kind === 'place' ? (
                        <MapPin className="w-3.5 h-3.5" />
                      ) : (
                        <Package className="w-3.5 h-3.5" />
                      )}
                      {detected.label} · <span className="font-mono-num">{detected.idOrUser}</span>
                    </span>
                  ) : (
                    <span
                      data-testid="detected-link-invalid"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/40 px-2.5 py-1 text-xs text-[#FCA5A5]"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      Không nhận diện được link Roblox hợp lệ
                    </span>
                  )
                ) : (
                  <span className="text-xs text-[#64748B]">Tự nhận diện loại link ngay khi bạn dán</span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !linkInput.trim()}
                className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-sm font-semibold text-[#0F172A] transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Box className="w-4 h-4" />}
                Tạo preview
              </button>
            </div>
          </form>

          {formError && (
            <div
              ref={formErrorRef}
              data-testid="model-factory-error"
              className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 px-3.5 py-2.5 text-xs text-[#FCA5A5] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
        </section>
        )}

        {/* ACTIVE JOB 5-STEP PROGRESS */}
        {activeJob && (
          <section data-stagger className="rounded-xl bg-[#1B2336] border border-[#334155] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#334155]">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#F8FAFC] truncate">{activeJob.name}</div>
                <div className="text-[11px] font-mono-num text-[#64748B]">Job: {activeJob.jobId}</div>
              </div>
              <span
                data-testid="job-status-badge"
                className={`text-[11px] font-mono-num uppercase px-2.5 py-1 rounded border shrink-0 ${statusBadge(activeJob.status).cls}`}
              >
                {statusBadge(activeJob.status).text}
              </span>
            </div>

            <ol className="space-y-2.5">
              {activeJob.steps.map((step, idx) => {
                const isRunning = step.status === 'running';
                const isDone = step.status === 'done';
                const isNeeds = step.status === 'needs_source';
                const isErr = step.status === 'error';

                const pillCls = isDone
                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                  : isRunning
                    ? 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35'
                    : isNeeds
                      ? 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35'
                      : isErr
                        ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                        : 'bg-[#0F172A] text-[#64748B] border-[#334155]';

                return (
                  <li
                    key={step.id}
                    className="rounded-lg bg-[#0F172A]/70 border border-[#334155]/80 px-3.5 py-2.5 flex items-start gap-3"
                  >
                    <div className={`w-6 h-6 rounded-md border flex items-center justify-center text-xs font-mono-num shrink-0 mt-0.5 ${pillCls}`}>
                      {isRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isNeeds ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : isErr ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F8FAFC]">{step.label}</span>
                        <span className="text-[11px] font-mono-num text-[#94A3B8]">
                          {isRunning
                            ? step.progress !== null
                              ? `${step.progress}%`
                              : 'Đang xử lý'
                            : isDone
                              ? 'Xong'
                              : isNeeds
                                ? 'Cần file nguồn'
                                : isErr
                                  ? 'Lỗi'
                                  : 'Chờ'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-relaxed">{step.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Needs Source Action Box + 100% Exact Upload / Retry inside Current Job */}
            {activeJob.status === 'needs_source' && (
              <div
                data-testid="needs-source-panel"
                className="rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/40 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#FBBF24]">Cần file nguồn 3D chính xác — {activeJob.name}</div>
                    <p className="text-[#CBD5E1] leading-relaxed">{activeJob.needsSourceReason}</p>
                  </div>
                </div>

                {((activeJob.kind === 'user' && activeJob.robloxId) || (activeJob.kind === 'bundle' && activeJob.outfitId)) && (
                  <div className="rounded-lg bg-[#0F172A]/90 border border-[#334155] p-2.5 space-y-1.5">
                    {(() => {
                      const studioCmd =
                        activeJob.kind === 'bundle' && activeJob.outfitId
                          ? `local d = game:GetService("Players"):GetHumanoidDescriptionFromOutfitId(${activeJob.outfitId}); local m = game:GetService("Players"):CreateHumanoidModelFromDescription(d, Enum.HumanoidRigType.R15); m.Parent = workspace; game:GetService("Selection"):Set({m})`
                          : `local m = game:GetService("Players"):CreateHumanoidModelFromUserId(${activeJob.robloxId}); m.Parent = workspace; game:GetService("Selection"):Set({m})`;
                      return (
                        <>
                          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                            <span>Lệnh 1 dòng trong Roblox Studio Command Bar (xuất giống 100%):</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(studioCmd);
                                setCopiedStudioCmd(true);
                                setTimeout(() => setCopiedStudioCmd(false), 2000);
                              }}
                              className="cursor-pointer inline-flex items-center gap-1 text-[#22C55E] hover:underline"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedStudioCmd ? 'Đã copy!' : 'Copy lệnh'}
                            </button>
                          </div>
                          <code className="block text-[10px] font-mono-num text-[#CBD5E1] break-all">
                            {studioCmd}
                          </code>
                          <div className="text-[10px] text-[#64748B]">
                            Sau đó chuột phải model trong Explorer → <strong>Export Selection...</strong> rồi chọn file <strong>.glb</strong> hoặc chọn cùng lúc <strong>.obj + .mtl + ảnh .png</strong> ở nút bên dưới.
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".glb,.obj,.mtl,.png,.jpg,.jpeg"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        void handleUpload3dFiles(e.target.files);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingGlb}
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    {uploadingGlb ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    {uploadingGlb ? 'Đang xử lý 3D...' : 'Tải GLB hoặc OBJ+MTL+Ảnh lên'}
                  </button>

                  {(activeJob.kind === 'user' || activeJob.kind === 'item' || activeJob.kind === 'bundle') && (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => {
                        if (!authStatus.configured) {
                          window.location.assign('?' + settings);
                        } else {
                          void handleRetryJob();
                        }
                      }}
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-3 py-2 text-xs font-medium text-[#F8FAFC]"
                    >
                      {retrying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />}
                      {authStatus.configured ? 'Thử lại lấy 3D 100% từ Roblox' : 'Cấu hình Roblox 3D Auth'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* JOB HISTORY LIST */}
        {jobs.length > 0 && (
          <section data-stagger className="rounded-xl bg-[#1B2336] border border-[#334155] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#94A3B8]">
              <span className="flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#22C55E]" />
                Lịch sử xử lý ({matchingJobs.length} / {jobs.length})
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input value={historyQuery} type="search" placeholder="Tên hoặc ID…" aria-label="Tìm lịch sử theo tên hoặc ID"
                onChange={e => setHistoryQuery(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm" />
              <select value={historyStatus} aria-label="Trạng thái lượt nhập" onChange={e => setHistoryStatus(e.target.value)}
                className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-2 text-sm">
                <option value="">Mọi trạng thái</option>
                <option value="completed">Hoàn tất</option>
                <option value="running">Đang xử lý</option>
                <option value="ready_for_viewer">Chờ xem</option>
                <option value="needs_source">Cần tệp</option>
                <option value="error">Lỗi</option>
              </select>
            </div>
            {!matchingJobs.length && <p className="text-sm text-slate-400">Không tìm thấy lượt nhập phù hợp.</p>}
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {matchingJobs.map((j) => {
                const selected = activeJob?.jobId === j.jobId;
                const b = statusBadge(j.status);
                return (
                  <button
                    key={j.jobId}
                    type="button"
                    onClick={() => inspect(j.jobId)}
                    className={`cursor-pointer w-full text-left rounded-lg border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-[#0F172A] border-[#22C55E]/60 text-[#F8FAFC]'
                        : 'bg-[#0F172A]/45 border-[#334155]/70 text-[#CBD5E1] hover:border-[#475569]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{j.name}</div>
                      <div className="text-[11px] font-mono-num text-[#64748B] truncate">
                        {kindLabelVi(j)} · ID {j.robloxId || '—'}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {j.jobId} · {new Date(j.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded border shrink-0 ${b.cls}`}>
                      {b.text}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* RIGHT COLUMN: 3D Preview Viewer + Asset Metadata */}
      <div className="min-w-0 xl:col-span-7 space-y-5">
        <section data-stagger ref={viewerRef} className="scroll-mt-20 rounded-xl bg-[#1B2336] border border-[#334155] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">Khung xem Preview 3D</h3>
              <p className="text-xs text-[#94A3B8]">
                {activeJob?.glbUrl
                  ? 'Model 3D thật (tự căn khung theo kích thước, hỗ trợ xoay/zoom/kéo)'
                  : 'Chỉ đánh dấu Hoàn tất sau khi viewer tải thành công file GLB 3D thật'}
              </p>
            </div>

            {activeJob && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Allow uploading/replacing GLB or OBJ+MTL bundle even on completed jobs */}
                {activeJob.status !== 'needs_source' && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".glb,.obj,.mtl,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void handleUpload3dFiles(e.target.files);
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingGlb}
                      onClick={() => fileInputRef.current?.click()}
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-3 py-1.5 text-xs font-medium text-[#CBD5E1]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Thay GLB/OBJ
                    </button>
                    {(activeJob.kind === 'user' || activeJob.kind === 'item' || activeJob.kind === 'bundle') && authStatus.configured && (
                      <button
                        type="button"
                        disabled={retrying}
                        onClick={() => void handleRetryJob()}
                        className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-3 py-1.5 text-xs font-medium text-[#38BDF8]"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                        Tải lại 3D 100%
                      </button>
                    )}
                  </>
                )}

                {craftTransformsDirty && craftJobId && activeJob.jobId === craftJobId && (
                  <button
                    type="button"
                    disabled={craftBuilding}
                    onClick={() => void handleBuildCraftedAvatar()}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    {craftBuilding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Lưu thay đổi vào GLB
                  </button>
                )}

                {activeJob.glbUrl && (
                  <a
                    href={`/api/model-factory/jobs/${encodeURIComponent(activeJob.jobId)}/download`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải GLB
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Real 3D Viewer OR Reference Thumbnail / Empty State */}
          {activeJob?.glbUrl ? (
            <Model3DViewer
              glbUrl={activeJob.glbUrl}
              jobId={activeJob.jobId}
              liveTransforms={liveViewerTransforms}
              liveBodyColors={craftJobId && activeJob.jobId === craftJobId ? craftColors : undefined}
              liveBodyScale={craftJobId && activeJob.jobId === craftJobId ? craftBodyScale : undefined}
              bakedBodyScale={craftJobId && activeJob.jobId === craftJobId ? bakedBodyScale : undefined}
              onLoaded={handleViewerLoaded}
              onError={handleViewerError}
            />
          ) : (
            <div className="w-full h-[380px] sm:h-[440px] rounded-xl bg-[#0B1120] border border-[#334155] flex flex-col items-center justify-center p-6 text-center gap-4">
              {activeJob?.thumbnailUrl ? (
                <>
                  <img
                    src={activeJob.thumbnailUrl}
                    alt={activeJob.name}
                    className="w-44 h-44 rounded-xl object-contain bg-[#0F172A] border border-[#334155] p-2"
                  />
                  <div className="space-y-1 max-w-md">
                    <span className="inline-block text-[11px] font-mono-num uppercase px-2 py-0.5 rounded bg-[#334155]/60 text-[#CBD5E1]">
                      Ảnh tham chiếu 2D (chưa phải model 3D)
                    </span>
                    <p className="text-xs text-[#94A3B8]">
                      {activeJob.status === 'needs_source'
                        ? 'Tải file .glb ở khung "Cần file nguồn" để mở khóa viewer 3D tương tác.'
                        : activeJob.errorMessage || 'Đang chờ dữ liệu 3D...'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <Box className="w-10 h-10 text-[#334155]" />
                  <div className="space-y-1 max-w-sm">
                    <p className="text-sm font-medium text-[#CBD5E1]">Chưa có model 3D nào được nạp</p>
                    <p className="text-xs text-[#64748B]">
                      Dán link User, Place hoặc Item Roblox ở bên trái rồi bấm Tạo preview.
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* CONFIRM ADD TO CHARACTER LIBRARY BAR (appears right after 3D preview completes) */}
          {canAddActiveToLibrary && activeJob && (
            <div
              data-testid="confirm-add-character-bar"
              className={`rounded-xl border p-3.5 space-y-2.5 ${
                activeLibraryEntry
                  ? 'bg-[#22C55E]/10 border-[#22C55E]/40'
                  : 'bg-[#0F172A] border-[#22C55E]/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  {activeLibraryEntry ? (
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                  ) : (
                    <UserPlus className="w-4 h-4 text-[#22C55E]" />
                  )}
                  <span>
                    {activeLibraryEntry
                      ? 'Nhân vật này đã có trong Thư viện nhân vật (dùng được trong Production Studio)'
                      : 'Preview đạt chuẩn? Xác nhận để thêm nhân vật này vào Thư viện nhân vật'}
                  </span>
                </div>
                {libraryToast && (
                  <span ref={libraryToastRef} className="text-xs font-medium text-[#22C55E]">
                    {libraryToast}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={libraryNameInput}
                  onChange={(e) => setLibraryNameInput(e.target.value)}
                  placeholder="Tên hiển thị trong thư viện nhân vật..."
                  aria-label="Tên nhân vật trong thư viện"
                  className="flex-1 min-w-[180px] rounded-lg bg-[#1B2336] border border-[#334155] px-3 py-1.5 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
                />
                <button
                  type="button"
                  data-testid="confirm-add-character-btn"
                  disabled={savingLibrary}
                  onClick={() => void handleConfirmAddToLibrary()}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors"
                >
                  {savingLibrary ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  {activeLibraryEntry ? 'Cập nhật trong thư viện' : 'Xác nhận thêm nhân vật'}
                </button>
                {role && activeLibraryEntry && <a className="inline-flex min-h-11 items-center rounded-lg bg-emerald-400 px-3 text-sm font-semibold text-slate-950"
                  href={studioUrl}>Chọn cho vai {role} trong Studio</a>}
                {activeLibraryEntry && (
                  <button
                    type="button"
                    data-testid="remove-character-btn"
                    disabled={savingLibrary}
                    onClick={() => void handleRemoveFromLibrary(activeJob.jobId)}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/40 px-3 py-1.5 text-xs font-medium text-[#FCA5A5]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Gỡ khỏi thư viện
                  </button>
                )}
              </div>
            </div>
          )}

          {/* RESULT METADATA PANEL */}
          {activeJob && (
            <div className="rounded-xl bg-[#0F172A] border border-[#334155] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[#F8FAFC]">{activeJob.name}</div>
                {currentKey && activeJob.status === 'completed' &&
                  <a className="inline-flex min-h-11 items-center text-sm text-emerald-300 hover:underline" href={catalogLink(currentKey, params)}>Xem trong Catalog</a>}
                <a
                  href={activeJob.normalizedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#22C55E] hover:underline"
                >
                  Mở link nguồn Roblox
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-[#1B2336] border border-[#334155]/70 p-2.5">
                  <div className="text-[11px] text-[#64748B]">Loại</div>
                  <div className="font-medium text-[#F8FAFC] mt-0.5">{kindLabelVi(activeJob)}</div>
                </div>
                <div className="rounded-lg bg-[#1B2336] border border-[#334155]/70 p-2.5">
                  <div className="text-[11px] text-[#64748B]">ID Roblox</div>
                  <div className="font-mono-num text-[#F8FAFC] mt-0.5">{activeJob.robloxId || '—'}</div>
                </div>
                <div className="rounded-lg bg-[#1B2336] border border-[#334155]/70 p-2.5">
                  <div className="text-[11px] text-[#64748B]">
                    {activeJob.kind === 'user'
                      ? 'Phiên bản model'
                      : activeJob.kind === 'place'
                        ? 'Universe ID'
                        : activeJob.kind === 'bundle'
                          ? 'Outfit ID / Creator'
                          : 'Phân loại chi tiết'}
                  </div>
                  <div className="font-mono-num text-[#F8FAFC] mt-0.5 truncate">
                    {activeJob.kind === 'user'
                      ? activeJob.modelVersion || '—'
                      : activeJob.kind === 'place'
                        ? activeJob.universeId || '—'
                        : activeJob.kind === 'bundle'
                          ? activeJob.outfitId || activeJob.creatorName || '—'
                          : activeJob.assetTypeName || '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#1B2336] border border-[#334155]/70 p-2.5">
                  <div className="text-[11px] text-[#64748B]">Nguồn 3D</div>
                  <div className="text-[#F8FAFC] mt-0.5">
                    {activeJob.sourceOrigin === 'crafted'
                      ? `Craft từ Roblox Marketplace (${activeJob.avatarType || 'R15'} Rig)`
                      : activeJob.sourceOrigin === 'roblox_3d_exact'
                        ? 'Roblox 3D nguyên bản (100%)'
                        : activeJob.sourceOrigin === 'roblox_public'
                          ? 'Roblox API công khai'
                          : activeJob.sourceOrigin === 'uploaded_obj'
                            ? 'OBJ + MTL + Texture (Studio)'
                            : activeJob.sourceOrigin === 'uploaded_glb'
                              ? 'File GLB tải lên'
                              : 'Chưa có 3D'}
                  </div>
                </div>
              </div>

              {/* Extra info for User worn items or Viewer dimensions */}
              {activeJob.viewerStats && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num text-[#94A3B8] pt-1 border-t border-[#1E293B]">
                  <span>Mesh: {activeJob.viewerStats.meshCount}</span>
                  <span>
                    Kích thước: {activeJob.viewerStats.dimensions.join(' × ')}
                  </span>
                  {activeJob.glbSizeBytes && <span>GLB: {(activeJob.glbSizeBytes / 1024).toFixed(1)} KB</span>}
                  {activeJob.animationNames.length > 0 && (
                    <span className="text-[#22C55E]">Animation: {activeJob.animationNames.join(', ')}</span>
                  )}
                </div>
              )}

              {activeJob.kind === 'bundle' && activeJob.bundleItems && activeJob.bundleItems.length > 0 && (
                <div className="pt-2 border-t border-[#1E293B] space-y-1.5">
                  <div className="text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Thành phần trong Bundle ({activeJob.bundleItems.length} mục
                      {activeJob.creatorName ? ` · Creator: ${activeJob.creatorName}` : ''}
                      {activeJob.priceInRobux !== null && activeJob.priceInRobux !== undefined
                        ? ` · ${activeJob.priceInRobux === 0 ? 'Miễn phí' : `${activeJob.priceInRobux} Robux`}`
                        : ''}
                      ):
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeJob.bundleItems.map((it) => (
                      <span
                        key={`${it.type}-${it.id}`}
                        className="text-[11px] rounded bg-[#1B2336] border border-[#334155] px-2 py-0.5 text-[#CBD5E1]"
                      >
                        {it.type === 'Asset' && catalogKeys.has(`asset:${it.id}`) ?
                          <a className="text-emerald-300 underline" href={catalogLink(`asset:${it.id}`, params)}>{it.name}</a> : it.name}{' '}
                        <span className="font-mono-num text-[#64748B]">
                          ({it.type} #{it.id})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeJob.kind === 'user' && activeJob.wornAssets && activeJob.wornAssets.length > 0 && (
                <div className="pt-2 border-t border-[#1E293B] space-y-1.5">
                  <div className="text-[11px] text-[#64748B]">
                    Đang mặc ({activeJob.wornAssets.length} vật phẩm · {activeJob.avatarType}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeJob.wornAssets.map((a) => (
                      <span
                        key={wornKey(a)}
                        className="text-[11px] rounded bg-[#1B2336] border border-[#334155] px-2 py-0.5 text-[#CBD5E1]"
                      >
                        {catalogKeys.has(wornKey(a)) ?
                          <a className="text-emerald-300 underline" href={catalogLink(wornKey(a), params)}>{a.name}</a> : a.name}
                        <span className="text-slate-400"> ({a.assetType})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* CHARACTER LIBRARY SECTION (Huss + Confirmed Model Factory Characters) */}
        <section
          data-stagger
          data-testid="character-library-section"
          className="rounded-xl bg-[#1B2336] border border-[#334155] p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#334155]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#22C55E]" />
              <div>
                <h3 className="text-sm font-semibold text-[#F8FAFC]">
                  Thư viện nhân vật ({1 + libraryItems.length})
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Lưu tại <code className="text-[#CBD5E1]">public/assets/imported-avatars/</code> &amp;{' '}
                  <code className="text-[#CBD5E1]">admin/data/character-library.json</code> · Chỉ nhân vật trong danh sách này mới xuất hiện ở bộ chọn phân vai.
                </p>
              </div>
            </div>
            <a
              href={studioUrl}
              className="text-xs text-[#22C55E] hover:underline shrink-0"
            >
              {role ? 'Trở về vai ' + role : 'Mở phân vai'} →
            </a>
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Phân loại NPC">
            {Object.entries({all:'Tất cả',npc:'Quần chúng',...labels,check:'NPC chưa căn tóc/mũ'}).map(([key,label])=>(
              <button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)}
                className={'rounded-lg border px-3 py-2 text-xs '+(filter===key?'bg-emerald-400/10 text-emerald-300 border-emerald-400':'border-slate-600 text-slate-300')}>
                {label} · {libraryItems.filter(a=>matchGroup(a.jobId,key)).length + Number(key==='all')}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-400">Mỗi cảnh có tối đa một cặp trò chuyện. Nhóm tự động có thể đi đường hoặc ghép cặp. Tắt vai NPC vẫn giữ nhân vật trong thư viện.</p>
          {notice && <p role="status" className="text-xs text-slate-200">{notice}</p>}
          <input type="search" placeholder="Tìm nhân vật đã xác nhận theo tên hoặc ID…" aria-label="Tìm nhân vật đã xác nhận"
            value={libraryQuery} onChange={e => setLibraryQuery(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm" />
          {!showHuss && !matchingLibrary.length && <p className="text-sm text-slate-400">Không tìm thấy nhân vật.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Built-in sole character: Huss */}
            {showHuss && <div className="rounded-lg bg-[#0F172A] border border-[#22C55E]/35 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#F8FAFC]">Huss</span>
                  <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35">
                    Có sẵn
                  </span>
                </div>
                <div className="text-[11px] font-mono-num text-[#64748B] truncate mt-0.5">
                  src/components/HussCharacter.tsx
                </div>
              </div>
            </div>}

            {/* Confirmed imported characters */}
            {matchingLibrary.map((ch) => (
              <div
                key={ch.jobId}
                data-testid={`library-item-${ch.jobId}`}
                className="flex-wrap rounded-lg bg-[#0F172A] border border-[#334155] p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {ch.thumbnailUrl ? (
                    <img
                      src={ch.thumbnailUrl}
                      alt={ch.name}
                      className="w-10 h-10 rounded-md object-cover bg-[#1B2336] border border-[#334155] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-md bg-[#1B2336] border border-[#334155] flex items-center justify-center text-[#64748B] shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F8FAFC] truncate">{ch.name}</div>
                    <div className="text-[10px] font-mono-num text-[#64748B] truncate">
                      {fitted.includes(ch.jobId) && <span className="text-emerald-300">Đã căn tóc/mũ · </span>}ID {ch.robloxId} · {ch.sourceOrigin === 'roblox_3d_exact' ? '3D 100%' : 'GLB/OBJ'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <select aria-label={'Vai NPC của '+ch.name} value={groups[ch.jobId] ?? 'off'} disabled={savingLibrary}
                    className="rounded-lg border border-slate-600 bg-slate-900 px-2 min-h-11 text-xs text-slate-100"
                    onChange={e=>changeGroup(ch.jobId,e.target.value,ch.name)}>
                    {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => inspect(ch.jobId)}
                    aria-label={'Xem ' + ch.name + ' trong khung 3D'}
                    className="min-h-11 cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs text-slate-100 hover:bg-slate-700"
                  >
                    Xem
                  </button>
                  <button
                    type="button"
                    disabled={savingLibrary}
                    onClick={() => void handleRemoveFromLibrary(ch.jobId)}
                    aria-label={'Gỡ ' + ch.name + ' khỏi thư viện nhân vật'}
                    title="Gỡ khỏi thư viện nhân vật"
                    className="grid size-11 cursor-pointer place-items-center rounded-lg border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/25"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {libraryItems.length === 0 && (
            <p className="text-xs text-[#64748B]">
              Chưa có nhân vật nhập thêm nào. Tạo preview 3D một User ở bên trái rồi bấm{' '}
              <strong className="text-[#CBD5E1]">Xác nhận thêm nhân vật</strong> để lưu vào thư viện.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
