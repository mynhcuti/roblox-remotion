import React, {useLayoutEffect} from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import cuesData from '../../public/kokoro-cues.json';
import {RobloxTown, type TownMood} from '../scene/RobloxTown';
import {CastCharacter} from '../components/CastCharacter';
import {
  CardboardSmileSign,
  RedDogCollarProp,
  ScannerBeamProp,
  SmileStatusBadge,
  SteelBeamProp,
} from '../components/RuleProps';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';

export const SMILE_LAW_DURATION = cuesData.durationInFrames;
const CAPTIONS = cuesData.captions as CaptionCue[];

export type SmileLawShortProps = {
  castMap?: CastMap;
  [key: string]: unknown;
};

interface ShotCamera {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const CameraController: React.FC<ShotCamera> = ({pos, lookAt, fov}) => {
  const {camera, gl, scene} = useThree();
  useLayoutEffect(() => {
    camera.position.set(pos[0], pos[1], pos[2]);
    if ('fov' in camera && typeof camera.fov === 'number') {
      (camera as {fov: number}).fov = fov;
    }
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
  }, [camera, gl, scene, pos[0], pos[1], pos[2], lookAt[0], lookAt[1], lookAt[2], fov]);
  return null;
};

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

export const SmileLawShort: React.FC<SmileLawShortProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  let mood: TownMood = 'day';
  if (frame >= 166 && frame < 245) mood = 'alert';
  else if (frame >= 668 && frame < 1095) mood = 'warning';
  else if (frame >= 1095 && frame < 1536) mood = 'alert';
  else if (frame >= 1536) mood = 'golden';

  // Wide, clean 9:16 framing so all characters + badges + town landmarks stay unclipped!
  let cam: ShotCamera = {pos: [0, 5.5, 11], lookAt: [0, 4.2, -9.5], fov: 48};

  if (frame < 245) {
    // Scene 1: Hook — City Hall + giant LAW #1 billboard + Mayor + 2 Police Officers
    const t = frame / 245;
    cam = {
      pos: [Math.sin(t * Math.PI) * 0.7, lerp(6.2, 5.2, t), lerp(11.0, 6.8, t)],
      lookAt: [0, lerp(5.4, 4.6, t), -10.5],
      fov: 50,
    };
  } else if (frame < 445) {
    // Scene 2A: Hospital — Doctor, Patient & Worker with Steel Beam (all 3 clearly visible)
    const t = (frame - 245) / 200;
    cam = {
      pos: [lerp(-16.0, -12.6, t), 4.4, 9.8],
      lookAt: [lerp(-15.2, -13.2, t), 3.4, -6.2],
      fov: 48,
    };
  } else if (frame < 668) {
    // Scene 2B: Schoolkids on south sidewalk (facing -Z toward camera)
    const t = (frame - 445) / 223;
    cam = {
      pos: [lerp(-13.8, -15.2, t), 4.0, -7.8],
      lookAt: [-14.5, 3.2, 6.2],
      fov: 48,
    };
  } else if (frame < 993) {
    // Scene 3: Personal Stakes — Hero & Leo walking along north sidewalk (clear unobstructed shot)
    const t = (frame - 668) / 325;
    const walkX = lerp(-9.5, -2.5, t);
    cam = {
      pos: [walkX + 0.2, 4.0, 7.8],
      lookAt: [walkX, 3.2, -6.0],
      fov: 48,
    };
  } else if (frame < 1282) {
    // Scene 4: Climax — Leo trips, red collar drops, Police sprint in!
    const t = (frame - 993) / 289;
    const shake = frame >= 1095 && frame < 1135 ? Math.sin(frame * 1.9) * 0.16 : 0;
    cam = {
      pos: [shake, lerp(4.8, 4.4, t), lerp(9.2, 7.6, t)],
      lookAt: [0, 3.0, -6.2],
      fov: 48,
    };
  } else if (frame < 1536) {
    // Scene 5: Twist — Furious Mayor triggers scanner on HIMSELF!
    const t = (frame - 1282) / 254;
    const shake = frame >= 1408 && frame < 1450 ? Math.sin(frame * 2.2) * 0.2 : 0;
    cam = {
      pos: [lerp(0.6, 0.2, t) + shake, lerp(4.4, 4.8, t), lerp(7.8, 6.4, t)],
      lookAt: [0.0, lerp(3.4, 3.8, t), -6.8],
      fov: 48,
    };
  } else {
    // Scene 6: Finale — Golden wide shot, Mayor arrested on right, town cheering center/left!
    const t = (frame - 1536) / Math.max(1, SMILE_LAW_DURATION - 1536);
    cam = {
      pos: [lerp(0.6, 0.2, t), lerp(5.2, 6.0, t), lerp(10.8, 12.8, t)],
      lookAt: [0.4, 3.4, -6.2],
      fov: 50,
    };
  }

