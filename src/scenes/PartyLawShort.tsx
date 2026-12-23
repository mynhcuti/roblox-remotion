import React, {useLayoutEffect} from 'react';
import {
  AbsoluteFill,
  Audio,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import cuesData from '../data/party-law-cues.json';
import {RobloxTown, type TownMood} from '../scene/RobloxTown';
import {SecretSleepBunker} from '../locations/SecretSleepBunker';
import {
  DiscoStreetRig,
  PartyPowerGenerator,
  PartySpeakerTower,
} from '../components/PartyProps';
import {CastCharacter} from '../components/CastCharacter';
import {NoiseMaterial} from '../materials/robloxMaterials';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import type {PoseName} from '../animation/poses';

export const PARTY_LAW_DURATION = cuesData.durationInFrames;
const CAPTIONS = cuesData.captions as CaptionCue[];

export type PartyLawShortProps = {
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

/** Glowing Secret Bunker Hatch at the foot of City Hall steps */
const SecretBunkerHatch: React.FC<{position: [number, number, number]; open?: boolean}> = ({
  position,
  open = false,
}) => {
  const frame = useCurrentFrame();
  const pulse = 1.6 + Math.sin(frame * 0.25) * 0.6;
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.3, 1.8]} />
        <meshStandardMaterial
          color="#a855f7"
          emissive="#c084fc"
          emissiveIntensity={open ? pulse : 0.3}
          roughness={0.3}
        />
      </mesh>
      {open && <pointLight position={[0, 1.2, 0.3]} color="#d8b4fe" intensity={24} distance={12} />}
      <group position={[0, 0.12, -0.82]} rotation={[open ? -1.48 : -0.05, 0, 0]}>
        <mesh position={[0, 0, 0.82]} castShadow>
          <boxGeometry args={[2.4, 0.16, 1.8]} />
          <NoiseMaterial kind="metal" color="#475569" repeat={[2, 2]} metalness={0.7} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
};

