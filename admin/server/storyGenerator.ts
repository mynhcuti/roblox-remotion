import {directBeat, inferFaceExpression} from '../../src/animation/acting';
import type {ScenePropKind} from '../../src/locations/ScenePropsLibrary';
import {autoPaceShotsToViral} from '../shared/viralAudit';
import type {CastMap, RoleDef, ShotActorPlacement, ShotPropPlacement, StoryBeat, StoryFile, StoryShot} from './types';

export type GenreId = 'rules_horror' | 'emotional' | 'absurd_law';

export interface GeneratedStoryResult extends StoryFile {
  genre: GenreId;
  bgmFile: string | null;
  needsReview: boolean;
  reviewReason: string | null;
  roles: RoleDef[];
  castAssignments: CastMap;
  youtube: {
    title: string;
    description: string;
    hashtags: string[];
  };
}

export function slugifyTopic(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 34) || `short-${Date.now()}`
  );
}

const DEFAULT_UNIVERSAL_ROLES: RoleDef[] = [
  {id: 'protagonist', label: 'Nhân vật chính'},
  {id: 'secondary', label: 'Nhân vật phụ'},
];

function buildInitialCastAssignments(): CastMap {
  return {protagonist: null, secondary: null};
}

function defaultHashtags(genre: GenreId): string[] {
  if (genre === 'rules_horror') {
    return ['#shorts', '#roblox', '#ruleshorror', '#inthistown', '#robloxshorts', '#scarystories'];
  }
  if (genre === 'emotional') {
    return ['#shorts', '#roblox', '#inthistown', '#robloxshorts', '#storytime', '#plottwist'];
  }
  return ['#shorts', '#roblox', '#inthistown', '#robloxshorts', '#robloxstory', '#funny'];
}

/**
 * 100% local script builder (no external LLM/Gemini API).
 * - Multi-sentence input (>= 4 sentences): turns the user's own lines into beats + decoupled shots (`needsReview: false`).
 * - Short topic (< 4 sentences): builds a local starter draft marked `needsReview: true` so it never auto-renders generic filler.
 * - Cast uses ONLY Huss (when explicitly requested) or avatars imported via Model Factory.
 */
