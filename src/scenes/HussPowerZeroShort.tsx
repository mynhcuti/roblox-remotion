import React, {useLayoutEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import cuesData from '../data/huss-power-zero-cues.json';
import {CastCharacter} from '../components/CastCharacter';
import {ShortsHUD, type CaptionCue} from '../components/ShortsHUD';
import type {CastMap} from '../assets/catalog';
import {
  CeremonyHallSet,
  LowerWorkshopSet,
  GovernorSanctumSet,
  FloatingCityExterior,
  DirectionalEnergyPulses,
  BrassWristCuffProp,
  HardHatProp,
  PipeMapProp,
  GovernorArmorOverlay,
} from '../locations/FloatingCityWorld';
import {cinematicEase, impactShake2D} from '../animation/gsapEasing';
import type {PoseName} from '../animation/poses';
import type {FaceExpression} from '../components/HussCharacter';

export const HUSS_POWER_ZERO_DURATION = cuesData.durationInFrames;

export const HUSS_POWER_ZERO_DEFAULT_CAST: CastMap = {
  protagonist: {kind: 'huss'},
  alex: {
    kind: 'imported',
    jobId: 'mf-craft-1797265777039-842bc0',
    robloxId: '376524487',
    name: 'NPC 01 - Alex',
    glbPath: 'assets/imported-avatars/mf-craft-1797265777039-842bc0/model.glb',
  },
  sage: {
    kind: 'imported',
    jobId: 'mf-craft-1797265792504-0f23f5',
    robloxId: '14815761',
    name: 'NPC 19 - Sage',
    glbPath: 'assets/imported-avatars/mf-craft-1797265792504-0f23f5/model.glb',
  },
  max: {
    kind: 'imported',
    jobId: 'mf-craft-1797265794041-80f000',
    robloxId: '376526888',
    name: 'NPC 20 - Max',
    glbPath: 'assets/imported-avatars/mf-craft-1797265794041-80f000/model.glb',
  },
  worker1: {
    kind: 'imported',
    jobId: 'mf-craft-1797265777030-2dd333',
    robloxId: '451221329',
    name: 'NPC 02 - Jules',
    glbPath: 'assets/imported-avatars/mf-craft-1797265777030-2dd333/model.glb',
  },
  worker2: {
    kind: 'imported',
    jobId: 'mf-craft-1797265778516-d45c51',
    robloxId: '6065692853',
    name: 'NPC 03 - Kai',
    glbPath: 'assets/imported-avatars/mf-craft-1797265778516-d45c51/model.glb',
  },
  guest1: {
    kind: 'imported',
    jobId: 'mf-craft-1797265781647-6d7009',
    robloxId: '376548738',
    name: 'NPC 04 - Robin',
    glbPath: 'assets/imported-avatars/mf-craft-1797265781647-6d7009/model.glb',
  },
  guest2: {
    kind: 'imported',
    jobId: 'mf-craft-1797265782279-049277',
    robloxId: '6823338112',
    name: 'NPC 05 - Charlie',
    glbPath: 'assets/imported-avatars/mf-craft-1797265782279-049277/model.glb',
  },
  guest3: {
    kind: 'imported',
    jobId: 'mf-craft-1797265782545-7bd127',
    robloxId: '5067664762',
    name: 'NPC 06 - Taylor',
    glbPath: 'assets/imported-avatars/mf-craft-1797265782545-7bd127/model.glb',
  },
  guest4: {
    kind: 'imported',
    jobId: 'mf-craft-1797265782992-122343',
    robloxId: '48474313',
    name: 'NPC 07 - Noah',
    glbPath: 'assets/imported-avatars/mf-craft-1797265782992-122343/model.glb',
  },
};

export interface HussPowerZeroProps {
  castMap?: CastMap;
  hideCaptions?: boolean;
}

type V3 = [number, number, number];
type SetId = 'ceremony' | 'workshop' | 'sanctum' | 'exterior' | 'black';

interface ShotDef {
  id: string;
  start: number;
  end: number;
  set: SetId;
  camStart: V3;
  camEnd: V3;
  lookStart: V3;
  lookEnd: V3;
  fov: number;
  shakeAmp?: number;
}

// 70 decoupled, information-driven camera shots across 168.55s (5057 frames @ 30fps)
const SHOTS: ShotDef[] = [
  // === ACT 1A (0:00–0:08) · Dad's Hand & Zero ===
  {id: 's01_needle_rush', start: 0, end: 26, set: 'ceremony', camStart: [0, 4.35, 3.6], camEnd: [0, 4.35, 3.0], lookStart: [0, 4.35, -3.2], lookEnd: [0, 4.35, -3.2], fov: 50},
  {id: 's02_glove_cut_wire', start: 26, end: 56, set: 'ceremony', camStart: [-2.4, 3.3, 3.2], camEnd: [-2.1, 3.1, 2.5], lookStart: [-1.85, 2.55, -2.6], lookEnd: [-1.85, 2.55, -2.6], fov: 48, shakeAmp: 0.08},
  {id: 's03_needle_slams_zero', start: 56, end: 88, set: 'ceremony', camStart: [0.2, 4.4, 3.6], camEnd: [0.0, 4.35, 3.0], lookStart: [0, 4.35, -3.2], lookEnd: [0, 4.35, -3.2], fov: 50, shakeAmp: 0.14},
  {id: 's04_huss_shocked_mcu', start: 88, end: 138, set: 'ceremony', camStart: [-0.2, 3.35, 6.2], camEnd: [0.0, 3.25, 5.4], lookStart: [0.0, 2.75, -0.4], lookEnd: [0.0, 2.75, -0.4], fov: 46},
  {id: 's05_eyeline_alex_wire', start: 138, end: 192, set: 'ceremony', camStart: [-1.8, 3.8, 4.6], camEnd: [-2.1, 3.6, 3.9], lookStart: [-2.95, 2.95, -2.2], lookEnd: [-2.95, 2.95, -2.2], fov: 48},
  {id: 's06_huss_react_silent', start: 192, end: 245, set: 'ceremony', camStart: [0.6, 3.4, 5.8], camEnd: [0.3, 3.25, 5.0], lookStart: [0, 2.7, -0.4], lookEnd: [0, 2.7, -0.4], fov: 48},

  // === ACT 1B (0:08–0:25) · Selection Ceremony ===
  {id: 's07_match_elevator_door', start: 245, end: 315, set: 'ceremony', camStart: [5.4, 3.6, 0.8], camEnd: [5.2, 3.6, -0.4], lookStart: [5.6, 3.6, -8.2], lookEnd: [5.6, 3.6, -8.2], fov: 50},
  {id: 's08_kid_600_steps_in', start: 315, end: 405, set: 'ceremony', camStart: [2.8, 3.6, 3.8], camEnd: [3.2, 3.5, 2.6], lookStart: [4.9, 2.9, -6.8], lookEnd: [5.2, 2.9, -7.2], fov: 52},
  {id: 's09_sage_hands_wrench', start: 405, end: 470, set: 'ceremony', camStart: [1.8, 3.3, 6.4], camEnd: [1.4, 3.2, 5.6], lookStart: [1.4, 2.6, -0.6], lookEnd: [1.4, 2.6, -0.6], fov: 50},
  {id: 's10_sage_meter_900', start: 470, end: 535, set: 'ceremony', camStart: [-0.4, 4.35, 3.4], camEnd: [0.0, 4.35, 2.8], lookStart: [0, 4.35, -3.2], lookEnd: [0, 4.35, -3.2], fov: 48},
  {id: 's11_sage_holds_door', start: 535, end: 618, set: 'ceremony', camStart: [2.6, 3.4, 3.2], camEnd: [3.0, 3.3, 2.2], lookStart: [4.4, 2.9, -6.8], lookEnd: [4.4, 2.9, -6.8], fov: 50},
  {id: 's12_zero_wide_reveal', start: 618, end: 682, set: 'ceremony', camStart: [0.0, 5.2, 11.4], camEnd: [0.0, 4.8, 10.2], lookStart: [0, 1.6, -1.6], lookEnd: [0, 1.0, -1.0], fov: 54},
  {id: 's13_trapdoor_opens', start: 682, end: 755, set: 'ceremony', camStart: [0.0, 6.4, 6.8], camEnd: [0.0, 5.2, 5.4], lookStart: [0, -0.6, 0.0], lookEnd: [0, -2.0, 0.0], fov: 56, shakeAmp: 0.1},

  // === ACT 2A (0:25–0:42) · Lower Workshop & 6-Year Montage ===
  {id: 's14_cargo_elevator_down', start: 755, end: 840, set: 'workshop', camStart: [0.0, 5.0, 3.8], camEnd: [0.0, 4.2, 2.8], lookStart: [0, 3.4, -7.2], lookEnd: [0, 2.6, -7.2], fov: 52},
  {id: 's15_dad_three_knocks_pipe', start: 840, end: 935, set: 'ceremony', camStart: [-4.6, 3.6, 1.2], camEnd: [-4.2, 3.4, 0.6], lookStart: [-4.6, 2.8, -3.5], lookEnd: [-4.6, 2.8, -3.5], fov: 46},
  {id: 's16_huss_listens_pipe', start: 935, end: 1020, set: 'workshop', camStart: [-3.2, 3.1, 2.0], camEnd: [-3.6, 3.0, 1.4], lookStart: [-5.2, 2.7, -4.6], lookEnd: [-5.6, 2.7, -4.8], fov: 48},
  {id: 's17_huss_pulls_hand_back', start: 1020, end: 1082, set: 'workshop', camStart: [-2.6, 2.9, 1.2], camEnd: [-2.3, 2.8, 0.8], lookStart: [-4.5, 2.5, -4.2], lookEnd: [-4.5, 2.5, -4.2], fov: 44},
  {id: 's18_montage_yr8_locker', start: 1082, end: 1130, set: 'workshop', camStart: [-0.8, 3.2, 3.4], camEnd: [-0.6, 3.2, 3.0], lookStart: [-1.2, 2.6, -5.8], lookEnd: [1.5, 2.6, -5.8], fov: 52},
  {id: 's19_montage_yr11_marks', start: 1130, end: 1178, set: 'workshop', camStart: [-1.4, 3.6, 1.8], camEnd: [-1.6, 3.8, 1.2], lookStart: [-3.2, 3.4, -6.2], lookEnd: [-3.2, 3.6, -6.2], fov: 48},
  {id: 's20_montage_yr14_tall', start: 1178, end: 1222, set: 'workshop', camStart: [1.4, 3.4, 3.2], camEnd: [1.0, 3.5, 2.6], lookStart: [-1.0, 3.0, -5.6], lookEnd: [-1.0, 3.0, -5.6], fov: 50},
  {id: 's21_bulb_dims_above', start: 1222, end: 1272, set: 'workshop', camStart: [0.0, 4.4, 6.2], camEnd: [0.0, 5.4, 5.8], lookStart: [0, 8.8, -1.0], lookEnd: [0, 9.5, -1.0], fov: 56},

  // === ACT 2B (0:42–1:01) · Winch Accident & First Reversal ===
  {id: 's22_winch_motor_drops', start: 1272, end: 1326, set: 'workshop', camStart: [0.4, 5.8, 7.6], camEnd: [0.0, 3.8, 6.6], lookStart: [0, 4.6, -2.5], lookEnd: [0, 2.2, -2.5], fov: 54, shakeAmp: 0.16},
  {id: 's23_huss_grabs_rails', start: 1326, end: 1368, set: 'workshop', camStart: [0.0, 3.2, 2.8], camEnd: [0.0, 3.1, 2.2], lookStart: [0, 2.8, -2.5], lookEnd: [0, 2.8, -2.5], fov: 46},
  {id: 's24_pulses_shoot_up', start: 1368, end: 1412, set: 'workshop', camStart: [-1.8, 2.8, 4.6], camEnd: [-1.6, 5.6, 5.0], lookStart: [0, 3.2, -2.5], lookEnd: [0, 8.5, -2.5], fov: 54, shakeAmp: 0.18},
  {id: 's25_motor_breaches_roof', start: 1412, end: 1465, set: 'workshop', camStart: [3.2, 3.2, 8.2], camEnd: [2.8, 4.6, 7.6], lookStart: [0, 8.5, -2.5], lookEnd: [0, 11.4, -2.5], fov: 58, shakeAmp: 0.2},
  {id: 's26_workers_look_up', start: 1465, end: 1510, set: 'workshop', camStart: [0.0, 2.4, 6.8], camEnd: [0.0, 2.6, 6.2], lookStart: [0, 4.2, -1.8], lookEnd: [0, 4.6, -1.8], fov: 56},
  {id: 's27_hardhat_drops_worker', start: 1510, end: 1582, set: 'workshop', camStart: [1.6, 3.2, 4.8], camEnd: [1.2, 3.2, 4.2], lookStart: [1.2, 2.8, -0.8], lookEnd: [1.6, 2.8, -0.8], fov: 50},
  {id: 's28_dead_battery_fail', start: 1582, end: 1685, set: 'workshop', camStart: [-1.4, 3.4, 5.4], camEnd: [-1.0, 3.1, 4.8], lookStart: [-0.8, 2.2, 1.8], lookEnd: [-0.8, 2.2, 1.8], fov: 46},
  {id: 's29_fan_spins_backwards', start: 1685, end: 1800, set: 'workshop', camStart: [-1.8, 2.9, 5.0], camEnd: [-1.3, 2.7, 4.4], lookStart: [-1.1, 2.2, 1.8], lookEnd: [-1.1, 2.2, 1.8], fov: 46},

  // === ACT 2C (1:01–1:20) · Learning Control & Sage Arrives ===
  {id: 's30_papers_blast_face', start: 1800, end: 1872, set: 'workshop', camStart: [1.4, 3.1, 4.8], camEnd: [1.0, 3.1, 4.3], lookStart: [-0.2, 2.6, 1.4], lookEnd: [-0.2, 2.6, 1.4], fov: 48},
  {id: 's31_conveyor_burlap', start: 1872, end: 1945, set: 'workshop', camStart: [3.2, 3.2, 6.2], camEnd: [3.6, 3.0, 5.6], lookStart: [5.4, 1.8, 0.5], lookEnd: [5.2, 1.8, 0.5], fov: 52},
  {id: 's32_lamp_to_toy_car', start: 1945, end: 2055, set: 'workshop', camStart: [0.6, 3.0, 5.6], camEnd: [0.2, 2.9, 5.0], lookStart: [0.6, 1.8, 1.8], lookEnd: [0.4, 1.8, 1.8], fov: 46},
  {id: 's33_three_knocks_elevator', start: 2055, end: 2145, set: 'workshop', camStart: [0.0, 3.4, 1.2], camEnd: [0.0, 3.3, 0.4], lookStart: [0, 3.0, -7.8], lookEnd: [0, 3.0, -7.8], fov: 50},
  {id: 's34_sage_steps_out_cuff', start: 2145, end: 2210, set: 'workshop', camStart: [-0.6, 3.3, 0.4], camEnd: [-0.2, 3.2, -0.4], lookStart: [0.2, 3.0, -5.2], lookEnd: [0.2, 3.0, -5.2], fov: 46},
  {id: 's35_huss_shocked_sage', start: 2210, end: 2272, set: 'workshop', camStart: [1.2, 3.4, 3.6], camEnd: [0.8, 3.4, 3.0], lookStart: [-1.4, 3.2, -0.4], lookEnd: [-1.4, 3.2, -0.4], fov: 46},
  {id: 's36_sage_cuff_glow', start: 2272, end: 2390, set: 'workshop', camStart: [-1.2, 3.2, 3.2], camEnd: [-0.6, 3.1, 2.6], lookStart: [1.4, 2.9, -0.4], lookEnd: [1.4, 2.9, -0.4], fov: 44},

  // === ACT 3A (1:20–1:41) · Half-Cuff, Map & Dad's Glove Reveal ===
  {id: 's37_half_cuff_on_table', start: 2390, end: 2450, set: 'workshop', camStart: [0.3, 4.7, 5.4], camEnd: [0.1, 4.2, 4.8], lookStart: [0.1, 1.32, 1.8], lookEnd: [0.1, 1.32, 1.8], fov: 48},
  {id: 's38_blueprint_map_unrolls', start: 2450, end: 2540, set: 'workshop', camStart: [0.2, 5.2, 4.8], camEnd: [0.1, 4.6, 4.2], lookStart: [0.1, 1.25, 1.8], lookEnd: [0.1, 1.25, 1.8], fov: 48},
  {id: 's39_match_chair_row', start: 2540, end: 2635, set: 'sanctum', camStart: [0.8, 4.6, 5.2], camEnd: [1.8, 4.2, 3.8], lookStart: [4.2, 3.0, -4.4], lookEnd: [4.2, 3.0, -4.4], fov: 50},
  {id: 's40_max_armor_fills', start: 2635, end: 2705, set: 'sanctum', camStart: [-1.4, 3.9, 5.0], camEnd: [-1.1, 3.8, 4.2], lookStart: [-0.8, 3.0, -1.8], lookEnd: [-0.8, 3.0, -1.8], fov: 48},
  {id: 's41_huss_whose_power', start: 2705, end: 2765, set: 'workshop', camStart: [1.4, 3.4, 5.6], camEnd: [1.0, 3.4, 4.9], lookStart: [-1.4, 3.1, 0.2], lookEnd: [-1.4, 3.1, 0.2], fov: 48},
  {id: 's42_sage_occupied', start: 2765, end: 2848, set: 'workshop', camStart: [-1.2, 3.4, 5.6], camEnd: [-0.8, 3.4, 4.9], lookStart: [1.8, 3.1, 0.2], lookEnd: [1.8, 3.1, 0.2], fov: 48},
  // Silent reveal of red-patched glove tapping pipe inside Huss's chair BEFORE Huss speaks "Dad."!
  {id: 's43_reveal_dad_glove_knock', start: 2848, end: 2925, set: 'sanctum', camStart: [1.2, 3.9, 2.2], camEnd: [1.6, 3.6, 1.2], lookStart: [4.2, 2.9, -4.4], lookEnd: [4.2, 2.9, -4.4], fov: 50},
  {id: 's44_huss_whisper_dad', start: 2925, end: 3005, set: 'workshop', camStart: [0.0, 3.5, 5.6], camEnd: [0.0, 3.35, 4.8], lookStart: [-1.4, 3.0, 0.2], lookEnd: [-1.4, 3.0, 0.2], fov: 46},

  // === ACT 3B (1:41–2:00) · Rescue Fails & City Tilts ===
  {id: 's45_sage_unlocks_door', start: 3005, end: 3060, set: 'sanctum', camStart: [2.2, 3.2, 3.8], camEnd: [2.6, 3.2, 2.8], lookStart: [3.2, 2.8, -4.0], lookEnd: [3.6, 2.8, -4.4], fov: 50},
  {id: 's46_max_blocks_breaker', start: 3060, end: 3145, set: 'sanctum', camStart: [-0.8, 3.8, 4.6], camEnd: [-0.8, 3.6, 3.6], lookStart: [-0.8, 3.0, -3.5], lookEnd: [-0.8, 3.0, -3.5], fov: 48, shakeAmp: 0.14},
  {id: 's47_city_tilts_exterior', start: 3145, end: 3220, set: 'exterior', camStart: [0, 12.0, 20.0], camEnd: [4.0, 10.2, 16.5], lookStart: [0, 7.2, -16], lookEnd: [0, 6.2, -16], fov: 58, shakeAmp: 0.18},
  {id: 's48_sanctum_floor_tilts', start: 3220, end: 3320, set: 'sanctum', camStart: [0.4, 4.8, 8.2], camEnd: [-0.4, 4.4, 7.4], lookStart: [0, 2.8, -2.5], lookEnd: [0, 2.8, -2.5], fov: 54, shakeAmp: 0.16},
  {id: 's49_sage_slides_past', start: 3320, end: 3405, set: 'sanctum', camStart: [-3.2, 3.6, 4.6], camEnd: [-3.6, 3.4, 3.8], lookStart: [-1.4, 2.6, -1.8], lookEnd: [-1.4, 2.6, -1.8], fov: 50, shakeAmp: 0.14},
  {id: 's50_huss_catches_rail', start: 3405, end: 3495, set: 'sanctum', camStart: [-1.6, 3.4, 3.2], camEnd: [-1.8, 3.3, 2.5], lookStart: [-2.8, 2.9, -2.6], lookEnd: [-2.8, 2.9, -2.6], fov: 46},
  {id: 's51_dad_listen', start: 3495, end: 3585, set: 'sanctum', camStart: [1.8, 3.6, 0.2], camEnd: [2.2, 3.5, -0.4], lookStart: [4.2, 3.0, -4.6], lookEnd: [4.2, 3.0, -4.6], fov: 46},

  // === ACT 3C (2:00–2:27) · Three Knocks & Reverse Redirect ===
  {id: 's52_left_pipe_knocks', start: 3585, end: 3675, set: 'sanctum', camStart: [-3.2, 3.6, 2.4], camEnd: [-3.8, 3.4, 1.4], lookStart: [-5.4, 2.8, -2.6], lookEnd: [-5.4, 2.8, -2.6], fov: 46},
  {id: 's53_track_pipe_to_workshop', start: 3675, end: 3755, set: 'workshop', camStart: [-4.6, 6.2, 1.6], camEnd: [-4.8, 3.2, 1.4], lookStart: [-6.8, 5.2, -5.2], lookEnd: [-6.8, 2.6, -5.2], fov: 50},
  {id: 's54_huss_knocks_back', start: 3755, end: 3855, set: 'sanctum', camStart: [-3.0, 3.4, 2.8], camEnd: [-3.4, 3.3, 2.0], lookStart: [-4.8, 2.8, -2.6], lookEnd: [-4.8, 2.8, -2.6], fov: 46},
  {id: 's55_dad_frees_sage', start: 3855, end: 3915, set: 'sanctum', camStart: [0.8, 3.6, 3.2], camEnd: [1.4, 3.5, 2.4], lookStart: [3.2, 2.8, -4.2], lookEnd: [3.2, 2.8, -4.2], fov: 52},
  {id: 's56_bridge_contacts_shout', start: 3915, end: 3992, set: 'sanctum', camStart: [-1.4, 3.6, 4.2], camEnd: [-1.8, 3.5, 3.4], lookStart: [-3.8, 3.0, -2.2], lookEnd: [-3.8, 3.0, -2.2], fov: 48},
  {id: 's57_sage_what_wrench', start: 3992, end: 4042, set: 'sanctum', camStart: [0.2, 3.4, 2.6], camEnd: [-0.2, 3.3, 2.0], lookStart: [-2.2, 3.0, -2.2], lookEnd: [-2.2, 3.0, -2.2], fov: 44},
  {id: 's58_sage_bridges_wrench', start: 4042, end: 4125, set: 'sanctum', camStart: [-4.1, 3.6, 3.8], camEnd: [-4.1, 3.4, 2.8], lookStart: [-4.1, 2.8, -2.6], lookEnd: [-4.1, 2.8, -2.6], fov: 48},
  {id: 's59_huss_twists_wrists', start: 4125, end: 4215, set: 'sanctum', camStart: [-1.8, 3.9, 4.8], camEnd: [-2.2, 3.7, 4.0], lookStart: [-3.0, 2.9, -2.0], lookEnd: [-3.0, 2.9, -2.0], fov: 50, shakeAmp: 0.14},
  {id: 's60_armor_drains_down', start: 4215, end: 4292, set: 'sanctum', camStart: [-2.2, 4.4, 7.2], camEnd: [-3.0, 4.1, 6.2], lookStart: [-2.8, 3.0, -2.2], lookEnd: [-4.4, 2.8, -2.6], fov: 54, shakeAmp: 0.18},
  {id: 's61_turbines_roar_exterior', start: 4292, end: 4360, set: 'exterior', camStart: [0.0, 4.2, 16.0], camEnd: [-3.5, 5.2, 14.5], lookStart: [0, 3.8, -16], lookEnd: [0, 4.8, -16], fov: 58, shakeAmp: 0.2},
  // Pure comedic splash on deflated Max (NO narration!)
  {id: 's62_ocean_splash_max', start: 4360, end: 4435, set: 'exterior', camStart: [0.0, 5.4, 4.8], camEnd: [0.2, 5.0, 3.8], lookStart: [0, 1.4, -4.5], lookEnd: [0, 1.4, -4.5], fov: 50, shakeAmp: 0.24},

  // === ACT 4 (2:27–2:48.5) · Dawn Re-Test & Six Birthdays ===
  {id: 's63_dawn_hall_open', start: 4435, end: 4510, set: 'ceremony', camStart: [0.0, 4.8, 10.6], camEnd: [0.0, 4.2, 8.8], lookStart: [0, 2.8, -3.2], lookEnd: [0, 2.8, -3.2], fov: 54},
  // Exact match to opening frame angle! Huss chooses to place hand on meter -> 0 -> smiles!
  {id: 's64_retest_opening_match', start: 4510, end: 4605, set: 'ceremony', camStart: [0.0, 4.35, 3.6], camEnd: [0.0, 4.35, 3.0], lookStart: [0, 4.35, -3.2], lookEnd: [0, 4.35, -3.2], fov: 50},
  {id: 's65_huss_smiles_zero', start: 4605, end: 4695, set: 'ceremony', camStart: [-0.2, 3.4, 5.8], camEnd: [0.0, 3.3, 5.0], lookStart: [0, 2.8, -0.4], lookEnd: [0, 2.8, -0.4], fov: 46},
  {id: 's66_kids_same_elevator', start: 4695, end: 4785, set: 'ceremony', camStart: [1.8, 3.6, 5.8], camEnd: [2.2, 3.6, 4.8], lookStart: [5.2, 3.0, -7.8], lookEnd: [5.2, 3.0, -7.8], fov: 54},
  {id: 's67_hey_dad_six_bdays', start: 4785, end: 4928, set: 'workshop', camStart: [0.4, 3.4, 6.2], camEnd: [0.8, 3.4, 5.2], lookStart: [1.8, 2.8, -3.4], lookEnd: [2.4, 2.8, -3.8], fov: 52},
  {id: 's68_locker_six_gifts', start: 4928, end: 4990, set: 'workshop', camStart: [4.2, 4.0, 2.6], camEnd: [4.2, 3.4, 1.8], lookStart: [4.2, 1.0, -5.0], lookEnd: [4.2, 0.9, -5.0], fov: 56},
  {id: 's69_touch_box_final_knock', start: 4990, end: 5038, set: 'workshop', camStart: [4.2, 3.6, 2.0], camEnd: [4.2, 3.1, 1.2], lookStart: [4.2, 1.0, -5.0], lookEnd: [4.2, 0.9, -5.0], fov: 54},
  // Hard cut to black on final knock!
  {id: 's70_cut_black', start: 5038, end: 5057, set: 'black', camStart: [0, 3, 5], camEnd: [0, 3, 5], lookStart: [0, 2, 0], lookEnd: [0, 2, 0], fov: 46},
];

const ShotCamera: React.FC<{shot: ShotDef}> = ({shot}) => {
  const frame = useCurrentFrame();
  const {camera, gl, scene} = useThree();

  useLayoutEffect(() => {
    const dur = Math.max(1, shot.end - shot.start);
    const rawP = Math.min(1, Math.max(0, (frame - shot.start) / dur));
    const p = cinematicEase(rawP);
    const shakeP = Math.min(1, (frame - shot.start) / 14);
    const [sx, sy] = shot.shakeAmp ? impactShake2D(shakeP, shot.shakeAmp) : [0, 0];
    camera.position.set(
      interpolate(p, [0, 1], [shot.camStart[0], shot.camEnd[0]]) + sx,
      interpolate(p, [0, 1], [shot.camStart[1], shot.camEnd[1]]) + sy,
      interpolate(p, [0, 1], [shot.camStart[2], shot.camEnd[2]]),
    );
    camera.lookAt(
      interpolate(p, [0, 1], [shot.lookStart[0], shot.lookEnd[0]]),
      interpolate(p, [0, 1], [shot.lookStart[1], shot.lookEnd[1]]),
      interpolate(p, [0, 1], [shot.lookStart[2], shot.lookEnd[2]]),
    );
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      (camera as THREE.PerspectiveCamera).fov = shot.fov;
      camera.updateProjectionMatrix();
    }
    gl.render(scene, camera);
  }, [frame, shot, camera, gl, scene]);

  return null;
};

