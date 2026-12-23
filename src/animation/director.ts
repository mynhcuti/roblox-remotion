import {directBeat, inferFaceExpression, type Action, type FaceExpression, type MotionCue, type Role} from './acting';
import type {PoseName} from './poses';
import type {UniversalBeatSpec, UniversalBeatTiming, UniversalShotSpec} from '../scenes/UniversalShort';
import type {CameraShotType} from '../camera/playerCamera';

function inferGuestCueFromText(text?: string): {pose?: PoseName; face?: FaceExpression} {
  if (!text) return {};
  const s = text.toLowerCase();
  if (/ngồi|sit|desk|bàn|ghế/.test(s)) return {pose: 'sit_desk', face: 'focused'};
  if (/quỳ|kneel|cúi|nhặt|soi/.test(s)) return {pose: 'kneel_inspect', face: 'focused'};
  if (/chạy|run|lao|đuổi/.test(s)) return {pose: 'run', face: 'scared'};
  if (/đi|bước|walk|tiến/.test(s)) return {pose: 'walk', face: 'focused'};
  if (/giơ|cầm|đưa|hold|trao|ảnh|máy/.test(s)) return {pose: 'hold_two_hands', face: 'focused'};
  if (/chỉ|point|kêu/.test(s)) return {pose: 'point', face: 'angry'};
  if (/vẫy|wave|chào|cười/.test(s)) return {pose: 'wave', face: 'happy'};
  if (/sợ|run|lùi|cower|trốn|hoảng/.test(s)) return {pose: 'cower', face: 'scared'};
  if (/giật|sốc|shock|hét|kinh/.test(s)) return {pose: 'shocked', face: 'shocked'};
  if (/cúi|nghiêng|lean|thì thầm/.test(s)) return {pose: 'lean_forward', face: 'focused'};
  if (/nói|hỏi|đáp|talk|whisper/.test(s)) return {pose: 'talk', face: 'focused'};
  return {};
}

