import * as THREE from 'three';
import { SoundEngine } from './audio';
import { groundHeightAt } from './physics';
import type { MaterialBank } from './textures';
import type {
  AabbCollider,
  CrossingState,
  DraisineState,
  TrackBranchId,
  TrainState,
} from './types';

export const CROSSING_POS = new THREE.Vector3(96, 0, 0);
export const SWITCH_POS = new THREE.Vector3(150, 0, -34);
export const BOOTH_POS = new THREE.Vector3(85.5, 0, 10.5);

export const VILLAGE_STATION_CENTER = new THREE.Vector3(38, 0, 22);
export const FOREST_STATION_CENTER = new THREE.Vector3(264, 0, 120);

// Closed-loop electrified mainline (~1020m) crossing the E-W highway ONLY at x=96, z=0
export const TRACK_WAYPOINTS: THREE.Vector3[] = [
  new THREE.Vector3(24, 0, 22), // Village Station entry (strictly straight +X)
  new THREE.Vector3(38, 0, 22), // Village Station center
  new THREE.Vector3(52, 0, 22), // Village Station exit
  new THREE.Vector3(74, 0, 21),
  new THREE.Vector3(92, 0, 17),
  new THREE.Vector3(96, 0, 10), // Level Crossing straight -Z approach
  new THREE.Vector3(96, 0, 0),  // Level Crossing center (perpendicular to E-W road)
  new THREE.Vector3(96, 0, -10),
  new THREE.Vector3(102, 0, -24),
  new THREE.Vector3(124, 0, -34),
  new THREE.Vector3(138, 0, -34),
  new THREE.Vector3(150, 0, -34), // Railway Switch exact junction point
  new THREE.Vector3(162, 0, -34),
  new THREE.Vector3(186, 0, -35),
  new THREE.Vector3(245, 0, -40),
  new THREE.Vector3(315, 0, -38),
  new THREE.Vector3(366, 0, -20),
  new THREE.Vector3(378, 0, 0),   // Passes cleanly 28m east of highway turnaround
  new THREE.Vector3(366, 0, 32),
  new THREE.Vector3(332, 0, 86),
  new THREE.Vector3(282, 0, 120), // Forest Station entry (strictly straight -X)
  new THREE.Vector3(264, 0, 120), // Forest Station center
  new THREE.Vector3(246, 0, 120), // Forest Station exit
  new THREE.Vector3(205, 0, 114),
  new THREE.Vector3(140, 0, 86),
  new THREE.Vector3(72, 0, 62),
  new THREE.Vector3(26, 0, 48),
  new THREE.Vector3(14, 0, 34),
];

// Abandoned rusty wire-free spur branching off Mainline at Switch (150, -34) into NE forest depot
export const RUSTY_SPUR_WAYPOINTS: THREE.Vector3[] = [
  new THREE.Vector3(150, 0, -34),
  new THREE.Vector3(162, 0, -34),
  new THREE.Vector3(182, 0, -42),
  new THREE.Vector3(212, 0, -64),
  new THREE.Vector3(252, 0, -96),
  new THREE.Vector3(296, 0, -132),
  new THREE.Vector3(342, 0, -166), // Rusty wooden buffer stop in abandoned forest siding
];

export function createTrainTrackCurve(): THREE.CatmullRomCurve3 {
  const pts = TRACK_WAYPOINTS.map((p) => {
    return new THREE.Vector3(p.x, groundHeightAt(p.x, p.z) + 0.16, p.z);
  });
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.4);
}

export function createRustyTrackCurve(): THREE.CatmullRomCurve3 {
  const pts = RUSTY_SPUR_WAYPOINTS.map((p) => {
    return new THREE.Vector3(p.x, groundHeightAt(p.x, p.z) + 0.16, p.z);
  });
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45);
}

/**
 * Finds the closest curve parameter t in [0, 1] to a target XZ point.
 */
export function findClosestCurveT(
  curve: THREE.CatmullRomCurve3,
  tx: number,
  tz: number,
  samples = 2400
): { t: number; dist: number; point: THREE.Vector3 } {
  let bestT = 0;
  let bestDistSq = Infinity;
  const p = new THREE.Vector3();
  const bestPt = new THREE.Vector3();
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    curve.getPointAt(t, p);
    const d2 = (p.x - tx) * (p.x - tx) + (p.z - tz) * (p.z - tz);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestT = t;
      bestPt.copy(p);
    }
  }
  return { t: bestT, dist: Math.sqrt(bestDistSq), point: bestPt };
}

/**
 * Extrudes an arbitrary 2D cross-section profile [rightOffset, upOffset][] cleanly along a 3D curve.
 * Used for realistic trapezoidal ballast embankments and flat-top rail steel ribbons.
 */
function buildProfileRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  profile: [number, number][],
  closed: boolean
): THREE.BufferGeometry {
  const ringLen = profile.length;
  const ringCount = closed ? segments : segments + 1;
  const positions = new Float32Array(ringCount * ringLen * 3);
  const uvs = new Float32Array(ringCount * ringLen * 2);
  const indices: number[] = [];

  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < ringCount; i++) {
    const t = closed ? i / segments : i / segments;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tangent);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
    tangent.normalize();
    normal.crossVectors(tangent, up).normalize();

    for (let j = 0; j < ringLen; j++) {
      const [rx, ry] = profile[j];
      const vIdx = i * ringLen + j;
      positions[vIdx * 3] = p.x + normal.x * rx;
      positions[vIdx * 3 + 1] = p.y + ry;
      positions[vIdx * 3 + 2] = p.z + normal.z * rx;
      uvs[vIdx * 2] = j / (ringLen - 1);
      uvs[vIdx * 2 + 1] = t * 60;
    }
  }

  const stepMax = closed ? segments : segments;
  for (let i = 0; i < stepMax; i++) {
    const nextI = closed ? (i + 1) % segments : i + 1;
    for (let j = 0; j < ringLen - 1; j++) {
      const a = i * ringLen + j;
      const b = nextI * ringLen + j;
      const c = nextI * ringLen + (j + 1);
      const d = i * ringLen + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface CrossingRig {
  root: THREE.Group;
  armWest: THREE.Group;
  armEast: THREE.Group;
  redLightsA: THREE.MeshStandardMaterial[];
  redLightsB: THREE.MeshStandardMaterial[];
  autoSwitchHandle: THREE.Mesh;
  barrierLeverHandle: THREE.Mesh;
  bellSwitchHandle: THREE.Mesh;
  trackSwitchLeverHandle: THREE.Mesh;
  autoLedMat: THREE.MeshStandardMaterial;
  bellLedMat: THREE.MeshStandardMaterial;
  switchLedMat: THREE.MeshStandardMaterial;
  switchBladeGroup: THREE.Group;
  switchLanternMat: THREE.MeshStandardMaterial;
  controlAnchors: {
    kind: 'auto' | 'barrier' | 'bell' | 'switch';
    x: number;
    y: number;
    z: number;
  }[];
}

export interface RailwayWorldResult {
  trackGroup: THREE.Group;
  colliders: AabbCollider[];
  crossingRig: CrossingRig;
  villageStationPos: THREE.Vector3;
  forestStationPos: THREE.Vector3;
  villageStationT: number;
  forestStationT: number;
  crossingT: number;
  switchMainT: number;
}

export function buildRailwaySystem(
  mainCurve: THREE.CatmullRomCurve3,
  rustyCurve: THREE.CatmullRomCurve3,
  mats: MaterialBank
): RailwayWorldResult {
  const trackGroup = new THREE.Group();
  const colliders: AabbCollider[] = [];

  const villageHit = findClosestCurveT(mainCurve, VILLAGE_STATION_CENTER.x, VILLAGE_STATION_CENTER.z);
  const forestHit = findClosestCurveT(mainCurve, FOREST_STATION_CENTER.x, FOREST_STATION_CENTER.z);
  const crossingHit = findClosestCurveT(mainCurve, CROSSING_POS.x, CROSSING_POS.z);
  const switchHit = findClosestCurveT(mainCurve, SWITCH_POS.x, SWITCH_POS.z);

  // 1. Mainline Track Geometry (Ballast embankment + Concrete Sleepers + Twin Steel Rails + Catenary)
  buildTrackGeometrySet(trackGroup, mainCurve, mats, {
    closed: true,
    segments: 340,
    sleeperSpacing: 1.25,
    isRusty: false,
    electrified: true,
  });

  // 2. Rusty Abandoned Spur Geometry (Weathered wood sleepers, orange-brown oxide rails, NO wires)
  buildTrackGeometrySet(trackGroup, rustyCurve, mats, {
    closed: false,
    segments: 110,
    sleeperSpacing: 1.55,
    isRusty: true,
    electrified: false,
  });

  // Rusty buffer stop & abandoned wooden shed at the end of the rusty spur
  const endPt = rustyCurve.getPointAt(1.0);
  const endTan = rustyCurve.getTangentAt(1.0);
  const endRotY = Math.atan2(endTan.x, endTan.z);
  const bufferGrp = new THREE.Group();
  bufferGrp.position.copy(endPt);
  bufferGrp.rotation.y = endRotY;
  const rustBeamMat = new THREE.MeshStandardMaterial({ color: 0x6c3d28, roughness: 0.9, metalness: 0.35 });
  const redSignMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
  const bPostL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.3, 0.22), rustBeamMat);
  bPostL.position.set(-0.72, 0.55, 0);
  const bPostR = bPostL.clone();
  bPostR.position.x = 0.72;
  const bCross = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 0.24), redSignMat);
  bCross.position.set(0, 0.85, 0.12);
  bufferGrp.add(bPostL, bPostR, bCross);
  trackGroup.add(bufferGrp);
  colliders.push({
    id: 'rusty_buffer_stop',
    x: endPt.x,
    y: endPt.y,
    z: endPt.z,
    halfW: 1.1,
    halfH: 0.8,
    halfD: 0.5,
    rotY: endRotY,
    destructible: false,
    hp: 9999,
    maxHp: 9999,
    kind: 'world_prop',
  });

  // 3. Village & Forest Station Platforms — strictly aligned parallel to straight track tangent!
  const vPos = mainCurve.getPointAt(villageHit.t);
  const vTan = mainCurve.getTangentAt(villageHit.t).setY(0).normalize();
  const vNormal = new THREE.Vector3().crossVectors(vTan, new THREE.Vector3(0, 1, 0)).normalize();
  // Normal points North (-Z) from Eastbound (+X) tangent -> Village side!
  const vPlatCenter = vPos.clone().addScaledVector(vNormal, 3.65);
  const villageStation = buildStationPlatform(
    'village',
    vPlatCenter.x,
    vPos.y - 0.16,
    vPlatCenter.z,
    Math.atan2(vTan.x, vTan.z),
    mats,
    false,
    1
  );
  trackGroup.add(villageStation.group);
  colliders.push(...villageStation.colliders);

  const fPos = mainCurve.getPointAt(forestHit.t);
  const fTan = mainCurve.getTangentAt(forestHit.t).setY(0).normalize();
  const fNormal = new THREE.Vector3().crossVectors(fTan, new THREE.Vector3(0, 1, 0)).normalize();
  const fPlatCenter = fPos.clone().addScaledVector(fNormal, 3.65);
  const forestStation = buildStationPlatform(
    'forest',
    fPlatCenter.x,
    fPos.y - 0.16,
    fPlatCenter.z,
    Math.atan2(fTan.x, fTan.z),
    mats,
    true,
    1
  );
  trackGroup.add(forestStation.group);
  colliders.push(...forestStation.colliders);

  // 4. Railway Level Crossing + Crossing Attendant Booth + Track Switch Lever
  const crossingRig = buildCrossingAndBoothRig(mainCurve, switchHit.t, mats);
  trackGroup.add(crossingRig.root);
  colliders.push(
    {
      id: 'crossing_booth_body',
      x: BOOTH_POS.x,
      y: groundHeightAt(BOOTH_POS.x, BOOTH_POS.z),
      z: BOOTH_POS.z,
      halfW: 1.9,
      halfH: 1.7,
      halfD: 1.6,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'house',
    },
    {
      id: 'crossing_mast_west',
      x: CROSSING_POS.x - 5.2,
      y: groundHeightAt(CROSSING_POS.x - 5.2, -4.8),
      z: -4.8,
      halfW: 0.4,
      halfH: 2.2,
      halfD: 0.4,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'world_prop',
    },
    {
      id: 'crossing_mast_east',
      x: CROSSING_POS.x + 5.2,
      y: groundHeightAt(CROSSING_POS.x + 5.2, 4.8),
      z: 4.8,
      halfW: 0.4,
      halfH: 2.2,
      halfD: 0.4,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'world_prop',
    }
  );

  return {
    trackGroup,
    colliders,
    crossingRig,
    villageStationPos: vPos.clone(),
    forestStationPos: fPos.clone(),
    villageStationT: villageHit.t,
    forestStationT: forestHit.t,
    crossingT: crossingHit.t,
    switchMainT: switchHit.t,
  };
}