  const stakesT = Math.max(0, Math.min(1, (frame - 668) / 325));
  const stakesWalkX = lerp(-9.5, -2.5, stakesT);
  const leoYellowFlicker = frame >= 780 && Math.floor(frame / 6) % 2 === 0;

  const policeSprintT = interpolate(frame, [1185, 1255], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const mayorStormT = interpolate(frame, [1282, 1365], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const mayorMarchX = interpolate(frame, [1536, 1740], [3.6, 9.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const leoTripTilt =
    frame >= 994 && frame < 1070
      ? interpolate(frame, [994, 1045, 1070], [0, 0.42, 0.12], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  return (
    <AbsoluteFill style={{backgroundColor: '#87cefa'}}>
      <Audio src={staticFile('soundtrack.wav')} />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        camera={{position: cam.pos, fov: cam.fov}}
        gl={{antialias: true}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />
        <RobloxTown mood={mood} />

        {/* ==================== SCENE 1: HOOK (0..244) ==================== */}
        {frame < 245 && (
          <group>
            <CastCharacter
              roleName="Thị trưởng (mayor)"
              castRef={castMap?.mayor ?? null}
              pose={frame < 166 ? 'talk' : 'point'}
              position={[0, 1.0, -9.8]}
            />
            <CastCharacter
              roleName="Cảnh sát 1 (officer_1)"
              castRef={castMap?.officer_1 ?? null}
              pose={frame < 166 ? 'idle' : 'point'}
              position={[-2.9, 0.2, -7.2]}
              rotation={[0, 0.2, 0]}
            />
            <CastCharacter
              roleName="Cảnh sát 2 (officer_2)"
              castRef={castMap?.officer_2 ?? null}
              pose={frame < 166 ? 'idle' : 'point'}
              phaseOffset={0.4}
              position={[2.9, 0.2, -7.2]}
              rotation={[0, -0.2, 0]}
            />
          </group>
        )}

        {/* ==================== SCENE 2A: WORLD — HOSPITAL & WORKER (245..444) ==================== */}
        {frame >= 245 && frame < 445 && (
          <group>
            <CastCharacter
              roleName="Người dân 1 (citizen_1)"
              castRef={castMap?.citizen_1 ?? null}
              pose="talk"
              position={[-17.2, 0.2, -6.2]}
              rotation={[0, 0.16, 0]}
            />
            <SmileStatusBadge position={[-17.2, 6.75, -6.2]} status="ok" />

            <CastCharacter
              roleName="Người dân 2 (citizen_2)"
              castRef={castMap?.citizen_2 ?? null}
              pose="idle"
              phaseOffset={0.3}
              position={[-14.2, 0.2, -6.2]}
            />
            <SmileStatusBadge position={[-14.2, 6.75, -6.2]} status="ok" />

            <CastCharacter
              roleName="Người dân 3 (citizen_3)"
              castRef={castMap?.citizen_3 ?? null}
              pose="shocked"
              position={[-11.2, 0.2, -6.2]}
              rotation={[0, -0.16, 0]}
            />
            <SteelBeamProp position={[-11.2, 5.75, -6.0]} />
            <SmileStatusBadge position={[-11.2, 6.95, -6.2]} status="ok" />
          </group>
        )}

        {/* ==================== SCENE 2B: WORLD — SCHOOLKIDS WITH CARDBOARD SMILE (445..667) ==================== */}
        {frame >= 445 && frame < 668 && (
          <group>
            <CastCharacter
              roleName="Người dân 1 (citizen_1)"
              castRef={castMap?.citizen_1 ?? null}
              pose="walk"
              position={[-16.1, 0.2, 6.2]}
              rotation={[0, Math.PI - 0.1, 0]}
            />
            <CardboardSmileSign position={[-16.1, 4.78, 5.45]} rotY={Math.PI} />
            <SmileStatusBadge position={[-16.1, 6.85, 6.2]} status="ok" rotY={Math.PI} />

            <CastCharacter
              roleName="Người dân 2 (citizen_2)"
              castRef={castMap?.citizen_2 ?? null}
              pose="wave"
              phaseOffset={0.5}
              position={[-12.9, 0.2, 6.2]}
              rotation={[0, Math.PI + 0.1, 0]}
            />
            <SmileStatusBadge position={[-12.9, 6.85, 6.2]} status="ok" rotY={Math.PI} />
          </group>
        )}

        {/* ==================== SCENE 3: PERSONAL STAKES — HERO & LEO (668..992) ==================== */}
        {frame >= 668 && frame < 993 && (
          <group>
            <CastCharacter
              roleName="Nhân vật chính (hero)"
              castRef={castMap?.hero ?? null}
              pose={frame >= 887 ? 'talk' : 'walk'}
              position={[stakesWalkX - 1.55, 0.2, -6.0]}
              rotation={[0, 0.22, 0]}
            />
            <SmileStatusBadge position={[stakesWalkX - 1.55, 6.75, -6.0]} status="ok" />

            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose="walk"
              phaseOffset={0.5}
              position={[stakesWalkX + 1.55, 0.2, -6.0]}
              rotation={[0, -0.16, 0]}
            />
            <SmileStatusBadge
              position={[stakesWalkX + 1.55, 6.75, -6.0]}
              status={leoYellowFlicker ? 'warning' : 'ok'}
              label={leoYellowFlicker ? 'FADING... 1s!' : 'SMILE OK ✓'}
            />
          </group>
        )}

        {/* ==================== SCENE 4: CLIMAX — CURB TRIP & SIRENS (993..1281) ==================== */}
        {frame >= 993 && frame < 1282 && (
          <group>
            <CastCharacter
              roleName="Thị trưởng (mayor)"
              castRef={castMap?.mayor ?? null}
              pose={frame < 1095 ? 'talk' : 'point'}
              position={[0, 1.0, -9.8]}
            />

            <CastCharacter
              roleName="Nhân vật chính (hero)"
              castRef={castMap?.hero ?? null}
              pose={frame < 1095 ? 'idle' : 'shocked'}
              position={[-2.7, 0.2, -5.8]}
              rotation={[0, 0.35, 0]}
            />

            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose={frame < 1095 ? 'walk' : 'shocked'}
              position={[0.2, 0.2, -5.8]}
              rotation={[leoTripTilt, 0, 0]}
            />
            {frame >= 1040 && <RedDogCollarProp position={[0.25, 0.22, -4.45]} />}

            {frame >= 1095 && (
              <>
                <ScannerBeamProp position={[0.2, 0.2, -5.8]} />
                <SmileStatusBadge position={[0.2, 6.85, -5.8]} status="alert" />
              </>
            )}

            {frame >= 1170 && (
              <>
                <CastCharacter
                  roleName="Cảnh sát 1 (officer_1)"
                  castRef={castMap?.officer_1 ?? null}
                  pose={policeSprintT < 0.95 ? 'run' : 'point'}
                  position={[lerp(8.5, 2.8, policeSprintT), 0.2, -5.4]}
                  rotation={[0, -0.65, 0]}
                />
                <CastCharacter
                  roleName="Cảnh sát 2 (officer_2)"
                  castRef={castMap?.officer_2 ?? null}
                  pose={policeSprintT < 0.95 ? 'run' : 'point'}
                  phaseOffset={0.35}
                  position={[lerp(-9.0, -4.6, policeSprintT), 0.2, -4.6]}
                  rotation={[0, 0.75, 0]}
                />
              </>
            )}
          </group>
        )}

        {/* ==================== SCENE 5: TWIST — MAYOR TRIGGERS SCANNER ON HIMSELF! (1282..1535) ==================== */}
        {frame >= 1282 && frame < 1536 && (
          <group>
            <CastCharacter
              roleName="Thị trưởng (mayor)"
              castRef={castMap?.mayor ?? null}
              pose={frame < 1365 ? 'run' : frame < 1408 ? 'point' : 'shocked'}
              position={[1.3, lerp(1.0, 0.2, mayorStormT), lerp(-9.5, -6.8, mayorStormT)]}
              rotation={[0, -0.28, 0]}
            />
            {frame >= 1408 && (
              <>
                <ScannerBeamProp position={[1.3, 0.2, -6.8]} />
                <SmileStatusBadge
                  position={[1.3, 6.9, -6.8]}
                  status="alert"
                  label="FROWN DETECTED!"
                />
              </>
            )}

            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose={frame < 1408 ? 'shocked' : 'idle'}
              position={[-1.7, 0.2, -6.2]}
              rotation={[0, 0.35, 0]}
            />
            {frame >= 1430 && (
              <SmileStatusBadge position={[-1.7, 6.8, -6.2]} status="ok" label="SMILE OK ✓" />
            )}

            <CastCharacter
              roleName="Cảnh sát 1 (officer_1)"
              castRef={castMap?.officer_1 ?? null}
              pose="point"
              position={[3.6, 0.2, -6.0]}
              rotation={[0, frame < 1445 ? -0.75 : -1.15, 0]}
            />
          </group>
        )}

        {/* ==================== SCENE 6: FINALE — MAYOR ARRESTED, TOWN LAUGHS FOR REAL! (1536..1766) ==================== */}
        {frame >= 1536 && (
          <group>
            <CastCharacter
              roleName="Thị trưởng (mayor)"
              castRef={castMap?.mayor ?? null}
              pose="walk"
              position={[mayorMarchX, 0.2, -8.4]}
              rotation={[0, Math.PI / 2, 0]}
            />
            <SmileStatusBadge
              position={[mayorMarchX, 6.85, -8.4]}
              status="alert"
              label="ARRESTED!"
            />
            <CastCharacter
              roleName="Cảnh sát 1 (officer_1)"
              castRef={castMap?.officer_1 ?? null}
              pose="walk"
              phaseOffset={0.3}
              position={[mayorMarchX - 1.8, 0.2, -8.2]}
              rotation={[0, Math.PI / 2, 0]}
            />

            <CastCharacter
              roleName="Nhân vật chính (hero)"
              castRef={castMap?.hero ?? null}
              pose="talk"
              position={[-3.0, 0.2, -5.0]}
              rotation={[0, 0.16, 0]}
            />
            <SmileStatusBadge position={[-3.0, 6.8, -5.0]} status="real" />

            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose="wave"
              phaseOffset={0.4}
              position={[-0.2, 0.2, -4.8]}
            />
            <SmileStatusBadge position={[-0.2, 6.8, -4.8]} status="real" />

            <CastCharacter
              roleName="Người dân 1 (citizen_1)"
              castRef={castMap?.citizen_1 ?? null}
              pose="talk"
              phaseOffset={0.2}
              position={[2.7, 0.2, -4.6]}
              rotation={[0, -0.2, 0]}
            />
            <SmileStatusBadge position={[2.7, 6.8, -4.6]} status="real" />
          </group>
        )}
      </ThreeCanvas>

      {/* Clean Word-by-Word Shorts Captions */}
      <ShortsHUD captions={CAPTIONS} />
    </AbsoluteFill>
  );
};
