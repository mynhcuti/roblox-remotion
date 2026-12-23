import type {PoseName} from './poses';
import type {CameraShotType} from '../camera/playerCamera';
import {getBuiltinClip} from './keyframeClips';

export const expressions = [
  'happy',
  'focused',
  'shocked',
  'deadpan',
  'angry',
  'scared',
  'smug',
  'sad',
  'closed_eyes',
  'wince',
  'mock_laugh',
  'gasp',
] as const;
export type FaceExpression = (typeof expressions)[number];
export type Role = 'protagonist' | 'secondary';
export type HandProp =
  | 'phone'
  | 'cup'
  | 'ball'
  | 'coin'
  | 'camera'
  | 'ice_cream'
  | 'gem'
  | 'flashlight'
  | 'letter'
  | 'trophy'
  | 'chalkboard'
  | 'rubik_cube'
  | 'katana'
  | 'katana_crimson'
  | 'snowball';
export interface Action {
  /** Fraction of the spoken beat, retained when speech is regenerated. */
  at: number;
  role: Role;
  pose: PoseName;
  face?: FaceExpression;
  clipId?: string;
  prop?: HandProp;
  gaze?: number;
  camera?: CameraShotType;
}
export interface ActingBeat {
  id: string;
  text: string;
  speaker: string;
  scene: string;
  actions?: Action[];
  manualActions?: boolean;
}
export interface MotionCue {
  frame: number;
  clipOrigin?: number;
  pose: PoseName;
  face?: FaceExpression;
  clipId?: string | null;
  speed?: number;
  prop?: HandProp;
  gaze?: number;
  pitch?: number;
  loop?: boolean;
}
export interface Performance {
  previous?: MotionCue;
  speaking?: boolean;
  /** Optional real WAV RMS speech amplitude (0..1) for accurate audio-driven lip-sync */
  speechLevel?: number;
  prop?: HandProp;
  loop?: boolean;
  blendFrames?: number;
  /** When true, character is seated on furniture so ground clamping does not snap feet to y=0 */
  seated?: boolean;
}

export function inferFaceExpression(pose: PoseName, scene?: string, clip?: string | null): FaceExpression {
  if (pose === 'knocked_down' || clip === 'knockback_fall') return 'scared';
  if (pose === 'shocked') return 'shocked';
  if (pose === 'facepalm' || pose === 'shrug') return 'deadpan';
  if (pose === 'glance_turn' || pose === 'hesitate') return scene === 'rules_horror' ? 'scared' : 'focused';
  if (clip === 'power_burst' || clip === 'punch_combo') return 'angry';
  if (clip === 'victory_jump' || pose === 'jump_cheer' || pose === 'wave') return 'happy';
  if (
    clip ||
    ['charge_up', 'run', 'point', 'count_up', 'scroll_phone'].includes(pose) ||
    scene === 'climax' ||
    scene === 'twist'
  )
    return 'focused';
  return pose === 'idle' ? 'deadpan' : 'happy';
}

type Gesture = Pick<Action, 'pose' | 'face' | 'prop' | 'clipId'>;
const gestures: [RegExp, Gesture][] = [
  [/phone|texted|message|điện thoại|nhắn tin/i, {pose: 'scroll_phone', face: 'focused', prop: 'phone'}],
  [/coffee|drink|\btea\b|\bcup\b|uống|cốc|cà phê/i, {pose: 'talk', prop: 'cup', face: 'happy'}],
  [/snow\s*ball|cầu tuyết|ném tuyết/i, {pose: 'talk', prop: 'snowball', face: 'focused'}],
  [/basketball|\bball\b|quả bóng/i, {pose: 'hesitate', prop: 'ball', face: 'focused'}],
  [/coin|dollar|money|\bcount|đếm|đồng xu|tiền/i, {pose: 'count_up', prop: 'coin', face: 'focused'}],
  [/pick(?:ed)? up|nhặt|cúi xuống/i, {pose: 'hesitate', clipId: 'pickup_ground', face: 'focused'}],
  [/\bran\b|\brun|sprint|chạy|đuổi/i, {pose: 'run', face: 'focused'}],
  [/walk|stepp?ed|bước|đi bộ/i, {pose: 'walk', face: 'focused'}],
  [/sudden|shock|gasp|bỗng|đột nhiên|giật mình/i, {pose: 'shocked', face: 'shocked'}],
  [/afraid|scared|terrified|monster|ghost|fear|sợ|kinh hoàng|bóng ma/i, {pose: 'hesitate', face: 'scared'}],
  [/shout|yell|angry|furious|tức giận|quát|giận dữ/i, {pose: 'point', face: 'angry'}],
  [/point|showed|chỉ tay|chỉ vào/i, {pose: 'point', face: 'focused'}],
  [/listen|heard|noise|knock|look|turn|nghe|nhìn|quay lại|tiếng/i, {pose: 'glance_turn', face: 'focused'}],
  [/wave|hello|goodbye|chào|vẫy/i, {pose: 'wave', face: 'happy'}],
  [/won\b|celebrat|cheer|victory|ăn mừng|chiến thắng/i, {pose: 'jump_cheer', clipId: 'victory_jump', face: 'happy'}],
  [/laugh|smil|relief|cười|thở phào/i, {pose: 'talk', face: 'happy'}],
  [/cry|lost|pain|hurt|tears|khóc|đau|buồn/i, {pose: 'facepalm', face: 'scared'}],
  [/confused|why\b|where\b|sao\b|\?/i, {pose: 'shrug', face: 'deadpan'}],
];