function buildTrackGeometrySet(
  parent: THREE.Group,
  curve: THREE.CatmullRomCurve3,
  mats: MaterialBank,
  opts: {
    closed: boolean;
    segments: number;
    sleeperSpacing: number;
    isRusty: boolean;
    electrified: boolean;
  }
): void {
  const totalLength = curve.getLength();
  const numSleepers = Math.floor(totalLength / opts.sleeperSpacing);

  // A. Trapezoidal crushed-stone ballast embankment
  const ballastMat = new THREE.MeshStandardMaterial({
    color: opts.isRusty ? 0x4b433a : 0x47505c,
    roughness: 0.96,
    metalness: 0.04,
  });
  const ballastProfile: [number, number][] = [
    [-2.15, -0.22],
    [-1.45, 0.0],
    [1.45, 0.0],
    [2.15, -0.22],
  ];
  const ballastGeo = buildProfileRibbonGeometry(curve, opts.segments, ballastProfile, opts.closed);
  const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
  ballastMesh.receiveShadow = true;
  parent.add(ballastMesh);

  // B. Instanced sleepers + metallic tie plates
  const sleeperGeo = new THREE.BoxGeometry(2.38, 0.14, 0.28);
  const sleeperMat = opts.isRusty
    ? new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.95 })
    : mats.wallConcreteMat;
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, numSleepers);
  sleeperInst.castShadow = true;
  sleeperInst.receiveShadow = true;

  const railMat = opts.isRusty
    ? new THREE.MeshStandardMaterial({ color: 0x7c3f26, roughness: 0.84, metalness: 0.32 })
    : new THREE.MeshStandardMaterial({ color: 0xd1dae6, roughness: 0.24, metalness: 0.9 });

  const dummy = new THREE.Object3D();
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const leftRailPts: THREE.Vector3[] = [];
  const rightRailPts: THREE.Vector3[] = [];
  const RAIL_GAUGE = 1.42;
  const halfGauge = RAIL_GAUGE / 2;

  for (let i = 0; i < numSleepers; i++) {
    const t = opts.closed ? i / numSleepers : i / Math.max(1, numSleepers - 1);
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tangent);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
    tangent.normalize();
    normal.crossVectors(tangent, up).normalize();

    const jitterYaw = opts.isRusty ? Math.sin(i * 1.7) * 0.06 : 0;
    dummy.position.set(p.x, p.y + 0.02, p.z);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    if (jitterYaw !== 0) dummy.rotateY(jitterYaw);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  parent.add(sleeperInst);

  // C. Twin flat-head steel rail ribbons along left and right rail curves
  const railSampleCount = opts.segments;
  for (let i = 0; i <= railSampleCount; i++) {
    const t = opts.closed ? (i % railSampleCount) / railSampleCount : i / railSampleCount;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tangent);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
    tangent.normalize();
    normal.crossVectors(tangent, up).normalize();

    leftRailPts.push(p.clone().addScaledVector(normal, -halfGauge).add(new THREE.Vector3(0, 0.11, 0)));
    rightRailPts.push(p.clone().addScaledVector(normal, halfGauge).add(new THREE.Vector3(0, 0.11, 0)));
  }

  const railCurveL = new THREE.CatmullRomCurve3(
    opts.closed ? leftRailPts.slice(0, -1) : leftRailPts,
    opts.closed
  );
  const railCurveR = new THREE.CatmullRomCurve3(
    opts.closed ? rightRailPts.slice(0, -1) : rightRailPts,
    opts.closed
  );
  const railProfile: [number, number][] = [
    [-0.065, 0.0],
    [-0.045, 0.07],
    [-0.055, 0.11],
    [0.055, 0.11],
    [0.045, 0.07],
    [0.065, 0.0],
  ];
  const railGeoL = buildProfileRibbonGeometry(railCurveL, opts.segments, railProfile, opts.closed);
  const railGeoR = buildProfileRibbonGeometry(railCurveR, opts.segments, railProfile, opts.closed);
  const meshRailL = new THREE.Mesh(railGeoL, railMat);
  const meshRailR = new THREE.Mesh(railGeoR, railMat);
  meshRailL.castShadow = true;
  meshRailR.castShadow = true;
  parent.add(meshRailL, meshRailR);

  // D. Overhead Catenary System (Masts + Cantilevers + Contact & Messenger Wires) for electrified mainline ONLY
  if (opts.electrified) {
    const poleSpacing = 22;
    const poleCount = Math.floor(totalLength / poleSpacing);
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.55,
      metalness: 0.7,
    });
    const mastGeo = new THREE.BoxGeometry(0.24, 6.2, 0.24);
    mastGeo.translate(0, 3.1, 0);
    const armGeo = new THREE.BoxGeometry(2.8, 0.12, 0.12);
    armGeo.translate(-1.35, 5.2, 0);
    const stayGeo = new THREE.BoxGeometry(2.6, 0.08, 0.08);
    stayGeo.rotateZ(0.32);
    stayGeo.translate(-1.3, 5.55, 0);

    const mastInst = new THREE.InstancedMesh(mastGeo, mastMat, poleCount);
    const armInst = new THREE.InstancedMesh(armGeo, mastMat, poleCount);
    const stayInst = new THREE.InstancedMesh(stayGeo, mastMat, poleCount);
    mastInst.castShadow = true;

    const contactWirePts: THREE.Vector3[] = [];
    const messengerWirePts: THREE.Vector3[] = [];
    const wireSampleCount = 140;

    for (let i = 0; i < poleCount; i++) {
      const t = i / poleCount;
      curve.getPointAt(t, p);
      curve.getTangentAt(t, tangent);
      tangent.y = 0;
      tangent.normalize();
      normal.crossVectors(tangent, up).normalize();

      // Skip poles right on the road asphalt crossing (x in [88..104], |z| < 7)
      const mastPos = p.clone().addScaledVector(normal, -2.55);
      dummy.position.set(mastPos.x, mastPos.y - 0.16, mastPos.z);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      // Mirror arm inward toward track center (+normal direction)
      if (Math.abs(mastPos.x - CROSSING_POS.x) < 6.5 && Math.abs(mastPos.z) < 6.5) {
        dummy.scale.set(0.01, 0.01, 0.01);
      } else {
        dummy.scale.set(1, 1, 1);
      }
      dummy.updateMatrix();
      mastInst.setMatrixAt(i, dummy.matrix);
      armInst.setMatrixAt(i, dummy.matrix);
      stayInst.setMatrixAt(i, dummy.matrix);
    }
    mastInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    stayInst.instanceMatrix.needsUpdate = true;
    mastInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    stayInst.computeBoundingSphere();
    parent.add(mastInst, armInst, stayInst);

    for (let i = 0; i < wireSampleCount; i++) {
      const t = i / wireSampleCount;
      curve.getPointAt(t, p);
      contactWirePts.push(new THREE.Vector3(p.x, p.y + 4.92, p.z));
      // Subtle catenary sag between masts
      const sag = Math.abs(Math.sin(t * poleCount * Math.PI)) * 0.28;
      messengerWirePts.push(new THREE.Vector3(p.x, p.y + 5.75 - sag, p.z));
    }

    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.85,
    });
    const contactCurve = new THREE.CatmullRomCurve3(contactWirePts, true);
    const messengerCurve = new THREE.CatmullRomCurve3(messengerWirePts, true);
    const contactMesh = new THREE.Mesh(
      new THREE.TubeGeometry(contactCurve, 200, 0.024, 4, true),
      wireMat
    );
    const messengerMesh = new THREE.Mesh(
      new THREE.TubeGeometry(messengerCurve, 200, 0.02, 4, true),
      wireMat
    );
    parent.add(contactMesh, messengerMesh);
  }
}

