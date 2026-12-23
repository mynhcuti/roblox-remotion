import {useEffect, useRef, useState} from 'react';
import {Headphones, Loader2, Square, Upload} from 'lucide-react';
import {resolveVoice, VOICES} from '../../shared/production';
import type {StoryBeat, StoryFile, VoiceProfileConfig} from '../types';
import {formatSec} from '../utils/timing';

const presets = {
  viral_shorts: {ttsPreset: 'viral_shorts', voice: 'am_adam', baseSpeed: 1.25, pitchSpeedFactor: 1.36},
  natural: {ttsPreset: 'natural', voice: 'am_adam', baseSpeed: 1, pitchSpeedFactor: 1.10},
  legacy: {ttsPreset: 'legacy', voice: 'am_adam', baseSpeed: 1.02, pitchSpeedFactor: 1.35},
  little_dude: {ttsPreset: 'natural', voice: 'little_dude', baseSpeed: .96, pitchSpeedFactor: 1.42},
} as const;
const labels = {
  viral_shorts: 'Viral Shorts (1.36x / 1.25x)',
  natural: 'Adam Natural',
  legacy: 'Adam Helium',
  little_dude: 'Little Dude II',
};
type Preset = keyof typeof presets;
type Voice = ReturnType<typeof resolveVoice>;
type Song = {name: string; path: string; url: string};
type AudioSettings = Pick<StoryFile, 'voice' | 'ttsPreset' | 'baseSpeed' | 'pitchSpeedFactor' | 'bgmFile' | 'captionStyle' | 'voTempoMult'>;

export function defaultAudio(): AudioSettings {
  try {
    const saved = localStorage.getItem('factory:voicePreset');
    if (saved === 'legacy') return presets.legacy;
    if (saved === 'natural') return presets.natural;
  } catch { /* Private browsing can disable storage. */ }
  return presets.viral_shorts;
}

function voiceName(id: string) {
  return id === 'am_adam' ? 'Adam' : id === 'little_dude' ? labels.little_dude : id;
}

export function voiceLabel(voice: Voice) {
  const id = voice.voice === 'little_dude' ? 'little_dude' : voice.preset;
  const defaults = presets[id];
  const custom = voice.voice !== defaults.voice || voice.baseSpeed !== defaults.baseSpeed || voice.pitchFactor !== defaults.pitchSpeedFactor;
  return (custom ? voiceName(voice.voice) + ' tùy chỉnh' : labels[id]) +
    ' · Cao độ ' + formatSec(voice.pitchFactor, 2) + ' · Tốc độ ' + formatSec(voice.baseSpeed, 2);
}

function Audition({voice, text = '', disabled = false}: {voice: Voice; text?: string; disabled?: boolean}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [error, setError] = useState('');
  useEffect(() => () => {
    request.current?.abort();
    audio.current?.pause();
  }, []);
  async function play() {
    if (state !== 'idle') {
      request.current?.abort();
      audio.current?.pause();
      setState('idle');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setState('loading');
    try {
      const query = new URLSearchParams({preset: voice.preset, text,
        pitchFactor: String(voice.pitchFactor), baseSpeed: String(voice.baseSpeed)});
      const resp = await fetch('/api/voices/preview/' + encodeURIComponent(voice.voice) + '?' + query,
        {signal: controller.signal});
      const data = await resp.json();
      if (!resp.ok) throw Error(data.error || 'Không tạo được đoạn nghe thử.');
      if (controller.signal.aborted) return;
      const player = new Audio(data.url);
      audio.current = player;
      player.onended = () => setState('idle');
      player.onerror = () => {setState('idle'); setError('Không mở được đoạn nghe thử.');};
      await player.play();
      if (!controller.signal.aborted) setState('playing');
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : String(err));
        setState('idle');
      }
    }
  }
  return <>
    <button type="button" className="studio-btn" onClick={play} disabled={disabled && state === 'idle'}>
      {state === 'idle' ? <Headphones size={16}/> : state === 'loading'
        ? <Loader2 size={16} className="motion-safe:animate-spin"/> : <Square size={16}/>}
      {state === 'idle' ? 'Nghe thử' : state === 'loading' ? 'Hủy nghe thử' : 'Dừng nghe'}
    </button>
    {error && <p className="studio-alert" role="alert">{error}</p>}
  </>;
}

