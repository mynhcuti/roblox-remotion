import {useEffect, useRef, useState} from 'react';
import {AudioLines, Download, Film, Grid, Image as Picture} from 'lucide-react';
import type {Artifact, ProjectSummary} from '../types';
import {drawInsert} from '../../../explainer-video/factory/illustration.js';
import type {IllustrationSpan} from '../../../src/animation/illustrations';

const states = {current: 'Đúng phiên bản', unknown: 'Chưa xác minh', stale: 'Bản cũ', missing: 'Chưa có tệp'};
const sources = {video: 'MP4', thumbnail: 'Ảnh bìa', audio: 'WAV'};
export type Source = keyof typeof sources;
export function artifactLabel(artifact: Artifact) {
  return states[artifact.state] + (artifact.version ? ' · ' + artifact.version.slice(0, 8) : '');
}

interface Props {
  inserts?:IllustrationSpan[];
  project: ProjectSummary;
  source: Source;
  setSource: (source: Source) => void;
  seek: {sec: number} | null;
  canSeek: boolean;
  verifiedLegacy: boolean;
  onTime: (time: number) => void;
  openCheck: () => void;
}

export function StudioPreview({project, source, setSource, seek, canSeek, verifiedLegacy, onTime, openCheck,inserts}: Props) {
  const [failed, setFailed] = useState(false);
  const [safeZone, setSafeZone] = useState(false);
  const media = useRef<HTMLMediaElement | null>(null);
  const overlay=useRef<HTMLCanvasElement>(null);
  const artifact = project.artifacts[source];
  const legacyWav = verifiedLegacy && source === 'audio';
  const seekable = canSeek && (artifact.state === 'current' || legacyWav);
  const file = source === 'thumbnail' ? project.thumbnailUrl ?? project.stills[0]
    : source === 'audio' ? project.audioUrl : project.videoUrl;
  const url = file && artifact.version ? file + (file.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(artifact.version) : file;
  useEffect(() => { setFailed(false); }, [url]);
  const mixed=!!inserts?.length&&source==='audio'&&seekable&&!failed&&!!url;
  useEffect(()=>{
    const player=media.current,canvas=overlay.current;
    if(!mixed||!player||!canvas||!inserts)return;
    let request=0,last=-1;
    const paint=()=>{
      const f=Math.floor(player.currentTime*30);
      if(f===last)return;
      last=f;
      const span=inserts.find(x=>f>=x.startFrame&&f<x.endFrame);
      canvas.hidden=!span;
      if(span)drawInsert(canvas,span.clip,f-span.startFrame,span.endFrame-span.startFrame,30);
    };
    const tick=()=>{paint();if(!player.paused)request=requestAnimationFrame(tick)};
    const start=()=>{cancelAnimationFrame(request);tick()};
    player.addEventListener('play',start);
    player.addEventListener('seeked',paint);
    start();
    return ()=>{cancelAnimationFrame(request);player.removeEventListener('play',start);player.removeEventListener('seeked',paint)};
  },[mixed,inserts,url]);
  useEffect(() => {
    const player = media.current;
    if (!player || !seek || !seekable || seek.sec < 0) return;
    const jump = () => {
      if (seek.sec < player.duration) player.currentTime = seek.sec;
    };
    if (player.readyState >= 1) jump();
    else player.addEventListener('loadedmetadata', jump);
    return () => player.removeEventListener('loadedmetadata', jump);
  }, [seek, url, seekable]);
  const playback = {
    ref: (node: HTMLMediaElement | null) => {media.current = node;},
    controls: true, preload: 'metadata', src: url ?? undefined,
    onError: () => setFailed(true),
    onTimeUpdate: () => {
      const player = media.current;
      if (seekable && player && !player.paused) onTime(player.currentTime);
    },
  };
  return <section className="studio-panel flex flex-col min-w-0 gap-2 p-3">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-semibold">Bản xuất</h2>
      <div className="flex items-center gap-2">
        {source !== 'audio' && (
          <button
            type="button"
            onClick={() => setSafeZone((v) => !v)}
            aria-pressed={safeZone}
            title="Hiển thị vùng nút bấm & chữ giao diện YouTube Shorts để tránh bị che mặt/phụ đề"
            className={`cursor-pointer inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] border ${
              safeZone
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid size={12} />
            Safe-Zone
          </button>
        )}
        <span className="text-xs text-slate-400">9:16 · 30 fps</span>
      </div>
    </div>
    <div className="flex rounded-lg bg-slate-950/70 p-1">
      {(Object.keys(sources) as Source[]).map(id => <button key={id} aria-pressed={id === source}
        className={'flex-1 text-sm py-2 rounded-md ' + (source === id ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800')}
        onClick={() => setSource(id)}>{sources[id]}</button>)}
    </div>
    <div className="studio-screen relative flex flex-col items-center justify-center bg-slate-950 rounded-lg overflow-hidden">
      {failed || !url ? <div className="flex flex-col items-center text-center gap-3 p-5">
        {source === 'audio' ? <AudioLines size={36}/> : source === 'video' ? <Film size={36}/> : <Picture size={36}/>}
        <p className="text-slate-300 text-sm">{failed ? 'Không mở được tệp.' : 'Chưa có ' + sources[source] + '. Kiểm tra tập trước khi xuất.'}</p>
        <button className="studio-btn" onClick={openCheck}>Kiểm tra tập</button>
      </div> : source === 'video'
        ? <video key={url} {...playback} aria-label="Video đã xuất" playsInline className="size-full object-contain"/>
        : source === 'thumbnail' ? <img src={url} alt="Ảnh bìa đã xuất" onError={() => setFailed(true)} className="size-full object-contain"/>
        : <>{mixed?<div className="relative grid place-items-center min-h-0 w-full flex-1 mb-2">
          <p className="text-slate-400 text-xs">Đoạn Roblox · Xem hình nhân vật trong MP4</p>
          <canvas width={1080} height={1920} ref={overlay} className="absolute inset-0 w-full h-full object-contain bg-slate-950"/>
        </div>:<AudioLines size={40} className="mb-4 text-emerald-300"/>}<audio key={url} aria-label="Giọng đã tạo" className="w-full" {...playback}/></>}
      {safeZone && source !== 'audio' && url && !failed && (
        <div className="pointer-events-none absolute inset-0 flex justify-center">
          <div className="relative h-full aspect-[9/16] max-w-full">
            <div className="absolute inset-x-0 top-0 h-[10%] bg-rose-500/20 border-b border-rose-400/50 text-[9px] text-rose-200 flex items-end justify-center pb-0.5">
              Vùng thanh trạng thái
            </div>
            <div className="absolute right-0 top-[46%] bottom-[22%] w-[16%] bg-rose-500/25 border-l border-rose-400/50 text-[9px] text-rose-200 flex items-center justify-center [writing-mode:vertical-rl]">
              Like / Cmt
            </div>
            <div className="absolute inset-x-0 bottom-0 h-[22%] bg-rose-500/25 border-t border-rose-400/50 text-[9px] text-rose-200 flex items-start justify-center pt-1">
              Vùng tên kênh & mô tả Shorts
            </div>
            <div className="absolute top-[11%] bottom-[23%] left-[4%] right-[17%] border border-dashed border-emerald-400/75 rounded-sm" />
          </div>
        </div>
      )}
    </div>
    <div className="flex items-center justify-between gap-2 text-xs">
      <div className="min-w-0">
        <p className="text-slate-300 truncate">{file ? file.split('/').pop()?.split('?')[0] : sources[source]}</p>
        <p className={artifact.state === 'current' ? 'text-emerald-300' : 'text-amber-300'}>
          {legacyWav ? 'WAV cũ · Mốc thoại khớp' : artifactLabel(artifact)}
        </p>
      </div>
      {url && <a className="studio-btn" href={url} download aria-label={'Tải ' + sources[source]}><Download size={16}/></a>}
    </div>
  </section>;
}
