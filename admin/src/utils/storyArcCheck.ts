import type {StoryFile} from '../types';
import type {Timing} from './timing';

export interface StoryArcPoint {
  beatIndex: number;
  beatId: string;
  scene: string;
  speaker: string;
  startSec: number;
  endSec: number;
  midSec: number;
  /** Normalized dramatic tension 0..1 */
  tension: number;
  /** Protagonist fortune -1 (trouble/losing) .. +1 (winning/confident) */
  fortune: number;
  isTurn: boolean;
  isNewInfo: boolean;
}

export interface StoryArcGap {
  startSec: number;
  endSec: number;
  startBeat: number;
  endBeat: number;
  durationSec: number;
}

export interface StoryArcNote {
  id: string;
  beatIndex?: number;
  shotIndex?: number;
  severity: 'warn' | 'tip';
  label: string;
  detail: string;
}

export interface StoryArcReport {
  score: number;
  grade: 'good' | 'tweak' | 'weak';
  estDurationSec: number;
  turnCount: number;
  fortuneFlips: number;
  peakPct: number;
  samePlacePct: number | null;
  closeupPct: number | null;
  points: StoryArcPoint[];
  gaps: StoryArcGap[];
  notes: StoryArcNote[];
}

const TURN_REGEX =
  /\b(wait|suddenly|except|but|however|wrong|actually|turns? out|never|until|realized?|stopped?|froze|exploded?|shattered?|vanished?|behind|instead)\b|(\bkhông ngờ\b|\bbất ngờ\b|\bhóa ra\b|\bkhoan đã\b|\bnhưng\b|\bngoại trừ\b)/i;

const TROUBLE_REGEX =
  /\b(wrong|illegal|arrest|banned|steal|stole|pushed|bully|dark|scream|panic|trapped|lost|failed|danger|warning|dead|missing|extra|shadow|knocked|blast|impossible|weird|strange|off)\b|(\bbị\b|\bmất\b|\bnguy hiểm\b|\bcấm\b|\bbắt\b|\blạ\b|\bsợ\b)/i;

const WIN_REGEX =
  /\b(won|win|smile|happy|wave|mastered|rose|super|power|aura|laugh|hero|saved|peace|proud|easy|effortless|cheer|victory|ready|friends?)\b|(\bthắng\b|\bvui\b|\bcười\b|\bsức mạnh\b|\bthành công\b)/i;