function buildStationPlatform(
  id: string,
  px: number,
  py: number,
  pz: number,
  rotY: number,
  mats: MaterialBank,
  isRusticWood: boolean,
  edgeSide: 1 | -1
): { group: THREE.Group; colliders: AabbCollider[] } {
  const group = new THREE.Group();
  group.position.set(px, py, pz);
  group.rotation.y = rotY;

  const colliders: AabbCollider[] = [];
  const platW = 4.2;
  const platH = 0.72;
  const platL = 22.0;

  const deckMat = isRusticWood ? mats.wallWoodMat : mats.wallConcreteMat;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(platW, platH, platL), deckMat);
  deck.position.y = platH / 2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Approach stairs on the outer side away from the rails
  const stairX = -edgeSide * (platW / 2 + 0.55);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 4.2), deckMat);
  step1.position.set(stairX, 0.18, 0);
  group.add(step1);

  colliders.push({
    id: `station_deck_${id}`,
    x: px,
    y: py,
    z: pz,
    halfW: platW / 2,
    halfH: platH / 2,
    halfD: platL / 2,
    rotY,
    destructible: false,
    hp: 9999,
    maxHp: 9999,
    kind: 'world_prop',
    isPlatform: true,
  });

  // Yellow safety edge line on the track-facing edge!
  const edgeLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.04, platL - 0.4),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
  );
  edgeLine.position.set(edgeSide * (platW / 2 - 0.25), platH + 0.02, 0);
  group.add(edgeLine);

  const shelterPillarsMat = new THREE.MeshStandardMaterial({
    color: isRusticWood ? 0x603813 : 0x334155,
    roughness: 0.7,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isRusticWood ? 0x78350f : 0x1e3a8a,
    roughness: 0.65,
  });

  for (const pzOffset of [-3.8, 3.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), shelterPillarsMat);
    pillar.position.set(-edgeSide * 0.6, platH + 1.6, pzOffset);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(platW + 0.4, 0.18, 10.5), roofMat);
  canopyRoof.position.set(0, platH + 3.2, 0);
  canopyRoof.castShadow = true;
  group.add(canopyRoof);

  for (const bz of [-2.4, 2.4]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.48, 1.8), mats.wallWoodMat);
    bench.position.set(-edgeSide * 0.6, platH + 0.24, bz);
    bench.castShadow = true;
    group.add(bench);
  }

  for (const lz of [-platL / 2 + 1.8, platL / 2 - 1.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), shelterPillarsMat);
    post.position.set(-edgeSide * (platW / 2 - 0.5), platH + 1.7, lz);
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, 0.32),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfef08a,
        emissiveIntensity: 2.4,
      })
    );
    lantern.position.set(-edgeSide * (platW / 2 - 0.5), platH + 3.2, lz);
    group.add(post, lantern);
  }

  return { group, colliders };
}

