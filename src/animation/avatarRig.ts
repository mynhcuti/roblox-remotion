import {faceLayout} from './faceAtlas';
import * as THREE from 'three';
import {bindFace, faceState, type FaceInput} from './face';
import {stabilizeGarment} from './garment';
import {createHandProps, gripWeight} from './handProps';
import {computeAutoGroundDeltaY, evaluatePoseWithMotion, type PoseMotionOptions} from './poses';

type Input = PoseMotionOptions & FaceInput & {headPitchOffset?: number};

// Exact exports are already posed. Insert pivots without changing any rest vertices.
// Only recognize the segmented export when both its numbering and proportions agree.
export function recoverPivots(base: THREE.Object3D) {
  const parts = Array.from({length: 15}, (_, i) => base.getObjectByName('Player' + (i + 1)));
  if (!parts[0] || base.getObjectByName('Head')) return;
  base.updateWorldMatrix(true, true);
  const bounds = (node: THREE.Object3D) => new THREE.Box3().setFromObject(node);
  const centers = parts.map((p) => p && bounds(p).getCenter(new THREE.Vector3()));
  const pivot = (name: string, i: number, parent: THREE.Object3D, ratio = 1) => {
    const part = parts[i - 1]!;
    const box = bounds(part);
    const point = box.getCenter(new THREE.Vector3());
    point.y = THREE.MathUtils.lerp(box.min.y, box.max.y, ratio);
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(parent.worldToLocal(point));
    parent.add(g);
    g.attach(part);
    return g;
  };
  let chest = base;
  // Segmented R6 exports number the legs first and the head last.
  // Check the spatial order before interpreting unnamed Player meshes.
  if (
    centers.slice(0, 6).every(Boolean) && !parts[6] &&
    centers[5]!.y > centers[4]!.y &&
    centers[4]!.y > Math.max(centers[0]!.y, centers[1]!.y) &&
    centers[2]!.x < centers[0]!.x && centers[0]!.x < centers[1]!.x &&
    centers[1]!.x < centers[3]!.x
  ) {
    const torso = pivot('Torso', 5, base, 0.5);
    pivot('RightHip', 1, torso);
    pivot('LeftHip', 2, torso);
    pivot('RightShoulder', 3, torso, 0.93);
    pivot('LeftShoulder', 4, torso, 0.93);
    const head = pivot('Head', 6, torso, 0);
    const neck = bounds(parts[5]!).min.y;
    for (const item of [...base.children].filter((c) => c.name.startsWith('Handle'))) {
      (bounds(item).min.y >= neck ? head : torso).attach(item);
    }
    return;
  }
  if (
    centers.every(Boolean) &&
    centers[0]!.y > centers[8]!.y &&
    centers[8]!.y > centers[7]!.y &&
    Math.min(centers[1]!.x, centers[2]!.x, centers[3]!.x) < centers[7]!.x &&
    Math.max(centers[4]!.x, centers[5]!.x, centers[6]!.x) > centers[7]!.x &&
    centers[9]!.y < centers[11]!.y &&
    centers[12]!.y < centers[14]!.y
  ) {
    const pelvis = pivot('LowerTorso', 8, base, 0.5);
    chest = pivot('UpperTorso', 9, pelvis, 0);
    for (const side of ['Right', 'Left']) {
      const r = side === 'Right';
      const [handI, lowerArmI, upperArmI] = (r ? [2, 3, 4] : [5, 6, 7]).sort(
        (a, b) => centers[a - 1]!.y - centers[b - 1]!.y,
      );
      const arm = pivot(side + 'UpperArm', upperArmI, chest, 0.88);
      const elbow = pivot(side + 'LowerArm', lowerArmI, arm, 0.88);
      pivot(side + 'Hand', handI, elbow, 0.86);
      const [footI, lowerLegI, upperLegI] = (r ? [13, 14, 15] : [10, 11, 12]).sort(
        (a, b) => centers[a - 1]!.y - centers[b - 1]!.y,
      );
      const thigh = pivot(side + 'UpperLeg', upperLegI, pelvis, 0.93);
      const knee = pivot(side + 'LowerLeg', lowerLegI, thigh, 0.87);
      pivot(side + 'Foot', footI, knee, 0.85);
    }
  }
  // Exact exports with both hands replaced by accessories can have 13 body
  // meshes. Player1 is a forearm, Player7 carries the original textured head.
  // Check the geometry too, so a truncated 15-part export doesn't match.
  const compactHead =
    centers.slice(0, 13).every(Boolean) && !parts[13] && !parts[14] &&
    centers[6]!.y > centers[5]!.y && centers[5]!.y > centers[4]!.y &&
    centers[0]!.x < centers[4]!.x && centers[4]!.x < centers[2]!.x &&
    centers[7]!.y > centers[8]!.y && centers[8]!.y > centers[9]!.y &&
    centers[10]!.y > centers[11]!.y && centers[11]!.y > centers[12]!.y;
  const headIndex = compactHead ? 7 : 1;
  const head = pivot('Head', headIndex, chest, 0);
  const headBox = bounds(parts[headIndex - 1]!);
  for (const item of [...base.children].filter((c) => c.name.startsWith('Handle'))) {
    const b = bounds(item);
    const size = b.getSize(new THREE.Vector3());
    // Some exports include a flat floating text badge next to the head.
    if (size.z < 0.09 && size.x > 2 * size.y && b.min.y > headBox.min.y && !b.intersectsBox(headBox)) {
      item.visible = false;
      continue;
    }
    // Long hair can reach the waist while its crown sits above the head.
    const longHair = compactHead && b.max.y >= headBox.max.y && b.intersectsBox(headBox);
    if (longHair || faceLayout(item) || b.min.y > headBox.min.y - headBox.getSize(new THREE.Vector3()).y * 0.45) head.attach(item);
    else if (chest !== base) {
      const center = b.getCenter(new THREE.Vector3());
      const hand = ['LeftHand', 'RightHand']
        .map((k) => base.getObjectByName(k)!)
        .find((node) => bounds(node).distanceToPoint(center) < 0.3 && b.getSize(new THREE.Vector3()).length() < 1.5);
      (hand ?? chest).attach(item);
    }
  }
}

