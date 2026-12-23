import {episodeExample, episodeTitle} from '../../shared/episodeExample';
import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, FilePlus2} from 'lucide-react';
import {navigate} from '../navigation';
import type {ProjectSummary, StoryFile} from '../types';
import {defaultAudio, ProjectAudio} from './VoiceEditor';

export function CreateShort({projects, refresh}: {projects: ProjectSummary[]; refresh: () => Promise<void>}) {
  const [topic, setTopic] = useState('');
  const [targetSeconds, setTargetSeconds] = useState(55);
  const [script, setScript] = useState('');
  const [genre, setGenre] = useState<StoryFile['genre']>('rules_horror');
  const [settings, setSettings] = useState(defaultAudio);
  const [existing, setExisting] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function create(createCopy = false) {
    if (pending || !(topic.trim() || script.trim())) return;
    setPending(true);
    setError('');
    try {
      const result = await fetch('/api/pipeline/draft', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          topic: topic.trim(),
          detailedScript: script.trim(),
          genre,
          createCopy,
          targetSeconds,
          ...settings,
          pitchFactor: settings.pitchSpeedFactor,
        }),
      });
      const data = await result.json();
      if (result.status === 409 && data.slug) {
        setExisting(data.slug);
        await refresh();
        return;
      }
      if (!result.ok) throw Error(data.error || 'Không thể tạo bản nháp.');
      await refresh();
      if (active.current) navigate({tab: 'studio', project: data.slug, step: 'script'});
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="studio mx-auto max-w-3xl">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-semibold">Tạo Short</h1>
        {!!projects.length && (
          <button className="studio-btn" onClick={() => navigate({tab: 'studio'})}>
            <ArrowLeft size={16} />
            Studio
          </button>
        )}
      </div>
      <form
        className="studio-panel p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <fieldset className="space-y-4" disabled={pending}>
          <div className="grid sm:grid-cols-[1fr_190px] gap-3">
            <label className="studio-field">
              Tên tập hoặc ý tưởng
              <input
                value={topic}
                autoFocus
                onChange={(e) => {
                  setTopic(e.target.value);
                  setExisting('');
                }}
                placeholder="The Extra Window"
              />
            </label>
            <label className="studio-field">
              Thể loại
              <select value={genre} onChange={(e) => setGenre(e.target.value as StoryFile['genre'])}>
                <option value="rules_horror">Kinh dị</option>
                <option value="emotional">Cảm xúc</option>
                <option value="absurd_law">Luật kỳ quặc</option>
              </select>
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <label className="studio-field">
              Thời lượng mục tiêu (YouTube Shorts 30s – 3 phút)
              <select value={targetSeconds} onChange={(e) => setTargetSeconds(Number(e.target.value))}>
                <option value={35}>~35 giây · Short siêu gọn (tối ưu xem lại &gt;110%)</option>
                <option value={55}>~55 giây · Short chuẩn Viral (khung vàng 10M+)</option>
                <option value={90}>~90 giây · Short kể chuyện dài (kiểu Rô Tới Chơi)</option>
                <option value={120}>2 phút · Mini-Movie 3 hồi</option>
                <option value={150}>2 phút 30 giây · Tập đặc biệt</option>
                <option value={180}>3 phút · Trần tối đa Shorts</option>
              </select>
            </label>
            {!script.trim() && !topic.trim() && (
              <button
                type="button"
                className="studio-btn"
                onClick={() => {
                  setTopic(episodeTitle);
                  setScript(episodeExample);
                  setGenre('absurd_law');
                  setTargetSeconds(150);
                  setExisting('');
                }}
              >
                Thử kịch bản mẫu · 2 phút 30
              </button>
            )}
          </div>
          <p className="text-xs text-slate-300">
            Gợi ý ~{Math.round(targetSeconds * 3.3)}–{Math.round(targetSeconds * 3.8)} từ tiếng Anh · ~
            {Math.max(16, Math.round(targetSeconds / 1.9))} cảnh cắt (~1.9s/cảnh) · ít nhất{' '}
            {targetSeconds <= 45 ? 1 : targetSeconds <= 65 ? 2 : Math.max(3, Math.floor(targetSeconds / 25))} bước ngoặt nhỏ (cứ 20–25s có 1 biến cố/manh mối mới).
            {targetSeconds >= 90 &&
              ' Mỗi lần đổi vai, ghi “Vai chính:”, “Vai phụ:” hoặc “Người dẫn:” kèm dấu hai chấm.'}
          </p>
          <label className="studio-field">
            Kịch bản chi tiết (tùy chọn)
            <textarea
              value={script}
              onChange={(e) => {
                setScript(e.target.value);
                setExisting('');
              }}
              rows={5}
              placeholder="Mỗi dòng một câu thoại. Để trống để viết nháp từ ý tưởng."
            />
          </label>
          <ProjectAudio value={settings} set={(patch) => setSettings({...settings, ...patch})} />
          {error && (
            <p role="alert" className="studio-alert">
              {error}
            </p>
          )}
          {existing ? (
            <div role="alert" className="studio-alert space-y-3">
              <p>Mã “{existing}” đã được dùng. Tạo bản mới sẽ thêm hậu tố và giữ nguyên tập cũ.</p>
              <div className="flex flex-wrap gap-2">
                {projects.some((p) => p.slug === existing) && (
                  <button
                    type="button"
                    className="studio-btn"
                    onClick={() => navigate({tab: 'studio', project: existing, step: 'script'})}
                  >
                    Mở tập cũ
                  </button>
                )}
                <button type="button" className="studio-btn studio-primary" onClick={() => create(true)}>
                  Tạo bản mới
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 flex-wrap justify-between">
              <p className="text-slate-300 text-sm">Bạn sẽ xem lại kịch bản trước khi chạy.</p>
              <button className="studio-btn studio-primary" type="submit" disabled={!(topic.trim() || script.trim())}>
                <FilePlus2 size={16} />
                {pending ? 'Đang tạo…' : 'Tạo bản nháp'}
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </div>
  );
}