const QUESTION_HOOK_REGEX =
  /[?!]|\b(why|what|how|who|where|never|rule|count|four|wait|watch|look|don't|stop|one day|24 hours)\b|(\btại sao\b|\bcái gì\b|\bđừng\b|\bquy tắc\b|\bthử thách\b|\b1 ngày\b)/i;

const HIGH_SFX = new Set(['alarm', 'boom', 'thud', 'warn_beep', 'gavel', 'whoosh']);
const ACTIVE_OPEN_POSES = new Set(['walk', 'run', 'charge_up', 'wave', 'count_up', 'point', 'jump_cheer', 'shocked']);
const CLOSE_CAMERAS = new Set(['speaker_mcu', 'secondary_mcu', 'reveal_close']);

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Live advisory Story Arc & Pacing analyzer (inspired by yuzhang-zhong/roblox-style-video
 * `story_arc.mjs` + 29Sandesh/roblox-in-this-town `viral_patterns.md`).
 * Pure client-side calculation — never blocks rendering, updates immediately as beats change.
 */
export function analyzeStoryArc(story: StoryFile | null | undefined, timing?: Timing): StoryArcReport | null {
  if (!story || !Array.isArray(story.beats) || story.beats.length === 0) return null;

  const beats = story.beats;
  const points: StoryArcPoint[] = [];
  let cursor = 0;

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const words = (b.text || '').trim().split(/\s+/).filter(Boolean).length;
    const spokenSec = b.durationSec ?? Math.max(1.4, words / 3.5);
    const dur = Math.max(1.1, (b.pauseBeforeSec ?? 0) + spokenSec + (b.pauseAfterSec ?? 0.12));
    const startSec = timing?.beats[i]?.startSec ?? cursor;
    const endSec = timing?.beats[i]?.endSec ?? cursor + dur;
    cursor = endSec;

    const sc = (b.scene || '').toLowerCase();
    let tension =
      sc === 'twist'
        ? 0.92
        : sc === 'climax'
          ? 0.86
          : sc === 'stakes'
            ? 0.58
            : sc === 'hook'
              ? 0.5
              : sc === 'finale'
                ? 0.44
                : 0.34;

    if (/[!]/.test(b.text)) tension += 0.08;
    if (/\?|\.\.\./.test(b.text)) tension += 0.05;
    if (b.sfx && HIGH_SFX.has(b.sfx)) tension += 0.1;
    if (TROUBLE_REGEX.test(b.text)) tension += 0.08;
    if (b.audioClip) tension += 0.06;
    tension = clamp(tension, 0.12, 1.0);

    // Protagonist fortune (-1..+1)
    let fortune = sc === 'hook' ? 0.25 : sc === 'finale' ? 0.45 : 0;
    const hasTrouble = TROUBLE_REGEX.test(b.text) || sc === 'climax' || sc === 'twist';
    const hasWin = WIN_REGEX.test(b.text);
    if (hasTrouble && !hasWin) fortune = sc === 'twist' ? -0.78 : -0.52;
    else if (hasWin && !hasTrouble) fortune = sc === 'finale' ? 0.72 : 0.58;
    else if (hasTrouble && hasWin) fortune = 0.18;
    fortune = clamp(fortune, -1, 1);

    const prev = points[i - 1];
    const sceneChanged = Boolean(prev && prev.scene !== sc);
    const speakerChanged = Boolean(prev && prev.speaker !== b.speaker);
    const tensionJump = prev ? Math.abs(tension - prev.tension) >= 0.22 : false;
    const fortuneCross = prev ? prev.fortune * fortune < -0.08 : false;
    const hasTurnKeyword = TURN_REGEX.test(b.text);

    const isTurn =
      i > 0 &&
      (sc === 'twist' ||
        (sc === 'climax' && prev?.scene !== 'climax') ||
        fortuneCross ||
        (hasTurnKeyword && tension >= 0.52));

    const isNewInfo =
      i === 0 ||
      isTurn ||
      sceneChanged ||
      speakerChanged ||
      tensionJump ||
      Boolean(b.sfx) ||
      Boolean(b.audioClip);

    points.push({
      beatIndex: i,
      beatId: b.id || `beat_${i + 1}`,
      scene: sc || 'world',
      speaker: b.speaker || 'narrator',
      startSec,
      endSec,
      midSec: (startSec + endSec) * 0.5,
      tension,
      fortune,
      isTurn,
      isNewInfo,
    });
  }

  const estDurationSec = Math.max(1, timing?.duration ?? cursor);
  const turnIndices = points.filter((p) => p.isTurn).map((p) => p.beatIndex);
  const turnCount = turnIndices.length;

  let fortuneFlips = 0;
  let lastSign = 0;
  for (const p of points) {
    const s = p.fortune > 0.15 ? 1 : p.fortune < -0.15 ? -1 : 0;
    if (s !== 0) {
      if (lastSign !== 0 && s !== lastSign) fortuneFlips++;
      lastSign = s;
    }
  }

  // Peak timing
  let peakIdx = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].tension >= points[peakIdx].tension) peakIdx = i;
  }
  const peakPct = Math.round((points[peakIdx].midSec / estDurationSec) * 100);

  // Attention gaps: consecutive stretches > 6.5s with no turn / no new info & flat tension
  const gaps: StoryArcGap[] = [];
  let flatStartIdx = -1;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const prev = points[i - 1];
    const isFlat = !p.isTurn && Math.abs(p.tension - prev.tension) < 0.14 && p.speaker === prev.speaker;
    if (isFlat) {
      if (flatStartIdx === -1) flatStartIdx = i - 1;
    } else if (flatStartIdx !== -1) {
      const startSec = points[flatStartIdx].startSec;
      const endSec = points[i - 1].endSec;
      if (endSec - startSec >= 6.5) {
        gaps.push({
          startSec,
          endSec,
          startBeat: flatStartIdx + 1,
          endBeat: i,
          durationSec: Number((endSec - startSec).toFixed(1)),
        });
      }
      flatStartIdx = -1;
    }
  }
  if (flatStartIdx !== -1) {
    const startSec = points[flatStartIdx].startSec;
    const endSec = points[points.length - 1].endSec;
    if (endSec - startSec >= 6.5) {
      gaps.push({
        startSec,
        endSec,
        startBeat: flatStartIdx + 1,
        endBeat: points.length,
        durationSec: Number((endSec - startSec).toFixed(1)),
      });
    }
  }

  // Camera mix checks when decoupled shots[] exist
  let samePlacePct: number | null = null;
  let closeupPct: number | null = null;
  let backToBackCloseups = 0;
  const shots = story.shots || [];
  if (shots.length >= 2) {
    let samePlace = 0;
    let closeCount = 0;
    for (let i = 0; i < shots.length; i++) {
      if (CLOSE_CAMERAS.has(shots[i].cameraType)) closeCount++;
      if (i > 0) {
        if (shots[i].location === shots[i - 1].location) samePlace++;
        if (CLOSE_CAMERAS.has(shots[i].cameraType) && CLOSE_CAMERAS.has(shots[i - 1].cameraType)) {
          backToBackCloseups++;
        }
      }
    }
    samePlacePct = Math.round((samePlace / (shots.length - 1)) * 100);
    closeupPct = Math.round((closeCount / shots.length) * 100);
  }

  // Build concise, actionable Vietnamese advisory notes
  const notes: StoryArcNote[] = [];
  const firstBeat = beats[0];
  const firstShot = shots[0];

  if (!QUESTION_HOOK_REGEX.test(firstBeat.text || '') && !TROUBLE_REGEX.test(firstBeat.text || '')) {
    notes.push({
      id: 'opening_hook',
      severity: 'warn',
      label: 'Mở đầu 0–3s chưa tạo câu hỏi',
      detail: 'Beat #1 đang hơi phẳng. Hãy mở bằng hành động, con số cụ thể hoặc điều bất thường để giữ chân người xem ngay.',
    });
  }

  if (firstShot && firstShot.protagonistPose && !ACTIVE_OPEN_POSES.has(firstShot.protagonistPose)) {
    notes.push({
      id: 'opening_motion',
      shotIndex: 0,
      severity: 'tip',
      label: '1 giây đầu ít chuyển động',
      detail: `Shot #1 đang dùng pose "${firstShot.protagonistPose}". Nên mở bằng walk/run/count_up/wave để khung hình đầu không bị tĩnh.`,
    });
  }

  const firstTrouble = points.find((p) => p.tension >= 0.62 || p.isTurn || p.fortune <= -0.35);
  if (estDurationSec >= 10 && (!firstTrouble || firstTrouble.startSec > 10.5)) {
    notes.push({
      id: 'first_trouble',
      beatIndex: firstTrouble?.beatIndex,
      severity: 'warn',
      label: 'Rắc rối đầu tiên đến hơi muộn',
      detail: firstTrouble
        ? `Biến cố đầu rơi vào ~${firstTrouble.startSec.toFixed(0)}s (Beat #${firstTrouble.beatIndex + 1}). Nên đưa rắc rối vào trong 10s đầu.`
        : 'Chưa thấy rắc rối hay thử thách rõ ràng trong kịch bản.',
    });
  }

  if (estDurationSec >= 10 && turnCount < 1) {
    notes.push({
      id: 'turns',
      beatIndex: peakIdx,
      severity: 'warn',
      label: 'Thiếu cú ngoặt (Turn)',
      detail: 'Kịch bản đang đi một mạch thẳng. Thêm ít nhất 1–2 pha bất ngờ hoặc đảo kỳ vọng để người xem không đoán trước được kết.',
    });
  } else if (estDurationSec >= 22 && fortuneFlips === 0) {
    notes.push({
      id: 'fortune_flip',
      beatIndex: peakIdx,
      severity: 'tip',
      label: 'Tình thế nhân vật chính chưa đảo chiều',
      detail: 'Hãy để nhân vật chính có ít nhất 1 lần đổi vận (đang tự tin → gặp biến, hoặc đang yếu thế → lật kèo).',
    });
  }

  for (const g of gaps.slice(0, 2)) {
    notes.push({
      id: `gap_${g.startBeat}_${g.endBeat}`,
      beatIndex: g.startBeat - 1,
      severity: g.durationSec >= 9.5 ? 'warn' : 'tip',
      label: `Khoảng chùng ${g.durationSec}s (Beat #${g.startBeat}–#${g.endBeat})`,
      detail: 'Đoạn này kéo dài > 6.5s cùng 1 người nói và nhịp phẳng. Hãy chèn 1 câu đối thoại, phản ứng hoặc cắt đạo cụ.',
    });
  }

  if (estDurationSec >= 22 && peakPct < 48) {
    notes.push({
      id: 'early_peak',
      beatIndex: peakIdx,
      severity: 'tip',
      label: `Cao trào rơi sớm (${peakPct}% thời lượng)`,
      detail: 'Khoảnh khắc căng nhất nên nằm ở nửa sau (55–88%) để giữ tò mò tới cuối.',
    });
  }

  const lastTurnIdx = turnIndices.length > 0 ? turnIndices[turnIndices.length - 1] : -1;
  if (lastTurnIdx >= 0) {
    const tailSec = estDurationSec - points[lastTurnIdx].endSec;
    if (tailSec > 9.5) {
      notes.push({
        id: 'long_tail',
        beatIndex: lastTurnIdx,
        severity: 'tip',
        label: `Đoạn kết hơi dài (${tailSec.toFixed(0)}s sau twist cuối)`,
        detail: 'Sau cú ngoặt cuối nên kết gọn trong ~5–8s (hoặc thêm 1 câu chốt bất ngờ) để không tụt giữ chân.',
      });
    }
  }

  if (samePlacePct !== null && samePlacePct < 45) {
    notes.push({
      id: 'too_many_places',
      shotIndex: shots.findIndex((s, i) => i > 0 && s.location !== shots[i - 1].location),
      severity: 'tip',
      label: `Đổi bối cảnh quá dày (${samePlacePct}% giữ cùng nơi)`,
      detail: 'Video viral thường giữ 50–80% cú cắt trong cùng 1–2 bối cảnh nhưng đổi góc máy (Player Camera / 3/4 / qua vai).',
    });
  }

  if (backToBackCloseups > 0 || (closeupPct !== null && closeupPct > 35)) {
    notes.push({
      id: 'closeup_heavy',
      shotIndex: shots.findIndex(s => CLOSE_CAMERAS.has(s.cameraType)),
      severity: 'tip',
      label: `Hơi nhiều góc cận (${closeupPct ?? 0}% close-up)`,
      detail: 'Engine sẽ tự chống 2 close-up liên tiếp khi render, nhưng nên giữ close-up ở mức 10–25% cho điểm nhấn.',
    });
  }

  const warnCount = notes.filter((n) => n.severity === 'warn').length;
  const tipCount = notes.filter((n) => n.severity === 'tip').length;
  const score = clamp(100 - warnCount * 18 - tipCount * 7, 25, 100);
  const grade: StoryArcReport['grade'] = score >= 80 ? 'good' : score >= 58 ? 'tweak' : 'weak';

  return {
    score,
    grade,
    estDurationSec: Number(estDurationSec.toFixed(1)),
    turnCount,
    fortuneFlips,
    peakPct,
    samePlacePct,
    closeupPct,
    points,
    gaps,
    notes,
  };
}
