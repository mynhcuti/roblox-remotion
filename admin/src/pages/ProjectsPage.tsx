import {useState} from 'react';
import {
  ArrowRight,
  Film,
  FolderOpen,
  Search,
  UsersRound,
  Clapperboard,
  AudioLines,
  Plus,
  FileText,
  Clock3,
} from 'lucide-react';
import type {ProjectSummary} from '../types';
import {filters, projectStatus, filterProjects} from '../utils/projectStatus';
import {navigate} from '../navigation';

export function ProjectsPage({projects, running}: {projects: ProjectSummary[]; running: string | null}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const visible = filterProjects(projects, query, filter, running);
  let recent: string | null = null;
  try {
    recent = localStorage.getItem('factory:lastProject');
  } catch {
    /* Remembering the last project is optional. */
  }
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dự án của tôi</h1>
          <p className="text-sm text-slate-400 mt-1">
            {projects.length} dự án cục bộ ·{' '}
            {projects.filter((p) => p.hasVideo).length} đã có
            MP4
          </p>
        </div>
        <button
          className="rf-primary rf-create-compact"
          onClick={() => navigate({tab: 'studio', create: '1'})}
        >
          <Plus size={17} /> Tạo Short
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="rf-filters">
          {Object.entries(filters).map(([k, label]) => (
            <button aria-pressed={filter === k} key={k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        <label className="rf-search">
          <Search size={17} />
          <input
            aria-label="Tìm dự án"
            placeholder="Tìm dự án…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="rf-projects">
        {visible.map((p) => {
          const {tags, step, cta} = projectStatus(p, running);
          const stale = p.artifacts.video.state === 'stale';
          const Icon = p.hasAudio ? AudioLines : p.hasScript ? FileText : Clapperboard;
          return (
            <article key={p.slug} className="rf-project">
              <button className="rf-open" onClick={() => navigate({tab: 'studio', project: p.slug})}>
                <span className="rf-poster">
                  {p.thumbnailUrl ? <img alt="" src={p.thumbnailUrl} loading="lazy" /> : <Icon size={25} />}
                </span>
                <span className="min-w-0">
                  <span className="font-semibold text-base block break-words">{p.title}</span>
                  <span className="flex flex-wrap gap-3 text-slate-400 text-xs mt-2">
                    <span>
                      <Film size={14} /> {p.beatCount} câu
                    </span>
                    <span>
                      <UsersRound size={14} /> {p.roles.length - p.missingRoles.length}/{p.roles.length} vai
                    </span>
                    {p.durationSec != null && (
                      <span>
                        <Clock3 size={14} /> {p.durationSec.toFixed(1)}s
                      </span>
                    )}
                    {p.slug === recent && <span className="text-emerald-300">Vừa mở</span>}
                  </span>
                </span>
              </button>
              <div className="flex gap-2 flex-wrap items-center">
                {tags.length === 0 && (
                  <span className="rf-pill">{p.hasAudio ? 'Đã có giọng' : 'Bản nháp'}</span>
                )}
                {tags.map((k) => (
                  <span
                    className="rf-pill"
                    key={k}
                    data-tone={
                      k === 'video'
                        ? stale
                          ? 'review'
                          : p.artifacts.video.state === 'unknown'
                            ? 'unknown'
                            : 'video'
                        : k
                    }
                  >
                    {k === 'video'
                      ? stale
                        ? 'MP4 cũ'
                        : p.artifacts.video.state === 'unknown'
                          ? 'MP4 chưa xác minh'
                          : 'Có MP4'
                      : filters[k as keyof typeof filters]}
                  </span>
                ))}
              </div>
              <button className="rf-action" onClick={() => navigate({tab: 'studio', project: p.slug, step})}>
                {cta}
                <ArrowRight size={16} />
              </button>
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <div className="rf-empty">
          <FolderOpen size={35} />
          <h2>{projects.length ? 'Không tìm thấy dự án phù hợp' : 'Chưa có dự án'}</h2>
          {projects.length > 0 && (
            <button
              className="rf-action"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}
    </section>
  );
}