export function directBeat(beat: ActingBeat, genre?: string): Action[] {
  const actor = beat.speaker === 'secondary' ? 'secondary' : 'protagonist';
  const listener = actor === 'secondary' ? 'protagonist' : 'secondary';
  const side = actor === 'protagonist' ? 1 : -1;
  const tense = genre === 'rules_horror' || ['climax', 'twist'].includes(beat.scene);
  const intent: Gesture = tense
    ? {pose: 'hesitate', face: 'focused'}
    : beat.speaker === 'narrator'
      ? {pose: 'glance_turn', face: 'focused'}
      : {pose: 'talk', face: 'happy'};
  const events = gestures
    .flatMap(([re, gesture]) => {
      const index = beat.text.search(re);
      return index < 0 ? [] : [{index, gesture}];
    })
    .sort((a, b) => a.index - b.index);
  const first = events[0]?.gesture ?? intent;
  const actions: Action[] = [{role: actor, at: 0, ...first, gaze: side * (first.prop ? -0.1 : 0.13)}];
  const danger = first.face === 'scared' || first.face === 'angry' || first.face === 'shocked';
  const reaction: Gesture = danger
    ? {pose: 'shocked', face: 'scared'}
    : first.prop
      ? {pose: 'glance_turn', face: 'focused'}
      : first.pose === 'shrug'
        ? {pose: 'point', face: 'focused'}
        : first.face === 'happy'
          ? {pose: first.pose === 'wave' ? 'wave' : 'talk', face: 'happy'}
          : {pose: 'hesitate', face: tense ? 'scared' : 'focused'};
  actions.push({
    role: listener,
    at: 0,
    ...(danger
      ? {pose: 'idle' as const, face: 'focused' as const}
      : {pose: 'glance_turn' as const, face: 'focused' as const}),
    gaze: -side * 0.23,
  });
  const next = events.slice(1).filter((e) => e.index > events[0].index + 2);
  let lastAt = 0;
  for (const {index, gesture} of next) {
    const at = Math.max(0.24, Math.round((index / beat.text.length) * 100) / 100);
    if (at > 0.85 || at - lastAt < 0.2) continue;
    actions.push({
      role: actor,
      at,
      prop: first.prop,
      ...gesture,
      gaze: side * 0.18,
      camera: gesture.pose === 'run' ? 'player_follow' : undefined,
    });
    lastAt = at;
  }
  if (first.clipId && !lastAt && beat.text.trim().split(/\s+/).length >= 9) {
    actions.push({role: actor, at: 0.72, pose: 'glance_turn', face: first.face, gaze: side * 0.32});
  }
  const question = beat.text.includes('?');
  const reveal = beat.scene === 'twist' || danger || question;
  actions.push({
    role: listener,
    at: danger ? 0.28 : 0.48,
    ...reaction,
    gaze: -side * 0.32,
    camera: reveal ? (listener === 'secondary' ? 'secondary_mcu' : 'speaker_mcu') : undefined,
  });
  if (!lastAt && !first.clipId) {
    const finish: Gesture = first.prop
      ? {pose: 'glance_turn', face: tense ? 'scared' : 'focused', prop: first.prop}
      : danger
        ? {pose: 'glance_turn', face: first.face === 'angry' ? 'angry' : 'scared'}
        : first.pose === 'run' || first.pose === 'walk'
          ? {pose: 'hesitate', face: 'focused'}
          : question
            ? {pose: 'glance_turn', face: 'focused'}
            : tense
              ? {pose: first.pose === 'glance_turn' ? 'hesitate' : 'glance_turn', face: 'scared'}
              : first.pose === 'talk'
                ? {pose: 'glance_turn', face: 'focused'}
                : {pose: 'talk', face: first.face};
    actions.push({role: actor, at: 0.64, ...finish, gaze: side * 0.31});
  }
  // A long clause gets a physical accent at punctuation, even when no verb
  // matches. Keep the object in hand and avoid interrupting one-shot clips.
  if (!lastAt && !first.clipId && beat.text.trim().split(/\s+/).length >= 11) {
    const boundary = beat.text.search(/[,—:]/);
    const at = boundary > 0 ? Math.min(0.42, Math.max(0.24, boundary / beat.text.length)) : 0.33;
    actions.push({
      at,
      role: actor,
      pose: first.prop ? 'count_up' : tense ? 'glance_turn' : 'point',
      prop: first.prop,
      face: first.face,
      gaze: -side * 0.22,
      camera: actor === 'secondary' ? 'secondary_mcu' : 'speaker_mcu',
    });
    if (!reveal)
      actions.push({
        at: 0.78,
        role: listener,
        pose: tense ? 'shocked' : 'shrug',
        face: tense ? 'scared' : 'deadpan',
        gaze: -side * 0.22,
        camera: 'two_shot',
      });
  }
  return actions.sort((a, b) => a.at - b.at);
}

