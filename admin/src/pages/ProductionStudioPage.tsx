import {durationRange} from '../../shared/production';
import {useEffect, useRef, useState} from 'react';
import {Activity, Check, ChevronDown, Ellipsis, Eye, FilePenLine, Save, UploadCloud} from 'lucide-react';
import {audioFingerprint, preflight, resolveVoice, validateShots} from '../../shared/production';
import {AvatarPicker} from '../components/AvatarPicker';
import {CatalogPropPicker} from '../components/CatalogPropPicker';
import {CatalogWardrobePanel} from '../components/CatalogWardrobePanel';
import {CreateShort} from '../components/CreateShort';
import {ViralQaPanel} from '../components/ViralQaPanel';
import {actions, Preflight, steps, type RunAction, type Step} from '../components/Preflight';
import {ProjectCleanup} from '../components/ProjectCleanup';
import {ScriptEditor} from '../components/ScriptEditor';
import {ShotEditor} from '../components/ShotEditor';
import {IllustrationEditor} from '../components/IllustrationEditor';
import {insertsOnTimeline} from '../../shared/hybrid';
import {StoryArcCard} from '../components/StoryArcCard';
import {artifactLabel, StudioPreview, type Source} from '../components/StudioPreview';
import {Timeline} from '../components/Timeline';
import {VoiceEditor, voiceLabel} from '../components/VoiceEditor';
import {YouTubeUploadModal} from '../components/YouTubeUploadModal';
import {useStoryDraft} from '../hooks/useStoryDraft';
import {navigate} from '../navigation';
import type {Artifact, PipelineState, ProjectSummary, StoryFile} from '../types';
import {activeSpan, formatSec, timingFor} from '../utils/timing';
import './studio.css';

interface Props {
  projects: ProjectSummary[];
  pipeline: PipelineState;
  onRefreshProjects: () => Promise<void>;
}

function remembered() {
  try {
    return localStorage.getItem('factory:lastProject');
  } catch {
    return null;
  }
}
function openProject(slug: string, step: Step = 'script', role?: string, replace = false) {
  navigate({tab: 'studio', project: slug, step, role}, replace);
}
function previousBeat(story: StoryFile) {
  try {
    const id = sessionStorage.getItem('studio:beat:' + story.slug);
    return Math.max(
      0,
      story.beats.findIndex((beat) => beat.id === id),
    );
  } catch {
    return 0;
  }
}
function markOld(artifact: Artifact, changed: boolean): Artifact {
  return changed && artifact.state === 'current' ? {...artifact, state: 'stale'} : artifact;
}
function initialSource(project: ProjectSummary): Source {
  if (project.hasVideo) return 'video';
  if (project.thumbnailUrl || project.stills.length) return 'thumbnail';
  return project.hasAudio ? 'audio' : 'video';
}

export function ProductionStudioPage(props: Props) {
  const params = new URLSearchParams(location.search);
  const create = params.get('create') === '1';
  const requested = params.get('project');
  const project =
    props.projects.find((p) => p.slug === (requested || remembered())) ?? (!requested && props.projects[0]);
  const key = params.get('step');
  let selected = key;
  if (!selected && project) {
    try {
      selected = localStorage.getItem('factory:lastStep:' + project.slug);
    } catch {
      /* URL remains usable */
    }
  }
  const step = selected && Object.hasOwn(steps, selected) ? (selected as Step) : 'script';
  const role = params.get('role') ?? undefined;

  useEffect(() => {
    if (!project || create) return;
    try {
      localStorage.setItem('factory:lastProject', project.slug);
      localStorage.setItem('factory:lastStep:' + project.slug, step);
    } catch {
      /* Optional convenience. */
    }
    if (!requested || key !== step) openProject(project.slug, step, role, true);
  }, [project, create, requested, key, role, step]);

  if (create || (!requested && !project))
    return <CreateShort projects={props.projects} refresh={props.onRefreshProjects} />;
  if (!project)
    return (
      <div className="studio space-y-3">
        <p role="alert">Không tìm thấy dự án “{requested}”.</p>
        <button className="studio-btn" onClick={() => navigate({tab: 'projects'})}>
          Về danh sách dự án
        </button>
      </div>
    );
  return <LoadStudio key={project.slug} {...props} project={project} step={step} role={role} />;
}

