import type {StoryFile, StoryShot} from '../server/types';
import {estimateDuration, resolveVoice} from './production';

export interface ViralCheckItem {
  id: string;
  label: string;
  passed: boolean;
  severity: 'ok' | 'warn' | 'fail';
  detail: string;
  suggestion?: string;
}

export interface ViralAuditReport {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  metrics: {
    durationSec: number;
    beatCount: number;
    shotCount: number;
    avgShotSec: number;
    wordsPerSec: number;
    openingWords: number;
    voicePreset: string;
    effectivePitch: number;
    effectiveSpeed: number;
  };
  checks: ViralCheckItem[];
  canAutoPace: boolean;
}

export function auditStoryViral(story: StoryFile | null, actualDurationSec?: number | null): ViralAuditReport {
  const empty: ViralAuditReport = {
    score: 0,
    grade: 'D',
    metrics: {
      durationSec: 0,
      beatCount: 0,
      shotCount: 0,
      avgShotSec: 0,
      wordsPerSec: 0,
      openingWords: 0,
      voicePreset: 'viral_shorts',
      effectivePitch: 1.36,
      effectiveSpeed: 1.25,
    },
    checks: [
      {
        id: 'empty',
        label: 'Chưa có kịch bản',
        passed: false,
        severity: 'fail',
        detail: 'Hãy thêm ít nhất 6–12 beat thoại trước khi chấm điểm.',
      },
    ],
    canAutoPace: false,
  };
  if (!story || !story.beats?.length) return empty;

  const beats = story.beats;
  const durationSec = Number((actualDurationSec ?? estimateDuration(story)).toFixed(1));
  const shots = story.shots?.length ? story.shots : null;
  const shotCount = shots ? shots.length : beats.length;
  const avgShotSec = shotCount > 0 ? Number((durationSec / shotCount).toFixed(2)) : durationSec;
  const allText = beats.map((b) => b.text).join(' ').trim();
  const totalWords = allText ? allText.split(/\s+/).filter(Boolean).length : 0;
  const wordsPerSec = durationSec > 0 ? Number((totalWords / durationSec).toFixed(2)) : 0;
  const firstText = beats[0]?.text?.trim() || '';
  const openingWords = firstText ? firstText.split(/\s+/).filter(Boolean).length : 0;
  const voice = resolveVoice(story);

  const checks: ViralCheckItem[] = [];
  let score = 0;

  // 1. Version Six Rule #1: 1-sentence rule (0-4s) + stakes/price by 10s
  const first3Text = beats
    .slice(0, 3)
    .map((b) => b.text)
    .join(' ')
    .toLowerCase();
  const hasPriceOrStakes =
    /(never|die|vanish|disappear|lose|arrest|trap|freeze|cost|price|punish|banned|broken|zero|fail|kill|monster|rule|warning|đừng|cấm|biến mất|mất|chết|bắt|phạt|giá|luật|nguy)/i.test(
      first3Text,
    );
  const openingSentenceCount = firstText.split(/[.!?]+/).filter((s) => s.trim().length > 2).length;
  const rule1Pass = openingWords >= 5 && openingWords <= 21 && openingSentenceCount <= 2 && hasPriceOrStakes;
  if (rule1Pass) score += 20;
  else if (openingWords <= 26 && hasPriceOrStakes) score += 12;
  else score += 5;
  checks.push({
    id: 'rule_one_sentence',
    label: 'Luật 1 câu (0–4s) & Cái giá phải trả (< 10s)',
    passed: rule1Pass,
    severity: rule1Pass ? 'ok' : openingWords > 24 ? 'fail' : 'warn',
    detail: `Beat mở đầu có ${openingWords} từ (${openingSentenceCount} câu). ${
      hasPriceOrStakes ? 'Đã có tín hiệu rủi ro/giá phải trả trong 3 beat đầu.' : 'Chưa thấy rõ hậu quả nếu phạm luật trong 10 giây đầu.'
    }`,
    suggestion: rule1Pass
      ? undefined
      : 'Rút gọn Beat 1 xuống ≤ 18 từ (1 câu duy nhất nêu luật/điều lạ) và cho thấy cái giá phải trả ngay ở Beat 2–3.',
  });

  // 2. Version Six Rule #2: Avoid cliché "mocked -> random OP god buff" loop & grown-up lecturing
  const lowerAll = allText.toLowerCase();
  const isMockedOpCliche =
    /(mocked|laughed at|called me weak|chế giễu|cười nhạo)/i.test(lowerAll) &&
    /(ultimate|god|knight of|strongest|invincible|merged into|biến hình|tối thượng|mạnh nhất)/i.test(lowerAll);
  const hasConcreteSensory =
    /(window|door|truck|mirror|clock|bell|shadow|whisper|footstep|ears|eyes|breath|hand|desk|phone|cửa sổ|gương|đồng hồ|bóng|tiếng|mắt|tai|bàn)/i.test(
      lowerAll,
    );
  const rule2Pass = !isMockedOpCliche && hasConcreteSensory;
  if (rule2Pass) score += 18;
  else if (!isMockedOpCliche) score += 12;
  else score += 4;
  checks.push({
    id: 'fresh_stakes',
    label: 'Nỗi sợ / Xung đột cụ thể (không lặp khuôn "bị chê → bỗng mạnh")',
    passed: rule2Pass,
    severity: isMockedOpCliche ? 'fail' : rule2Pass ? 'ok' : 'warn',
    detail: isMockedOpCliche
      ? 'Phát hiện mô-típ dễ bị lặp ("bị cười nhạo → bỗng nhận buff tối thượng"). Khán giả đoán kết từ giây thứ 10.'
      : hasConcreteSensory
        ? 'Có chi tiết giác quan/vật thể cụ thể để kể chuyện bằng hình ảnh.'
        : 'Kịch bản còn trừu tượng — nên neo vào 1 vật thể/chi tiết nhìn thấy được (cửa sổ, hơi thở, đồng hồ, xe kem...).',
    suggestion: rule2Pass
      ? undefined
      : 'Đổi hướng sang nỗi sợ/ước muốn gần gũi (tiếng gọi giả giọng mẹ, đồ vật bất thường, luật sinh tồn) thay vì buff sức mạnh tự nhiên.',
  });

  // 3. Version Six Rule #3 + #4: Show the twist, don't tell it!
  const endingBeats = beats.slice(-2);
  const endingText = endingBeats.map((b) => b.text).join(' ').trim();
  const endingWords = endingText ? endingText.split(/\s+/).filter(Boolean).length : 0;
  const tellsMoral =
    /(turns out|moral of|that's why|learned their lesson|until you learn|hóa ra là|bài học|từ đó về sau)/i.test(endingText);
  const hasHussOutro = /huss!\s*huss!/i.test(beats[beats.length - 1]?.text || '');
  const rule4Pass = !tellsMoral && !hasHussOutro && endingWords <= 24;
  if (rule4Pass) score += 20;
  else if (!tellsMoral && endingWords <= 30) score += 12;
  else score += 4;
  checks.push({
    id: 'show_dont_tell',
    label: 'Show the Twist — Kết gọn bằng hình ảnh, không giảng giải',
    passed: rule4Pass,
    severity: tellsMoral || hasHussOutro ? 'fail' : rule4Pass ? 'ok' : 'warn',
    detail: `2 beat cuối có ${endingWords} từ.${tellsMoral ? ' Narrator đang tự giải thích cú ngoặt/bài học.' : ''}${
      hasHussOutro ? ' Câu chốt "Huss! Huss!" cuối video làm đứt nhịp replay.' : ''
    }`,
    suggestion: rule4Pass
      ? undefined
      : 'Cắt phần narrator giải thích kết ("Turns out..."), kết dứt khoát bằng 1 hình ảnh/hành động hoặc 1 câu thoại ≤ 8 từ để kích thích xem lại.',
  });

  // 4. Adaptive Duration & Escalation Density (supports ANY YouTube Shorts length 25-180s)
  const formatTier =
    durationSec <= 45
      ? {name: 'Short siêu gọn (30–45s)', minTurns: 1, minLocations: 1, minShots: 14}
      : durationSec <= 65
        ? {name: 'Short chuẩn Viral (45–60s)', minTurns: 2, minLocations: 2, minShots: 20}
        : durationSec <= 115
          ? {name: 'Short kể chuyện dài (60–115s)', minTurns: Math.max(3, Math.floor(durationSec / 25)), minLocations: 2, minShots: 28}
          : {name: 'Mini-Movie Shorts (2–3 phút)', minTurns: Math.max(4, Math.floor(durationSec / 28)), minLocations: 3, minShots: 45};

  const turnPattern =
    /\b(wait|suddenly|except|but|wrong|actually|never|until|realized?|stopped?|froze|vanish|behind|instead|however|trap|secret|broken)\b|(\bkhông ngờ\b|\bbất ngờ\b|\bhóa ra\b|\bkhoan đã\b|\bnhưng\b|\bđột nhiên\b)/i;
  const escalationTurns = beats.filter(
    (b, i) =>
      i > 0 &&
      (turnPattern.test(b.text) ||
        b.scene === 'climax' ||
        b.scene === 'twist' ||
        (b.location && beats[i - 1]?.location && b.location !== beats[i - 1]?.location)),
  ).length;
  const uniqueLocations = new Set(
    [
      ...(shots?.map((s) => s.location) || []),
      ...beats.map((b) => b.location).filter((x): x is string => Boolean(x)),
    ].filter(Boolean),
  ).size;

  const withinYouTubeShortsCap = durationSec >= 22 && durationSec <= 180;
  const escalationPass =
    withinYouTubeShortsCap &&
    escalationTurns >= formatTier.minTurns &&
    (uniqueLocations === 0 || uniqueLocations >= formatTier.minLocations);
  const escalationWarn = withinYouTubeShortsCap && escalationTurns >= Math.max(1, formatTier.minTurns - 1);
  if (escalationPass) score += 15;
  else if (escalationWarn) score += 9;
  else score += 3;
  checks.push({
    id: 'shorts_duration',
    label: `Độ dài linh hoạt & Mật độ leo thang — ${formatTier.name}`,
    passed: escalationPass,
    severity: escalationPass ? 'ok' : !withinYouTubeShortsCap ? 'fail' : 'warn',
    detail: `Thời lượng ${durationSec}s (${totalWords} từ · ${wordsPerSec} từ/s) · ${escalationTurns} bước ngoặt/leo thang · ${Math.max(1, uniqueLocations)} bối cảnh.`,
    suggestion: escalationPass
      ? undefined
      : !withinYouTubeShortsCap
        ? durationSec > 180
          ? 'Video vượt trần 180s (3 phút) của YouTube Shorts. Hãy rút xuống ≤ 180s hoặc đăng dạng video ngang 16:9.'
          : 'Video dưới 22s hơi ngắn để xây đủ 1 vòng câu chuyện.'
        : `Với nhóm ${formatTier.name}, cần ít nhất ${formatTier.minTurns} bước ngoặt nhỏ (cứ ~20–25s có 1 rào cản/manh mối mới) và ≥ ${formatTier.minLocations} bối cảnh để giữ chân người xem tới cuối.`,
  });

  // 5. Cut Cadence (Version Six measured 1.1–2.5s/shot — scales to any duration!)
  const cadencePass = avgShotSec >= 1.1 && avgShotSec <= 2.55 && shotCount >= Math.min(formatTier.minShots, Math.ceil(durationSec / 2.5));
  const cadenceWarn = avgShotSec > 2.55 && avgShotSec <= 3.3;
  if (cadencePass) score += 17;
  else if (cadenceWarn) score += 9;
  else score += 2;
  checks.push({
    id: 'cut_cadence',
    label: 'Nhịp cắt cảnh Viral (1.3 – 2.5 giây / shot)',
    passed: cadencePass,
    severity: cadencePass ? 'ok' : avgShotSec > 3.3 ? 'fail' : 'warn',
    detail: `Đang có ${shotCount} cảnh, trung bình ${avgShotSec}s / shot.`,
    suggestion: cadencePass
      ? undefined
      : 'Bấm nút "⚡ Tự chia sub-shots nhịp Viral" để chẻ các cảnh dài (> 2.6s) thành góc phản ứng, qua vai & cận đạo cụ ~1.8–2.2s/shot.',
  });

  // 6. Voice Energy Preset (Version Six measured Pitch 1.36x + Speed 1.25x)
  const voicePass = voice.pitchFactor >= 1.25 && voice.baseSpeed >= 1.12;
  if (voicePass) score += 10;
  else score += 5;
  checks.push({
    id: 'viral_voice',
    label: 'Giọng kể nhanh–cao cuốn tai (Pitch 1.36x · Speed 1.25x)',
    passed: voicePass,
    severity: voicePass ? 'ok' : 'warn',
    detail: `Preset: ${voice.preset} · Pitch ${voice.pitchFactor.toFixed(2)}x · Speed ${voice.baseSpeed.toFixed(2)}x.`,
    suggestion: voicePass
      ? undefined
      : 'Chuyển sang preset "Viral Shorts (1.36x / 1.25x)" trong tab Âm thanh để tăng độ giữ chân 3 giây đầu.',
  });

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const grade = clamped >= 88 ? 'S' : clamped >= 75 ? 'A' : clamped >= 60 ? 'B' : clamped >= 45 ? 'C' : 'D';
  const canAutoPace = Boolean(shots && shots.some((s) => s.endSec - s.startSec > 2.65)) || (!shots && beats.length >= 4);

  return {
    score: clamped,
    grade,
    metrics: {
      durationSec,
      beatCount: beats.length,
      shotCount,
      avgShotSec,
      wordsPerSec,
      openingWords,
      voicePreset: voice.preset,
      effectivePitch: voice.pitchFactor,
      effectiveSpeed: voice.baseSpeed,
    },
    checks,
    canAutoPace,
  };
}

// Balanced sub-shot camera rotation (~20% close-up, 80% medium/OTS/two-shot/wide)
const SUBSHOT_ALT_CAMERAS = ['over_shoulder', 'two_shot', 'medium_34', 'dramatic_low', 'speaker_mcu', 'wide_push'] as const;

/**
 * Splits any shot longer than `maxShotSec` (default 2.5s) into snappy 1.5–2.2s sub-shots
 * alternating camera angles (speaker MCU, listener reaction, prop insert, OTS) to match
 * the 1.3–2.3s/shot viral Roblox Shorts cadence without changing actor continuity or audio.
 */
export function autoPaceShotsToViral(story: StoryFile, totalDurationSec?: number | null, maxShotSec = 2.5): StoryShot[] {
  const source: StoryShot[] =
    story.shots && story.shots.length > 0
      ? story.shots
      : (() => {
          const total = totalDurationSec ?? estimateDuration(story);
          const n = Math.max(1, story.beats.length);
          const step = total / n;
          return story.beats.map((b, i) => ({
            id: `shot_${i + 1}`,
            startSec: Number((i * step).toFixed(2)),
            endSec: Number(((i + 1) * step).toFixed(2)),
            location: b.location || 'town_day',
            cameraType: b.cameraType || (i === 0 ? 'medium_34' : i === n - 1 ? 'finale_pullback' : 'two_shot'),
          }));
        })();

  const out: StoryShot[] = [];
  let altIdx = 0;

  for (const shot of source) {
    const span = shot.endSec - shot.startSec;
    if (span <= maxShotSec + 0.15) {
      out.push({...shot});
      continue;
    }
    const parts = Math.max(2, Math.min(4, Math.round(span / 1.9)));
    const chunk = span / parts;
    const hasProps = Boolean(shot.props && shot.props.length > 0);
    const hasActors = Boolean(shot.actors && shot.actors.length > 1);

    for (let p = 0; p < parts; p++) {
      const startSec = Number((shot.startSec + p * chunk).toFixed(2));
      const endSec = p === parts - 1 ? shot.endSec : Number((shot.startSec + (p + 1) * chunk).toFixed(2));
      let cameraType = shot.cameraType;
      let focusRole = shot.focusRole;

      if (p > 0) {
        if (hasProps && p === 1 && shot.cameraType !== 'prop_hero') {
          cameraType = 'prop_hero';
        } else {
          // Pick an alternating angle that differs from previous sub-shot
          const prevCam = out[out.length - 1]?.cameraType;
          let picked = SUBSHOT_ALT_CAMERAS[altIdx % SUBSHOT_ALT_CAMERAS.length];
          altIdx++;
          if (picked === prevCam) {
            picked = SUBSHOT_ALT_CAMERAS[altIdx % SUBSHOT_ALT_CAMERAS.length];
            altIdx++;
          }
          cameraType = picked;
          if (hasActors && picked === 'over_shoulder') {
            const partner = shot.actors!.find((a) => a.role !== (shot.focusRole || 'protagonist'));
            if (partner) focusRole = partner.role;
          }
        }
      }

      // Preserve continuous movement across sub-shots by interpolating spot -> moveTo
      const frac0 = p / parts;
      const frac1 = (p + 1) / parts;
      const subActors = shot.actors?.map((a) => {
        if (!a.moveTo) return {...a};
        const lerp = (u: number): [number, number, number] => [
          Number((a.spot[0] + (a.moveTo![0] - a.spot[0]) * u).toFixed(2)),
          Number((a.spot[1] + (a.moveTo![1] - a.spot[1]) * u).toFixed(2)),
          Number((a.spot[2] + (a.moveTo![2] - a.spot[2]) * u).toFixed(2)),
        ];
        return {...a, spot: lerp(frac0), moveTo: lerp(frac1)};
      });

      out.push({
        ...shot,
        id: p === 0 ? shot.id : `${shot.id}_sub${p + 1}`,
        startSec,
        endSec,
        cameraType,
        focusRole,
        actors: subActors,
        note: p === 0 ? shot.note : `Nhịp cắt phụ #${p + 1} (${cameraType})`,
      });
    }
  }

  return out;
}