export function samplePerformance(track: MotionCue[], frame: number, fps: number) {
  let index = 0;
  while (index + 1 < track.length && track[index + 1].frame <= frame) index++;
  const cue = track[index];
  const previous = track[index - 1];
  const clip = getBuiltinClip(cue.clipId);
  const available = track[index + 1] ? track[index + 1].frame - cue.frame : 0;
  const fit =
    clip && available > 0 && !cue.loop ? Math.min(1.45, Math.max(0.85, (clip.durationSec * fps) / available)) : 1;
  const speed = cue.speed ?? fit;
  const blendFrames = Math.min(8, Math.max(1, available || 8));
  const t = Math.min(1, Math.max(0, (frame - cue.frame) / blendFrames));
  const ease = t * t * (3 - 2 * t);
  const blend = (a = 0, b = 0) => (previous ? a + (b - a) * ease : b);
  const prevClip = getBuiltinClip(previous?.clipId);
  const prevDuration = previous ? cue.frame - previous.frame : 0;
  const prevSpeed =
    prevClip && prevDuration && !previous.loop
      ? Math.min(1.45, Math.max(0.85, (prevClip.durationSec * fps) / prevDuration))
      : 1;
  return {
    pose: cue.pose,
    poseStartFrame: cue.frame,
    prevPose: previous?.pose,
    clipId: cue.clipId ?? null,
    clipStartFrame: cue.clipOrigin ?? cue.frame,
    clipSpeed: speed,
    faceExpression: cue.face ?? inferFaceExpression(cue.pose, undefined, cue.clipId),
    headYawOffset: blend(previous?.gaze, cue.gaze),
    headPitchOffset: blend(previous?.pitch, cue.pitch),
    performance: {
      previous: previous && {...previous, speed: previous.speed ?? prevSpeed},
      loop: cue.loop ?? false,
      prop: cue.prop,
      blendFrames,
    },
  };
}

/** Preserve frame-authored blocking and convert its state changes into seekable cues. */
export function compileBlocking<K extends string>(
  duration: number,
  roles: K[],
  at: (frame: number) => Record<
    K,
    {
      pose: PoseName;
      clipId?: string | null;
      clipStartFrame?: number;
      clipSpeed?: number;
      faceExpression?: FaceExpression;
      prop?: HandProp;
      visible?: boolean;
    }
  >,
) {
  const tracks = {} as Record<K, MotionCue[]>;
  for (const role of roles) tracks[role] = [];
  for (let frame = 0; frame < duration; frame++) {
    const state = at(frame);
    for (const role of roles) {
      const block = state[role];
      const track = tracks[role],
        last = track[track.length - 1];
      const clipId = block.visible === false ? null : block.clipId;
      const pose = block.visible === false ? 'idle' : block.pose;
      const prop = block.prop ?? (pose === 'scroll_phone' ? 'phone' : undefined);
      const face = block.faceExpression ?? inferFaceExpression(pose, undefined, clipId);
      if (!last || last.clipId !== clipId || last.pose !== pose || last.face !== face || last.prop !== prop) {
        track.push({
          frame,
          pose,
          clipId,
          face,
          prop,
          speed: block.clipSpeed,
          clipOrigin: clipId ? block.clipStartFrame : undefined,
        });
      }
    }
  }
  return tracks;
}