export function generateStoryFromTopic(
  topic: string,
  genre: GenreId,
  baseSpeed = 1.25,
  pitchSpeedFactor = 1.36,
  voice = 'am_adam',
  bgmFile?: string | null,
  targetSeconds = 45,
): GeneratedStoryResult {
  const cleanTopic = topic.trim();
  const shortTitle =
    cleanTopic
      .replace(/^in this (town|world),?\s*/i, '')
      .slice(0, 44)
      .trim() || 'Untitled Short';
  const title = shortTitle.charAt(0).toUpperCase() + shortTitle.slice(1);
  const slug = slugifyTopic(title);
  const extended = targetSeconds >= 120;
  const hasHuss = /\bhuss\b/i.test(cleanTopic);

  const rawSentences = cleanTopic
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  const dialogue = (line: string) => {
    const lead = line.match(/^(protagonist|secondary|narrator|vai chính|vai phụ|người dẫn)\s*:\s*(.+)$/i);
    if (!lead) return {speaker: /["”!?]$/.test(line) ? 'protagonist' : 'narrator', text: line};
    const label = lead[1].toLowerCase();
    const speaker = /^(secondary|vai phụ)$/.test(label)
      ? 'secondary'
      : /^(narrator|người dẫn)$/.test(label)
        ? 'narrator'
        : 'protagonist';
    return {speaker, text: lead[2]};
  };
  // Divide long narration at clause boundaries without duplicating words or speaker labels.
  const lines = rawSentences.flatMap((raw) => {
    const line = dialogue(raw);
    if (!extended || line.text.split(/\s+/).length < 19) return [line];
    const parts = line.text.split(/(?<=[,;:—])\s+|\s+(?=(?:but|then|until|nhưng|rồi|bỗng)\s)/i);
    const chunks: string[] = [];
    for (const part of parts) {
      if (!chunks.length || chunks.at(-1)!.split(/\s+/).length >= 7) chunks.push(part);
      else chunks[chunks.length - 1] += ' ' + part;
    }
    if (chunks.length > 1 && chunks.at(-1)!.split(/\s+/).length < 4) {
      const tail = chunks.pop();
      chunks[chunks.length - 1] += ' ' + tail;
    }
    return chunks.map((text) => ({...line, text}));
  });
  const isCompleteInput = rawSentences.length >= 4;
  let beats: StoryBeat[];

  if (isCompleteInput) {
    beats = lines.map((line, idx) => ({
      id: `beat_${idx + 1}`,
      scene:
        extended && lines.length >= 10
          ? idx === 0
            ? 'hook'
            : idx === lines.length - 1
              ? 'finale'
              : idx >= lines.length * 0.89
                ? 'twist'
                : idx >= lines.length * 0.73
                  ? 'climax'
                  : idx < lines.length * 0.22
                    ? 'world'
                    : 'stakes'
          : idx === 0
            ? 'hook'
            : idx === rawSentences.length - 1
              ? 'finale'
              : idx >= rawSentences.length - 2
                ? 'twist'
                : 'stakes',
      ...line,
      pauseAfterSec: idx === 0 || idx === lines.length - 2 ? 0.35 : extended && /[?!]$/.test(line.text) ? 0.28 : 0.1,
    }));
  } else {
    beats = [
      {
        id: 'hook_action',
        scene: 'hook',
        speaker: 'protagonist',
        text: rawSentences[0] || cleanTopic,
        pauseAfterSec: 0.45,
      },
      {
        id: 'reaction_beat',
        scene: 'stakes',
        speaker: 'protagonist',
        text: 'Wait... something here is off.',
        pauseAfterSec: 0.4,
      },
      {
        id: 'draft_continue',
        scene: 'climax',
        speaker: 'narrator',
        text: '[Bổ sung diễn biến chính và cú ngoặt riêng cho tập này rồi duyệt kịch bản]',
        pauseAfterSec: 0.2,
      },
    ];
  }

  if (extended && !isCompleteInput) {
    const outline = [
      ['world', 'Cho thấy luật qua một vật thay đổi ngay trước mắt nhân vật.'],
      ['world', 'Để vai phụ thử làm ngược lại và nhận kết quả bất ngờ.'],
      ['stakes', 'Nhân vật chính muốn đạt điều gì trước khi quá muộn?'],
      ['stakes', 'Thử cách đầu tiên, thất bại và để lại manh mối.'],
      ['stakes', 'Đổi địa điểm khi hai người lần theo manh mối.'],
      ['stakes', 'Vai phụ chỉ ra cái giá phải trả. Cho cả hai lựa chọn.'],
      ['climax', 'Nhân vật chính hành động. Cho thấy hậu quả trước khi giải thích.'],
      ['twist', 'Dùng lại vật ở cảnh mở để lật ngược suy đoán ban đầu.'],
      ['finale', 'Kết bằng phản ứng hoặc một câu ngắn.'],
    ];
    beats = [
      ...rawSentences.map((text, i): StoryBeat => ({id: 'intro_' + i, scene: i ? 'world' : 'hook', ...dialogue(text)})),
      ...outline.map(
        ([scene, hint], i): StoryBeat => ({id: 'draft_' + i, scene, speaker: 'narrator', text: '[' + hint + ']'}),
      ),
    ];
  }

  // Keep 0-4s hook razor-sharp: never splice unsolicited catchphrase beats into the opening hook.
  void hasHuss;

  // Infer rich Rô Tới Chơi modular locations & props from script keywords
  let location =
    genre === 'rules_horror'
      ? 'village_lane_night'
      : genre === 'emotional'
        ? 'cozy_kitchen'
        : 'classroom';

  const inferPropFromText = (text: string): {kind: ScenePropKind; label?: string} | null => {
    const s = text.toLowerCase();
    if (/\b(mud|bùn|jar|lọ|hũ|potion)\b/.test(s)) return {kind: 'pedestal_jar'};
    if (/\b(gold|vàng|rich|wealth|giàu|tiền)\b/.test(s)) return {kind: 'gold_pile'};
    if (/\b(gem|crystal|viên đá|ngọc|stone|artifact)\b/.test(s)) return {kind: 'glowing_gem'};
    if (/\b(freeze|frozen|ice|đóng băng|lời nói)\b/.test(s)) return {kind: 'frozen_word_3d', label: 'FROZEN'};
    if (/\b(photo|camera|chụp ảnh|máy ảnh)\b/.test(s)) return {kind: 'camera_tripod'};
    if (/\b(ice cream|kem)\b/.test(s)) return {kind: 'ice_cream_cone'};
    if (/\b(rule|luật|board|bảng)\b/.test(s)) return {kind: 'chalkboard_sign', label: 'RULE #1'};
    if (/\b(gift|box|quà|hộp)\b/.test(s)) return {kind: 'gift_box'};
    return null;
  };

  for (const beat of beats) {
    const s = beat.text.toLowerCase();
    if (/class|school|teacher|desk|lớp học|trường|bàn học/.test(s)) {
      location = genre === 'rules_horror' ? 'classroom_night' : 'classroom';
    } else if (/kitchen|breakfast|dinner|milk|table|nhà bếp|bữa sáng|bàn ăn|mẹ/.test(s)) {
      location = genre === 'rules_horror' ? 'cozy_kitchen' : 'cozy_kitchen_day';
    } else if (/forest|woods|tree|statue|rừng|cây|tượng đá|sương mù/.test(s)) {
      location = 'mist_forest';
    } else if (/village|lane|alley|walk home|làng|con hẻm|ngõ|về nhà/.test(s)) {
      location = genre === 'rules_horror' ? 'village_lane_night' : 'village_lane';
    } else if (/elevator|thang máy/.test(s)) {
      location = 'elevator_lobby';
    } else if (/hallway|corridor|hành lang/.test(s)) {
      location = 'house_hallway';
    } else if (/vault|két sắt/.test(s)) {
      location = 'vault';
    } else if (/lounge|phòng khách/.test(s)) {
      location = 'lounge';
    } else if (/street|town|plaza|outside|ngoài đường|thị trấn/.test(s)) {
      location = genre === 'rules_horror' ? 'town_night' : 'town_day';
    }
    beat.location = location;
    beat.actions = directBeat(beat, genre);
  }

  // Build Story Blueprint v2 decoupled shots[] with multi-actor spots, seats, eye-lines & literal 3D props
  let shots: StoryShot[] | undefined;
  if (isCompleteInput && beats.length >= 4) {
    let cursorSec = 0;
    shots = beats.map((beat, idx) => {
      const words = Math.max(3, beat.text.split(/\s+/).length);
      const dur = Math.max(1.8, Math.min(4.2, words / 3.4 + (beat.pauseAfterSec ?? 0.15)));
      const startSec = Number(cursorSec.toFixed(2));
      const endSec = Number((cursorSec + dur).toFixed(2));
      cursorSec = endSec;

      const loc = beat.location || location;
      const seatedSet = loc.startsWith('classroom') || loc.startsWith('cozy_kitchen');
      const propHit = inferPropFromText(beat.text);
      const propPos: [number, number, number] = loc.startsWith('cozy_kitchen')
        ? [0, 0, -2.2]
        : loc === 'mist_forest'
          ? [0, 0, -5.0]
          : [0, 0, -1.6];
      const props: ShotPropPlacement[] | undefined = propHit
        ? [{kind: propHit.kind, position: propPos, label: propHit.label}]
        : undefined;

      const leadSpot: [number, number, number] = loc.startsWith('classroom')
        ? [-2.25, 0, 1.65]
        : loc.startsWith('cozy_kitchen')
          ? [-2.15, 0, 0.2]
          : loc.startsWith('village_lane')
            ? [-1.6, 0.08, 4.2]
            : loc === 'mist_forest'
              ? [-2.5, 0.08, 1.4]
              : [-2.1, 0.2, -5.2];
      const partnerSpot: [number, number, number] = loc.startsWith('classroom')
        ? [2.25, 0, 1.65]
        : loc.startsWith('cozy_kitchen')
          ? [2.15, 0, 0.2]
          : loc.startsWith('village_lane')
            ? [1.8, 0.08, 2.8]
            : loc === 'mist_forest'
              ? [2.5, 0.08, 1.2]
              : [2.1, 0.2, -5.4];

      const walkingLane = loc.startsWith('village_lane') && beat.scene !== 'twist' && beat.scene !== 'climax';
      const leadPose = seatedSet
        ? 'sit_desk'
        : walkingLane
          ? 'walk'
          : beat.scene === 'twist'
            ? 'shocked'
            : beat.speaker === 'protagonist'
              ? 'talk'
              : 'lean_forward';
      const partnerPose = seatedSet
        ? 'sit_desk'
        : walkingLane
          ? 'walk'
          : beat.speaker === 'secondary'
            ? 'talk'
            : 'glance_turn';

      const actors: ShotActorPlacement[] = [
        {
          role: 'protagonist',
          spot: leadSpot,
          moveTo: walkingLane ? [leadSpot[0], leadSpot[1], leadSpot[2] - 3.6] : undefined,
          lookAt: 'secondary',
          pose: leadPose,
          face: inferFaceExpression(leadPose, beat.scene),
          seated: seatedSet,
        },
        {
          role: 'secondary',
          spot: partnerSpot,
          moveTo: walkingLane ? [partnerSpot[0], partnerSpot[1], partnerSpot[2] - 3.2] : undefined,
          lookAt: 'protagonist',
          pose: partnerPose,
          face: inferFaceExpression(partnerPose, beat.scene),
          seated: seatedSet,
        },
      ];

      const cameraType =
        idx === 0
          ? seatedSet
            ? 'desk_two_shot'
            : walkingLane
              ? 'bird_eye_lane'
              : 'medium_34'
          : props && idx % 3 === 1
            ? 'prop_hero'
            : beat.scene === 'twist'
              ? 'crane_reveal'
              : beat.scene === 'finale'
                ? 'finale_pullback'
                : seatedSet
                  ? idx % 2 === 0
                    ? 'desk_two_shot'
                    : 'over_shoulder'
                  : walkingLane
                    ? 'bird_eye_lane'
                    : beat.speaker === 'secondary'
                      ? 'secondary_mcu'
                      : idx % 3 === 0
                        ? 'two_shot'
                        : 'medium_34';

      return {
        id: `shot_${idx + 1}`,
        startSec,
        endSec,
        location: loc,
        cameraType,
        boardTitle: title.slice(0, 18).toUpperCase(),
        focusPropIndex: props ? 0 : undefined,
        actors,
        props,
      };
    });
    // Split long beats (> 2.5s) into snappy 1.5–2.2s viral sub-shots (reaction/prop/angle cuts)
    shots = autoPaceShotsToViral(
      {title, slug, beats, shots, targetSeconds, ttsPreset: 'viral_shorts', baseSpeed, pitchSpeedFactor},
      cursorSec,
      2.4,
    );
  }

  return {
    title,
    targetSeconds,
    slug,
    series: 'In This Town',
    idea: cleanTopic,
    genre,
    ttsPreset: 'viral_shorts',
    captionStyle: genre === 'rules_horror' ? 'tense' : 'energetic',
    voice,
    baseSpeed,
    pitchSpeedFactor,
    bgmFile: bgmFile !== undefined ? bgmFile : genre === 'rules_horror' ? null : 'song/TEMPOREX - Numbers-(147k).mp3',
    needsReview: !isCompleteInput,
    reviewReason: isCompleteInput
      ? null
      : extended
        ? 'Đây là dàn ý 2–3 phút. Thay các gợi ý trong ngoặc vuông bằng lời thoại rồi duyệt kịch bản.'
        : 'Topic ngắn (< 4 câu) nên chỉ tạo bản nháp dự phòng. Hãy mở Bước 1 sửa/bổ sung beat và duyệt kịch bản (hoặc dán sẵn kịch bản >= 4 câu để chạy tự động).',
    roles: DEFAULT_UNIVERSAL_ROLES,
    castAssignments: buildInitialCastAssignments(),
    beats,
    shots,
    youtube: {
      title: `${title} | In This Town`,
      description: `${cleanTopic.slice(0, 140)}`,
      hashtags: defaultHashtags(genre),
    },
  };
}
