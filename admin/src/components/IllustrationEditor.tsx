import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Clapperboard, Plus, Trash2, Play, Pause, Sparkles} from 'lucide-react';
import {drawInsert} from '../../../explainer-video/factory/illustration.js';
import {
  checkIllustrations,
  moves,
  pictures,
  suggestedPicture,
  transitions,
  type Illustration,
  type Picture,
} from '../../../src/animation/illustrations';
import {insertFor, insertsOnTimeline, pictureFor, suggestInserts, templateFor} from '../../shared/hybrid';
import type {StoryFile} from '../types';
import type {Style, SavedFilm} from '../../shared/explainer';
import {formatSec, type Timing} from '../utils/timing';
import './illustrations.css';

function InsertPreview({clip, frames}: {clip: Illustration; frames: number}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(() => Math.min(8, Math.floor(frames / 2))),
    [playing, play] = useState(false);
  useLayoutEffect(() => {
    drawInsert(ref.current!, clip, Math.min(frame, frames - 1), frames, 30);
  }, [clip, frame, frames]);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - (frame / 30) * 1000;
    let id = 0;
    function tick(now: number) {
      setFrame(Math.floor(Math.max(0, now - start) * 0.03) % frames);
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, frames]);
  return (
    <div className="hybrid-view">
      <canvas width={1080} height={1920} ref={ref} aria-label="Xem trước cảnh minh họa" />
      <div className="flex gap-2 items-center">
        <button
          type="button"
          className="studio-btn"
          aria-label={playing ? 'Dừng minh họa' : 'Phát minh họa'}
          onClick={() => play(!playing)}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <input
          aria-label="Tua minh họa"
          className="min-w-0 flex-1"
          type="range"
          min={0}
          max={frames - 1}
          value={Math.min(frame, frames - 1)}
          onChange={(e) => {
            play(false);
            setFrame(+e.target.value);
          }}
        />
      </div>
    </div>
  );
}
type Props = {
  story: StoryFile;
  timing: Timing;
  index: number;
  pick: (i: number) => void;
  change: (clips: Illustration[]) => void;
};
export function IllustrationEditor({story, timing, index, pick, change}: Props) {
  const [styles, setStyles] = useState<Style[]>([]);
  const [films, setFilms] = useState<SavedFilm[]>([]);
  const [error, fail] = useState('');
  const [source, setSource] = useState(() => new URLSearchParams(location.search).get('source') || '');
  const [template, choose] = useState('');
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const [s, p] = await Promise.all(
        ['/styles', '/projects'].map(async (key) => {
          const res = await fetch('/api/explainer' + key, {signal: controller.signal});
          if (!res.ok) throw Error('Không kết nối được thư viện Explainer.');
          return res.json();
        }),
      );
      setStyles(s);
      setFilms(p);
    }
    load().catch((e) => {
      if (!controller.signal.aborted) fail(e.message);
    });
    return () => controller.abort();
  }, []);
  const clips = story.illustrations || [];
  const beats = story.beats;
  const b = beats[index];
  const find = (id: string) => beats.findIndex((line) => line.id === id);
  const current = clips.find((c) => find(c.from) <= index && index <= find(c.through));
  const origin = films.find((f) => f.slug === source);
  const options =
    origin?.film.scenes.map((scene, i) => ({scene, i, visual: pictureFor(scene)})).filter((v) => v.visual) ||
    [];
  const option = options.find((v) => String(v.i) === template);
  const suggestion = b && suggestedPicture(b.text);
  const candidates = useMemo(() => (styles.length ? suggestInserts(story, styles) : []), [story, styles]);
  let problem = checkIllustrations(beats, clips);
  let spans: ReturnType<typeof insertsOnTimeline> = [];
  if (!problem)
    try {
      spans = insertsOnTimeline(timing, clips);
    } catch (e) {
      problem = (e as Error).message;
    }
  const span = spans.find((s) => s.clip === current);
  if (!b) return null;
  function update(next: Illustration[]) {
    const message = checkIllustrations(beats, next);
    if (message) {
      fail(message);
      return;
    }
    fail('');
    change(next);
  }
  const patch = (p: Partial<Illustration>) => update(clips.map((c) => (c === current ? {...c, ...p} : c)));
  function add() {
    const visual = option?.visual || suggestion || 'earth';
    const style =
      styles.find((s) => s.id === (option?.scene.style || origin?.film.style)) || templateFor(visual, styles);
    const clip = insertFor(b.id, visual, style, option?.scene);
    if (current)
      patch({...clip, from: current.from, through: current.through, start: current.start, end: current.end});
    else update([...clips, clip]);
  }
  const drop = (c: Illustration) => {
    fail('');
    change(clips.filter((x) => x !== c));
  };
  return (
    <div className="hybrid">
      <button
        type="button"
        className="hybrid-heading"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <Clapperboard size={18} /> Minh họa Explainer{' '}
        <span className="ml-auto">
          {clips.length} cảnh · {expanded ? 'Thu gọn' : 'Mở'}
        </span>
      </button>
      {expanded && (
        <>
          <p className="text-xs text-slate-300">
            Thay phần hình của một hoặc nhiều câu. Giữ giọng, nhạc và phụ đề Roblox.{' '}
            {timing.measured ? 'Đã có mốc giọng thật.' : 'Mốc ước tính, tự căn lại sau khi tạo giọng.'}
          </p>
          <label className="studio-field">
            Câu đang chọn
            <select
              value={index}
              onChange={(e) => {
                fail('');
                pick(+e.target.value);
              }}
            >
              {beats.map((x, i) => (
                <option key={x.id} value={i}>
                  {i + 1} · {x.text.slice(0, 88) || 'Không lời'}
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm text-slate-100">{b.text}</p>
          {error && (
            <p role="alert" className="text-amber-300">
              {error}
            </p>
          )}
          {problem && (
            <div className="text-amber-300">
              {problem}
              {clips.map((c, i) => (
                <button className="studio-btn" key={i} onClick={() => drop(c)}>
                  Gỡ {c.from} → {c.through}
                </button>
              ))}
            </div>
          )}
          {!!styles.length && !problem && (
            <>
              <div className="flex gap-2 flex-wrap">
                {clips.map((c) => (
                  <button
                    className="studio-btn"
                    key={c.from}
                    aria-pressed={c === current}
                    onClick={() => pick(find(c.from))}
                  >
                    {find(c.from) + 1}
                    {c.through !== c.from ? '–' + (find(c.through) + 1) : ''} · {pictures[c.visual]}
                  </button>
                ))}
              </div>
              {current && span && (
                <div className="hybrid-layout">
                  <div>
                    <InsertPreview
                      key={current.from}
                      clip={current}
                      frames={span.endFrame - span.startFrame}
                    />
                    <div className="text-xs text-center text-teal-200 mt-2">
                      {formatSec(span.startSec, 2)} – {formatSec(span.endSec, 2)} s
                    </div>
                  </div>
                  <div className="hybrid-options">
                    <label className="studio-field">
                      Đến hết câu
                      <select
                        value={current.through}
                        onChange={(e) => {
                          const value = e.target.value;
                          patch({through: value, end: 1});
                          pick(find(current.from));
                        }}
                      >
                        {beats.map(
                          (x, i) =>
                            i >= find(current.from) && (
                              <option key={x.id} value={x.id}>
                                {i + 1} · {x.text.slice(0, 55)}
                              </option>
                            ),
                        )}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="studio-field">
                        Vào ở {Math.round(current.start * 100)}%
                        <input
                          type="range"
                          min={0}
                          max={90}
                          step={5}
                          value={Math.round(current.start * 100)}
                          onChange={(e) => patch({start: +e.target.value / 100})}
                        />
                      </label>
                      <label className="studio-field">
                        Ra ở {Math.round(current.end * 100)}%
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={Math.round(current.end * 100)}
                          onChange={(e) => patch({end: +e.target.value / 100})}
                        />
                      </label>
                    </div>
                    <label className="studio-field">
                      Hình minh họa
                      <select
                        value={current.visual}
                        onChange={(e) => patch({visual: e.target.value as Picture})}
                      >
                        {Object.entries(pictures).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="studio-field">
                      Bảng màu Explainer
                      <select
                        value={current.style}
                        onChange={(e) =>
                          patch({
                            style: e.target.value,
                            palette: styles.find((s) => s.id === e.target.value)!.palette,
                          })
                        }
                      >
                        {styles.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex rounded overflow-hidden h-2">
                      {current.palette.map((color, i) => (
                        <i key={i} className="flex-1" style={{background: color}} />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="studio-field">
                        Máy quay
                        <select
                          value={current.camera}
                          onChange={(e) => patch({camera: e.target.value as Illustration['camera']})}
                        >
                          {Object.entries(moves).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="studio-field">
                        Chuyển cảnh
                        <select
                          value={current.cut}
                          onChange={(e) => patch({cut: e.target.value as Illustration['cut']})}
                        >
                          {Object.entries(transitions).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <button className="studio-btn" onClick={() => drop(current)}>
                      <Trash2 size={14} /> Gỡ minh họa
                    </button>
                  </div>
                </div>
              )}
              {films.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-2">
                  <label className="studio-field">
                    Nguồn minh họa
                    <select
                      value={source}
                      onChange={(e) => {
                        setSource(e.target.value);
                        choose('');
                      }}
                    >
                      <option value="">Thư viện chung</option>
                      {films.map((f) => (
                        <option key={f.slug} value={f.slug}>
                          {f.film.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {origin && (
                    <label className="studio-field">
                      Cảnh đã lưu
                      <select value={template} onChange={(e) => choose(e.target.value)}>
                        <option value="">{options.length ? 'Chọn cảnh…' : 'Không có cảnh phù hợp'}</option>
                        {options.map(({i, visual, scene}) => (
                          <option key={i} value={i}>
                            {i + 1} · {pictures[visual!]} · {scene.text.slice(0, 42)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              {origin && (
                <p className="text-xs text-slate-300">
                  Lấy hình, máy quay, màu và chuyển cảnh. Chữ động và demo gốc có chữ chỉ dùng trong Explainer
                  độc lập.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {(!current || option) && (
                  <button className="studio-btn studio-primary" disabled={!!origin && !option} onClick={add}>
                    <Plus size={14} />
                    {current ? 'Áp dụng cảnh đã lưu' : 'Chèn minh họa'}
                    {!origin && suggestion ? ' · ' + pictures[suggestion] : ''}
                  </button>
                )}
                {!!candidates.length && (
                  <button
                    title={candidates
                      .map((c) => 'Câu ' + (find(c.from) + 1) + ' · ' + pictures[c.visual])
                      .join('\n')}
                    className="studio-btn"
                    onClick={() => {
                      update([...clips, ...candidates]);
                      pick(find(candidates[0].from));
                    }}
                  >
                    <Sparkles size={14} /> Chèn {candidates.length} gợi ý theo lời kể
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