function NumberField({label, value, onChange, fallback, min = 0}: {
  label: string; value?: number; onChange: (n?: number) => void; fallback?: number; min?: number;
}) {
  return <label className="studio-field">{label}
    <input type="number" step={0.01} min={min} value={value ?? ''} placeholder={fallback?.toString() ?? 'Mặc định'}
      onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}/>
  </label>;
}

function VoiceFields({value, inherited, set}: {
  value: VoiceProfileConfig; inherited: Voice; set: (patch: VoiceProfileConfig) => void;
}) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
    <label className="studio-field col-span-2 sm:col-span-1">Giọng
      <select value={value.voice ?? ''} onChange={e => set({voice: e.target.value || undefined})}>
        <option value="">Theo mặc định · {voiceName(inherited.voice)}</option>
        {value.voice && !VOICES.includes(value.voice) && <option value={value.voice}>{value.voice}</option>}
        {VOICES.map(id => <option key={id} value={id}>{voiceName(id)}</option>)}
      </select>
    </label>
    <NumberField label="Tốc độ" min={.01} value={value.baseSpeed} fallback={inherited.baseSpeed} onChange={baseSpeed => set({baseSpeed})}/>
    <NumberField label="Cao độ" min={.01} value={value.pitchFactor} fallback={inherited.pitchFactor} onChange={pitchFactor => set({pitchFactor})}/>
  </div>;
}

