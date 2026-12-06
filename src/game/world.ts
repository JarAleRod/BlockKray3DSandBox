import * as THREE from 'three';
import { WORLD_RADIUS } from './catalog';
import { buildTrafficLightRig, type TrafficLightRig } from './models';
import { groundHeightAt } from './physics';
import type { MaterialBank } from './textures';
import {
  BOOTH_POS,
  buildRailwaySystem,
  CROSSING_POS,
  createRustyTrackCurve,
  createTrainTrackCurve,
  type CrossingRig,
} from './train';
import type { AabbCollider } from './types';

export interface WorldBuildResult {
  worldGroup: THREE.Group;
  staticColliders: AabbCollider[];
  raycastBlockers: THREE.Object3D[];
  villageHouseCenters: { x: number; z: number }[];
  trafficLights: TrafficLightRig[];
  trackCurve: THREE.CatmullRomCurve3;
  rustyCurve: THREE.CatmullRomCurve3;
  crossingRig: CrossingRig;
  villageStationPos: THREE.Vector3;
  forestStationPos: THREE.Vector3;
  villageStationT: number;
  forestStationT: number;
  crossingT: number;
  switchMainT: number;
  starterBuildables: {
    typeId:
      | 'wall_wood'
      | 'wall_metal'
      | 'wall_stone'
      | 'wall_scrap'
      | 'wall_concrete_frame'
      | 'prop_crate'
      | 'prop_barrel'
      | 'prop_fence'
      | 'prop_ramp';
    x: number;
    z: number;
    rotY: number;
  }[];
}

function makeVillageHouse(
  x: number,
  z: number,
  rotY: number,
  wallColor: number,
  roofColor: number,
  mats: MaterialBank
): { group: THREE.Group; collider: AabbCollider } {
  const g = new THREE.Group();
  const y = groundHeightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const w = 7.4;
  const h = 3.4;
  const d = 6.2;

  // Concrete foundation plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 0.4, d + 0.35),
    mats.wallStoneMat
  );
  plinth.position.y = 0.2;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main house walls
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.82 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = 0.4 + h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Gable pitched roof (extruded triangle)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-w / 2 - 0.55, 0);
  roofShape.lineTo(w / 2 + 0.55, 0);
  roofShape.lineTo(0, 2.2);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: d + 0.9,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(d + 0.9) / 2);
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.72 });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.4 + h;
  roof.castShadow = true;
  g.add(roof);

  // Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.8, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x8f3f33, roughness: 0.9 })
  );
  chimney.position.set(1.8, 0.4 + h + 1.1, -1.2);
  chimney.castShadow = true;
  g.add(chimney);

  // Door + porch step + warm glowing windows
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.15, 0.16), doorMat);
  door.position.set(0, 1.48, d / 2 + 0.05);
  const porch = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 1.1), mats.wallWoodMat);
  porch.position.set(0, 0.13, d / 2 + 0.55);
  g.add(door, porch);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const frameMat = mats.wallWoodMat;
  for (const wx of [-2.2, 2.2]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.14), frameMat);
    frame.position.set(wx, 2.1, d / 2 + 0.04);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.18), winMat);
    pane.position.set(wx, 2.1, d / 2 + 0.04);
    g.add(frame, pane);
  }

  return {
    group: g,
    collider: {
      id: `house_${x}_${z}`,
      x,
      y,
      z,
      halfW: w / 2 + 0.2,
      halfH: (h + 2) / 2,
      halfD: d / 2 + 0.2,
      rotY,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'house',
    },
  };
}