function buildCrossingAndBoothRig(
  mainCurve: THREE.CatmullRomCurve3,
  switchMainT: number,
  mats: MaterialBank
): CrossingRig {
  const root = new THREE.Group();
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.72 });
  const redPaintMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const yellowPaintMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

  // 1. Concrete Level Crossing Planking flush across the E-W Highway at (96, 0)
  const deckSlab = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.2, 9.2),
    mats.wallConcreteMat
  );
  deckSlab.position.set(CROSSING_POS.x, 0.08, 0);
  deckSlab.receiveShadow = true;
  root.add(deckSlab);

  for (const sz of [-4.4, 4.4]) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.35), yellowPaintMat);
    apron.position.set(CROSSING_POS.x, 0.16, sz);
    root.add(apron);
  }

  // 2. Two Crossing Barrier Gate Posts + Striped Arms (West at x=90.8, z=-4.7 and East at x=101.2, z=4.7)
  const makeBarrierPost = (px: number, pz: number, armDirZ: number): THREE.Group => {
    const postGrp = new THREE.Group();
    postGrp.position.set(px, groundHeightAt(px, pz), pz);

    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.55), darkSteelMat);
    ped.position.y = 0.575;
    ped.castShadow = true;
    postGrp.add(ped);

    const armPivot = new THREE.Group();
    armPivot.position.set(0, 1.05, 0);

    // Striped barrier arm (~8.4m across the highway)
    const segCount = 8;
    const segLen = 1.05;
    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.14, segLen),
        i % 2 === 0 ? redPaintMat : whitePaintMat
      );
      seg.position.set(0, 0, armDirZ * (0.45 + i * segLen));
      seg.castShadow = true;
      armPivot.add(seg);
    }
    // Counterweight on opposite end
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.9), darkSteelMat);
    counter.position.set(0, 0, -armDirZ * 0.75);
    armPivot.add(counter);

    postGrp.add(armPivot);
    root.add(postGrp);
    return armPivot;
  };

  const armWest = makeBarrierPost(CROSSING_POS.x - 5.2, -4.5, 1);
  const armEast = makeBarrierPost(CROSSING_POS.x + 5.2, 4.5, -1);

  // 3. Flashing Red Signal Masts + St. Andrew Crosses
  const redLightsA: THREE.MeshStandardMaterial[] = [];
  const redLightsB: THREE.MeshStandardMaterial[] = [];

  for (const [mx, mz, facing] of [
    [CROSSING_POS.x - 5.2, 4.8, -Math.PI / 2],
    [CROSSING_POS.x + 5.2, -4.8, Math.PI / 2],
  ] as [number, number, number][]) {
    const mastGrp = new THREE.Group();
    mastGrp.position.set(mx, groundHeightAt(mx, mz), mz);
    mastGrp.rotation.y = facing;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 8), darkSteelMat);
    pole.position.y = 1.8;
    pole.castShadow = true;
    mastGrp.add(pole);

    // X-cross sign
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.08), whitePaintMat);
    crossA.position.set(0, 3.3, 0.12);
    crossA.rotation.z = 0.58;
    const crossB = crossA.clone();
    crossB.rotation.z = -0.58;
    mastGrp.add(crossA, crossB);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 0.14), darkSteelMat);
    backing.position.set(0, 2.45, 0.08);
    mastGrp.add(backing);

    const matA = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
    });
    const matB = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
    });
    const lensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10);
    lensGeo.rotateX(Math.PI / 2);
    const lensA = new THREE.Mesh(lensGeo, matA);
    lensA.position.set(-0.28, 2.45, 0.12);
    const lensB = new THREE.Mesh(lensGeo, matB);
    lensB.position.set(0.28, 2.45, 0.12);
    mastGrp.add(lensA, lensB);
    redLightsA.push(matA);
    redLightsB.push(matB);

    root.add(mastGrp);
  }

  // 4. Crossing Attendant Booth ("Будка дежурного по переезду") at (85.5, 10.5)
  const boothGrp = new THREE.Group();
  const by = groundHeightAt(BOOTH_POS.x, BOOTH_POS.z);
  boothGrp.position.set(BOOTH_POS.x, by, BOOTH_POS.z);

  const boothWallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
  const boothTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.55 });
  const boothRoofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
  const boothGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.45,
    roughness: 0.1,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 3.2), mats.wallStoneMat);
  plinth.position.y = 0.15;
  plinth.receiveShadow = true;
  boothGrp.add(plinth);

  // Back & side walls leaving open front porch/counter facing the tracks (+X / -Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.7, 3.0), boothWallMat);
  backWall.position.set(-1.68, 1.65, 0);
  backWall.castShadow = true;
  const sideWallS = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 0.24), boothWallMat);
  sideWallS.position.set(0, 1.65, 1.38);
  sideWallS.castShadow = true;
  const sideWallN = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.15, 0.24), boothWallMat);
  sideWallN.position.set(0, 0.88, -1.38);
  const windowN = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.08), boothGlassMat);
  windowN.position.set(0, 2.0, -1.38);

  const frontWallLow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.1, 3.0), boothTrimMat);
  frontWallLow.position.set(1.68, 0.85, 0);
  const windowE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 2.4), boothGlassMat);
  windowE.position.set(1.68, 2.0, 0);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 3.7), boothRoofMat);
  roof.position.y = 3.1;
  roof.castShadow = true;
  boothGrp.add(backWall, sideWallS, sideWallN, windowN, frontWallLow, windowE, roof);

  // Outdoor/Porch Control Desk mounted on the north-facing corner of the booth (easy click/touch access!)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 0.72), darkSteelMat);
  desk.position.set(0.2, 0.78, -1.85);
  desk.castShadow = true;
  boothGrp.add(desk);

  const makeBoothLever = (lx: number, baseColor: number, ledColor: number) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), darkSteelMat);
    base.position.set(lx, 1.3, -1.85);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.4 })
    );
    handle.position.set(lx, 1.5, -1.85);
    const ledMat = new THREE.MeshStandardMaterial({
      color: ledColor,
      emissive: ledColor,
      emissiveIntensity: 1.5,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), ledMat);
    led.position.set(lx, 1.32, -2.06);
    boothGrp.add(base, handle, led);
    return { handle, ledMat };
  };

  const ctrlAuto = makeBoothLever(-0.85, 0x22c55e, 0x22c55e);
  const ctrlBarrier = makeBoothLever(-0.28, 0xef4444, 0xf59e0b);
  const ctrlBell = makeBoothLever(0.28, 0xfacc15, 0xfef08a);
  const ctrlSwitch = makeBoothLever(0.85, 0x38bdf8, 0x22c55e);

  root.add(boothGrp);

  // 5. Railway Switch Stand & Movable Tongue Blades at SWITCH_POS (150, -34)
  const swPt = mainCurve.getPointAt(switchMainT);
  const swTan = mainCurve.getTangentAt(switchMainT).setY(0).normalize();
  const swRotY = Math.atan2(swTan.x, swTan.z);

  const switchGrp = new THREE.Group();
  switchGrp.position.set(swPt.x, swPt.y - 0.16, swPt.z);
  switchGrp.rotation.y = swRotY;

  const switchBladeGroup = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(0.08, 0.12, 4.6);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.3 });
  const bL = new THREE.Mesh(bladeGeo, bladeMat);
  bL.position.set(-0.68, 0.24, 2.3);
  const bR = new THREE.Mesh(bladeGeo, bladeMat);
  bR.position.set(0.68, 0.24, 2.3);
  switchBladeGroup.add(bL, bR);
  switchGrp.add(switchBladeGroup);

  const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 0.35), darkSteelMat);
  standPost.position.set(-2.1, 0.45, 0.8);
  const switchLanternMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
  });
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), switchLanternMat);
  lantern.position.set(-2.1, 1.1, 0.8);
  const trackSideHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), yellowPaintMat);
  trackSideHandle.position.set(-2.1, 0.85, 0.8);
  switchGrp.add(standPost, lantern, trackSideHandle);
  root.add(switchGrp);

  const controlAnchors: CrossingRig['controlAnchors'] = [
    { kind: 'auto', x: BOOTH_POS.x - 0.85, y: by + 1.4, z: BOOTH_POS.z - 1.85 },
    { kind: 'barrier', x: BOOTH_POS.x - 0.28, y: by + 1.4, z: BOOTH_POS.z - 1.85 },
    { kind: 'bell', x: BOOTH_POS.x + 0.28, y: by + 1.4, z: BOOTH_POS.z - 1.85 },
    { kind: 'switch', x: BOOTH_POS.x + 0.85, y: by + 1.4, z: BOOTH_POS.z - 1.85 },
    { kind: 'switch', x: swPt.x - 1.8, y: swPt.y + 0.8, z: swPt.z - 1.5 },
  ];

  return {
    root,
    armWest,
    armEast,
    redLightsA,
    redLightsB,
    autoSwitchHandle: ctrlAuto.handle,
    barrierLeverHandle: ctrlBarrier.handle,
    bellSwitchHandle: ctrlBell.handle,
    trackSwitchLeverHandle: ctrlSwitch.handle,
    autoLedMat: ctrlAuto.ledMat,
    bellLedMat: ctrlBell.ledMat,
    switchLedMat: ctrlSwitch.ledMat,
    switchBladeGroup,
    switchLanternMat,
    controlAnchors,
  };
}