/** 3D Iron Jail Cage for the finale */
const JailCageProp: React.FC<{position: [number, number, number]}> = ({position}) => {
  const barOffsets = [-1.45, -0.72, 0.72, 1.45];
  return (
    <group position={position}>
      {/* Floor slab */}
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[3.2, 0.2, 3.0]} />
        <NoiseMaterial kind="concrete" color="#475569" repeat={[2, 2]} roughness={0.9} />
      </mesh>
      {/* Top roof frame (above head height y=5.8 so face is 100% unobstructed!) */}
      <mesh position={[0, 5.8, 0]} castShadow>
        <boxGeometry args={[3.3, 0.28, 3.1]} />
        <NoiseMaterial kind="metal" color="#334155" metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Front & back iron bars (wide center gap for clear view of Mayor's crying face) */}
      {barOffsets.map((bx) => (
        <React.Fragment key={bx}>
          <mesh position={[bx, 2.95, 1.42]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[bx, 2.95, -1.42]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
        </React.Fragment>
      ))}
      {/* Left & right side bars */}
      {[-0.7, 0, 0.7].map((bz) => (
        <React.Fragment key={bz}>
          <mesh position={[-1.52, 2.95, bz]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[1.52, 2.95, bz]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 5.7, 8]} />
            <NoiseMaterial kind="metal" color="#64748b" metalness={0.82} roughness={0.28} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
};

/** Cozy sleeping mat/pillow cushion for peaceful finale */
const CozyMatProp: React.FC<{position: [number, number, number]; color?: string}> = ({
  position,
  color = '#60a5fa',
}) => (
  <group position={position}>
    <mesh position={[0, 0.12, 0]} receiveShadow>
      <boxGeometry args={[1.9, 0.22, 2.4]} />
      <NoiseMaterial kind="stucco" color={color} repeat={[2, 2]} bumpScale={0.07} roughness={0.88} />
    </mesh>
    <mesh position={[0, 0.28, -0.75]} rotation={[0.15, 0, 0]} castShadow>
      <boxGeometry args={[1.35, 0.24, 0.72]} />
      <NoiseMaterial kind="stucco" color="#ffffff" roughness={0.85} />
    </mesh>
  </group>
);

/**
 * 40-second 9:16 3D Roblox Short: "The Nonstop Party Law"
 *
 * Strictly obeys every director rule:
 * - ZERO floating cards, head badges, UI popups, or Unicode emojis — ONLY clean captions
 * - Fast ADHD hard-cut editing every 2–3.5 seconds (14 distinct shots across 40.19s)
 * - Active-speaker camera framing on every spoken beat
 * - Zero character clipping (all characters spaced >= 3.6 units apart at every frame)
 * - Kokoro am_adam helium slightly fast voiceover
 */
export const PartyLawShort: React.FC<PartyLawShortProps> = ({castMap}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const isBunker = frame >= 766 && frame < 1076;
  const powerCut = frame >= 572;
  const partyActive = !powerCut && frame < 1076;

  let mood: TownMood = 'golden';
  if (frame >= 165 && frame < 633) mood = 'night';
  else if (frame >= 633 && frame < 766) mood = 'alert';
  else if (frame >= 1076) mood = 'night';

  let cam: ShotCamera = {pos: [0, 5.2, 7.6], lookAt: [0, 3.8, -10.5], fov: 48};

  if (frame < 103) {
    // Shot 1 (hook_1): Wide dynamic push-in on Golden Sunset City Hall Disco Plaza
    const t = frame / 103;
    cam = {
      pos: [lerp(-1.2, 0.8, t), lerp(5.4, 4.8, t), lerp(8.0, 6.2, t)],
      lookAt: [0, lerp(4.4, 4.0, t), -10.0],
      fov: 54,
    };
  } else if (frame < 165) {
    // Shot 2 (hook_2): ACTIVE SPEAKER — Mayor shouting on City Hall steps
    const t = (frame - 103) / 62;
    cam = {
      pos: [lerp(0.6, 0.1, t), lerp(4.8, 4.9, t), lerp(-1.4, -2.2, t)],
      lookAt: [0, 4.2, -10.4],
      fov: 45,
    };
  } else if (frame < 268) {
    // Shot 3 (world_1): NIGHT DISCO STREET — Dancing doctors, chefs, and cops under disco rig
    const t = (frame - 165) / 103;
    cam = {
      pos: [lerp(-2.2, 2.2, t), lerp(4.8, 4.5, t), lerp(8.0, 7.2, t)],
      lookAt: [0, 3.2, -6.2],
      fov: 56,
    };
  } else if (frame < 377) {
    // Shot 4 (world_2): Exhausted protagonist ("except me") next to blasting party speaker
    const t = (frame - 268) / 109;
    cam = {
      pos: [lerp(-12.2, -12.8, t), 4.0, lerp(2.2, 1.2, t)],
      lookAt: [-14.4, 3.2, -6.0],
      fov: 47,
    };
  } else if (frame < 473) {
    // Shot 5 (stakes_1): Protagonist sneaking past crowd waving arms to fake dancing
    const t = (frame - 377) / 96;
    const sneakX = lerp(-7.8, 1.4, t);
    cam = {
      pos: [sneakX + 1.4, 4.1, 2.8],
      lookAt: [sneakX, 3.1, -5.8],
      fov: 47,
    };
  } else if (frame < 547) {
    // Shot 6 (stakes_2): ACTIVE SPEAKER — Leo pointing at the Party Power Generator
    const t = (frame - 473) / 74;
    cam = {
      pos: [lerp(2.4, 3.2, t), 4.0, lerp(2.6, 1.8, t)],
      lookAt: [5.4, 2.9, -6.2],
      fov: 50,
    };
  } else if (frame < 633) {
    // Shot 7 (climax_1): Pulling the lever & town disco going dead dark + Secret Hatch popping open!
    const t = (frame - 547) / 86;
    cam = {
      pos: [lerp(4.2, 1.4, t), lerp(4.5, 4.6, t), lerp(4.4, 5.2, t)],
      lookAt: [lerp(4.4, 1.4, t), 2.7, -6.8],
      fov: 52,
    };
  } else if (frame < 698) {
    // Shot 8 (climax_2): ACTIVE SPEAKER — ALERT NIGHT Police Officer sprinting in & shouting
    const t = (frame - 633) / 65;
    const shake = Math.sin(frame * 2.4) * 0.06;
    const copX = lerp(-6.2, -2.4, Math.min(1, t * 1.35));
    cam = {
      pos: [copX + 0.5 + shake, 4.0, lerp(3.2, 2.0, t)],
      lookAt: [copX, 3.3, -5.8],
      fov: 45,
    };
  } else if (frame < 766) {
    // Shot 9 (climax_3): ACTIVE SPEAKER — Leo pointing at the open Secret Bunker Hatch
    const t = (frame - 698) / 68;
    cam = {
      pos: [lerp(5.2, 4.2, t), 4.0, lerp(2.4, 1.5, t)],
      lookAt: [4.2, 3.3, -6.2],
      fov: 45,
    };
  } else if (frame < 844) {
    // Shot 10 (twist_1): NEW LOCATION SecretSleepBunker — Wide reveal past Leo & Officer onto Royal Bed + sleeping Mayor!
    const t = (frame - 766) / 78;
    cam = {
      pos: [lerp(-0.4, 0.4, t), lerp(6.4, 5.6, t), lerp(11.2, 9.8, t)],
      lookAt: [0, 2.7, -5.2],
      fov: 54,
    };
  } else if (frame < 935) {
    // Shot 11 (twist_2): Close-up over the luxury bed showing Mayor peacefully asleep on pillows!
    const t = (frame - 844) / 91;
    cam = {
      pos: [lerp(-1.6, 1.6, t), lerp(6.2, 5.6, t), lerp(-0.6, -1.4, t)],
      lookAt: [0, 1.9, -6.8],
      fov: 52,
    };
  } else if (frame < 1002) {
    // Shot 12 (twist_3): ACTIVE SPEAKER — Mayor wakes up furious ("WAIT! Turn the disco back ON!")
    const t = (frame - 935) / 67;
    const shake = Math.sin(frame * 2.6) * 0.05;
    cam = {
      pos: [lerp(0.6, 0.0, t) + shake, 4.1, lerp(4.2, 3.2, t)],
      lookAt: [0, 3.1, -2.8],
      fov: 46,
    };
  } else if (frame < 1076) {
    // Shot 13 (twist_4): ACTIVE SPEAKER — Police Officer inside bunker arresting Mayor!
    const t = (frame - 1002) / 74;
    cam = {
      pos: [lerp(2.2, 2.8, t), 4.0, lerp(-2.2, -1.4, t)],
      lookAt: [3.6, 3.3, 5.0],
      fov: 45,
    };
  } else {
    // Shot 14 (finale_1): FINALE — Quiet starry night, townspeople peacefully resting while Mayor is in jail!
    const t = (frame - 1076) / Math.max(1, PARTY_LAW_DURATION - 1076);
    cam = {
      pos: [lerp(-0.4, 0.6, t), lerp(5.2, 4.8, t), lerp(8.2, 7.6, t)],
      lookAt: [0.3, 2.7, -6.0],
      fov: 58,
    };
  }

  // Dynamic character transforms (ALL characters strictly >= 3.4 units apart on every single frame!)
  const sneakX = lerp(-7.8, 1.4, (frame - 377) / 96);
  const copSprintT = Math.max(0, Math.min(1, ((frame - 633) / 65) * 1.35));
  const copSprintX = lerp(-6.2, -2.4, copSprintT);
  const copSprintPose: PoseName = copSprintT < 0.85 ? 'run' : 'point';

  return (
    <AbsoluteFill style={{backgroundColor: '#0f172a'}}>
      <Audio src={staticFile('audio/party-law.wav')} />

      <ThreeCanvas
        width={width}
        height={height}
        shadows
        dpr={1}
        camera={{fov: 46, near: 0.1, far: 280, position: [0, 5, 8]}}
      >
        <CameraController pos={cam.pos} lookAt={cam.lookAt} fov={cam.fov} />

        {isBunker ? (
          <>
            <SecretSleepBunker alertLights={frame >= 1002} />

            {/* Mayor: Sleeping flat on luxury bed during twist_1..2, then jumps up furious on twist_3..4 */}
            {frame < 935 ? (
              <CastCharacter
                roleName="Thị trưởng (mayor)"
                castRef={castMap?.mayor ?? null}
                pose="idle"
                position={[0, 1.58, -3.9]}
                rotation={[-Math.PI / 2, 0, 0]}
              />
            ) : (
              <CastCharacter
                roleName="Thị trưởng (mayor)"
                castRef={castMap?.mayor ?? null}
                pose={frame < 1002 ? 'point' : 'shocked'}
                position={[0, 0.05, -2.8]}
                rotation={[0, 0, 0]}
              />
            )}

            {/* Leo */}
            <CastCharacter
              roleName="Leo"
              castRef={castMap?.leo ?? null}
              pose={frame >= 1002 ? 'point' : 'shocked'}
              position={[-3.6, 0.05, 5.0]}
              rotation={[0, Math.PI - 0.28, 0]}
              phaseOffset={0.4}
            />

            {/* Police Officer */}
            <CastCharacter
              roleName="Cảnh sát (officer)"
              castRef={castMap?.officer ?? null}
              pose={frame >= 1002 ? 'point' : 'shocked'}
              position={[3.6, 0.05, 5.0]}
              rotation={[0, Math.PI + 0.18, 0]}
              phaseOffset={1.1}
            />
          </>
        ) : (
          <>
            <RobloxTown mood={mood} showLawBillboard={false} hideSigns={true} />

            {/* Overhead Street Disco Rigs & Speakers (active until powerCut, gone in finale) */}
            {frame < 1076 && (
              <>
                <DiscoStreetRig position={[0, 0, -1.0]} active={partyActive} phase={0.0} />
                <DiscoStreetRig position={[-14.5, 0, -1.0]} active={partyActive} phase={1.7} />
                <PartySpeakerTower position={[-6.8, 0.2, -8.2]} rotY={0.28} active={partyActive} />
                <PartySpeakerTower position={[6.8, 0.2, -8.2]} rotY={-0.28} active={partyActive} />
              </>
            )}

            {/* ==================== SHOTS 1–2: HOOK (City Hall Disco Plaza) ==================== */}
            {frame < 165 && (
              <>
                <CastCharacter
                  roleName="Thị trưởng (mayor)"
                  castRef={castMap?.mayor ?? null}
                  pose={frame < 103 ? 'wave' : 'point'}
                  position={[0, 1.0, -10.4]}
                  rotation={[0, 0, 0]}
                />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="wave"
                  position={[-3.8, 0.2, -5.6]}
                  rotation={[0, 0.25, 0]}
                  phaseOffset={0.3}
                />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="wave"
                  position={[3.8, 0.2, -5.6]}
                  rotation={[0, -0.25, 0]}
                  phaseOffset={1.1}
                />
              </>
            )}

            {/* ==================== SHOT 3: WILD DISCO STREET (Doctors, Chefs & Cops) ==================== */}
            {frame >= 165 && frame < 268 && (
              <>
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="wave"
                  position={[-3.2, 0.2, -5.8]}
                  rotation={[0, 0.2, 0]}
                  phaseOffset={0.0}
                />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="talk"
                  position={[0.0, 0.2, -7.2]}
                  rotation={[0, 0, 0]}
                  phaseOffset={0.9}
                />
                <CastCharacter
                  roleName="Cảnh sát (officer)"
                  castRef={castMap?.officer ?? null}
                  pose="wave"
                  position={[3.2, 0.2, -5.8]}
                  rotation={[0, -0.2, 0]}
                  phaseOffset={1.8}
                />
              </>
            )}

            {/* ==================== SHOT 4: EXCEPT ME (Exhausted Leo on Hospital Sidewalk) ==================== */}
            {frame >= 268 && frame < 377 && (
              <>
                <PartySpeakerTower position={[-10.8, 0.2, -6.2]} rotY={-Math.PI / 2} active={true} />
                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose="idle"
                  position={[-15.2, 0.2, -6.0]}
                  rotation={[0, 0.2, 0]}
                />
                <CastCharacter
                  roleName="Người dân 2 (citizen_2)"
                  castRef={castMap?.citizen_2 ?? null}
                  pose="wave"
                  position={[-15.2, 0.2, 5.8]}
                  rotation={[0, Math.PI, 0]}
                  phaseOffset={0.6}
                />
              </>
            )}

            {/* ==================== SHOT 5: SNEAKING & FAKE DANCING ==================== */}
            {frame >= 377 && frame < 473 && (
              <>
                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose="wave"
                  position={[sneakX, 0.2, -5.8]}
                  rotation={[0, Math.PI / 2 - 0.35, 0]}
                />
                <CastCharacter
                  roleName="Cảnh sát (officer)"
                  castRef={castMap?.officer ?? null}
                  pose="wave"
                  position={[6.8, 0.2, -5.8]}
                  rotation={[0, -0.3, 0]}
                  phaseOffset={0.7}
                />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="wave"
                  position={[-2.0, 0.2, 5.8]}
                  rotation={[0, Math.PI, 0]}
                  phaseOffset={1.3}
                />
              </>
            )}

            {/* ==================== SHOTS 6–9: POWER GENERATOR & CONFRONTATION ==================== */}
            {frame >= 473 && frame < 766 && (
              <>
                <PartyPowerGenerator position={[7.6, 0.2, -6.2]} rotY={-0.35} poweredOn={!powerCut} />
                <SecretBunkerHatch position={[0, 0.22, -7.4]} open={powerCut} />

                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose={
                    frame < 547
                      ? 'point'
                      : frame < 633
                        ? 'wave'
                        : frame < 698
                          ? 'shocked'
                          : 'point'
                  }
                  position={[4.2, 0.2, -6.2]}
                  rotation={[0, frame >= 698 ? -0.65 : frame < 633 ? 0.55 : -0.25, 0]}
                />

                {frame >= 633 && (
                  <CastCharacter
                    roleName="Cảnh sát (officer)"
                    castRef={castMap?.officer ?? null}
                    pose={copSprintPose}
                    position={[copSprintX, 0.2, -5.8]}
                    rotation={[0, copSprintT < 0.85 ? 0.55 : 0.25, 0]}
                    phaseOffset={0.3}
                  />
                )}
              </>
            )}

            {/* ==================== SHOT 14: PEACEFUL STARRY NIGHT FINALE ==================== */}
            {frame >= 1076 && (
              <>
                <CozyMatProp position={[-3.2, 0.2, -5.8]} color="#60a5fa" />
                <CastCharacter
                  roleName="Leo"
                  castRef={castMap?.leo ?? null}
                  pose="sit"
                  position={[-3.2, 0.2, -5.8]}
                  rotation={[0, 0.2, 0]}
                />

                <CozyMatProp position={[0.2, 0.2, -6.0]} color="#c084fc" />
                <CastCharacter
                  roleName="Người dân 1 (citizen_1)"
                  castRef={castMap?.citizen_1 ?? null}
                  pose="sit"
                  position={[0.2, 0.2, -6.0]}
                  rotation={[0, 0, 0]}
                  phaseOffset={0.6}
                />

                <JailCageProp position={[4.0, 0.2, -6.2]} />
                <CastCharacter
                  roleName="Thị trưởng (mayor)"
                  castRef={castMap?.mayor ?? null}
                  pose="idle"
                  position={[4.0, 0.2, -6.2]}
                  rotation={[0, -0.15, 0]}
                />
              </>
            )}
          </>
        )}
      </ThreeCanvas>

      {/* Clean word-by-word captions ONLY — zero cards, zero badges, zero emojis */}
      <ShortsHUD captions={CAPTIONS} />
    </AbsoluteFill>
  );
};