import * as THREE from 'three';

export const HussPowerZeroShort: React.FC<HussPowerZeroProps> = ({
  castMap = HUSS_POWER_ZERO_DEFAULT_CAST,
  hideCaptions = false,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const shot = SHOTS.find((s) => frame >= s.start && frame < s.end) || SHOTS[SHOTS.length - 1];
  const speechEnv = (cuesData.speechEnvelope || []) as number[];
  const speechLevel = speechEnv[Math.min(speechEnv.length - 1, frame)] || 0;
  const activeBeat = cuesData.beatTimings.find((b) => frame >= b.startFrame && frame < b.endFrame);
  const activeSpeaker = activeBeat?.speaker || 'narrator';
  const isSpeaking = Boolean(activeBeat && activeBeat.text && speechLevel > 0.08);

  if (shot.set === 'black') {
    return (
      <AbsoluteFill style={{backgroundColor: '#000000'}}>
        <Audio src={staticFile('audio/huss-power-zero.wav')} />
      </AbsoluteFill>
    );
  }

  // Dynamic world & prop states driven cleanly by story timeline
  const isDawn = frame >= 4435;
  const hussScale =
    frame < 1082 ? 0.78 : frame < 1130 ? 0.84 : frame < 1178 ? 0.92 : 1.0;

  let meterValue = 0;
  if (shot.id === 's01_needle_rush') meterValue = interpolate(frame, [0, 26], [320, 960], {extrapolateRight: 'clamp'});
  else if (shot.id === 's02_glove_cut_wire') meterValue = 940;
  else if (shot.id === 's03_needle_slams_zero') meterValue = interpolate(frame, [56, 70], [940, 0], {extrapolateRight: 'clamp'});
  else if (shot.id === 's08_kid_600_steps_in') meterValue = 600;
  else if (shot.id === 's10_sage_meter_900' || shot.id === 's11_sage_holds_door') meterValue = 900;
  else meterValue = 0;

  const wireCut = frame >= 42 && frame < 245 || (frame >= 618 && frame < 4435);
  const trapdoorOpen = shot.id === 's13_trapdoor_opens' ? interpolate(frame, [682, 745], [0, 1], {extrapolateRight: 'clamp'}) : 0;
  const elevatorOpen =
    shot.id === 's07_match_elevator_door' || shot.id === 's08_kid_600_steps_in' || shot.id === 's11_sage_holds_door' || shot.id === 's66_kids_same_elevator'
      ? 1
      : 0;

  // Workshop props & montage
  const bulbDim = shot.id === 's21_bulb_dims_above' ? interpolate(frame, [1225, 1265], [1, 0.25], {extrapolateRight: 'clamp'}) : 1;
  let motorY = 7.4;
  if (shot.id === 's22_winch_motor_drops') motorY = interpolate(frame, [1272, 1326], [7.6, 2.3], {extrapolateRight: 'clamp'});
  else if (shot.id === 's23_huss_grabs_rails') motorY = 2.3;
  else if (shot.id === 's24_pulses_shoot_up') motorY = interpolate(frame, [1368, 1412], [2.3, 10.6], {extrapolateRight: 'clamp'});
  else if (shot.id === 's25_motor_breaches_roof') motorY = interpolate(frame, [1412, 1465], [10.6, 15.8], {extrapolateRight: 'clamp'});
  else if (frame >= 1465) motorY = 18.0;
  const roofHole = frame >= 1425;

  const lockerOpen =
    shot.id === 's18_montage_yr8_locker'
      ? interpolate(frame, [1082, 1118], [1.4, 0], {extrapolateRight: 'clamp'})
      : shot.id === 's68_locker_six_gifts' || shot.id === 's69_touch_box_final_knock'
        ? interpolate(frame, [4928, 4956], [0, 1.85], {extrapolateRight: 'clamp'})
        : 0;

  const fanSpinDir = shot.id === 's29_fan_spins_backwards' || shot.id === 's30_papers_blast_face' ? -1 : 0;
  const conveyorReverse = shot.id === 's31_conveyor_burlap';
  const deskLampOn = shot.id === 's32_lamp_to_toy_car' && frame < 1998;
  const toyCarX = shot.id === 's32_lamp_to_toy_car' ? interpolate(frame, [1995, 2050], [-0.4, 1.9], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : -0.4;
  const cuffPulse = 0.5 + 0.5 * Math.sin(frame * 0.28);

  // Sanctum tilt & power redirect
  const tiltDeg =
    shot.id === 's47_city_tilts_exterior' || shot.id === 's48_sanctum_floor_tilts' || shot.id === 's49_sage_slides_past' || shot.id === 's50_huss_catches_rail'
      ? -13
      : shot.id === 's51_dad_listen' || shot.id === 's52_left_pipe_knocks'
        ? -9
        : 0;
  const breakerOff = frame >= 3090 && frame < 4292;
  const wrenchBridged = frame >= 4080;
  const drainActive = frame >= 4155;
  const maxCharge = frame < 4215 ? 1 : interpolate(frame, [4215, 4292], [1, 0.08], {extrapolateRight: 'clamp'});

  // Exterior city altitude / turbines / ocean splash
  const cityY =
    shot.id === 's47_city_tilts_exterior'
      ? interpolate(frame, [3145, 3220], [9.2, 4.4], {extrapolateRight: 'clamp'})
      : shot.id === 's61_turbines_roar_exterior'
        ? interpolate(frame, [4292, 4360], [3.6, 5.2], {extrapolateRight: 'clamp'})
        : 5.0;
  const turbinePower = shot.id === 's61_turbines_roar_exterior' || shot.id === 's62_ocean_splash_max' ? 1 : 0.15;
  const splashLevel = shot.id === 's62_ocean_splash_max' ? interpolate(frame, [4360, 4435], [0, 1], {extrapolateRight: 'clamp'}) : 0;

  // Dynamic Huss facial expression synced to story beat emotion
  let hussFace: FaceExpression = 'focused';
  if (frame < 192) hussFace = 'shocked';
  else if (frame < 245) hussFace = 'sad';
  else if (frame < 755) hussFace = 'shocked';
  else if (frame < 1272) hussFace = 'deadpan';
  else if (frame < 1465) hussFace = 'angry';
  else if (frame < 1872) hussFace = 'shocked';
  else if (frame < 2210) hussFace = 'happy';
  else if (frame < 2765) hussFace = 'shocked';
  else if (frame < 3005) hussFace = 'sad';
  else if (frame < 3585) hussFace = 'scared';
  else if (frame < 4292) hussFace = 'focused';
  else hussFace = 'happy';

  const hussPose: PoseName =
    shot.id === 's23_huss_grabs_rails' || shot.id === 's59_huss_twists_wrists'
      ? 'charge_up'
      : shot.id === 's17_huss_pulls_hand_back' || shot.id === 's54_huss_knocks_back'
        ? 'point'
        : shot.id === 's50_huss_catches_rail'
          ? 'hold_two_hands'
          : shot.id === 's13_trapdoor_opens'
            ? 'shocked'
            : isSpeaking && (activeSpeaker === 'huss' || activeSpeaker === 'narrator')
              ? 'talk'
              : 'idle';

  return (
    <AbsoluteFill style={{backgroundColor: '#0b1524'}}>
      <Audio src={staticFile('audio/huss-power-zero.wav')} />
      <ThreeCanvas width={width} height={height} shadows dpr={1} gl={{antialias: true}}>
        <ShotCamera shot={shot} />

        {/* === CEREMONY HALL (Warm Gold / Dawn Peach) === */}
        {shot.set === 'ceremony' && (
          <>
            <CeremonyHallSet
              meterValue={meterValue}
              wireCut={wireCut}
              trapdoorOpen={trapdoorOpen}
              elevatorOpen={elevatorOpen}
              dawnMode={isDawn}
            />
            {/* Huss (step clear right on pure meter dial close-ups so 0/600/900 dial reads unobstructed!) */}
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={[
                shot.id === 's01_needle_rush' || shot.id === 's03_needle_slams_zero' || shot.id === 's10_sage_meter_900' || shot.id === 's64_retest_opening_match'
                  ? 2.15
                  : 0,
                shot.id === 's13_trapdoor_opens' ? interpolate(frame, [690, 750], [0, -5.2], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 0,
                -0.4,
              ]}
              rotation={[0, 0.08, 0]}
              scale={isDawn ? 1.0 : hussScale}
              pose={shot.id === 's64_retest_opening_match' ? 'point' : hussPose}
              faceExpression={isDawn ? 'happy' : hussFace}
              performance={{speaking: isSpeaking && activeSpeaker === 'huss', speechLevel}}
            />
            {/* Alex (Dad) with red-patched left glove! */}
            <CastCharacter
              roleName="Alex"
              castRef={castMap.alex}
              position={isDawn ? [-2.8, 0, -1.6] : [-2.95, 0, -2.2]}
              rotation={[0, 0.55, 0]}
              pose={shot.id === 's02_glove_cut_wire' || shot.id === 's15_dad_three_knocks_pipe' ? 'point' : 'idle'}
              faceExpression={isDawn ? 'happy' : 'focused'}
              leftGloveRedPatch
              performance={{speaking: isSpeaking && activeSpeaker === 'alex', speechLevel}}
            />
            {/* Sage holding red-handled wrench & calling Huss from golden elevator */}
            {!isDawn && (
              <CastCharacter
                roleName="Sage"
                castRef={castMap.sage}
                position={shot.id === 's11_sage_holds_door' ? [4.4, 0, -6.8] : [2.8, 0, -0.8]}
                rotation={[0, -0.45, 0]}
                scale={0.82}
                pose={shot.id === 's11_sage_holds_door' ? 'wave' : 'idle'}
                faceExpression="happy"
                rightHandWrench
                brassWristCuff
                brassWristCuffPulse={0.35}
                performance={{speaking: isSpeaking && activeSpeaker === 'sage', speechLevel}}
              />
            )}
            {/* Kid who scored 600 + Guests walking together into same elevator at dawn */}
            <CastCharacter
              roleName="Taylor"
              castRef={castMap.guest3}
              position={shot.id === 's08_kid_600_steps_in' || shot.id === 's66_kids_same_elevator' ? [4.9, 0, -6.8] : [-6.2, 0, -4.4]}
              rotation={[0, 0.25, 0]}
              scale={0.82}
              pose="walk"
              faceExpression="happy"
            />
            <CastCharacter
              roleName="Robin"
              castRef={castMap.guest1}
              position={shot.id === 's66_kids_same_elevator' ? [2.1, 0, -6.2] : [6.2, 0, -3.5]}
              rotation={[0, -0.35, 0]}
              pose="idle"
              faceExpression="happy"
            />
            <CastCharacter
              roleName="Charlie"
              castRef={castMap.guest2}
              position={[-6.4, 0, 1.2]}
              rotation={[0, 0.75, 0]}
              pose="idle"
              faceExpression="focused"
            />
          </>
        )}

        {/* === LOWER WORKSHOP (Cold Blue Industrial) === */}
        {shot.set === 'workshop' && (
          <>
            <LowerWorkshopSet
              lightDim={bulbDim}
              motorY={motorY}
              roofHole={roofHole}
              lockerOpen={lockerOpen}
              showGiftBoxes={frame >= 4928}
              fanSpinDir={fanSpinDir}
              conveyorReverse={conveyorReverse}
              deskLampOn={deskLampOn}
              toyCarX={toyCarX}
              winchPulseUp={shot.id === 's24_pulses_shoot_up'}
              mainPipePulse={shot.id === 's53_track_pipe_to_workshop' ? 'down' : 'none'}
              showDeadBattery={shot.id === 's28_dead_battery_fail'}
            />
            <CastCharacter
              roleName="Huss"
              castRef={castMap.protagonist}
              position={
                shot.id === 's16_huss_listens_pipe' || shot.id === 's17_huss_pulls_hand_back'
                  ? [-4.4, 0, -4.2]
                  : shot.id === 's23_huss_grabs_rails' || shot.id === 's24_pulses_shoot_up'
                    ? [0, 0, -1.0]
                    : shot.id === 's28_dead_battery_fail' || shot.id === 's29_fan_spins_backwards' || shot.id === 's30_papers_blast_face'
                      ? [-0.6, 0, 3.3]
                      : shot.id === 's32_lamp_to_toy_car'
                        ? [0.4, 0, 3.3]
                        : shot.id === 's31_conveyor_burlap'
                          ? [4.0, 0, 1.6]
                          : shot.id === 's68_locker_six_gifts' || shot.id === 's69_touch_box_final_knock'
                            ? [1.2, 0, -4.4]
                            : [-1.4, 0, 0.2]
              }
              rotation={[0, shot.id === 's68_locker_six_gifts' || shot.id === 's69_touch_box_final_knock' ? 0.95 : 0.15, 0]}
              scale={hussScale}
              pose={hussPose}
              faceExpression={hussFace}
              performance={{speaking: isSpeaking && activeSpeaker === 'huss', speechLevel}}
            />
            {/* Falling yellow hard hat caught after the roof breach */}
            {shot.id === 's27_hardhat_drops_worker' && (
              <HardHatProp
                position={[
                  -1.4,
                  interpolate(frame, [1510, 1545], [8.5, 2.75], {extrapolateRight: 'clamp'}),
                  0.2,
                ]}
              />
            )}
            {/* Broken half-cuff engraved HUSS + Blueprint map on workbench */}
            {(shot.id === 's37_half_cuff_on_table' || shot.id === 's38_blueprint_map_unrolls') && (
              <>
                <BrassWristCuffProp position={[0, 1.32, 1.8]} broken engraving="HUSS" pulse={0.4} scale={1.15} />
                <PipeMapProp position={[0.2, 1.24, 1.8]} />
              </>
            )}
            {/* Sage in workshop (arrives through cargo elevator with pulsing brass cuff!) */}
            {frame >= 2145 && frame < 4435 && (
              <CastCharacter
                roleName="Sage"
                castRef={castMap.sage}
                position={shot.id === 's34_sage_steps_out_cuff' ? [0.2, 0, -5.2] : [1.8, 0, 0.2]}
                rotation={[0, -0.35, 0]}
                pose={isSpeaking && activeSpeaker === 'sage' ? 'talk' : 'idle'}
                faceExpression="scared"
                rightHandWrench
                brassWristCuff
                brassWristCuffPulse={cuffPulse}
                performance={{speaking: isSpeaking && activeSpeaker === 'sage', speechLevel}}
              />
            )}
            {/* Alex in dawn finale opening workshop locker revealing 6 birthday boxes */}
            {frame >= 4785 && (
              <CastCharacter
                roleName="Alex"
                castRef={castMap.alex}
                position={[6.8, 0, -4.4]}
                rotation={[0, -0.75, 0]}
                pose={shot.id === 's69_touch_box_final_knock' ? 'point' : 'idle'}
                faceExpression="happy"
                leftGloveRedPatch
                performance={{speaking: isSpeaking && activeSpeaker === 'alex', speechLevel}}
              />
            )}
            {/* Background mechanics Jules & Kai (spaced >= 3.2 units apart; cleared during private father-son locker finale!) */}
            {frame < 4785 && (
              <>
                <CastCharacter
                  roleName="Jules"
                  castRef={castMap.worker1}
                  position={[2.4, 0, -1.6]}
                  rotation={[0, -0.5, 0]}
                  pose={shot.id === 's27_hardhat_drops_worker' ? 'shrug' : 'idle'}
                  faceExpression={shot.id === 's27_hardhat_drops_worker' ? 'deadpan' : 'shocked'}
                  performance={{speaking: isSpeaking && activeSpeaker === 'worker', speechLevel}}
                />
                <CastCharacter
                  roleName="Kai"
                  castRef={castMap.worker2}
                  position={[-4.2, 0, 1.4]}
                  rotation={[0, 0.55, 0]}
                  pose="idle"
                  faceExpression="focused"
                />
              </>
            )}
          </>
        )}

        {/* === GOVERNOR SANCTUM & CHAIR ROOM === */}
        {shot.set === 'sanctum' && (
          <group>
            <GovernorSanctumSet
              tiltDeg={tiltDeg}
              breakerOff={breakerOff}
              drainActive={drainActive}
              wrenchBridged={wrenchBridged}
            />
            {/* Alex sitting in Huss's labeled chair — red-patched left glove knocks the pipe! */}
            <CastCharacter
              roleName="Alex"
              castRef={castMap.alex}
              position={[4.2, 0.35, -4.4]}
              rotation={[0, -0.25, 0]}
              pose={shot.id === 's43_reveal_dad_glove_knock' ? 'point' : 'sit'}
              faceExpression="focused"
              leftGloveRedPatch
              brassWristCuff
              brassWristCuffPulse={cuffPulse}
              performance={{speaking: isSpeaking && activeSpeaker === 'alex', speechLevel}}
            />
            {/* Max wearing golden siphon armor (inflated when full -> deflated when drained!) */}
            <CastCharacter
              roleName="Max"
              castRef={castMap.max}
              position={[-0.8, 0, -1.8]}
              rotation={[0, 0.15, 0]}
              pose={shot.id === 's46_max_blocks_breaker' ? 'point' : 'idle'}
              faceExpression={maxCharge < 0.3 ? 'shocked' : 'smug'}
              performance={{speaking: isSpeaking && activeSpeaker === 'max', speechLevel}}
            />
            <GovernorArmorOverlay position={[-0.8, 0, -1.8]} charge={maxCharge} />
            {drainActive && (
              <DirectionalEnergyPulses from={[-0.8, 3.1, -1.2]} to={[-4.1, 2.8, -2.5]} color="#fbbf24" count={6} speed={2.1} />
            )}
            {/* Huss & Sage during rescue & bridge climax */}
            {frame >= 3005 && (
              <>
                <CastCharacter
                  roleName="Huss"
                  castRef={castMap.protagonist}
                  position={
                    shot.id === 's54_huss_knocks_back'
                      ? [-4.4, 0, -1.6]
                      : shot.id === 's58_sage_bridges_wrench'
                        ? [-0.2, 0, -1.2]
                        : [-2.8, 0, -1.2]
                  }
                  rotation={[0, -0.2, 0]}
                  pose={hussPose}
                  faceExpression={hussFace}
                  performance={{speaking: isSpeaking && activeSpeaker === 'huss', speechLevel}}
                />
                <CastCharacter
                  roleName="Sage"
                  castRef={castMap.sage}
                  position={shot.id === 's58_sage_bridges_wrench' ? [-2.1, 0, -2.4] : [1.8, 0, -1.8]}
                  rotation={[0, -0.6, 0]}
                  pose="point"
                  faceExpression="focused"
                  rightHandWrench={!wrenchBridged}
                  brassWristCuff
                  brassWristCuffPulse={frame < 3900 ? cuffPulse : 0}
                  performance={{speaking: isSpeaking && activeSpeaker === 'sage', speechLevel}}
                />
              </>
            )}
          </group>
        )}

        {/* === FLOATING CITY EXTERIOR OVER OCEAN === */}
        {shot.set === 'exterior' && (
          <>
            <FloatingCityExterior
              cityY={cityY}
              tiltDeg={shot.id === 's47_city_tilts_exterior' ? -14 : 0}
              turbinePower={turbinePower}
              splashLevel={splashLevel}
            />
            {shot.id === 's62_ocean_splash_max' && (
              <group position={[0, 0.2, -4.5]}>
                {/* Small wet steel raft/catwalk ledge right above ocean waves */}
                <mesh position={[0, -0.15, 0]} receiveShadow>
                  <boxGeometry args={[5.8, 0.35, 3.8]} />
                  <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.4} />
                </mesh>
                <CastCharacter
                  roleName="Max"
                  castRef={castMap.max}
                  position={[0, 0.05, 0]}
                  rotation={[0, 0, 0]}
                  pose="sit"
                  faceExpression="shocked"
                />
                <GovernorArmorOverlay position={[0, 0.05, 0]} charge={0.05} />
                {/* Animated water splash spray ring drenching Max from behind! */}
                <mesh position={[0, 1.2 + splashLevel * 1.4, -2.2]} rotation={[0.35, 0, 0]}>
                  <ringGeometry args={[1.6 + splashLevel * 0.9, 2.8 + splashLevel * 1.4, 24]} />
                  <meshBasicMaterial color="#e0f2fe" transparent opacity={Math.max(0, 0.85 - splashLevel * 0.45)} side={THREE.DoubleSide} />
                </mesh>
              </group>
            )}
          </>
        )}
      </ThreeCanvas>

      {/* Clean English ShortsHUD captions at 68% viewport height ONLY (no badges/cards/emojis) */}
      {!hideCaptions && (
        <ShortsHUD
          captions={cuesData.captions as CaptionCue[]}
          style="tense"
          topPercent={68}
        />
      )}
    </AbsoluteFill>
  );
};