/**
 * Steps the Elektrichka commuter train along the electrified mainline loop.
 * Stops 30s at each station with doors open, closes doors 3s before departure,
 * and stops safely before entering an unpowered rusty spur if the track switch is left open.
 */
export function stepTrainKinematics(
  train: TrainState,
  curve: THREE.CatmullRomCurve3,
  dt: number,
  sound: SoundEngine,
  villageT = 0.0,
  forestT = 0.58
): void {
  const totalLength = curve.getLength();
  const stationLocations: { id: 'village' | 'forest'; t: number }[] = [
    { id: 'village', t: villageT },
    { id: 'forest', t: forestT },
  ];

  if (train.atStation) {
    train.speed = 0;
    train.stationWaitTimer = Math.max(0, train.stationWaitTimer - dt);

    if (train.stationWaitTimer > 3.0) {
      train.doorsOpen = true;
      train.doorAnim = Math.min(1.0, train.doorAnim + dt * 2.2);
    } else {
      if (train.doorsOpen) {
        train.doorsOpen = false;
        sound.playTrainDoors(false);
        sound.playTrainChime();
      }
      train.doorAnim = Math.max(0.0, train.doorAnim - dt * 2.5);
    }

    if (train.stationWaitTimer <= 0) {
      sound.playTrainHorn();
      train.atStation = null;
      train.chimePlayed = false;
      train.targetSpeed = 17.0;
    }
  }

  if (!train.atStation) {
    train.doorAnim = Math.max(0, train.doorAnim - dt * 3.0);

    let nearStation: { id: 'village' | 'forest'; t: number } | null = null;
    let distToStation = 999;

    for (const st of stationLocations) {
      let diff = st.t - train.progress;
      while (diff < -0.5) diff += 1.0;
      while (diff > 0.5) diff -= 1.0;
      const meterDist = diff * totalLength;
      if (meterDist > 0.25 && meterDist < 42.0) {
        nearStation = st;
        distToStation = meterDist;
        break;
      }
    }

    if (nearStation) {
      if (distToStation <= 1.4) {
        train.progress = nearStation.t;
        train.atStation = nearStation.id;
        train.stationWaitTimer = 30.0;
        train.speed = 0;
        train.doorsOpen = true;
        sound.playTrainDoors(true);
        sound.playTrainChime();
      } else {
        train.targetSpeed = Math.max(2.0, (distToStation / 40.0) * 14.0);
      }
    } else {
      train.targetSpeed = 17.0;
    }

    const accelRate = train.speed < train.targetSpeed ? 4.8 : 7.4;
    if (train.speed < train.targetSpeed) {
      train.speed = Math.min(train.targetSpeed, train.speed + accelRate * dt);
    } else if (train.speed > train.targetSpeed) {
      train.speed = Math.max(train.targetSpeed, train.speed - accelRate * dt);
    }

    const deltaMeters = train.speed * dt;
    train.progress = (train.progress + deltaMeters / totalLength) % 1.0;
    if (train.progress < 0) train.progress += 1.0;
  }

  const pos = curve.getPointAt(train.progress);
  const tangent = curve.getTangentAt(train.progress);
  train.x = pos.x;
  train.y = pos.y;
  train.z = pos.z;
  train.rotY = Math.atan2(tangent.x, tangent.z);
}

