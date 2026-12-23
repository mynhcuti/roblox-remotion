import {useState} from 'react';
import {ArrowRight, Clapperboard} from 'lucide-react';
import {explainerCopy, pictureFor} from '../../shared/hybrid';
import {pictures} from '../../../src/animation/illustrations';
import {timingFor, type Cues} from '../utils/timing';
import type {ProjectSummary, StoryFile} from '../types';
import type {Film} from '../../shared/explainer';
import {navigate} from '../navigation';

interface Props {
  film: Film;
  source?: string;
  projects: ProjectSummary[];
  refresh: () => Promise<void>;
  aligned: boolean;
  busy: boolean;
  task: (fn: () => Promise<void>) => Promise<void>;
  openCopy: (copy: Film) => Promise<void>;
}
export function RobloxLink({film, source, projects, refresh, busy, task, openCopy, aligned}: Props) {
  const [useMix, keepMix] = useState(aligned);
  const available = projects.filter((p) => p.hasScript);
  const [id, choose] = useState(available.find((p) => p.isUniversal)?.slug || available[0]?.slug || '');
  const [includeAudio, audio] = useState(false);
  const project = available.find((p) => p.slug === id);
  const measured = project?.artifacts.audio.state === 'current' || project?.legacyTimingVerified;
  const useSound = !!(measured && project?.audioUrl && !project.needsReview);
  const [mode, setMode] = useState<'existing' | 'create' | 'import'>('existing');
  const [selected, setSelected] = useState(()=>{
    const chosen:number[]=[];
    film.scenes.forEach((s,i)=>{
      if(i>0&&i<film.scenes.length-1&&pictureFor(s)&&chosen.at(-1)!==i-1)chosen.push(i);
    });
    return chosen;
  });
  const [genre, changeGenre] = useState<'vi' | 'en'>('en');
  async function toStudio() {
    const r = await fetch('/api/explainer/to-roblox', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({film, selected, useMix}),
    });
    const v = await r.json();
    if (!r.ok) throw Error(v.error || 'Không tạo được bản sao.');
    await refresh();
    navigate({tab: 'studio', project: v.slug, step: 'shots'});
  }
  async function importStory() {
    if (!project) return;
    const r = await fetch('/api/stories/' + encodeURIComponent(project.slug));
    if (!r.ok) throw Error('Không đọc được kịch bản.');
    const v: {story: StoryFile; cues?: Cues; revision: string} = await r.json();
    if (v.revision !== project.revision) {
      await refresh();
      throw Error('Dự án vừa thay đổi. Hãy chọn lại.');
    }
    const spans = timingFor(v.story, measured ? v.cues : null);
    let upload: string | undefined;
    if (includeAudio && useSound) {
      const wav = await fetch(project.audioUrl!, {cache: 'no-store'});
      if (!wav.ok) throw Error('Không tìm thấy bản thu trên máy.');
      const blob = await wav.blob();
      if (blob.size > 40 * 1024 * 1024)
        throw Error('Tệp vượt giới hạn 40 MB. Bỏ chọn giọng gốc để sao chép lời kể.');
      const res = await fetch('/api/explainer/audio', {
        method: 'POST',
        headers: {'Content-Type': 'application/octet-stream'},
        body: blob,
      });
      const body = await res.json();
      if (!res.ok) throw Error(body.error);
      upload = body.audio;
    }
    const copy = explainerCopy(v.story, spans, upload);
    if (!upload) copy.voice = genre === 'vi' ? 'vi-VN-HoaiMyNeural' : 'en-US-ChristopherNeural';
    await openCopy(copy);
  }
  return (
    <>
      <div className="ex-row">
        <button className="rf-action" aria-pressed={mode === 'existing'} onClick={() => setMode('existing')}>
          Chèn vào Roblox
        </button>
        <button className="rf-action" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          Tạo tập Roblox
        </button>
        <button className="rf-action" aria-pressed={mode === 'import'} onClick={() => setMode('import')}>
          Nhập từ Roblox
        </button>
      </div>
      {mode !== 'create' && (
        <label>
          Dự án Roblox
          <select
            value={id}
            onChange={(e) => {
              choose(e.target.value);
              audio(false);
            }}
          >
            {available.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title} · {p.beatCount} câu
              </option>
            ))}
          </select>
        </label>
      )}
      {mode === 'existing' && (
        <>
          <p>
            Mở Cảnh quay của tập đang có và chọn câu cần minh họa. Phần hình chuyển sang Explainer trong
            khoảng đã chọn, giọng và phụ đề Roblox tiếp tục chạy.
          </p>
          {!source && (
            <p className="ex-warning">
              Lưu Explainer trước nếu muốn dùng cảnh trong bản nháp này. Thư viện chung vẫn có sẵn.
            </p>
          )}
          {project && !project.isUniversal && (
            <p className="ex-warning">
              Tập này có bố cục dựng riêng. Hãy chọn một tập UniversalShort hoặc nhập lời kể vào Explainer.
            </p>
          )}
          <div>
            <button
              className="rf-primary"
              disabled={!project?.isUniversal || busy}
              onClick={() => navigate({tab: 'studio', project: id, step: 'shots', source})}
            >
              Mở Cảnh quay <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
      {mode === 'create' && (
        <>
          <p>
            Tạo bản sao với một câu Roblox cho mỗi cảnh. Đánh dấu các đoạn sẽ hiện minh họa. Các đoạn còn lại
            dành cho nhân vật bạn phân vai trong Studio.
          </p>
          <div className="ex-list" style={{maxHeight: '38vh', flex: '0 1 auto', minHeight: '80px'}}>
            {film.scenes.map((s, i) => {
              const pic = pictureFor(s);
              return (
                <label className="ex-check" key={i}>
                  <input
                    type="checkbox"
                    disabled={!pic || busy}
                    checked={selected.includes(i)}
                    onChange={(e) =>
                      setSelected(e.target.checked ? [...selected, i] : selected.filter((x) => x !== i))
                    }
                  />
                  <span className="flex-1">
                    <b>
                      {i + 1} · {pic ? pictures[pic] : 'Roblox'}
                    </b>{' '}
                    — {s.text}
                  </span>
                </label>
              );
            })}
          </div>
          {aligned ? (
            <label className="ex-check">
              <input type="checkbox" checked={useMix} onChange={(e) => keepMix(e.target.checked)} /> Giữ bản
              phối Explainer và mốc thoại đã căn
            </label>
          ) : (
            <p>Muốn giữ giọng Việt và nhạc, hãy bấm “Căn âm thanh để xem thử” trước khi chuyển.</p>
          )}
          <p>
            {useMix
              ? 'Giữ nguyên âm thanh, bao gồm nhạc và hiệu ứng.'
              : 'Studio sẽ dùng Kokoro tiếng Anh khi bạn tạo giọng.'}{' '}
            Bản sao cần duyệt và phân vai trước khi dựng.
          </p>
          {film.needsReview && <p className="ex-warning">Duyệt nội dung Explainer trước khi tạo tập.</p>}
          <div>
            <button
              className="rf-primary"
              disabled={busy || film.needsReview || selected.length >= film.scenes.length}
              onClick={() => task(toStudio)}
            >
              <Clapperboard size={16} /> Tạo tập · {film.scenes.length - selected.length} cảnh Roblox +{' '}
              {selected.length} minh họa
            </button>
          </div>
        </>
      )}
      {mode === 'import' && (
        <>
          <p>
            Sao chép lời kể từng câu và dùng thời lượng {measured ? 'đã đo' : 'ước tính'} làm trọng số. Minh
            họa nhiều câu được gắn vào câu đầu. Có thể sửa riêng trong Explainer sau khi sao chép.
          </p>
          {useSound && (
            <label className="ex-check">
              <input type="checkbox" checked={includeAudio} onChange={(e) => audio(e.target.checked)} /> Dùng
              lại bản thu Roblox trên máy, giữ cả hiệu ứng có sẵn
            </label>
          )}
          {!(useSound && includeAudio) && (
            <label>
              Giọng đọc của bản sao
              <select value={genre} onChange={(e) => changeGenre(e.target.value as 'vi' | 'en')}>
                <option value="en">Christopher · Anh</option>
                <option value="vi">Hoài My · Việt</option>
              </select>
            </label>
          )}
          <div>
            <button className="rf-primary" disabled={busy || !project} onClick={() => task(importStory)}>
              Tạo bản sao Explainer
            </button>
          </div>
        </>
      )}
    </>
  );
}