export function buildOpenWorld(mats: MaterialBank): WorldBuildResult {
  const worldGroup = new THREE.Group();
  const staticColliders: AabbCollider[] = [];
  const raycastBlockers: THREE.Object3D[] = [];

  // 1. Expanded Sculpted Terrain Mesh (radius 440m + 50m margin so outer horizon never clips)
  const terrainSize = (WORLD_RADIUS + 50) * 2;
  const segs = 112;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color(0xffffff);
  const cHill = new THREE.Color(0xd2deb8);
  const cForestFloor = new THREE.Color(0xb4cc92);
  const cRock = new THREE.Color(0x9ca3af);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const dist = Math.hypot(vx, vz);
    const inForestZone =
      ((vx > 95 && Math.abs(vz) > 18) || (vx < -95 && vz < -25)) && dist < WORLD_RADIUS - 20;
    if (dist > WORLD_RADIUS - 16) {
      tmpColor.copy(cRock);
    } else if (inForestZone) {
      tmpColor.copy(cForestFloor);
    } else if (vy > 1.0) {
      tmpColor.copy(cHill);
    } else {
      tmpColor.copy(cGrass);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mats.grassTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // 2. Expanded Crossroads Highways (700m long each, ending before east outer railway loop at x=378)
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mats.roadTex,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadNSGeo = new THREE.PlaneGeometry(8.5, 700);
  roadNSGeo.rotateX(-Math.PI / 2);
  const roadNS = new THREE.Mesh(roadNSGeo, roadMat);
  roadNS.position.y = 0.035;
  roadNS.receiveShadow = true;

  const roadEWGeo = new THREE.PlaneGeometry(8.5, 700);
  roadEWGeo.rotateX(-Math.PI / 2);
  roadEWGeo.rotateY(Math.PI / 2);
  const roadEW = new THREE.Mesh(roadEWGeo, roadMat);
  roadEW.position.y = 0.04;
  roadEW.receiveShadow = true;

  // Road End Turnaround Plazas (±345m)
  const turnaroundMat = new THREE.MeshStandardMaterial({
    color: 0x474e57,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const [rx, rz] of [
    [0, 345],
    [0, -345],
    [345, 0],
    [-345, 0],
  ]) {
    const loopPad = new THREE.Mesh(new THREE.CircleGeometry(7.6, 18), turnaroundMat);
    loopPad.rotation.x = -Math.PI / 2;
    loopPad.position.set(rx, groundHeightAt(rx, rz) + 0.045, rz);
    loopPad.receiveShadow = true;
    worldGroup.add(loopPad);
  }

  // Intersection Center Asphalt Patch & Stop-Lines / Crosswalks
  const centerAsphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 9.2),
    new THREE.MeshStandardMaterial({
      color: 0x474e57,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  centerAsphalt.rotation.x = -Math.PI / 2;
  centerAsphalt.position.y = 0.048;
  centerAsphalt.receiveShadow = true;

  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const stopLinesGroup = new THREE.Group();
  const stopPositions: [number, number, number, number][] = [
    [0, -6.2, 8.0, 0.42],
    [0, 6.2, 8.0, 0.42],
    [-6.2, 0, 0.42, 8.0],
    [6.2, 0, 0.42, 8.0],
  ];
  for (const [sx, sz, sw, sd] of stopPositions) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), stripeMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(sx, 0.055, sz);
    stopLinesGroup.add(bar);
  }

  // 4-Corner Traffic Lights at the Central Intersection (x=0, z=0)
  const trafficLights: TrafficLightRig[] = [];
  const lightSpecs: { axis: 'ns' | 'ew'; x: number; z: number; rotY: number }[] = [
    // N-S signals visible to southbound (+Z) and northbound (-Z) lanes
    { axis: 'ns', x: -5.4, z: 5.4, rotY: 0 },
    { axis: 'ns', x: 5.4, z: -5.4, rotY: Math.PI },
    // E-W signals visible to eastbound (+X) and westbound (-X) lanes
    { axis: 'ew', x: 5.4, z: 5.4, rotY: -Math.PI / 2 },
    { axis: 'ew', x: -5.4, z: -5.4, rotY: Math.PI / 2 },
  ];
  for (const spec of lightSpecs) {
    const rig = buildTrafficLightRig(spec.axis);
    rig.root.position.set(spec.x, groundHeightAt(spec.x, spec.z), spec.z);
    rig.root.rotation.y = spec.rotY;
    worldGroup.add(rig.root);
    trafficLights.push(rig);
    staticColliders.push({
      id: `traffic_pole_${spec.x}_${spec.z}`,
      x: spec.x,
      y: groundHeightAt(spec.x, spec.z),
      z: spec.z,
      halfW: 0.35,
      halfH: 2.6,
      halfD: 0.35,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'world_prop',
    });
  }

  // Village courtyard dirt material (used in front of houses only, no center circle)
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xc2b295,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  worldGroup.add(roadNS, roadEW, centerAsphalt, stopLinesGroup);

  // 2b. Realistic Railway System (Mainline Loop + Catenary + Crossing & Booth + Switch + Rusty Spur)
  const trackCurve = createTrainTrackCurve();
  const rustyCurve = createRustyTrackCurve();
  const railway = buildRailwaySystem(trackCurve, rustyCurve, mats);
  worldGroup.add(railway.trackGroup);
  staticColliders.push(...railway.colliders);
  const trackSamples = trackCurve.getSpacedPoints(220);
  const rustySamples = rustyCurve.getSpacedPoints(80);

  const isClearOfAllTracks = (x: number, z: number, minClearance: number): boolean => {
    for (const pt of trackSamples) {
      if (Math.hypot(x - pt.x, z - pt.z) < minClearance) return false;
    }
    for (const pt of rustySamples) {
      if (Math.hypot(x - pt.x, z - pt.z) < minClearance) return false;
    }
    if (Math.hypot(x - railway.villageStationPos.x, z - railway.villageStationPos.z) < minClearance + 4) {
      return false;
    }
    if (Math.hypot(x - railway.forestStationPos.x, z - railway.forestStationPos.z) < minClearance + 4) {
      return false;
    }
    if (Math.hypot(x - CROSSING_POS.x, z - CROSSING_POS.z) < minClearance + 3) {
      return false;
    }
    if (Math.hypot(x - BOOTH_POS.x, z - BOOTH_POS.z) < minClearance) {
      return false;
    }
    return true;
  };

  // 3. Central Village Houses + Outer Settlements + Forest Station Cottages (strictly outside track clearance!)
  const houseSpecs: [number, number, number, number, number][] = [
    // Central Village
    [-20, -18, 0.1, 0xe8dcc8, 0xa84432],
    [20, -24, -0.15, 0xdbe4e8, 0x3b6682],
    [-22, 20, Math.PI - 0.1, 0xebd8b7, 0x4b7744],
    [-20, 42, Math.PI + 0.12, 0xe2dcd5, 0x8a4b38],
    [-38, -14, Math.PI / 2, 0xdfd3c3, 0x6b4c35],
    [48, -20, -Math.PI / 2, 0xdce3d8, 0x3e5c76],
    // North Outskirts Suburb
    [-18, -78, 0.06, 0xf1e5d1, 0xb94a38],
    [18, -86, -0.12, 0xd8e6ec, 0x2d5a7b],
    [-22, -165, 0.08, 0xeae0cf, 0x994a37],
    [22, -245, -0.1, 0xe5dec9, 0x5c7344],
    // South Highway Yards
    [-19, 82, Math.PI - 0.08, 0xe8d9be, 0x5b7f48],
    [20, 96, Math.PI + 0.08, 0xe3dbd0, 0x99503b],
    [-24, 185, Math.PI - 0.05, 0xe0d8cb, 0x4b6b88],
    // East & West Highway Farms (safely away from Crossing x=96 and Switch)
    [68, -18, -0.05, 0xeee2cc, 0xa14232],
    [142, 18, Math.PI - 0.08, 0xe5dac6, 0x3d6855],
    [-86, -19, 0.12, 0xe6dac5, 0x4d7747],
    [-92, 21, Math.PI - 0.12, 0xe2dad3, 0x7c4a38],
    [-185, -18, 0.05, 0xebd8b7, 0x5b7f48],
    [-265, 22, Math.PI - 0.1, 0xdfd6c7, 0x8c4a32],
    // Forest Station Settlement (рядом с лесной станцией [264, 120], но вдали от рельсов!)
    [244, 148, Math.PI - 0.15, 0xe4d5bc, 0x6e472b],
    [264, 152, Math.PI + 0.05, 0xd9e2dc, 0x3b6e52],
    [284, 148, Math.PI + 0.2, 0xede0c9, 0x8c4a32],
    [264, 174, -0.1, 0xe6ded2, 0x566e46],
    // Abandoned Rusty Sawmill Cabin near end of Rusty Spur (342, -166)
    [346, -188, 0.25, 0x8a7968, 0x5c3626],
  ];

  const villageHouseCenters: { x: number; z: number }[] = [];
  for (const [hx, hz, rot, wc, rc] of houseSpecs) {
    if (!isClearOfAllTracks(hx, hz, 13.5)) continue;
    const built = makeVillageHouse(hx, hz, rot, wc, rc, mats);
    worldGroup.add(built.group);
    staticColliders.push(built.collider);
    raycastBlockers.push(built.group);
    villageHouseCenters.push({ x: hx, z: hz });

    // Courtyard dirt patch in front of each house
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(11, 9), plazaMat);
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(hx, groundHeightAt(hx, hz) + 0.025, hz + (hz < 0 ? 5.5 : -5.5));
    yard.receiveShadow = true;
    worldGroup.add(yard);
  }

  // Tall Landmark Watchtowers / Water Towers (central village + highways + forest)
  const towerLocations: [number, number][] = [
    [-12, -26],
    [14, -108],
    [-108, -14],
    [242, 162],
    [-210, -145],
  ];
  const legMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.85 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x486e8a, roughness: 0.5, metalness: 0.4 });
  const roofConeMat = new THREE.MeshStandardMaterial({ color: 0xb84637, roughness: 0.7 });
  for (const [tx, tz] of towerLocations) {
    if (!isClearOfAllTracks(tx, tz, 11.0)) continue;
    const towerGroup = new THREE.Group();
    const gy = groundHeightAt(tx, tz);
    towerGroup.position.set(tx, gy, tz);
    for (const [lx, lz] of [
      [-1.4, -1.4],
      [1.4, -1.4],
      [-1.4, 1.4],
      [1.4, 1.4],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 9.5, 0.42), legMat);
      leg.position.set(lx, 4.75, lz);
      leg.castShadow = true;
      towerGroup.add(leg);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 3.2, 14), tankMat);
    tank.position.y = 10.6;
    tank.castShadow = true;
    const roofCone = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.6, 14), roofConeMat);
    roofCone.position.y = 13.0;
    roofCone.castShadow = true;
    towerGroup.add(tank, roofCone);
    worldGroup.add(towerGroup);
    staticColliders.push({
      id: `landmark_tower_${tx}_${tz}`,
      x: tx,
      y: gy,
      z: tz,
      halfW: 1.8,
      halfH: 6.5,
      halfD: 1.8,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'house',
    });
  }

  // 4. Expanded Forest Groves + Dense Woods Zones via InstancedMesh (Pine Trees)
  const treePositions: { x: number; z: number; scale: number }[] = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isPositionClearForTree = (x: number, z: number): boolean => {
    // Keep highways & turnarounds clear
    if (Math.abs(x) < 10.0 || Math.abs(z) < 10.0) return false;
    // Keep houses & yards clear
    for (const h of villageHouseCenters) {
      if (Math.hypot(x - h.x, z - h.z) < 11.5) return false;
    }
    // Keep both railway tracks, stations, crossing & booth clear
    if (!isClearOfAllTracks(x, z, 6.2)) return false;
    return true;
  };

  // Scattered outer woods across 440m map
  for (let i = 0; i < 650; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 54 + rand() * (WORLD_RADIUS - 72);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (isPositionClearForTree(x, z)) {
      treePositions.push({ x, z, scale: 0.85 + rand() * 0.6 });
    }
  }

  // Dense Forest Zones (SE forest around Forest Station, NE forest around Rusty Spur, NW/SW woods)
  for (let i = 0; i < 480; i++) {
    let x = 0;
    let z = 0;
    if (i < 200) {
      // SE Dense Forest
      x = 95 + rand() * 265;
      z = 30 + rand() * 270;
    } else if (i < 350) {
      // NE Dense Forest around Rusty Spur
      x = 110 + rand() * 260;
      z = -45 - rand() * 255;
    } else {
      // NW & SW Woods
      x = -85 - rand() * 265;
      z = (i % 2 === 0 ? -1 : 1) * (35 + rand() * 265);
    }
    if (Math.hypot(x, z) < WORLD_RADIUS - 22 && isPositionClearForTree(x, z)) {
      treePositions.push({ x, z, scale: 0.95 + rand() * 0.68 });
    }
  }

  const villageTrees: [number, number][] = [
    [-28, -8],
    [-29, 10],
    [13, -34],
    [-14, 29],
  ];
  for (const [vx, vz] of villageTrees) {
    if (isPositionClearForTree(vx, vz)) {
      treePositions.push({ x: vx, z: vz, scale: 0.95 });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 3.2, 7);
  trunkGeo.translate(0, 1.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
  const canopyLowGeo = new THREE.ConeGeometry(2.1, 3.6, 8);
  canopyLowGeo.translate(0, 4.2, 0);
  const canopyTopGeo = new THREE.ConeGeometry(1.45, 2.8, 8);
  canopyTopGeo.translate(0, 6.2, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  const nTrees = treePositions.length;
  const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, nTrees);
  const canopyLowInst = new THREE.InstancedMesh(canopyLowGeo, foliageMat, nTrees);
  const canopyTopInst = new THREE.InstancedMesh(canopyTopGeo, foliageMat, nTrees);
  trunksInst.castShadow = true;
  canopyLowInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const leafColor = new THREE.Color();
  treePositions.forEach((tp, idx) => {
    const gy = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, gy, tp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(idx, dummy.matrix);
    canopyLowInst.setMatrixAt(idx, dummy.matrix);
    canopyTopInst.setMatrixAt(idx, dummy.matrix);

    const gShift = 0.82 + rand() * 0.3;
    leafColor.setRGB(0.22 * gShift, 0.56 * gShift, 0.25 * gShift);
    canopyLowInst.setColorAt(idx, leafColor);
    leafColor.multiplyScalar(1.15);
    canopyTopInst.setColorAt(idx, leafColor);

    staticColliders.push({
      id: `tree_${idx}`,
      x: tp.x,
      y: gy,
      z: tp.z,
      halfW: 0.5 * tp.scale,
      halfH: 2.5 * tp.scale,
      halfD: 0.5 * tp.scale,
      rotY: 0,
      destructible: false,
      hp: 9999,
      maxHp: 9999,
      kind: 'tree',
    });
  });

  trunksInst.instanceMatrix.needsUpdate = true;
  canopyLowInst.instanceMatrix.needsUpdate = true;
  canopyTopInst.instanceMatrix.needsUpdate = true;
  if (canopyLowInst.instanceColor) canopyLowInst.instanceColor.needsUpdate = true;
  if (canopyTopInst.instanceColor) canopyTopInst.instanceColor.needsUpdate = true;
  trunksInst.computeBoundingSphere();
  canopyLowInst.computeBoundingSphere();
  canopyTopInst.computeBoundingSphere();
  worldGroup.add(trunksInst, canopyLowInst, canopyTopInst);

  // 5. Natural Perimeter Boulders (InstancedMesh)
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
  rockGeo.translate(0, 0.75, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const rockCount = 120;
  const rocksInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + rand() * 0.1;
    const dist = WORLD_RADIUS - 14 + rand() * 16;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = groundHeightAt(rx, rz);
    const sc = 0.85 + rand() * 1.7;
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(sc * 1.2, sc * 0.85, sc);
    dummy.updateMatrix();
    rocksInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.46 + rand() * 0.2;
    rocksInst.setColorAt(i, leafColor.setRGB(shade, shade * 1.02, shade * 1.06));
  }
  rocksInst.instanceMatrix.needsUpdate = true;
  if (rocksInst.instanceColor) rocksInst.instanceColor.needsUpdate = true;
  rocksInst.computeBoundingSphere();
  worldGroup.add(rocksInst);

  // 6. Starter Destructible Courtyard Showcases (tucked into side village yards, keeping road lanes clear)
  const starterBuildables: WorldBuildResult['starterBuildables'] = [
    { typeId: 'wall_wood', x: -14, z: 10.5, rotY: 0 },
    { typeId: 'wall_metal', x: -18, z: 10.5, rotY: 0 },
    { typeId: 'wall_stone', x: -22, z: 10.5, rotY: 0 },
    { typeId: 'wall_scrap', x: -14, z: -10.5, rotY: 0 },
    { typeId: 'wall_concrete_frame', x: -18, z: -10.5, rotY: 0 },
    { typeId: 'prop_fence', x: -20, z: -12.5, rotY: 0 },
    { typeId: 'prop_fence', x: 20, z: -12.5, rotY: 0 },
    { typeId: 'prop_crate', x: -11, z: -11.5, rotY: 0.2 },
    { typeId: 'prop_crate', x: -9.5, z: -12, rotY: -0.1 },
    { typeId: 'prop_barrel', x: 11.5, z: -11.5, rotY: 0 },
    { typeId: 'prop_barrel', x: 12.8, z: -11.2, rotY: 0 },
    { typeId: 'prop_ramp', x: 12, z: 11.5, rotY: Math.PI / 2 },
  ];

  return {
    worldGroup,
    staticColliders,
    raycastBlockers,
    villageHouseCenters,
    trafficLights,
    trackCurve,
    rustyCurve,
    crossingRig: railway.crossingRig,
    villageStationPos: railway.villageStationPos,
    forestStationPos: railway.forestStationPos,
    villageStationT: railway.villageStationT,
    forestStationT: railway.forestStationT,
    crossingT: railway.crossingT,
    switchMainT: railway.switchMainT,
    starterBuildables,
  };
}