/**
 * Steps the Crossing Auto/Manual logic, barrier arm animation, flashing red lights, and bell timer.
 */
export function stepCrossingLogic(
  crossing: CrossingState,
  train: { x: number; z: number; atStation: string | null },
  draisines: readonly { x: number; z: number; speed: number }[],
  dt: number
): boolean {
  let approaching = false;
  const distTrain = Math.hypot(train.x - CROSSING_POS.x, train.z - CROSSING_POS.z);
  if (distTrain < 58 && train.atStation === null) {
    approaching = true;
  }
  for (const d of draisines) {
    if (Math.hypot(d.x - CROSSING_POS.x, d.z - CROSSING_POS.z) < 42 && Math.abs(d.speed) > 0.4) {
      approaching = true;
      break;
    }
  }
  crossing.trainApproaching = approaching;

  const targetClosed = crossing.autoMode ? approaching : crossing.manualBarriersClosed;
  const targetBell = crossing.autoMode ? approaching : crossing.manualBellOn || crossing.manualBarriersClosed;

  crossing.bellOn = targetBell;
  if (targetClosed) {
    crossing.barrierAnim = Math.min(1, crossing.barrierAnim + dt * 1.15);
  } else {
    crossing.barrierAnim = Math.max(0, crossing.barrierAnim - dt * 1.15);
  }

  if (crossing.bellOn || crossing.barrierAnim > 0.05) {
    crossing.lightsTimer += dt;
  } else {
    crossing.lightsTimer = 0;
  }

  return crossing.barrierAnim > 0.25;
}