const roles: Role[] = ['protagonist', 'secondary'];
export function directStory(
  beats: UniversalBeatSpec[],
  timings: UniversalBeatTiming[],
  authored: UniversalShotSpec[],
  genre: string,
  fps: number,
  duration: number,
  duo: boolean,
  extended = duration >= fps * 120,
) {
  const tracks: Record<Role, MotionCue[]> = {protagonist: [], secondary: []};
  const planned: UniversalShotSpec[] = [];
  const events = beats.map((beat, i) => {
    const timing = timings.find((v) => v.id === beat.id) ?? timings[i];
    return {
      beat,
      startFrame: timing?.startFrame ?? Math.round((i * duration) / beats.length),
      endFrame: timing?.endFrame ?? Math.round(((i + 1) * duration) / beats.length),
    };
  });
  for (const [index, {beat, startFrame, endFrame}] of events.entries()) {
    const span = Math.max(1, endFrame - startFrame);
    const hasAuthoredActions = Array.isArray(beat.actions) && beat.actions.length > 0;
    const actions = [...(hasAuthoredActions ? beat.actions! : directBeat(beat, genre))].sort((a, b) => a.at - b.at);
    const guestHint = inferGuestCueFromText((beat as {guestAction?: string}).guestAction);
    if (!hasAuthoredActions && guestHint.pose) {
      const secAction = actions.find((a) => a.role === 'secondary');
      if (secAction) {
        secAction.pose = guestHint.pose;
        if (guestHint.face) secAction.face = guestHint.face;
      } else if (duo) {
        actions.push({role: 'secondary', at: 0, pose: guestHint.pose, face: guestHint.face ?? 'focused'});
      }
    }
    const actor = beat.speaker !== 'protagonist' && beat.speaker !== 'narrator' ? 'secondary' : 'protagonist';
    const listener = actor === 'protagonist' ? 'secondary' : 'protagonist';
    // Enable smart reaction & angle sub-shot pacing for all Shorts (not just >=120s episodes)
    const automatic = !beat.manualActions && !beat.cameraType;
    const emphasis = /[!?]|but |suddenly|instead|wrong|heard|turn|bỗng|nhưng|đột nhiên|phát hiện/i.test(beat.text);
    if (automatic) {
      // Break up a long wait with a glance, an answer or a change of focus.
      // Leave authored tracks and the contact interval of one-shot clips intact.
      const lead = actions.find((a) => a.role === actor);
      const quiet = beat.scene === 'twist' || beat.scene === 'climax' || genre === 'rules_horror';
      const side = actor === 'protagonist' ? 1 : -1;
      const response = actions.find((a) => a.role === listener && a.at > 0);
      if (response && response.pose === 'glance_turn' && lead?.prop) {
        response.pose = 'hesitate';
        response.face = emphasis ? 'shocked' : 'focused';
      }
      if (lead && span > fps * 2.4 && !lead.clipId && !['walk', 'run'].includes(lead.pose)) {
        const pivot = beat.text.search(/[,;—]|\b(?:but|then|until|when)\b/i);
        const at = pivot > 0 ? Math.max(0.27, Math.min(0.43, pivot / beat.text.length)) : 0.32;
        if (!actions.some((a) => a.role === actor && Math.abs(a.at - at) * span < fps * 0.32)) {
          actions.push({
            role: actor,
            at,
            pose: lead.prop
              ? 'count_up'
              : emphasis
                ? 'point'
                : quiet
                  ? 'hesitate'
                  : lead.pose === 'talk'
                    ? 'glance_turn'
                    : 'talk',
            face: quiet ? 'focused' : lead.face,
            prop: lead.prop,
            gaze: -side * 0.22,
          });
        }
      }
      if (lead && span > fps * 3.6 && !actions.some((a) => a.at > 0.7)) {
        actions.push({
          at: 0.8,
          role: duo ? listener : actor,
          pose: emphasis ? 'shocked' : 'glance_turn',
          face: emphasis ? 'shocked' : quiet ? 'scared' : 'focused',
          gaze: duo ? -side * 0.28 : side * 0.24,
          prop: duo ? undefined : lead.prop,
          camera: duo ? 'two_shot' : 'medium_34',
        });
      }
      actions.sort((a, b) => a.at - b.at);
    }
    const startOf = (a: Action) => startFrame + Math.min(span - 1, Math.round(span * Math.max(0, a.at)));
    const location = beat.location ?? 'town_day';
    function shot(frame: number, cameraType: CameraShotType) {
      const last = planned[planned.length - 1];
      if (
        last &&
        location === last.location &&
        (cameraType === last.cameraType ||
          frame - last.startSec * fps <
            fps * (extended ? (frame < fps * 5 || beat.scene === 'climax' || emphasis ? 0.76 : 1.08) : 0.82) ||
          duration - frame < fps * 0.45)
      )
        return;
      if (last) last.endSec = frame / fps;
      planned.push({
        id: 'auto-' + frame,
        startSec: last ? frame / fps : 0,
        endSec: duration / fps,
        location,
        cameraType,
      });
    }
    const lead = actions.find((a) => a.role === actor);
    const camera =
      beat.cameraType ??
      (lead?.pose === 'run' || lead?.pose === 'walk'
        ? 'player_follow'
        : beat.scene === 'finale'
          ? 'finale_pullback'
          : beat.scene === 'twist'
            ? 'reveal_close'
            : actor === 'secondary'
              ? 'secondary_mcu'
              : lead?.prop
                ? 'medium_34'
                : lead?.face === 'shocked' || lead?.face === 'angry'
                  ? 'speaker_mcu'
                  : duo && planned.length && lead?.pose === 'glance_turn'
                    ? 'two_shot'
                    : 'medium_34');
    const previous = planned.at(-1);
    const lastLead = tracks[actor].at(-1);
    const changed =
      lead && (lead.pose !== lastLead?.pose || lead.prop !== lastLead?.prop || lead.face !== lastLead?.face);
    const newSpeaker = index > 0 && beat.speaker !== events[index - 1].beat.speaker;
    const focus = actor === 'secondary' ? 'secondary_mcu' : 'speaker_mcu';
    const opening =
      automatic && previous?.cameraType === camera && (changed || newSpeaker) && camera !== 'player_follow'
        ? emphasis || lead?.prop
          ? focus
          : duo
            ? camera === 'two_shot'
              ? 'medium_34'
              : 'two_shot'
            : 'speaker_mcu'
        : camera;
    const establish = automatic && previous && previous.location !== location;
    const setup = establish
      ? 'wide_push'
      : automatic && newSpeaker && actor === 'protagonist' && camera === 'medium_34' && !emphasis && !lead?.prop && duo
        ? 'over_shoulder'
        : opening;
    shot(startFrame, actions.find((a) => a.at === 0 && a.camera)?.camera ?? setup);
    for (const action of actions) {
      if (!duo && action.role === 'secondary') continue;
      const frame = startOf(action);
      const track = tracks[action.role];
      const prev = track[track.length - 1];
      if (!beat.manualActions && action.at > 0 && (endFrame - frame < 5 || (prev && frame - prev.frame < 9))) continue;
      const pose = beat[action.role === 'protagonist' ? 'protagonistPose' : 'secondaryPose'];
      const clipId = beat[action.role === 'protagonist' ? 'protagonistClip' : 'secondaryClip'];
      if ((pose || clipId) && action.at > 0 && !beat.manualActions) continue;
      if (action.at > 0) {
        if (action.camera) shot(frame, action.camera);
        else if (duo && action.role !== actor && !beat.manualActions) {
          const current = planned[planned.length - 1];
          const hold = frame / fps - current.startSec;
          if (
            hold > (automatic ? (emphasis ? 0.85 : 1.32) : 2.25) &&
            (action.pose !== prev?.pose || action.face !== prev?.face)
          )
            shot(frame, action.role === 'secondary' ? 'secondary_mcu' : 'speaker_mcu');
        } else if (automatic && action.role === actor && prev && prev.pose !== action.pose) {
          const current = planned[planned.length - 1];
          const hold = frame / fps - current.startSec;
          if (hold > 1.5 || (hold > 1 && emphasis)) {
            const moving = action.pose === 'run' || action.pose === 'walk' || action.pose === 'jump_cheer';
            shot(
              frame,
              moving
                ? 'player_follow'
                : current.cameraType === focus
                  ? duo
                    ? 'two_shot'
                    : 'medium_34'
                  : action.prop || emphasis || !duo
                    ? focus
                    : current.cameraType === 'two_shot'
                      ? focus
                      : 'two_shot',
            );
          }
        }
      }
      const override = !beat.manualActions && (pose || clipId);
      const cue: MotionCue = {
        frame,
        pose: override ? (pose ?? 'idle') : action.pose,
        clipId: override ? clipId : action.clipId,
        face: override ? inferFaceExpression(pose ?? 'idle', beat.scene, clipId) : action.face,
        prop: override ? undefined : action.prop,
        gaze: action.gaze,
      };
      if (prev && prev.frame === frame) track.pop();
      else if (
        prev &&
        !beat.manualActions &&
        !cue.clipId &&
        !prev.clipId &&
        prev.pose === cue.pose &&
        prev.face === cue.face &&
        prev.gaze === cue.gaze &&
        prev.prop === cue.prop
      )
        continue;
      track.push(cue);
    }
  }
  for (const role of roles) {
    let track = tracks[role];
    for (const shot of authored) {
      const pose = role === 'protagonist' ? shot.protagonistPose : shot.secondaryPose;
      const clipId = role === 'protagonist' ? shot.protagonistClip : shot.secondaryClip;
      if (!pose && !clipId) continue;
      const frame = Math.round(shot.startSec * fps),
        end = Math.round(shot.endSec * fps);
      // Preserve authored clips for their full window. A pose is an opening
      // keyframe and allows subsequent dialogue reactions within that shot.
      const resume = track.filter((c) => c.frame < end).pop();
      track = track.filter((c) => (clipId ? c.frame < frame || c.frame >= end : c.frame !== frame));
      track.push({frame, pose: pose ?? 'idle', clipId, face: inferFaceExpression(pose ?? 'idle', undefined, clipId)});
      if (clipId && resume && end < duration && !track.some((c) => c.frame === end))
        track.push({...resume, frame: end});
      track.sort((a, b) => a.frame - b.frame);
    }
    if (!track.length || track[0].frame > 0) track.unshift({frame: 0, pose: 'idle'});
    tracks[role] = track;
  }
  return {tracks, events, shots: authored.length ? authored : planned};
}

// Travel in depth only so staging's horizontal clearance is preserved.
// For each move the actor eases into a new mark and stays there until the next.
export function depthAt(track: MotionCue[], frame: number, fps: number) {
  let z = 0;
  for (let i = 0; i < track.length; i++) {
    const cue = track[i];
    if (cue.frame > frame) break;
    if (cue.pose !== 'walk' && cue.pose !== 'run') continue;
    const span = Math.max(1, (track[i + 1]?.frame ?? cue.frame + fps * 1.5) - cue.frame);
    const amount = Math.min(1.55, (span / fps) * (cue.pose === 'run' ? 2 : 1));
    const t = Math.min(1, (frame - cue.frame) / span);
    z += (z > 0.45 ? -1 : 1) * amount * t * t * (3 - 2 * t);
  }
  return z;
}
