import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Hash,
  Image as ImageIcon,
  Loader2,
  LogIn,
  Plus,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  privacyLabel,
  scheduledTime,
  vietnamTime,
  type Publication,
  type UploadContext,
} from '../utils/publications';
import type {GoogleAuthStatus, ProjectSummary} from '../types';

interface Props {
  project: Pick<ProjectSummary, 'slug' | 'title' | 'idea' | 'youtube' | 'thumbnailUrl' | 'videoFileName'> & {
    artifacts: Pick<ProjectSummary['artifacts'], 'video'>;
  };
  isExplainer?: boolean;
  onClose: () => void;
}

const PRESET_HASHTAGS = [
  '#shorts',
  '#roblox',
  '#robloxshorts',
  '#inthistown',
  '#ruleshorror',
  '#scarystories',
  '#storytime',
  '#plottwist',
  '#robloxstory',
  '#animation',
  '#viral',
];

const CATEGORIES = [
  {id: '27', label: 'Giáo dục (27)'},
  {id: '20', label: 'Trò chơi (20)'},
  {id: '24', label: 'Giải trí (24)'},
  {id: '1', label: 'Phim và hoạt hình (1)'},
  {id: '22', label: 'Con người và blog (22)'},
];

export const YouTubeUploadModal: React.FC<Props> = ({project, onClose, isExplainer = false}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [context, setContext] = useState<UploadContext>();
  const [acceptOlder, setAcceptOlder] = useState(false);
  const [auth, setAuth] = useState<GoogleAuthStatus | null>(null);
  const [title, setTitle] = useState(project.youtube?.title || `${project.title} | In This Town`);
  const [description, setDescription] = useState(project.youtube?.description || project.idea || '');
  const [selectedHashtags, setSelectedHashtags] = useState<string[]>(
    project.youtube?.hashtags?.length ? project.youtube.hashtags : ['#shorts', '#roblox', '#inthistown'],
  );
  const [customHashtag, setCustomHashtag] = useState('');
  const [privacyStatus, setPrivacyStatus] = useState<'public' | 'unlisted' | 'private'>('private');
  const [categoryId, setCategoryId] = useState(isExplainer ? '27' : '20');
  const [madeForKids, setMadeForKids] = useState(false);
  const [extraTags, setExtraTags] = useState(
    isExplainer ? '' : 'roblox, roblox shorts, in this town, 3d animation',
  );
  const [publishAt, setPublishAt] = useState('');
  const [useThumbnail, setUseThumbnail] = useState(Boolean(project.thumbnailUrl));

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    warning?: string;
    publication: Publication;
    videoId: string;
    url: string;
    studioUrl: string;
    thumbnailApplied: boolean;
    thumbnailWarning?: string | null;
  } | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    const options = {signal: controller.signal};
    async function loadContext() {
      const status = await fetch('/api/auth/google/status', options);
      if (!status.ok) throw new Error('Không kiểm tra được trạng thái Google.');
      const account: GoogleAuthStatus = await status.json();
      setAuth(account);
      if (!account.connected || !account.hasUploadScope) return;
      const response = await fetch(
        '/api/youtube/upload-context?slug=' + encodeURIComponent(project.slug),
        options,
      );
      const info = await response.json();
      if (!response.ok) throw new Error(info.error || 'Không xác minh được bản MP4.');
      setContext(info);
    }
    loadContext().catch((err) => {
      if (!controller.signal.aborted) setError(String(err));
    });
    return () => controller.abort();
  }, [project.slug]);

  const changed =
    context &&
    (context.fileName !== project.videoFileName ||
      context.version !== project.artifacts.video.version ||
      context.state !== project.artifacts.video.state);
  const canSend =
    context &&
    !changed &&
    !context.duplicate &&
    (context.state === 'current' || acceptOlder) &&
    auth?.connected &&
    auth.hasUploadScope &&
    !uploading;
  const scheduled = privacyStatus === 'private' && publishAt ? scheduledTime(publishAt) : undefined;

  const toggleHashtag = (tag: string) => {
    setSelectedHashtags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleAddCustomHashtag = () => {
    const clean = customHashtag.trim().replace(/\s+/g, '');
    if (!clean) return;
    const formatted = clean.startsWith('#') ? clean : `#${clean}`;
    if (!selectedHashtags.includes(formatted)) {
      setSelectedHashtags((prev) => [...prev, formatted]);
    }
    setCustomHashtag('');
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setUploading(true);
    setError(null);
    try {
      const resp = await fetch('/api/youtube/upload', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          slug: project.slug,
          expected: context,
          acceptOlder,
          title,
          description,
          hashtags: selectedHashtags,
          privacyStatus,
          categoryId,
          madeForKids,
          tags: extraTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          publishAt: scheduled,
          useThumbnail,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Tải lên thất bại');
      setResult(data);
    } catch (err) {
      setError(String(err));
    } finally {
      setUploading(false);
    }
  };

  const allHashtagChoices = Array.from(
    new Set([
      ...(isExplainer ? ['#explainer', '#education', '#animation', '#shorts'] : PRESET_HASHTAGS),
      ...selectedHashtags,
    ]),
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="upload-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!uploading) onClose();
      }}
      className="m-auto max-h-[92dvh] w-[min(95vw,48rem)] max-w-none overflow-y-auto rounded-xl bg-slate-800 text-slate-100 backdrop:bg-black/75"
    >
      <div className="w-full max-w-3xl rounded-xl bg-[#1B2336] border border-[#475569] shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#334155] flex items-center justify-between bg-[#0F172A]/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E]">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div>
              <h3 id="upload-title" className="text-base font-semibold text-[#F8FAFC]">
                Tải lên YouTube
              </h3>
              <p className="text-xs text-[#94A3B8] font-mono-num">
                <span className="break-all">
                  {project.videoFileName} · {project.slug}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[#94A3B8] hover:text-[#F8FAFC] p-1"
            disabled={uploading}
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Scope Warning */}
        {auth && (!auth.connected || !auth.hasUploadScope) && (
          <div className="mx-5 mt-4 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#FDE68A]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
              <div>
                <p className="font-semibold">
                  {!auth.connected
                    ? 'Chưa đăng nhập tài khoản Google'
                    : 'Chưa cấp quyền tải video lên YouTube'}
                </p>
                <p className="text-[#CBD5E1] mt-0.5">
                  {auth.lastError || 'Vào Cài đặt để kết nối và cấp quyền cho kênh.'}
                </p>
              </div>
            </div>
            <a
              href={
                isExplainer
                  ? '?tab=settings'
                  : '?tab=settings&from=studio&project=' + encodeURIComponent(project.slug) + '&step=publish'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-[#0F172A] shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Cài đặt Google
            </a>
          </div>
        )}

        {result ? (
          <div className="p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-[#F8FAFC]">YouTube đã nhận MP4</h4>
              <p className="mt-1 text-sm text-slate-300">
                {result.publication.channelTitle} · {result.videoId} ·{' '}
                {privacyLabel(result.publication.privacyStatus)}
              </p>
              {result.publication.publishAt && (
                <p className="mt-1 text-emerald-300">
                  Hẹn công khai lúc {vietnamTime(result.publication.publishAt)} (UTC+7)
                </p>
              )}
              {result.warning && <p className="mt-2 text-amber-300">{result.warning}</p>}
              <a href="?tab=analytics#schedule" className="mt-2 inline-block text-emerald-300 underline">
                Mở lịch xuất bản
              </a>
            </div>
            {result.thumbnailWarning && (
              <p className="text-xs text-[#FDE68A] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg p-3">
                {result.thumbnailWarning}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] px-4 py-2 text-xs font-semibold text-[#0F172A]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Xem Video trên YouTube
              </a>
              <a
                href={result.studioUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-4 py-2 text-xs font-medium text-[#F8FAFC]"
              >
                Mở YouTube Studio
              </a>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-[#334155] px-4 py-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleUpload}
            className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 [&_input]:min-w-0 [&_select]:min-w-0 [&_input:not([type=checkbox])]:min-h-11 [&_button]:min-h-11 [&_select]:min-h-11"
          >
            {context && (
              <div className="space-y-2 rounded-lg bg-slate-950/60 p-3 text-sm md:col-span-12">
                <p className="break-words font-medium">
                  {context.channelTitle} · {context.channelId}
                </p>
                <p className="break-all text-xs text-slate-300">
                  {context.state === 'current'
                    ? 'Bản hiện tại'
                    : context.state === 'stale'
                      ? 'Bản cũ'
                      : 'Chưa xác minh'}
                  {context.version && ' · ' + context.version.slice(0, 12)} · SHA256{' '}
                  {context.digest.slice(0, 12)}
                </p>
                {changed ? (
                  <p role="alert" className="text-amber-300">
                    MP4 đã thay đổi. Tải lại dự án để kiểm tra.
                  </p>
                ) : context.duplicate ? (
                  <p role="alert" className="text-amber-300">
                    Bản MP4 này đã gửi lên kênh lúc {vietnamTime(context.duplicate.sentAt)} (UTC+7).{' '}
                    <a
                      className="underline"
                      href={
                        'https://www.youtube.com/watch?v=' + encodeURIComponent(context.duplicate.videoId)
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Mở video đã gửi
                    </a>
                  </p>
                ) : (
                  context.state !== 'current' && (
                    <label className="flex items-center gap-2 text-amber-300">
                      <input
                        type="checkbox"
                        required
                        checked={acceptOlder}
                        onChange={(e) => setAcceptOlder(e.target.checked)}
                      />
                      Tôi đã xem và muốn gửi {context.state === 'stale' ? 'bản cũ' : 'bản chưa xác minh'} này.
                    </label>
                  )
                )}
              </div>
            )}
            {!context && !error && (!auth || (auth.connected && auth.hasUploadScope)) && (
              <p className="text-sm text-slate-300 md:col-span-12">Đang kiểm tra kênh và phiên bản MP4…</p>
            )}
            <div className="md:col-span-8 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Tiêu đề video <span className="text-[#22C55E]">(điền sẵn)</span>
                  </label>
                  <span className="text-xs font-mono-num text-slate-400">{title.length}/100</span>
                </div>
                <input
                  type="text"
                  required
                  aria-label="Tiêu đề video"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
                />
                {/* #7 A/B CTR Title Generator */}
                <div className="mt-2 space-y-1">
                  <span className="text-[11px] text-slate-400 block">Gợi ý 3 tiêu đề A/B CTR cao (bấm để áp dụng):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      `${project.title} — Don't Miss The Final 3 Seconds... | In This Town`,
                      `Why Nobody Breaks This Rule in ${project.title} | Roblox Story`,
                      `Wait Until You Hear The Last Line... (${project.title}) #shorts`,
                    ].map((alt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setTitle(alt.slice(0, 100))}
                        className="cursor-pointer rounded-md border border-slate-700 bg-slate-900/90 hover:border-emerald-400/60 hover:text-emerald-200 px-2 py-1 text-[11px] text-slate-300 text-left"
                      >
                        Phương án {String.fromCharCode(65 + idx)}: {alt.slice(0, 56)}
                        {alt.length > 56 ? '…' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  Mô tả video <span className="text-[#22C55E]">(điền sẵn)</span>
                </label>
                <textarea
                  rows={3}
                  aria-label="Mô tả video"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#22C55E] resize-none"
                />
              </div>

              {/* Hashtag Selector (User chooses!) */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-[#22C55E]" />
                  Chọn Hashtags (tự động gắn vào cuối mô tả)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allHashtagChoices.map((tag) => {
                    const active = selectedHashtags.includes(tag);
                    return (
                      <button
                        key={tag}
                        aria-pressed={active}
                        type="button"
                        onClick={() => toggleHashtag(tag)}
                        className={`cursor-pointer px-2.5 py-1 rounded-md text-xs font-mono-num border transition-colors ${
                          active
                            ? 'bg-[#22C55E]/15 border-[#22C55E] text-[#22C55E]'
                            : 'bg-[#0F172A] border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customHashtag}
                    aria-label="Hashtag riêng"
                    onChange={(e) => setCustomHashtag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomHashtag();
                      }
                    }}
                    placeholder="Thêm hashtag riêng (VD: #horror)..."
                    className="flex-1 rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-1.5 text-xs font-mono-num text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHashtag}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0F172A] hover:bg-[#334155] border border-[#334155] px-3 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm
                  </button>
                </div>
              </div>

              {/* User-selectable YouTube parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Chế độ hiển thị</label>
                  <select
                    value={privacyStatus}
                    aria-label="Chế độ hiển thị"
                    onChange={(e) => setPrivacyStatus(e.target.value as 'public' | 'unlisted' | 'private')}
                    className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option value="private">Riêng tư</option>
                    <option value="unlisted">Không công khai</option>
                    <option value="public">Công khai ngay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Danh mục</label>
                  <select
                    value={categoryId}
                    aria-label="Danh mục"
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Dành cho trẻ em?</label>
                  <select
                    value={madeForKids ? 'yes' : 'no'}
                    aria-label="Dành cho trẻ em"
                    onChange={(e) => setMadeForKids(e.target.value === 'yes')}
                    className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option value="no">Không</option>
                    <option value="yes">Có</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                    Từ khóa SEO (Tags, cách nhau dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={extraTags}
                    aria-label="Từ khóa video"
                    onChange={(e) => setExtraTags(e.target.value)}
                    className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-1.5 text-xs text-[#F8FAFC]"
                  />
                </div>
                {privacyStatus === 'private' && (
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                      Hẹn công khai · Giờ Việt Nam (UTC+7)
                    </label>
                    <input
                      aria-label="Hẹn công khai theo giờ Việt Nam"
                      type="datetime-local"
                      value={publishAt}
                      onChange={(e) => setPublishAt(e.target.value)}
                      className="w-full rounded-lg bg-[#0F172A] border border-[#334155] px-3 py-1.5 text-xs font-mono-num text-[#F8FAFC]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Auto-filled Thumbnail Preview */}
            <div className="md:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#22C55E]" />
                  Ảnh bìa
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!project.thumbnailUrl}
                    checked={useThumbnail}
                    onChange={(e) => setUseThumbnail(e.target.checked)}
                    className="accent-[#22C55E]"
                  />
                  Dùng ảnh này
                </label>
              </div>
              <div className="aspect-[9/16] max-h-72 mx-auto rounded-lg overflow-hidden bg-[#0F172A] border border-[#334155] flex items-center justify-center">
                {project.thumbnailUrl ? (
                  <img src={project.thumbnailUrl} alt="Ảnh bìa" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xs text-slate-400 px-4 text-center">Chưa có ảnh bìa</span>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Mô tả cuối cùng sẽ tự động nối thêm {selectedHashtags.length} hashtag bạn đã chọn.
              </p>
            </div>

            {error && (
              <div className="md:col-span-12 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 p-3 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {/* Footer Submit */}
            <div className="md:col-span-12 pt-3 border-t border-[#334155] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={uploading}
                className="cursor-pointer rounded-lg border border-[#334155] px-4 py-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!canSend}
                className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 text-xs font-semibold text-[#0F172A]"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UploadCloud className="w-4 h-4" />
                )}
                {uploading
                  ? 'Đang tải lên…'
                  : scheduled
                    ? 'Tải lên và hẹn công khai'
                    : 'Tải lên · ' + privacyLabel(privacyStatus)}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};