/**
 * Steps an Electric Draisine forward or backward along either Mainline ('main') or Rusty Spur ('rusty'),
 * handling seamless track-switch transitions at switchMainT when switchToRusty is enabled.
 */
export function stepDraisineKinematics(
  draisine: DraisineState,
  mainCurve: THREE.CatmullRomCurve3,
  rustyCurve: THREE.CatmullRomCurve3,
  throttle: number,
  brake: boolean,
  switchMainT: number,
  switchToRusty: boolean,
  dt: number
): void {
  const MAX_FWD = 22.0;
  const MAX_REV = -18.0;
  const ACCEL = 16.0;

  if (brake) {
    const decel = 26.0 * dt;
    if (Math.abs(draisine.speed) <= decel) draisine.speed = 0;
    else draisine.speed -= Math.sign(draisine.speed) * decel;
  } else if (Math.abs(throttle) > 0.05) {
    draisine.speed += throttle * ACCEL * dt;
  } else {
    const drag = 4.5 * dt;
    if (Math.abs(draisine.speed) <= drag) draisine.speed = 0;
    else draisine.speed -= Math.sign(draisine.speed) * drag;
  }
  draisine.speed = Math.max(MAX_REV, Math.min(MAX_FWD, draisine.speed));

  const activeCurve = draisine.branch === 'main' ? mainCurve : rustyCurve;
  const len = activeCurve.getLength();
  const prevT = draisine.progress;
  const nextT = prevT + (draisine.speed * dt) / len;

  if (draisine.branch === 'main') {
    let wrappedT = nextT % 1.0;
    if (wrappedT < 0) wrappedT += 1.0;

    // Check forward passage over the switch onto Rusty Spur
    if (switchToRusty && draisine.speed > 0.2) {
      const crossedForward =
        (prevT <= switchMainT && nextT >= switchMainT) ||
        Math.abs(wrappedT - switchMainT) < 0.008;
      if (crossedForward) {
        draisine.branch = 'rusty';
        draisine.progress = 0.025;
      } else {
        draisine.progress = wrappedT;
      }
    } else {
      draisine.progress = wrappedT;
    }
  } else {
    // On Rusty Spur (open branch 0 .. 0.985)
    if (nextT <= 0.01 && draisine.speed < 0) {
      // Reversed cleanly back onto Mainline at switch junction!
      draisine.branch = 'main';
      draisine.progress = (switchMainT - 0.012 + 1.0) % 1.0;
    } else if (nextT >= 0.985) {
      // Buffer stop clamp at end of rusty siding
      draisine.progress = 0.985;
      if (draisine.speed > 0) draisine.speed = 0;
    } else {
      draisine.progress = nextT;
    }
  }

  const curve = draisine.branch === 'main' ? mainCurve : rustyCurve;
  const pos = curve.getPointAt(draisine.progress);
  const tan = curve.getTangentAt(draisine.progress);
  draisine.x = pos.x;
  draisine.y = pos.y;
  draisine.z = pos.z;
  draisine.rotY = Math.atan2(tan.x, tan.z);
}

/**
 * Finds the nearest point across both Mainline and Rusty tracks for spawning a Draisine in Build Mode.
 */
export function findNearestTrackSpot(
  mainCurve: THREE.CatmullRomCurve3,
  rustyCurve: THREE.CatmullRomCurve3,
  x: number,
  z: number
): { branch: TrackBranchId; progress: number; point: THREE.Vector3; rotY: number; dist: number } {
  const mHit = findClosestCurveT(mainCurve, x, z, 280);
  const rHit = findClosestCurveT(rustyCurve, x, z, 120);
  if (rHit.dist < mHit.dist) {
    const tan = rustyCurve.getTangentAt(rHit.t);
    return {
      branch: 'rusty',
      progress: Math.max(0.04, Math.min(0.95, rHit.t)),
      point: rHit.point,
      rotY: Math.atan2(tan.x, tan.z),
      dist: rHit.dist,
    };
  }
  const tan = mainCurve.getTangentAt(mHit.t);
  return {
    branch: 'main',
    progress: mHit.t,
    point: mHit.point,
    rotY: Math.atan2(tan.x, tan.z),
    dist: mHit.dist,
  };
}