export function ProjectAudio({value, set, text}: {value: AudioSettings; set: (patch: AudioSettings) => void; text?: string}) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [error, setError] = useState(false);
  const [uploadingSong, setUploadingSong] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const songInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/songs', {signal: controller.signal}).then(r => r.json()).then(data => {
      if (data.songs) setSongs(data.songs);
      else setError(true);
    }).catch(() => {if (!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  }, []);
  async function handleSongUpload(file: File | undefined) {
    if (!file) return;
    setUploadingSong(true);
    setUploadMsg('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được tệp âm thanh.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/studio-tools/audio-upload', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({kind: 'song', fileName: file.name, base64}),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Tải nhạc nền thất bại.');
      const nextSong: Song = {name: data.name, path: data.path, url: data.url};
      setSongs((prev) => [nextSong, ...prev.filter((s) => s.path !== nextSong.path)]);
      set({bgmFile: nextSong.path});
      setUploadMsg(`Đã thêm nhạc nền "${data.name}" vào kho và chọn cho tập này.`);
    } catch (e) {
      setUploadMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingSong(false);
      if (songInputRef.current) songInputRef.current.value = '';
    }
  }
  const resolved = resolveVoice(value);
  const preset = (Object.keys(presets) as Preset[]).find(key => {
    const candidate = presets[key];
    return resolved.voice === candidate.voice && candidate.ttsPreset === resolved.preset &&
      resolved.pitchFactor === candidate.pitchSpeedFactor && resolved.baseSpeed === candidate.baseSpeed;
  });
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Mặc định của tập</h3>
      <Audition voice={resolved} text={text}/>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="studio-field">Bộ giọng
        <select value={preset ?? ''} onChange={e => set(presets[e.target.value as Preset])}>
          {!preset && <option value="" disabled>Tùy chỉnh · {resolved.preset}</option>}
          {(Object.keys(presets) as Preset[]).map(key => <option value={key} key={key}>
            {labels[key]} · {formatSec(presets[key].pitchSpeedFactor, 2)}
          </option>)}
        </select>
      </label>
      <label className="studio-field">
        <span className="flex items-center justify-between gap-2">
          <span>Nhạc nền (Auto-ducking · -14 LUFS)</span>
          <button
            type="button"
            disabled={uploadingSong}
            onClick={() => songInputRef.current?.click()}
            className="cursor-pointer inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:underline disabled:opacity-50"
          >
            {uploadingSong ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
            Tải nhạc lên
          </button>
          <input
            ref={songInputRef}
            type="file"
            accept=".mp3,.wav,.ogg,.m4a"
            className="hidden"
            onChange={(e) => void handleSongUpload(e.target.files?.[0])}
          />
        </span>
        <select value={value.bgmFile === null ? 'none' : value.bgmFile ?? 'auto'}
          onChange={e => set({bgmFile: e.target.value === 'none' ? null : e.target.value === 'auto' ? undefined : e.target.value})}>
          <option value="auto">Tự động</option><option value="none">Tắt nhạc nền</option>
          {value.bgmFile && !songs.some(s => s.path === value.bgmFile) && <option value={value.bgmFile}>{value.bgmFile}</option>}
          {songs.map(song => <option value={song.path} key={song.path}>{song.name}</option>)}
        </select>
      </label>
    </div>
    {uploadMsg && <p className="text-xs text-emerald-300">{uploadMsg}</p>}
    {error && <p className="studio-alert">Không tải được danh sách nhạc nền.</p>}
    <VoiceFields value={{voice: value.voice, baseSpeed: value.baseSpeed, pitchFactor: value.pitchSpeedFactor}}
      inherited={resolveVoice({ttsPreset: resolved.preset})}
      set={patch => set('pitchFactor' in patch ? {pitchSpeedFactor: patch.pitchFactor} : patch)}/>
      <p className="text-xs text-emerald-300">{voiceLabel(resolved)}</p>
      <div className="grid gap-2 sm:grid-cols-2 pt-1 border-t border-slate-700/70">
        <label className="studio-field">Kiểu phụ đề (ShortsHUD)
          <select value={value.captionStyle ?? 'energetic'} onChange={e => set({captionStyle: e.target.value as StoryFile['captionStyle']})}>
            <option value="viral_red">Viral Red (IN HOA · Từ đang đọc tô đỏ)</option>
            <option value="energetic">Energetic (Nảy nhịp · Màu theo vai)</option>
            <option value="tense">Tense (Kinh dị / Trầm lắng)</option>
          </select>
        </label>
        <NumberField label="Nén tốc độ giọng VO (1.0–1.3x)" min={0.8} value={value.voTempoMult} fallback={1.0} onChange={voTempoMult => set({voTempoMult})}/>
      </div>
      <p className="text-[11px] text-slate-400">Hỗ trợ thẻ cảm xúc trong thoại: <code>[calm]</code> <code>[whisper]</code> <code>[shouting]</code> <code>[slowly]</code> <code>[mocking]</code> <code>[pause]</code> (tự xóa khỏi phụ đề).</p>
    </div>;
}

const effects =
  'door_knock bolt_lock heartbeat horror_riser vine_boom record_scratch night_wind fluorescent_snap window_hum footstep_crunch gavel chime pop tick scan soft_drop warn_beep alarm alarm_mayor boom thud siren_short siren_full cuffs finale_swell'.split(
    ' ',
  );
const clip = 'public/sfx/huss-huss-huss.mp3';

export function VoiceEditor({story, edit, index, select}: {
  story: StoryFile; edit: (story: StoryFile) => void; index: number; select: (idx: number) => void;
}) {
  const beat = story.beats[index];
  const speaker = beat?.speaker || 'narrator';
  const profile = story.voiceProfiles?.[speaker] ?? {};
  const effective = resolveVoice(story, beat);
  const pitchBoost = beat?.pitchBoost ?? (effective.preset === 'legacy' && beat?.id === 'twist_2' ? 1.04 : 1);
  const silent = !beat?.text.trim() && !beat?.audioClip;
  const update = (patch: Partial<StoryBeat>) => edit({...story,
    beats: story.beats.map((b, i) => i === index ? {...b, ...patch} : b)});
  return <section className="space-y-4">
    <ProjectAudio value={story} set={patch => edit({...story, ...patch})} text={beat?.text}/>
    {beat && <>
      <div className="space-y-3 border-t pt-3 border-slate-700">
        <label className="studio-field">Chọn câu để chỉnh giọng theo vai và câu
          <select value={index} onChange={e => select(Number(e.target.value))}>
            {story.beats.map((b, i) => <option key={b.id} value={i}>#{i + 1} · {b.speaker} · {b.text || b.audioClip || 'Im lặng'}</option>)}
          </select>
        </label>
        <h3 className="font-semibold">Vai {speaker}</h3>
        <VoiceFields value={profile} inherited={resolveVoice(story)} set={patch => edit({...story,
          voiceProfiles: {...story.voiceProfiles, [speaker]: {...profile, ...patch}}})}/>
        <h3 className="font-semibold">Riêng câu #{index + 1}</h3>
        <p className="text-slate-300">{beat.text || beat.audioClip || 'Đoạn im lặng'}</p>
        <label className="studio-field">Nguồn giọng
          <select value={beat.audioClip ?? ''} onChange={e => update({audioClip: e.target.value || undefined})}>
            <option value="">{beat.text.trim() ? 'Tạo giọng từ lời thoại' : 'Im lặng'}</option>
            <option value={clip}>huss-huss-huss.mp3</option>
            {beat.audioClip && beat.audioClip !== clip && <option value={beat.audioClip}>{beat.audioClip}</option>}
          </select>
        </label>
        {silent ? <NumberField label="Độ dài đoạn im lặng (s)" min={.01} value={beat.durationSec} fallback={.5} onChange={durationSec => update({durationSec})}/>
          : beat.audioClip ? <p className="text-xs text-slate-300">Dùng đoạn thu có sẵn. Cài đặt giọng đọc không áp dụng cho câu này.</p>
          : <>
            <VoiceFields value={beat} inherited={resolveVoice(story, {speaker})} set={update}/>
            <div className="flex flex-wrap gap-2 justify-between items-center">
              <p className="text-xs text-emerald-300">{voiceLabel({...effective, pitchFactor: effective.pitchFactor * pitchBoost})}
                {pitchBoost !== 1 && ' (đã nhân ' + pitchBoost + ')'}</p>
              <Audition voice={{...effective, pitchFactor: effective.pitchFactor * pitchBoost}} text={beat.text}/>
            </div>
          </>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Nghỉ trước (s)" value={beat.pauseBeforeSec} fallback={0} onChange={pauseBeforeSec => update({pauseBeforeSec})}/>
        <NumberField label="Nghỉ sau (s)" value={beat.pauseAfterSec} fallback={effective.preset === 'natural' ? .08 : .075}
          onChange={pauseAfterSec => update({pauseAfterSec})}/>
        <label className="studio-field">Hiệu ứng âm thanh
          <select value={beat.sfx ?? ''} onChange={e => update({sfx: e.target.value || undefined})}>
            <option value="">Không có</option>
            {beat.sfx && !effects.includes(beat.sfx) && <option value={beat.sfx}>{beat.sfx}</option>}
            {effects.map(id => <option key={id} value={id}>{id}</option>)}
          </select>
        </label>
        {beat.sfx && <NumberField label="Trễ hiệu ứng (s)" value={beat.sfxDelaySec} fallback={0} onChange={sfxDelaySec => update({sfxDelaySec})}/>}
      </div>
      <p className="text-xs text-slate-400">Thử nghỉ 0,3–0,6 giây khi cần thấy phản ứng. Thiết lập câu được ưu tiên, sau đó đến vai và mặc định của tập.</p>
    </>}
  </section>;
}
