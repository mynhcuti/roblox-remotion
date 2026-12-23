import crowdData from '../data/crowd.json';
import type {CastMap} from '../assets/catalog';
import type {FaceExpression} from './acting';
import type {PoseName} from './poses';

const roster: {jobId:string;name:string;glbPath:string;group:string}[] = crowdData;
export type CrowdEvent = {frame: number; kind: 'danger' | 'surprise' | 'celebrate'; x?: number};
type Beat = {
  scene: string;
  sfx?: string;
  protagonistPose?: PoseName;
  secondaryPose?: PoseName;
  actions?: {at: number; pose: PoseName; role: string}[];
};

export function crowdEvents(events: {beat: Beat; startFrame: number; endFrame: number}[]): CrowdEvent[] {
  const cues: CrowdEvent[] = [];
  for (const {beat, startFrame, endFrame} of events) {
    const danger = /^(alarm|siren|boom|warn_beep|thud)/.test(beat.sfx ?? '');
    const action = beat.actions?.find((a) =>
      ['knocked_down', 'jump_cheer', 'shocked', 'charge_up'].includes(a.pose),
    );
    const pose = action?.pose ?? beat.protagonistPose ?? beat.secondaryPose;
    const kind =
      danger || pose === 'knocked_down'
        ? 'danger'
        : pose === 'jump_cheer'
          ? 'celebrate'
          : pose === 'shocked' || pose === 'charge_up' || ['climax', 'twist'].includes(beat.scene)
            ? 'surprise'
            : beat.scene === 'finale' && beat.sfx === 'finale_swell'
              ? 'celebrate'
              : null;
    if (!kind) continue;
    const frame = startFrame + (danger || !action ? 0 : Math.round(action.at * (endFrame - startFrame)));
    if (cues.length && frame - cues[cues.length - 1].frame < 45) continue;
    cues.push({frame, kind, x: action ? (action.role === 'secondary' ? 2 : -2) : 0});
  }
  return cues;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const ease = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};
export function crowdAt(
  seed: string,
  cast: CastMap,
  frame: number,
  fps: number,
  events: CrowdEvent[],
  quiet = false,
  neighborhood = false,
) {
  const used = new Set(Object.values(cast).map((a) => (a?.kind === 'imported' ? a.jobId : null)));
  const available = roster.filter((a) => !used.has(a.jobId));
  const hash = Array.from(seed).reduce((v, c) => (31 * v + c.charCodeAt(0)) >>> 0, 0);
  if (!available.length) return [];
  const start = hash % available.length;
  const rotated = available.slice(start).concat(available.slice(0, start));
  const speakers = rotated.filter(a => a.group === 'chat')
    .concat(rotated.filter(a => a.group === 'auto')).slice(0, 2);
  // A lone conversation-only extra waits for a partner.
  const pair = speakers.length === 2 ? 2 : 0;
  const people = speakers.slice(0, pair).concat(rotated.filter(a =>
    a.group !== 'chat' && (!pair || !speakers.includes(a))));

  const time = frame / fps;
  const event = events.filter((e) => e.frame <= frame).at(-1);
  const direction = hash % 2 ? 1 : -1;
  // One unbroken pedestrian lane behind the shops. The loop seam is outside the plaza.
  const gap = neighborhood ? 18 : 11;
  const circuit = Math.max(78, gap * (people.length - pair));
  const turn = time + (hash % 30) / 10;
  const cycle = mod(turn, 5.8);
  return people.flatMap((avatar, i) => {
    const walking = i >= pair;
    const phase = (i * 1.73 + (hash % 11)) % 6;
    const x = walking
      ? direction * (mod(5.3 * time + (i - pair) * gap + 41 + Math.sin(phase) * 1.3, circuit) - 39)
      : neighborhood
        ? i === 0
          ? -12.8
          : -8.3
        : direction * (i === 0 ? -4.8 : -0.3);
    if (walking && Math.abs(x) > 34) return [];
    const z = neighborhood ? (walking ? -13.5 : -7.7) : walking ? -19.6 : -14.7;
    const talk = !walking && !quiet && (i === 0 ? cycle < 2.4 : cycle >= 2.85 && cycle < 5.3);
    const sinceTurn = i === 0 ? (talk ? cycle : cycle - 2.4) : talk ? cycle - 2.85 : mod(cycle - 5.3, 5.8);
    const base: PoseName = walking ? 'walk' : talk ? 'talk' : 'idle';
    const delay = Math.round((0.14 + phase * 0.055) * fps);
    const onset = (event?.frame ?? -10000) + delay;
    const age = event ? (frame - onset) / fps : Infinity;
    const duration = 1.2 + phase * 0.12;
    const attention = ease(age / 0.26) * ease((duration - age) / 0.42);
    const reacting = age >= 0 && age < duration - 0.32;
    const happy = event?.kind === 'celebrate';
    const response: PoseName = happy ? (i ? 'wave' : 'jump_cheer') : i ? 'shocked' : 'hesitate';
    const pose = reacting && !walking ? response : base;
    const face: FaceExpression = reacting
      ? happy
        ? 'happy'
        : event?.kind === 'danger'
          ? 'scared'
          : 'shocked'
      : quiet || walking || !talk
        ? 'focused'
        : 'happy';
    const normalYaw = walking ? (direction * Math.PI) / 2 : (neighborhood ? 1 : direction) * (i ? -1 : 1) * 1.13;
    const target = Math.atan2((event?.x ?? 0) - x, -5.6 - z);
    const delta = target - normalYaw;
    const yaw = normalYaw + attention * delta * (walking ? 0.15 : 0.74);
    const gaze = attention * Math.max(-0.68, Math.min(0.68, delta * (walking ? 0.66 : 0.26)));
    const previous: PoseName = reacting
      ? base
      : age >= duration - 0.32 && age < duration
        ? response
        : talk
          ? 'idle'
          : 'talk';
    const poseStartFrame = reacting
      ? onset
      : age >= duration - 0.32 && age < duration
        ? onset + Math.round((duration - 0.32) * fps)
        : frame - Math.round(sinceTurn * fps);
    return [
      {
        avatar,
        x,
        z,
        yaw,
        pose,
        face,
        gaze,
        phase,
        poseStartFrame,
        prevPose: walking || (quiet && !reacting) ? undefined : previous,
        speaking: talk && !reacting,
        pitch: (!walking && !talk ? 0.065 * Math.sin(time * 5 + phase) : 0) - attention * 0.08,
      },
    ];
  });
}