export function createAvatarRig(root: THREE.Object3D) {
  const get = (name: string) => root.getObjectByName(name);
  const exact = get('RobloxExactRoot');
  if (exact) recoverPivots(exact);
  const torso = get('LowerTorso') ?? get('Torso');
  const upper = get('UpperTorso');
  const head = get('NeckPivot') ?? get('Head');
  const hand = get('RightHand');
  const shoulder = get('RightShoulder') ?? get('RightUpperArm');
  const other = get('LeftShoulder') ?? get('LeftUpperArm');
  const elbow = get('RightLowerArm'),
    otherElbow = get('LeftLowerArm');
  const hip = get('RightHip') ?? get('RightUpperLeg'),
    otherHip = get('LeftHip') ?? get('LeftUpperLeg');
  const knee = get('RightLowerLeg'),
    otherKnee = get('LeftLowerLeg');
  const body = torso ?? exact ?? root;
  const base = body.position.clone(),
    restRotation = body.quaternion.clone();
  const legLength = THREE.MathUtils.clamp(base.y, 1.2, 3);
  const cleanup: (() => void)[] = [];
  const factory = get('AvatarRoot');
  if (factory && head && torso) {
    for (const item of [...head.children].filter((c) => /^Attach_(back|front|shoulder)_/.test(c.name))) {
      (upper ?? torso).attach(item);
      if (item.userData.baseAnchor) item.userData = {...item.userData, baseAnchor: item.position.toArray()};
    }
  }
  let garmentParts = 0;
  factory?.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.parent?.userData.isSkinned || mesh.userData.nativeWeights) return;
    const bones = mesh.skeleton.bones;
    if (!((bones.length === 10 && bones[0].name === 'LowerTorso') || (bones.length === 5 && bones[0].name === 'Torso')))
      return;
    const original = mesh.geometry;
    const geo = original.clone();
    const indices = geo.getAttribute('skinIndex').array,
      weights = geo.getAttribute('skinWeight').array;
    if (!(indices instanceof Uint16Array || indices instanceof Uint8Array) || !(weights instanceof Float32Array)) {
      geo.dispose();
      return;
    }
    garmentParts += stabilizeGarment(
      geo.getAttribute('position').array,
      geo.index?.array,
      indices,
      weights,
      bones.length === 10,
      Math.abs(shoulder?.position.x ?? 1.5) / 1.5 || 1,
      legLength / (upper ? 2.2 : 3),
    );
    mesh.geometry = geo;
    cleanup.push(() => {
      mesh.geometry = original;
      geo.dispose();
    });
  });
  const face = bindFace(root);
  const props = createHandProps();
  const mount = hand ?? elbow ?? shoulder;
  if (mount) {
    mount.add(props.root);
    props.root.position.set(0, hand ? -0.31 : elbow ? -0.95 : -1.85, 0);
    if (exact && hand) {
      const box = new THREE.Box3().setFromObject(hand);
      const point = box.getCenter(new THREE.Vector3());
      point.y = box.min.y;
      props.root.position.copy(hand.worldToLocal(point));
      props.root.scale.setScalar(0.72);
    }
    props.show();
  }
  const feet = [get('LeftFoot'), get('RightFoot')].filter((f): f is THREE.Object3D => Boolean(f));
  const floor = () => {
    if (!feet.length || !body.parent) return 0;
    body.updateWorldMatrix(true, true);
    const inverse = body.parent.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    for (const f of feet)
      f.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        box.union(
          m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld)),
        );
      });
    return box.isEmpty() ? 0 : box.min.y;
  };
  const ground = floor();
  const hasRig = Boolean(torso && shoulder && hip);
  return {
    hasRig,
    hasHand: Boolean(mount),
    faceMode: face?.mode ?? 'Tĩnh',
    garmentParts,
    kind: hasRig ? (upper ? 'R15' : 'R6') + (exact ? ' phục dựng' : '') : head ? 'Chỉ đầu và thân' : 'Khối tĩnh',
    dispose() {
      face?.dispose();
      props.dispose();
      cleanup.forEach((fn) => fn());
    },
    apply(input: Input, frame: number, fps: number) {
      const p = evaluatePoseWithMotion(input.pose, frame, fps, {...input, rigLegLength: legLength});
      const [x, y, z] = p.torsoPosOffset;
      const [pitch, yaw, roll] = p.torsoRot;
      body.position.copy(base).add(new THREE.Vector3(x, torso ? y : Math.max(0, y), z));
      const twist = upper && !p.fromClip ? 0.6 : 0;
      body.rotation.set(pitch * (1 - twist), yaw * (1 - twist), roll * (1 - twist));
      body.quaternion.premultiply(restRotation);
      upper?.rotation.set(pitch * twist, yaw * twist, roll * twist);
      head?.rotation.set(
        p.neckRot[0] + (input.headPitchOffset ?? 0),
        p.neckRot[1] + (input.headYawOffset ?? 0),
        p.neckRot[2],
      );
      other?.rotation.set(...p.leftShoulderRot);
      shoulder?.rotation.set(...p.rightShoulderRot);
      otherElbow?.rotation.set(p.leftElbowX ?? -0.12, 0, 0);
      elbow?.rotation.set(p.rightElbowX ?? -0.12, 0, 0);
      otherHip?.rotation.set(...p.leftHipRot);
      hip?.rotation.set(...p.rightHipRot);
      otherKnee?.rotation.set(p.leftKneeX ?? Math.abs(p.leftHipRot[0]) * 0.52, 0, 0);
      knee?.rotation.set(p.rightKneeX ?? Math.abs(p.rightHipRot[0]) * 0.52, 0, 0);
      const prop = input.performance?.prop ?? (input.pose === 'scroll_phone' ? 'phone' : undefined);
      const w = gripWeight(
        prop,
        input.performance?.previous?.prop,
        frame - (input.poseStartFrame ?? -8),
        input.performance?.blendFrames,
      );
      if (shoulder && w && input.pose !== 'hold_two_hands') {
        const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(elbow ? -0.38 : -1.28, 0.42, 0.12));
        shoulder.quaternion.slerp(target, w);
        if (elbow) elbow.rotation.x = THREE.MathUtils.lerp(elbow.rotation.x, -1.1, w);
      }
      props.show(prop);
      props.root.rotation.x = Math.PI / 2;
      const seatedOrLow =
        input.performance?.seated ||
        ['jump_cheer', 'sit', 'sit_desk', 'kneel_inspect', 'knocked_down'].includes(input.pose);
      if (torso && feet.length && !p.airborne && !seatedOrLow) {
        body.position.y += THREE.MathUtils.clamp(ground - floor(), -0.55, 0.55);
      } else if (torso && !feet.length) body.position.y += computeAutoGroundDeltaY(input.pose, p, legLength);
      face?.update(faceState(input, frame, fps));
    },
  };
}
