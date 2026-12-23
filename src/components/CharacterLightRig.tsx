import React from 'react';

export interface CharacterLightRigProps {
  /** World-space position of the focused character (feet position; face sits ~+2.5u up) */
  targetPos: [number, number, number];
  /** World-space camera position so the key light always sits 45° off-axis and rim sits opposite camera */
  camPos: [number, number, number];
  /** Scene brightness mode: avoids double-lighting bright exteriors while sculpting faces in all shots */
  mood?: 'day' | 'sunset' | 'night' | 'indoor';
}

/**
 * Character-following 3-point Roblox face light rig (Version Six Step 3):
 * - Key light positioned 45° to the side and slightly above the face (gives 3D sculptural shading, never flat)
 * - Back/Rim light opposite the camera so head & shoulders pop cleanly off any background
 * - Short decay radius so it illuminates ONLY the hero/speaker without blowing out room ceilings
 */
export const CharacterLightRig: React.FC<CharacterLightRigProps> = ({targetPos, camPos, mood = 'day'}) => {
  const faceY = targetPos[1] + 2.55;
  const dx = camPos[0] - targetPos[0];
  const dz = camPos[2] - targetPos[2];
  const horizLen = Math.hypot(dx, dz) || 1;
  // Unit vector pointing from character toward camera
  const fx = dx / horizLen;
  const fz = dz / horizLen;
  // Rotate +45° around Y for sculptural side-key (cos45 = sin45 = 0.7071)
  const c45 = 0.7071;
  const kx = fx * c45 - fz * c45;
  const kz = fx * c45 + fz * c45;

  const keyPos: [number, number, number] = [targetPos[0] + kx * 3.4, faceY + 1.45, targetPos[2] + kz * 3.4];
  const rimPos: [number, number, number] = [targetPos[0] - fx * 2.7, faceY + 1.35, targetPos[2] - fz * 2.7];

  const isDark = mood === 'night';
  const isIndoor = mood === 'indoor';
  const keyColor = mood === 'sunset' ? '#fff4e6' : isDark ? '#e8f1ff' : '#ffffff';
  const rimColor = mood === 'sunset' ? '#ffd9a8' : '#b8dcff';

  const keyIntensity = isDark ? 14 : isIndoor ? 10 : 7.5;
  const rimIntensity = isDark ? 16 : isIndoor ? 11 : 8.5;

  // Low-angle cinematic directional Sun for dramatic long ground shadows (Brixy EEVEE style)
  const sunColor = mood === 'sunset' ? '#ffbe76' : isDark ? '#93c5fd' : '#fff8e7';
  const sunIntensity = isIndoor ? 0.35 : isDark ? 0.55 : mood === 'sunset' ? 1.45 : 1.25;
  const sunPos: [number, number, number] =
    mood === 'sunset' ? [targetPos[0] + 18, 8.5, targetPos[2] - 12] : [targetPos[0] + 16, 11.5, targetPos[2] + 9];

  return (
    <group name="character-follow-light-rig">
      <pointLight position={keyPos} color={keyColor} intensity={keyIntensity} distance={9.5} decay={2} />
      <pointLight position={rimPos} color={rimColor} intensity={rimIntensity} distance={8.5} decay={2} />
      {!isIndoor && (
        <directionalLight
          position={sunPos}
          color={sunColor}
          intensity={sunIntensity}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={55}
          shadow-camera-left={-16}
          shadow-camera-right={16}
          shadow-camera-top={16}
          shadow-camera-bottom={-16}
          shadow-bias={-0.0004}
        />
      )}
      {/* Soft grounding contact shadow right under hero feet so blocky rigs never look floating */}
      <mesh position={[targetPos[0], targetPos[1] + 0.015, targetPos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.15, 20]} />
        <meshBasicMaterial color="#050811" transparent opacity={isDark ? 0.45 : 0.24} depthWrite={false} />
      </mesh>
    </group>
  );
};