type EditorProps = Props & {project: ProjectSummary; step: Step; role?: string};

function LoadStudio(props: EditorProps) {
  const draft = useStoryDraft(props.project, props.onRefreshProjects);
  if (!draft.story || !draft.base)
    return (
      <section className="studio space-y-2">
        <h1 className="font-semibold">{props.project.title}</h1>
        {draft.error ? (
          <>
            <p role="alert" className="studio-alert">
              {draft.error}
            </p>
            <button className="studio-btn" onClick={draft.retry}>
              Tải lại
            </button>
          </>
        ) : (
          <p role="status">Đang mở dự án…</p>
        )}
      </section>
    );
  return <Studio {...props} story={draft.story} draft={draft} />;
}

function Studio({
  project,
  projects,
  pipeline,
  onRefreshProjects,
  step,
  role,
  story,
  draft,
}: EditorProps & {
  story: StoryFile;
  draft: ReturnType<typeof useStoryDraft>;
}) {
  const {base, dirty, saving, edit, recovery, conflict} = draft;
  const {slug, hasScript} = project;
  const [beatIndex, setBeatIndex] = useState(() => previousBeat(story));
  const [shotIndex, setShotIndex] = useState(0);
  const [preview, setPreview] = useState(false);
  const [source, setSource] = useState(() => initialSource(project));
  const [time, setTime] = useState(0);
  const [seek, setSeek] = useState<{sec: number} | null>(null);
  const [frame, setFrame] = useState(() => Math.min(180, Math.max(0, (project.durationFrames ?? 181) - 1)));
  const [cleanup, setCleanup] = useState(false);
  const [upload, setUpload] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [exportBusy, setExportBusy] = useState(false);

  async function handleExportCapCut() {
    setExportBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/export-capcut`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({copyToDesktopDrafts: true}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi xuất CapCut Draft');
      setMessage(
        `Đã xuất CapCut Draft (${data.videoSegments} cảnh · ${data.textSegments} phụ đề) tại ${data.copiedToCapCut || data.draftDir}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setExportBusy(false);
    }
  }

  async function handleGenerateRobloxLuau() {
    setExportBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/roblox-director`, {method: 'POST'});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi sinh kịch bản Luau');
      setMessage(`Đã tạo Roblox Studio Director Luau (${data.shotCount} cảnh): ${data.relativePath}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setExportBusy(false);
    }
  }
  const editor = useRef<HTMLDivElement>(null);
  const active = pipeline.status === 'running' && pipeline.activeSlug === slug;
  const queue = pipeline.status === 'running' || pipeline.pending > 0;
  const locked = Boolean(recovery || conflict || saving || starting);
  const disabled = locked || active || dirty;
  const shots = story.shots ?? [];
  const cast = story.castAssignments ?? project.castAssignments;
  const missing = project.roles.filter((r) => !cast[r.id]);
  const beat = Math.min(beatIndex, Math.max(0, story.beats.length - 1));
  const shot = Math.min(shotIndex, Math.max(0, shots.length - 1));
  const audioChanged = conflict || (dirty && audioFingerprint(base!.story) !== audioFingerprint(story));
  const artifacts = {
    audio: markOld(project.artifacts.audio, audioChanged),
    video: markOld(project.artifacts.video, dirty || conflict),
    thumbnail: markOld(project.artifacts.thumbnail, dirty || conflict),
  };
  const verifiedLegacy = !!project.legacyTimingVerified && !audioChanged && artifacts.audio.state === 'unknown';
  const timing = timingFor(story, artifacts.audio.state === 'current' || verifiedLegacy ? base?.cues : undefined);
  let inserts:ReturnType<typeof insertsOnTimeline>=[];
  try{inserts=insertsOnTimeline(timing,story.illustrations)}catch{/* The illustration editor identifies invalid anchors and offers removal. */}
  const issues = dirty
    ? preflight(hasScript ? story : null, missing, timing.measured ? timing.duration : null)
    : project.issues;
  const problems = validateShots(shots, timing.duration);
  const currentMedia =
    artifacts.video.state === 'current'
      ? 'video'
      : artifacts.audio.state === 'current' || verifiedLegacy
        ? 'audio'
        : undefined;
  const canSeek = timing.measured && !!currentMedia;
  const needsReview = project.needsReview || base?.story.needsReview;
  const canApproveAndRun =
    !disabled &&
    hasScript &&
    !!story.beats.length &&
    !issues.some((issue) => issue.step !== 'script' && issue.blocks.includes('run'));
  const duration = hasScript ? timing.duration : project.durationSec;
  const durationText = duration
    ? (hasScript ? (timing.measured ? '' : 'Ước tính ') : 'Bản cũ ') + formatSec(duration) + ' s'
    : '';
  const range=durationRange(story);
  const outOfRange = Boolean(duration && (duration < range.min || duration > range.max));

  useEffect(() => {
    if (editor.current) editor.current.scrollTop = 0;
    setPreview(false);
  }, [step]);
  useEffect(() => {
    if (story.beats[beat]) {
      try {
        sessionStorage.setItem('studio:beat:' + slug, story.beats[beat].id);
      } catch {
        /* Storage is optional. */
      }
    }
  }, [slug, story.beats, beat]);
  useEffect(() => {
    if (pipeline.status === 'done' && pipeline.activeSlug === slug) {
      setSource(initialSource(project));
    }
  }, [pipeline.status, pipeline.runId, project.videoUrl, project.thumbnailUrl, project.audioUrl]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  function open(next: Step, roleId?: string) {
    setPreview(false);
    openProject(slug, next, roleId);
    if (step === next && editor.current) editor.current.scrollTop = 0;
  }
  function pick(kind: 'beat' | 'shot', index: number, next?: Step, insertStart?:number) {
    const isBeat = kind === 'beat';
    const target = isBeat ? timing.beats[index] : shots[index];
    if (isBeat) setBeatIndex(index);
    else setShotIndex(index);
    if (next && step !== next) open(next);
    if (!target) return;
    const sec = insertStart??target.startSec;
    setTime(sec);
    if (canSeek && currentMedia && sec >= 0 && sec < timing.duration) {
      if(insertStart!==undefined&&artifacts.audio.state==='current'&&artifacts.video.state!=='current')setSource('audio');
      else if (source === 'thumbnail' || artifacts[source].state !== 'current') setSource(currentMedia);
      setSeek({sec});
    }
    const other = activeSpan(isBeat ? shots : timing.beats, sec);
    if (other >= 0) (isBeat ? setShotIndex : setBeatIndex)(other);
    if (next)
      requestAnimationFrame(() => {
        const panel = editor.current;
        const item = panel?.querySelector<HTMLElement>('[data-' + kind + '="' + index + '"]');
        if (item && panel)
          panel.scrollTop += item.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
      });
  }
  function onTime(sec: number) {
    setTime(sec);
    const line = activeSpan(timing.beats, sec);
    const cut = activeSpan(shots, sec);
    const writing = editor.current?.contains(document.activeElement);
    if (!writing && line >= 0) setBeatIndex(line);
    if (!writing && cut >= 0) setShotIndex(cut);
  }

  async function run(action: RunAction, revision = base?.revision) {
    if (disabled || !revision) return;
    if ((action==='tts'||(action==='run'&&artifacts.audio.state!=='current'))&&artifacts.audio.version?.startsWith('mix-')&&!confirm('Tạo giọng Kokoro tiếng Anh sẽ thay bản phối Explainer trong tập Roblox này. Tiếp tục?'))return;
    setError('');
    setMessage('');
    setStarting(true);
    try {
      const result = await fetch('/api/pipeline/' + action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug, revision, enqueue: queue, frame: action === 'thumbnail' ? frame : undefined}),
      });
      const data = await result.json();
      if (!result.ok) throw Error(data.error || 'Không thể bắt đầu lượt chạy.');
      setMessage((queue ? 'Đã xếp hàng · ' : 'Đã nhận lệnh · ') + actions[action]);
      await onRefreshProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStarting(false);
    }
  }
  async function approve(andRun = false) {
    setError('');
    const revision = await draft.save(true);
    if (revision && andRun) await run('run', revision);
  }

  function nextAction(): {label: string; click: () => void; disabled?: boolean} {
    if (saving || starting) return {label: saving ? 'Đang lưu…' : 'Đang gửi…', click: () => {}, disabled: true};
    if (active) return {label: 'Xem tiến độ', click: () => navigate({tab: 'runs'})};
    if (conflict) return {label: 'Tải bản máy chủ', click: draft.retry};
    if (recovery) return {label: 'Xem bản nháp', click: () => document.getElementById('studio-draft')?.focus()};
    if (dirty)
      return {
        label: 'Lưu thay đổi',
        click: () => {
          setError('');
          void draft.save();
        },
      };
    if (needsReview)
      return step === 'script'
        ? {label: 'Duyệt', click: () => approve()}
        : {label: 'Xem kịch bản', click: () => open('script')};
    const blocker = issues.find((issue) => issue.blocks.includes(hasScript ? 'run' : 'render'));
    if (blocker)
      return {
        label: blocker.step === 'cast' ? 'Gán vai' : 'Sửa ' + steps[blocker.step].toLowerCase(),
        click: () => open(blocker.step, blocker.step === 'cast' ? missing[0]?.id : undefined),
      };
    const action =
      hasScript && artifacts.audio.state !== 'current'
        ? 'tts'
        : artifacts.thumbnail.state !== 'current'
          ? 'thumbnail'
          : artifacts.video.state !== 'current'
            ? 'render'
            : null;
    if (!action)
      return {
        label: step === 'publish' ? 'Tải lên YouTube' : 'Xuất bản',
        click: () => (step === 'publish' ? setUpload(true) : open('publish')),
      };
    if (issues.some((issue) => issue.blocks.includes(action)))
      return {label: 'Kiểm tra', click: () => open('check')};
    return {label: (queue ? 'Xếp hàng · ' : '') + actions[action], click: () => run(action)};
  }
  const next = nextAction();
  const pickBeat = (i: number) => pick('beat', i, 'script');
  const pickShot = (i: number) => pick('shot', i, 'shots');
  const mainAction = (
    <button className="studio-btn studio-primary" disabled={next.disabled} type="button" onClick={next.click}>
      {dirty && !active && !locked && <Save size={16} />}
      {next.label}
    </button>
  );

  return (
    <div className="studio space-y-3">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="sr-only">{project.title} · Studio</h1>
        <div className="flex-1 min-w-0">
          <label className="relative block max-w-full w-fit">
            <select
              className="studio-name"
              value={slug}
              aria-label="Chọn dự án"
              title={project.title}
              onChange={(e) => openProject(e.target.value)}
            >
              {projects.map((p) => (
                <option value={p.slug} key={p.slug}>
                  {p.title} · {p.slug}
                </option>
              ))}
            </select>
            <span className="flex items-center gap-2 min-w-0">
              <span className="truncate font-semibold text-lg sm:text-xl">{project.title}</span>
              <ChevronDown className="shrink-0" size={16} />
            </span>
          </label>
          <div className="flex flex-wrap gap-x-3 gap-y-1 items-center text-xs text-slate-300">
            <span className={dirty || conflict || recovery ? 'text-amber-300' : 'text-emerald-300'} role="status">
              {saving
                ? 'Đang lưu…'
                : conflict
                  ? 'Khác bản máy chủ'
                  : dirty
                    ? 'Chưa lưu'
                    : recovery
                      ? 'Có bản nháp'
                      : 'Đã lưu'}
            </span>
            {durationText && (
              <span className={outOfRange ? 'text-amber-300' : ''}>
                {durationText}
                {outOfRange && ' · Ngoài '+range.min+'–'+range.max+' s'}
              </span>
            )}
            {!!missing.length && (
              <button className="text-amber-300" onClick={() => open('cast', missing[0].id)}>
                Thiếu {missing.length} vai
              </button>
            )}
            {needsReview && <span className="text-amber-300">Cần duyệt</span>}
          </div>
        </div>
        <div className="hidden md:block">{mainAction}</div>
        <button
          type="button"
          className="studio-btn"
          aria-label="Quản lý tệp dự án"
          title="Quản lý tệp dự án"
          disabled={disabled}
          onClick={() => setCleanup(true)}
        >
          <Ellipsis size={18} />
        </button>
      </header>

      <div className="grid grid-cols-3 gap-1.5 md:hidden">
        <button className="studio-btn" aria-pressed={!preview} onClick={() => setPreview(false)}>
          <FilePenLine size={16} />
          Sửa
        </button>
        <button className="studio-btn" aria-pressed={preview} onClick={() => setPreview(true)}>
          <Eye size={16} />
          Xem
        </button>
        <button className="studio-btn" onClick={() => navigate({tab: 'runs'})}>
          <Activity size={16} />
          Tiến độ
        </button>
      </div>

      {conflict && (
        <p role="alert" className="studio-alert">
          Bản máy chủ đã thay đổi. Tải lại để kiểm tra phiên bản mới trước khi khôi phục nháp cục bộ.
        </p>
      )}
      {recovery && (
        <div className="studio-alert space-y-2" id="studio-draft" tabIndex={-1}>
          <p>
            Bản nháp cục bộ lúc {new Date(recovery.savedAt).toLocaleString('vi-VN')}.
            {recovery.revision !== base?.revision &&
              ' Xung đột phiên bản. Khôi phục sẽ thay nội dung đang xem, chưa ghi lên máy chủ.'}
          </p>
          <details>
            <summary>Đọc nháp trước khi khôi phục</summary>
            <pre className="overflow-auto max-h-40 text-xs">{JSON.stringify(recovery.story, null, 2)}</pre>
          </details>
          <div className="flex gap-2 flex-wrap">
            <button className="studio-btn" disabled={conflict} onClick={() => draft.restore(recovery)}>
              Khôi phục
            </button>
            <button className="studio-btn" onClick={() => draft.remove(recovery)}>
              Bỏ bản nháp
            </button>
          </div>
        </div>
      )}
      {(error || draft.error || draft.warning) && (
        <p className="studio-alert studio-error" role="alert">
          {[draft.warning, draft.error, error].filter(Boolean).join(' ')}
        </p>
      )}
      {message && (
        <p role="status" className="text-emerald-300">
          {message}
        </p>
      )}

      <div className="studio-layout">
        <section className={'studio-panel studio-editor ' + (preview ? 'max-md:hidden' : '')}>
          <nav aria-label="Các bước Studio" className="studio-steps">
            {(Object.keys(steps) as Step[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-current={id === step ? 'step' : undefined}
                onClick={() => open(id)}
              >
                {steps[id]}
              </button>
            ))}
          </nav>
          <div className="overflow-y-auto min-h-0 p-3 sm:p-4" ref={editor}>
            <fieldset className="space-y-3" disabled={locked}>
              {step === 'script' &&
                (hasScript ? (
                  <>
                    {needsReview && (
                      <div className="studio-alert space-y-2">
                        <p>{base?.story.reviewReason || 'Cần duyệt trước khi tạo giọng và xuất hình.'}</p>
                        <div className="flex flex-wrap gap-2">
                          <button className="studio-btn" disabled={disabled} onClick={() => approve()}>
                            <Check size={16} />
                            Duyệt bản đã lưu
                          </button>
                          <button
                            className="studio-btn"
                            disabled={!canApproveAndRun}
                            onClick={() => approve(true)}
                          >
                            {queue ? 'Duyệt và xếp hàng' : 'Duyệt và chạy'}
                          </button>
                        </div>
                      </div>
                    )}
                    <ScriptEditor
                      story={story}
                      actions={!!project.isUniversal || project.roles.some((r) => r.id === 'protagonist')}
                      timing={timing}
                      index={beat}
                      edit={edit}
                      select={(i) => pick('beat', i, 'script')}
                      audio={() => open('voice')}
                    />
                  </>
                ) : (
                  <p>
                    Tập này dùng bố cục riêng, chưa có kịch bản để sửa. Bạn có thể phân vai và kiểm tra bản xuất.
                  </p>
                ))}
              {step === 'cast' && (
                <div className="space-y-4">
                  <AvatarPicker
                    project={project}
                    role={role}
                    cast={cast}
                    select={(id) => open('cast', id)}
                    assign={(castAssignments) => edit({...story, castAssignments})}
                  />
                  <CatalogWardrobePanel
                    defaultQuery={project.roles.find((r) => r.id === role)?.label || ''}
                    actionLabel="Craft R15 từ Catalog & Gán ngay vào vai đang chọn"
                    onCrowdCreated={onRefreshProjects}
                    onApplyLinks={async (links, suggestedName) => {
                      const resolved: unknown[] = [];
                      for (const link of links) {
                        const r = await fetch('/api/model-factory/craft/resolve', {
                          method: 'POST',
                          headers: {'Content-Type': 'application/json'},
                          body: JSON.stringify({input: link}),
                        });
                        if (r.ok) {
                          const d = await r.json();
                          if (d.item) resolved.push(d.item);
                        }
                      }
                      if (!resolved.length) throw new Error('Không nạp được món trang bị nào từ Catalog.');
                      const bRes = await fetch('/api/model-factory/craft/build', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({
                          name: suggestedName,
                          rigType: 'R15',
                          items: resolved,
                        }),
                      });
                      const bData = await bRes.json();
                      if (!bRes.ok || !bData.job?.jobId) throw new Error(bData.error || 'Craft nhân vật thất bại.');
                      const lRes = await fetch('/api/cast/library', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({jobId: bData.job.jobId, name: suggestedName}),
                      });
                      const lData = await lRes.json();
                      if (!lRes.ok || !lData.entry) throw new Error(lData.error || 'Lưu thư viện thất bại.');
                      const targetRole = role || project.roles[0]?.id || 'secondary';
                      edit({
                        ...story,
                        castAssignments: {
                          ...story.castAssignments,
                          [targetRole]: {
                            kind: 'imported',
                            jobId: lData.entry.jobId,
                            robloxId: lData.entry.robloxId,
                            name: lData.entry.name,
                            modelVersion: lData.entry.modelVersion ?? null,
                            glbPath: lData.entry.glbPath,
                          },
                        },
                      });
                      await onRefreshProjects();
                    }}
                  />
                </div>
              )}
              {step === 'voice' &&
                (hasScript ? (
                  <>
                    {artifacts.audio.version?.startsWith('mix-')&&<p className="studio-alert">Tập đang dùng bản phối Explainer. {artifacts.audio.state==='current'?'Chạy toàn bộ sẽ giữ âm thanh này.':'Lời hoặc cấu hình giọng đã thay đổi. Kiểm tra bản phối trước khi dựng lại.'} Tạo giọng riêng sẽ thay bản phối bằng Kokoro.</p>}
                    <VoiceEditor story={story} edit={edit} index={beat} select={(i) => pick('beat', i)} />
                    <button
                      className="studio-btn"
                      disabled={disabled || issues.some((i) => i.blocks.includes('tts'))}
                      onClick={() => run('tts')}
                    >
                      {queue ? 'Xếp hàng tạo giọng' : 'Tạo giọng'}
                    </button>
                  </>
                ) : (
                  <p>Không thể tạo giọng khi chưa có kịch bản.</p>
                ))}
              {step === 'shots' && (
                <>
                {project.isUniversal && hasScript && (
                  <IllustrationEditor story={story} timing={timing} index={beat} pick={i=>pick('beat',i)}
                    change={illustrations=>edit({...story,illustrations:illustrations.length?illustrations:undefined})}/>
                )}
                <ShotEditor
                  slug={project.slug}
                  shots={shots}
                  duration={timing.duration}
                  index={shot}
                  problems={problems}
                  readOnly={!project.isUniversal || !hasScript}
                  select={pickShot}
                  change={(shots, i) => {
                    edit({...story, shots});
                    setShotIndex(i);
                  }}
                />
                {project.isUniversal && hasScript && shots[shot] && (
                  <CatalogPropPicker
                    onAddProp={(prop) => {
                      const next = shots.map((s, idx) =>
                        idx === shot ? {...s, props: [...(s.props || []), prop], focusPropIndex: (s.props || []).length} : s,
                      );
                      edit({...story, shots: next});
                    }}
                  />
                )}
                </>
              )}
              {step === 'check' && (
                <div className="space-y-4">
                  {hasScript && (
                    <ViralQaPanel
                      slug={project.slug}
                      story={story}
                      durationSec={timing.measured ? timing.duration : null}
                      onStoryUpdated={(next) => edit(next)}
                      onRefreshProjects={onRefreshProjects}
                    />
                  )}
                  {hasScript && <p className="text-xs text-slate-300">{voiceLabel(resolveVoice(story))}</p>}
                  <Preflight
                    issues={issues}
                    open={open}
                    queue={queue}
                    run={run}
                    disabled={disabled}
                    frame={frame}
                    setFrame={setFrame}
                    frameCount={timing.measured ? Math.ceil(timing.duration * 30) : undefined}
                  />
                  {hasScript && <StoryArcCard story={story} timing={timing} onBeat={pickBeat} onShot={pickShot} />}
                </div>
              )}
              {step === 'publish' && (
                <>
                  <h3 className="font-semibold">Xuất bản lên YouTube</h3>
                  <p>{project.youtube.title}</p>
                  <div className="studio-row py-3 space-y-2 text-sm">
                    <p>MP4 · {artifactLabel(artifacts.video)}</p>
                    <p>Ảnh bìa · {artifactLabel(artifacts.thumbnail)}</p>
                  </div>
                  {project.hasVideo && artifacts.video.state !== 'current' && (
                    <p className="studio-alert">
                      Bản MP4 cũ hoặc chưa xác minh. Kiểm tra nội dung trước khi gửi lên YouTube.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="studio-btn"
                      disabled={!project.hasVideo || disabled}
                      onClick={() => setUpload(true)}
                    >
                      <UploadCloud size={16} />
                      Tải lên hoặc hẹn giờ
                    </button>
                    <button className="studio-btn" onClick={() => open('check')}>
                      Kiểm tra và xuất lại
                    </button>
                    <button
                      className="studio-btn"
                      disabled={exportBusy || dirty}
                      onClick={() => void handleExportCapCut()}
                    >
                      Xuất bản nháp CapCut
                    </button>
                    <button
                      className="studio-btn"
                      disabled={exportBusy || dirty || !hasScript}
                      onClick={() => void handleGenerateRobloxLuau()}
                    >
                      Sinh Luau (Roblox Studio)
                    </button>
                  </div>
                </>
              )}
            </fieldset>
          </div>
        </section>
        <div className={preview ? 'grid min-w-0' : 'hidden min-w-0 md:grid'}>
          <StudioPreview
            inserts={inserts}
            project={{...project, artifacts}}
            source={source}
            setSource={(id) => {
              setSource(id);
              setSeek(null);
            }}
            seek={seek}
            canSeek={canSeek}
            verifiedLegacy={verifiedLegacy && timing.measured}
            onTime={onTime}
            openCheck={() => open('check')}
          />
        </div>
      </div>
      {hasScript && (
        <Timeline
          timing={timing}
          inserts={inserts}
          onInsert={i=>{
            const cut=inserts.find(s=>s.beatIndex===i);
            pick('beat',i,'shots',cut?(cut.startFrame+Math.min(8,Math.floor((cut.endFrame-cut.startFrame)/2)))/30:undefined);
          }}
          shots={shots}
          beat={beat}
          shot={shots.length ? shot : -1}
          time={time}
          canSeek={canSeek}
          onBeat={pickBeat}
          onShot={pickShot}
        />
      )}
      <div className="studio-mobile-action md:hidden">{mainAction}</div>
      {cleanup && <ProjectCleanup project={project} close={() => setCleanup(false)} refresh={onRefreshProjects} />}
      {upload && <YouTubeUploadModal project={project} onClose={() => setUpload(false)} />}
    </div>
  );
}
