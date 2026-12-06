import * as THREE from 'three';
import {
  BUILDABLE_CATALOG,
  NPC_CATALOG,
  TRAILER_CATALOG,
  VEHICLE_CATALOG,
  ZOMBIE_CATALOG,
} from './catalog';
import type { MaterialBank } from './textures';
import type {
  BuildableTypeId,
  NpcArchetypeId,
  TrailerTypeId,
  VehicleTypeId,
  ZombieArchetypeId,
} from './types';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzlePoint: THREE.Object3D;
  armButtonMesh: THREE.Mesh;
  connectorProbe: THREE.Group;
  welderTorchProbe: THREE.Group;
  gravGunMount: THREE.Group;
}

export interface CharacterRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  hitMeshes: THREE.Mesh[];
}

export interface VehicleRig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  headlights: THREE.Mesh[];
  bodyMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  baseColor: number;
}

export interface TrafficLightRig {
  root: THREE.Group;
  axis: 'ns' | 'ew';
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

export interface TurretRig {
  root: THREE.Group;
  head: THREE.Group;
  muzzle: THREE.Object3D;
  statusLed: THREE.Mesh;
}

export interface DraisineRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  beaconMat: THREE.MeshStandardMaterial;
  throttleLever: THREE.Mesh;
}

export function createContactShadow(mats: MaterialBank, radius = 0.85): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 16);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: mats.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  return mesh;
}

/**
 * Builds the Roblox-style Player Character:
 * - Right Arm: Robotic cybernetic cannon arm
 * - Left Arm: Classic blocky arm with a glowing Turret Control Button on the forearm
 */
export function buildPlayerRig(mats: MaterialBank): PlayerRig {
  const root = new THREE.Group();
  root.add(createContactShadow(mats, 0.78));

  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c57a, roughness: 0.65 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x2f6cb5, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.82 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.65 });
  const cyberDarkMat = new THREE.MeshStandardMaterial({
    color: 0x353f4b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const cyberAccentMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.4,
  });

  // Torso (bottom-center pivot alignment: legs 0..0.78, torso 0.78..1.52)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.76, 0.44), jacketMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  body.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.12, 0.46), bootMat);
  belt.position.y = 0.84;
  body.add(belt);

  // Head
  const head = new THREE.Group();
  head.position.y = 1.82;
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), skinMat);
  headBox.castShadow = true;
  head.add(headBox);

  // Roblox-style hair/cap + eyes facing +Z
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.7 })
  );
  cap.position.y = 0.24;
  head.add(cap);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.06, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xb8372c, roughness: 0.6 })
  );
  visor.position.set(0, 0.17, 0.34);
  head.add(visor);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeMat);
  eyeL.position.set(-0.12, 0.03, 0.28);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  head.add(eyeL, eyeR);
  body.add(head);

  // Left Arm (with Turret Control Wrist Button!)
  const leftArm = new THREE.Group();
  leftArm.position.set(0.62, 1.46, 0);
  const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.34), jacketMat);
  leftSleeve.position.y = -0.18;
  leftSleeve.castShadow = true;
  const leftForearm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), skinMat);
  leftForearm.position.y = -0.52;
  leftForearm.castShadow = true;

  // Wrist strap & button on left arm
  const wristStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.16, 0.32),
    cyberDarkMat
  );
  wristStrap.position.y = -0.5;
  const armButtonMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    })
  );
  armButtonMesh.rotation.z = Math.PI / 2;
  armButtonMesh.position.set(0.16, -0.5, 0.03);

  // Handheld Logic Connector Tool (held next to the wrist PDA when wiring!)
  const connectorProbe = new THREE.Group();
  connectorProbe.position.set(0.02, -0.68, 0.12);
  const probeBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.14, 0.36),
    cyberDarkMat
  );
  const probeRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.34, 8),
    cyberDarkMat
  );
  probeRod.rotation.x = Math.PI / 2;
  probeRod.position.z = 0.28;
  const probeTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  probeTip.position.z = 0.46;
  connectorProbe.add(probeBody, probeRod, probeTip);
  connectorProbe.visible = false;

  // Handheld Remote Welder Torch (held in left hand when welding objects)
  const welderTorchProbe = new THREE.Group();
  welderTorchProbe.position.set(0.02, -0.68, 0.12);
  const torchGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.16, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.35 })
  );
  const torchNozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.065, 0.38, 8),
    cyberDarkMat
  );
  torchNozzle.rotation.x = Math.PI / 2;
  torchNozzle.position.z = 0.28;
  const torchArc = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    })
  );
  torchArc.position.z = 0.49;
  welderTorchProbe.add(torchGrip, torchNozzle, torchArc);
  welderTorchProbe.visible = false;

  leftArm.add(leftSleeve, leftForearm, wristStrap, armButtonMesh, connectorProbe, welderTorchProbe);
  body.add(leftArm);

  // Right Arm (Robotic Cannon Arm + Swappable Gravity Gun Prongs!)
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.62, 1.46, 0);
  const shoulderPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.4), cyberDarkMat);
  shoulderPad.position.y = -0.06;
  shoulderPad.castShadow = true;

  const upperCyber = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.36, 10), cyberDarkMat);
  upperCyber.position.y = -0.28;
  const cannonHousing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.56), cyberDarkMat);
  cannonHousing.position.set(0, -0.5, 0.16);
  cannonHousing.castShadow = true;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.46, 10), cyberDarkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.5, 0.54);

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), cyberAccentMat);
  glowRing.position.set(0, -0.5, 0.62);

  // Gravity Gun Claws / Energy Emitter Attachment (around muzzle when GravGun is equipped)
  const gravGunMount = new THREE.Group();
  gravGunMount.position.set(0, -0.5, 0.52);
  const gravCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  gravCore.position.z = 0.22;
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.38,
    metalness: 0.55,
  });
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 - Math.PI / 2;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.38), clawMat);
    claw.position.set(Math.cos(angle) * 0.2, Math.sin(angle) * 0.2, 0.24);
    claw.rotation.y = -Math.cos(angle) * 0.18;
    claw.rotation.x = Math.sin(angle) * 0.18;
    gravGunMount.add(claw);
  }
  gravGunMount.add(gravCore);
  gravGunMount.visible = false;

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.5, 0.82);

  rightArm.add(shoulderPad, upperCyber, cannonHousing, barrel, glowRing, gravGunMount, muzzlePoint);
  body.add(rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.22, 0.78, 0);
  const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.36), pantsMat);
  legMeshL.position.y = -0.31;
  legMeshL.castShadow = true;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.42), bootMat);
  bootL.position.set(0, -0.69, 0.03);
  leftLeg.add(legMeshL, bootL);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.22, 0.78, 0);
  const legMeshR = legMeshL.clone();
  const bootR = bootL.clone();
  rightLeg.add(legMeshR, bootR);

  body.add(leftLeg, rightLeg);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    muzzlePoint,
    armButtonMesh,
    connectorProbe,
    welderTorchProbe,
    gravGunMount,
  };
}

/**
 * Builds composite 3-12 part Buildable Walls & Props.
 * Specifically includes all 5 requested wall types with structural realism.
 */
export function buildBuildableMesh(typeId: BuildableTypeId, mats: MaterialBank): THREE.Group {
  const def = BUILDABLE_CATALOG[typeId];
  const group = new THREE.Group();

  if (typeId === 'wall_wood') {
    const postGeo = new THREE.BoxGeometry(0.26, def.height, def.depth + 0.08);
    const postL = new THREE.Mesh(postGeo, mats.wallWoodMat);
    postL.position.set(-def.width / 2 + 0.15, def.height / 2, 0);
    const postR = postL.clone();
    postR.position.x = def.width / 2 - 0.15;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(def.width - 0.3, def.height - 0.16, def.depth - 0.08),
      mats.wallWoodMat
    );
    panel.position.y = def.height / 2;

    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.1, 0.16, def.depth + 0.12),
      mats.wallWoodMat
    );
    topCap.position.y = def.height - 0.08;

    const brace = new THREE.Mesh(
      new THREE.BoxGeometry(def.width * 0.78, 0.14, def.depth + 0.04),
      mats.wallWoodMat
    );
    brace.position.y = def.height * 0.5;
    brace.rotation.z = 0.52;

    group.add(postL, postR, panel, topCap, brace);
  } else if (typeId === 'wall_metal') {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, def.height - 0.2, def.depth * 0.72),
      mats.wallMetalMat
    );
    panel.position.y = def.height / 2;

    const railMat = mats.boltMat;
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.06, 0.18, def.depth + 0.06),
      railMat
    );
    topRail.position.y = def.height - 0.09;
    const botRail = topRail.clone();
    botRail.position.y = 0.09;

    group.add(panel, topRail, botRail);
    for (let i = -1; i <= 1; i++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, def.height - 0.24, def.depth + 0.04),
        railMat
      );
      rib.position.set(i * 1.1, def.height / 2, 0);
      group.add(rib);
    }
  } else if (typeId === 'wall_stone') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.12, 0.28, def.depth + 0.12),
      mats.wallStoneMat
    );
    base.position.y = 0.14;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, def.height - 0.44, def.depth),
      mats.wallStoneMat
    );
    body.position.y = 0.28 + (def.height - 0.44) / 2;
    const capstone = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.14, 0.2, def.depth + 0.14),
      mats.wallStoneMat
    );
    capstone.position.y = def.height - 0.1;
    group.add(base, body, capstone);
  } else if (typeId === 'wall_scrap') {
    // Rusty scrap metal with real alpha-cutout holes and protruding 3D bolts + welded bars!
    const sheetGeo = new THREE.PlaneGeometry(def.width, def.height);
    const frontSheet = new THREE.Mesh(sheetGeo, mats.wallScrapMat);
    frontSheet.position.set(0, def.height / 2, 0.08);
    const backSheet = new THREE.Mesh(sheetGeo, mats.wallScrapMat);
    backSheet.position.set(0, def.height / 2, -0.08);
    backSheet.rotation.y = Math.PI;

    // Rusty steel frame posts so wall has thickness
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x5c331c,
      roughness: 0.78,
      metalness: 0.55,
    });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.16, def.height, 0.24), frameMat);
    postL.position.set(-def.width / 2 + 0.08, def.height / 2, 0);
    const postR = postL.clone();
    postR.position.x = def.width / 2 - 0.08;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(def.width, 0.14, 0.22), frameMat);
    crossBar.position.y = def.height * 0.52;

    group.add(frontSheet, backSheet, postL, postR, crossBar);

    // 3D Bolts protruding on both sides
    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.28, 6);
    boltGeo.rotateX(Math.PI / 2);
    const boltPositions: [number, number][] = [
      [-1.3, 2.25],
      [0, 2.25],
      [1.3, 2.25],
      [-1.3, 1.35],
      [1.3, 1.35],
      [-1.3, 0.45],
      [0, 0.45],
      [1.3, 0.45],
    ];
    for (const [bx, by] of boltPositions) {
      const bolt = new THREE.Mesh(boltGeo, mats.boltMat);
      bolt.position.set(bx, by, 0);
      group.add(bolt);
    }
  } else if (typeId === 'wall_concrete_frame') {
    // Outer Concrete Layer (+Z side) + Inner Exposed Wooden Frame (-Z side)!
    const concreteOuter = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, def.height, def.depth * 0.46),
      mats.wallConcreteMat
    );
    concreteOuter.position.set(0, def.height / 2, def.depth * 0.26);

    // Inner wooden sill & top plate
    const plateGeo = new THREE.BoxGeometry(def.width, 0.16, def.depth * 0.52);
    const bottomPlate = new THREE.Mesh(plateGeo, mats.wallWoodMat);
    bottomPlate.position.set(0, 0.08, -def.depth * 0.22);
    const topPlate = new THREE.Mesh(plateGeo, mats.wallWoodMat);
    topPlate.position.set(0, def.height - 0.08, -def.depth * 0.22);

    group.add(concreteOuter, bottomPlate, topPlate);

    // Exposed inner timber studs
    const studGeo = new THREE.BoxGeometry(0.18, def.height - 0.32, def.depth * 0.48);
    for (const sx of [-def.width / 2 + 0.12, -0.55, 0.55, def.width / 2 - 0.12]) {
      const stud = new THREE.Mesh(studGeo, mats.wallWoodMat);
      stud.position.set(sx, def.height / 2, -def.depth * 0.22);
      group.add(stud);
    }
    // Diagonal wooden cross-beam inside
    const diag = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.14, def.depth * 0.4),
      mats.wallWoodMat
    );
    diag.position.set(0, def.height / 2, -def.depth * 0.22);
    diag.rotation.z = 0.62;
    group.add(diag);
  } else if (typeId === 'prop_crate') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(def.width, def.height, def.depth), mats.wallWoodMat);
    box.position.y = def.height / 2;
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.06, 0.14, def.depth + 0.06),
      mats.wallWoodMat
    );
    trim.position.y = def.height - 0.08;
    const trimB = trim.clone();
    trimB.position.y = 0.08;
    group.add(box, trim, trimB);
  } else if (typeId === 'prop_barrel') {
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xc24936,
      roughness: 0.42,
      metalness: 0.62,
    });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, def.height, 14), barrelMat);
    drum.position.y = def.height / 2;
    const ringGeo = new THREE.TorusGeometry(0.49, 0.04, 6, 14);
    ringGeo.rotateX(Math.PI / 2);
    const r1 = new THREE.Mesh(ringGeo, mats.boltMat);
    r1.position.y = def.height * 0.3;
    const r2 = r1.clone();
    r2.position.y = def.height * 0.72;
    group.add(drum, r1, r2);
  } else if (typeId === 'prop_fence') {
    const railGeo = new THREE.BoxGeometry(def.width, 0.12, 0.12);
    const rTop = new THREE.Mesh(railGeo, mats.wallWoodMat);
    rTop.position.y = 1.05;
    const rBot = new THREE.Mesh(railGeo, mats.wallWoodMat);
    rBot.position.y = 0.42;
    group.add(rTop, rBot);
    const picketGeo = new THREE.BoxGeometry(0.22, def.height, 0.08);
    for (let px = -1.35; px <= 1.35; px += 0.45) {
      const p = new THREE.Mesh(picketGeo, mats.wallWoodMat);
      p.position.set(px, def.height / 2, 0);
      group.add(p);
    }
  } else if (typeId === 'prop_ramp') {
    const shape = new THREE.Shape();
    shape.moveTo(-def.depth / 2, 0);
    shape.lineTo(def.depth / 2, 0);
    shape.lineTo(def.depth / 2, def.height);
    shape.closePath();
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: def.width,
      bevelEnabled: false,
    });
    extrude.translate(0, 0, -def.width / 2);
    extrude.rotateY(-Math.PI / 2);
    const rampMesh = new THREE.Mesh(extrude, mats.wallWoodMat);
    group.add(rampMesh);
  } else if (
    typeId === 'door_wood' ||
    typeId === 'door_metal' ||
    typeId === 'door_glass' ||
    typeId === 'door_garage' ||
    typeId === 'door_bunker'
  ) {
    // 5 Door Types with outer doorway frame + animated swinging/sliding door panel + status LED
    const frameMat =
      typeId === 'door_wood'
        ? mats.wallWoodMat
        : typeId === 'door_bunker'
          ? mats.wallStoneMat
          : mats.boltMat;
    const postW = 0.42;
    const lintelH = 0.34;
    const postH = def.height;
    const innerW = def.width - postW * 2;
    const innerH = def.height - lintelH;

    const postL = new THREE.Mesh(new THREE.BoxGeometry(postW, postH, def.depth), frameMat);
    postL.position.set(-def.width / 2 + postW / 2, postH / 2, 0);
    const postR = postL.clone();
    postR.position.x = def.width / 2 - postW / 2;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(def.width, lintelH, def.depth + 0.04), frameMat);
    lintel.position.set(0, def.height - lintelH / 2, 0);

    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, def.depth + 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.9,
      })
    );
    statusLed.position.set(0, def.height - 0.17, 0);
    group.userData.statusLed = statusLed;
    group.userData.wireAnchor = new THREE.Vector3(0, def.height - 0.2, 0);
    group.add(postL, postR, lintel, statusLed);

    if (typeId === 'door_garage') {
      const shutterMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.48,
        metalness: 0.55,
      });
      const slidePanel = new THREE.Group();
      slidePanel.position.set(0, innerH / 2, 0);
      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, innerH, def.depth * 0.42),
        shutterMat
      );
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(innerW - 0.1, 0.18, def.depth * 0.48),
        mats.boltMat
      );
      stripe.position.y = -innerH * 0.35;
      slidePanel.add(sheet, stripe);
      group.userData.doorSlide = slidePanel;
      group.userData.doorClosedY = innerH / 2;
      group.add(slidePanel);
    } else {
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-innerW / 2, 0, 0);

      let leafMat: THREE.Material = mats.wallWoodMat;
      if (typeId === 'door_metal') {
        leafMat = mats.wallMetalMat;
      } else if (typeId === 'door_glass') {
        leafMat = new THREE.MeshStandardMaterial({
          color: 0x67e8f9,
          transparent: true,
          opacity: 0.48,
          roughness: 0.12,
          metalness: 0.25,
        });
      } else if (typeId === 'door_bunker') {
        leafMat = new THREE.MeshStandardMaterial({
          color: 0x475569,
          roughness: 0.4,
          metalness: 0.72,
        });
      }

      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(innerW - 0.04, innerH - 0.04, def.depth * 0.38),
        leafMat
      );
      leaf.position.set(innerW / 2, innerH / 2, 0);
      doorPivot.add(leaf);

      if (typeId === 'door_bunker') {
        const wheel = new THREE.Mesh(
          new THREE.TorusGeometry(0.28, 0.05, 8, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 })
        );
        wheel.position.set(innerW * 0.58, innerH * 0.5, def.depth * 0.24);
        const wheelBack = wheel.clone();
        wheelBack.position.z = -def.depth * 0.24;
        doorPivot.add(wheel, wheelBack);
      } else {
        const handleMat = new THREE.MeshStandardMaterial({
          color: typeId === 'door_wood' ? 0xfbbf24 : 0xe2e8f0,
          metalness: 0.8,
          roughness: 0.25,
        });
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, def.depth * 0.68), handleMat);
        handle.position.set(innerW - 0.28, innerH * 0.46, 0);
        doorPivot.add(handle);
      }

      group.userData.doorPivot = doorPivot;
      group.add(doorPivot);
    }
  } else if (
    typeId === 'floor_wood' ||
    typeId === 'floor_stone' ||
    typeId === 'floor_metal' ||
    typeId === 'floor_tile'
  ) {
    if (typeId === 'floor_tile') {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(def.width, def.height * 0.7, def.depth),
        mats.wallConcreteMat
      );
      base.position.y = def.height * 0.35;
      group.add(base);
      const lightMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45 });
      const tileSize = def.width / 4;
      for (let ix = 0; ix < 4; ix++) {
        for (let iz = 0; iz < 4; iz++) {
          const tile = new THREE.Mesh(
            new THREE.BoxGeometry(tileSize - 0.04, def.height * 0.35, tileSize - 0.04),
            (ix + iz) % 2 === 0 ? lightMat : darkMat
          );
          tile.position.set(
            -def.width / 2 + tileSize * (ix + 0.5),
            def.height * 0.82,
            -def.depth / 2 + tileSize * (iz + 0.5)
          );
          group.add(tile);
        }
      }
    } else {
      const mat =
        typeId === 'floor_wood'
          ? mats.wallWoodMat
          : typeId === 'floor_stone'
            ? mats.wallStoneMat
            : mats.wallMetalMat;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(def.width, def.height, def.depth), mat);
      slab.position.y = def.height / 2;
      group.add(slab);
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(def.width + 0.06, def.height * 0.45, def.depth + 0.06),
        mats.boltMat
      );
      border.position.y = def.height * 0.25;
      if (typeId === 'floor_metal') group.add(border);
    }
  } else if (
    typeId === 'roof_gable' ||
    typeId === 'roof_flat' ||
    typeId === 'roof_metal' ||
    typeId === 'roof_tile'
  ) {
    if (typeId === 'roof_gable') {
      const shape = new THREE.Shape();
      shape.moveTo(-def.width / 2, 0);
      shape.lineTo(def.width / 2, 0);
      shape.lineTo(0, def.height);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: def.depth, bevelEnabled: false });
      geo.translate(0, 0, -def.depth / 2);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: 0xa84432, roughness: 0.72 })
      );
      group.add(mesh);
    } else if (typeId === 'roof_flat') {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(def.width, 0.24, def.depth),
        mats.wallConcreteMat
      );
      deck.position.y = 0.12;
      group.add(deck);
      const parapetF = new THREE.Mesh(
        new THREE.BoxGeometry(def.width, 0.16, 0.16),
        mats.wallStoneMat
      );
      parapetF.position.set(0, 0.28, def.depth / 2 - 0.08);
      const parapetB = parapetF.clone();
      parapetB.position.z = -def.depth / 2 + 0.08;
      const parapetL = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, def.depth - 0.32),
        mats.wallStoneMat
      );
      parapetL.position.set(-def.width / 2 + 0.08, 0.28, 0);
      const parapetR = parapetL.clone();
      parapetR.position.x = def.width / 2 - 0.08;
      group.add(parapetF, parapetB, parapetL, parapetR);
    } else if (typeId === 'roof_metal') {
      const shape = new THREE.Shape();
      shape.moveTo(-def.width / 2, 0);
      shape.lineTo(def.width / 2, 0);
      shape.lineTo(def.width / 2, def.height);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: def.depth, bevelEnabled: false });
      geo.translate(0, 0, -def.depth / 2);
      const shed = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: 0x3b6682, roughness: 0.45, metalness: 0.55 })
      );
      group.add(shed);
    } else {
      // roof_tile — hipped pyramid tile roof
      const pyramid = new THREE.Mesh(
        new THREE.ConeGeometry(def.width * 0.72, def.height, 4),
        new THREE.MeshStandardMaterial({ color: 0xc2593f, roughness: 0.78 })
      );
      pyramid.rotation.y = Math.PI / 4;
      pyramid.position.y = def.height / 2;
      group.add(pyramid);
    }
  } else if (typeId === 'logic_lever') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.66), mats.boltMat);
    base.position.y = 0.14;
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 })
    );
    housing.position.y = 0.36;

    const leverPivot = new THREE.Group();
    leverPivot.position.set(0, 0.4, 0);
    leverPivot.rotation.x = -0.58;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8), mats.boltMat);
    rod.position.y = 0.31;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    knob.position.y = 0.62;
    leverPivot.add(rod, knob);

    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.9,
      })
    );
    statusLed.position.set(0, 0.32, 0.24);
    group.userData.leverPivot = leverPivot;
    group.userData.statusLed = statusLed;
    group.userData.wireAnchor = new THREE.Vector3(0, 0.48, 0);
    group.add(base, housing, leverPivot, statusLed);
  } else if (typeId === 'logic_button') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.42, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.6 })
    );
    base.position.y = 0.21;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.12, 14), mats.boltMat);
    collar.position.y = 0.46;

    const buttonCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.2, 14),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.6,
        roughness: 0.3,
      })
    );
    buttonCap.position.y = 0.56;

    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.08, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.8,
      })
    );
    statusLed.position.set(0, 0.24, 0.37);

    group.userData.buttonCap = buttonCap;
    group.userData.statusLed = statusLed;
    group.userData.wireAnchor = new THREE.Vector3(0, 0.48, 0);
    group.add(base, collar, buttonCap, statusLed);
  } else if (typeId === 'logic_thruster') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.45, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 })
    );
    frame.position.y = 0.24;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.95, 12),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.4 })
    );
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.56, 0.05);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 0.38, 12), mats.boltMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.56, -0.56);

    const nozzleGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.1,
      })
    );
    nozzleGlow.position.set(0, 0.56, -0.74);

    // Direction arrow on top showing push direction (+Z)
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.36, 4),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.rotation.y = Math.PI / 4;
    arrow.position.set(0, 0.92, 0.2);

    group.userData.nozzleGlow = nozzleGlow;
    group.userData.statusLed = nozzleGlow;
    group.userData.wireAnchor = new THREE.Vector3(0, 0.6, 0);
    group.add(frame, core, nozzle, nozzleGlow, arrow);
  } else if (typeId === 'logic_rotor') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.65, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 })
    );
    base.position.y = 0.18;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.46, 10), mats.boltMat);
    mast.position.y = 0.52;

    const rotorSpin = new THREE.Group();
    rotorSpin.position.y = 0.76;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.35 })
    );
    const bladeGeo = new THREE.BoxGeometry(3.2, 0.05, 0.26);
    const blade1 = new THREE.Mesh(bladeGeo, mats.boltMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 3.2), mats.boltMat);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.28), tipMat);
    tipL.position.x = -1.5;
    const tipR = tipL.clone();
    tipR.position.x = 1.5;
    rotorSpin.add(hub, blade1, blade2, tipL, tipR);

    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.8,
      })
    );
    statusLed.position.set(0, 0.22, 0.6);

    group.userData.rotorSpin = rotorSpin;
    group.userData.statusLed = statusLed;
    group.userData.wireAnchor = new THREE.Vector3(0, 0.4, 0);
    group.add(base, mast, rotorSpin, statusLed);
  } else if (typeId === 'logic_piston') {
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.85, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.65 })
    );
    housing.position.y = 0.425;

    const pistonHead = new THREE.Group();
    pistonHead.position.set(0, 0.5, 0.45);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 10), mats.boltMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.95;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.92, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35 })
    );
    plate.position.z = 0.14;
    pistonHead.add(shaft, plate);

    const statusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.1, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.8,
      })
    );
    statusLed.position.set(0, 0.9, 0);

    group.userData.pistonHead = pistonHead;
    group.userData.statusLed = statusLed;
    group.userData.wireAnchor = new THREE.Vector3(0, 0.85, 0);
    group.add(housing, pistonHead, statusLed);
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

/**
 * Builds composite Deployable Turret controlled by player's arm button.
 */
export function buildTurretRig(mats: MaterialBank): TurretRig {
  const root = new THREE.Group();
  root.add(createContactShadow(mats, 0.75));

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45, metalness: 0.72 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.35 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.3, metalness: 0.85 });

  // Tripod legs
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), baseMat);
    leg.position.set(Math.sin(a) * 0.34, 0.32, Math.cos(a) * 0.34);
    leg.rotation.z = -Math.sin(a) * 0.42;
    leg.rotation.x = Math.cos(a) * 0.42;
    leg.castShadow = true;
    root.add(leg);
  }

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.55, 10), baseMat);
  pedestal.position.y = 0.65;
  root.add(pedestal);

  const head = new THREE.Group();
  head.position.y = 1.05;

  const turretBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.68), armorMat);
  turretBox.castShadow = true;
  head.add(turretBox);

  const bGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.75, 8);
  bGeo.rotateX(Math.PI / 2);
  const bL = new THREE.Mesh(bGeo, barrelMat);
  bL.position.set(-0.14, 0, 0.55);
  const bR = bL.clone();
  bR.position.x = 0.14;

  const statusLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.0,
    })
  );
  statusLed.position.set(0, 0.24, 0);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 0.95);

  head.add(bL, bR, statusLed, muzzle);
  root.add(head);

  return { root, head, muzzle, statusLed };
}

/**
 * Builds composite Vehicles: VAZ-2109 ("Девятка") and SMZ S-3D ("Инвалидка").
 * Vehicle faces +Z forward!
 */
export function buildVehicleRig(
  defId: VehicleTypeId,
  mats: MaterialBank,
  colorOverride?: number
): VehicleRig {
  const def = VEHICLE_CATALOG[defId];
  const root = new THREE.Group();
  root.add(createContactShadow(mats, def.length * 0.55));

  const chassis = new THREE.Group();
  root.add(chassis);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorOverride ?? def.primaryColor,
    roughness: 0.28,
    metalness: 0.38,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.72,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.12,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.75 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.65,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.5,
  });

  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const headlights: THREE.Mesh[] = [];

  if (defId === 'vaz2109') {
    // Lower body
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 4.15), bodyMat);
    hull.position.y = 0.62;
    hull.castShadow = true;
    chassis.add(hull);

    // Classic VAZ-2109 sloped hatchback cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 2.25), bodyMat);
    cabin.position.set(0, 1.18, -0.35);
    cabin.castShadow = true;
    chassis.add(cabin);

    // Sloped windshield & hatchback rear window
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.12), glassMat);
    windshield.position.set(0, 1.16, 0.78);
    windshield.rotation.x = -0.52;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 0.12), glassMat);
    rearGlass.position.set(0, 1.16, -1.5);
    rearGlass.rotation.x = 0.58;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.69, 0.38, 1.75), glassMat);
    sideGlass.position.set(0, 1.18, -0.34);
    chassis.add(windshield, rearGlass, sideGlass);

    // Black bumpers & iconic 2109 grille
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.24), trimMat);
    frontBumper.position.set(0, 0.42, 2.1);
    const rearBumper = frontBumper.clone();
    rearBumper.position.z = -2.1;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.08), trimMat);
    grille.position.set(0, 0.68, 2.08);
    const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 3.6), trimMat);
    sideStrip.position.set(0, 0.58, 0);
    chassis.add(frontBumper, rearBumper, grille, sideStrip);

    // Rectangular headlights & taillights
    const hlGeo = new THREE.BoxGeometry(0.34, 0.18, 0.08);
    const hlL = new THREE.Mesh(hlGeo, headlightMat);
    hlL.position.set(-0.68, 0.68, 2.08);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;
    headlights.push(hlL, hlR);

    const tlL = new THREE.Mesh(hlGeo, tailLightMat);
    tlL.position.set(-0.68, 0.68, -2.08);
    const tlR = tlL.clone();
    tlR.position.x = 0.68;
    chassis.add(hlL, hlR, tlL, tlR);

    // Rear tow hitch bar & ball
    const hitchBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.42), trimMat);
    hitchBar.position.set(0, 0.36, -2.28);
    const hitchBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), rimMat);
    hitchBall.position.set(0, 0.42, -def.hitchOffsetZ);
    chassis.add(hitchBar, hitchBall);

    // 4 wheels
    const wheelCoords: [number, number, boolean][] = [
      [-0.92, 1.32, true],
      [0.92, 1.32, true],
      [-0.92, -1.28, false],
      [0.92, -1.28, false],
    ];
    for (const [wx, wz, isFront] of wheelCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.34, wz);
      const wheelGrp = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      wheelGrp.add(tire, rim);
      pivot.add(wheelGrp);
      root.add(pivot);
      wheels.push(wheelGrp);
      if (isFront) frontWheelPivots.push(pivot);
    }
  } else {
    // SMZ S-3D ("Инвалидка") — compact boxy Soviet microcar!
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.56, 2.75), bodyMat);
    hull.position.y = 0.54;
    hull.castShadow = true;
    chassis.add(hull);

    // Canvas-style raised roof cab
    const roofMat = new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.88 });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.54, 1.48), roofMat);
    cabin.position.set(0, 1.08, -0.18);
    cabin.castShadow = true;
    chassis.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 0.1), glassMat);
    windshield.position.set(0, 1.06, 0.58);
    windshield.rotation.x = -0.22;
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.34, 1.1), glassMat);
    sideWin.position.set(0, 1.06, -0.18);
    chassis.add(windshield, sideWin);

    // Iconic round bug-eye headlights
    const roundHlGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 12);
    roundHlGeo.rotateX(Math.PI / 2);
    const hlL = new THREE.Mesh(roundHlGeo, headlightMat);
    hlL.position.set(-0.48, 0.62, 1.38);
    const hlR = hlL.clone();
    hlR.position.x = 0.48;
    headlights.push(hlL, hlR);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.16), rimMat);
    bumperF.position.set(0, 0.34, 1.42);
    const bumperR = bumperF.clone();
    bumperR.position.z = -1.42;
    chassis.add(hlL, hlR, bumperF, bumperR);

    const hitchBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.36), trimMat);
    hitchBar.position.set(0, 0.32, -1.58);
    const hitchBall = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), rimMat);
    hitchBall.position.set(0, 0.38, -def.hitchOffsetZ);
    chassis.add(hitchBar, hitchBall);

    const wheelCoords: [number, number, boolean][] = [
      [-0.72, 0.92, true],
      [0.72, 0.92, true],
      [-0.72, -0.9, false],
      [0.72, -0.9, false],
    ];
    for (const [wx, wz, isFront] of wheelCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.27, wz);
      const wheelGrp = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.2, 12), tireMat);
      tire.rotation.z = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 8), rimMat);
      rim.rotation.z = Math.PI / 2;
      wheelGrp.add(tire, rim);
      pivot.add(wheelGrp);
      root.add(pivot);
      wheels.push(wheelGrp);
      if (isFront) frontWheelPivots.push(pivot);
    }
  }

  return {
    root,
    chassis,
    wheels,
    frontWheelPivots,
    headlights,
    bodyMat,
    headlightMat,
    baseColor: colorOverride ?? def.primaryColor,
  };
}

/**
 * Updates 3D vehicle chassis tilt, crooked wheel, scorch tint, and dead headlights when damaged/wrecked.
 */
export function applyVehicleDamageVisual(
  rig: VehicleRig,
  hp: number,
  maxHp: number,
  wrecked: boolean
): void {
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  if (wrecked) {
    rig.bodyMat.color.setHex(rig.baseColor).lerp(new THREE.Color(0x2d2825), 0.72);
    rig.headlightMat.emissiveIntensity = 0;
    rig.chassis.position.y = -0.08;
    rig.chassis.rotation.z = 0.09;
    rig.chassis.rotation.x = 0.08;
    if (rig.frontWheelPivots[0]) rig.frontWheelPivots[0].rotation.z = 0.28;
    if (rig.frontWheelPivots[1]) rig.frontWheelPivots[1].rotation.z = -0.18;
  } else {
    const damageFactor = (1 - ratio) * 0.42;
    rig.bodyMat.color.setHex(rig.baseColor).lerp(new THREE.Color(0x3b3532), damageFactor);
    rig.headlightMat.emissiveIntensity = ratio < 0.4 ? 0.22 : 0.65;
    rig.chassis.position.y = -(1 - ratio) * 0.03;
    rig.chassis.rotation.z = (1 - ratio) * 0.03;
    rig.chassis.rotation.x = 0;
    if (rig.frontWheelPivots[0]) rig.frontWheelPivots[0].rotation.z = 0;
    if (rig.frontWheelPivots[1]) rig.frontWheelPivots[1].rotation.z = 0;
  }
}

/**
 * Builds composite 3D Street Traffic Light Pole (base, vertical mast, cantilever arm, housing, 3 glowing lenses).
 */
export function buildTrafficLightRig(axis: 'ns' | 'ew'): TrafficLightRig {
  const root = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.48,
    metalness: 0.65,
  });
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.35,
  });

  // Base plinth + vertical post + horizontal arm extending toward road edge (-X in local frame)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.6), steelMat);
  plinth.position.y = 0.175;
  plinth.castShadow = true;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8), steelMat);
  pole.position.y = 2.6;
  pole.castShadow = true;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.14), steelMat);
  arm.position.set(-0.85, 4.95, 0);
  arm.castShadow = true;

  // Signal head box
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.44), housingMat);
  head.position.set(-1.65, 4.45, 0);
  head.castShadow = true;

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.12,
    roughness: 0.25,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0.12,
    roughness: 0.25,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.12,
    roughness: 0.25,
  });

  const lensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.48, 12);
  lensGeo.rotateX(Math.PI / 2);

  const redLens = new THREE.Mesh(lensGeo, redMat);
  redLens.position.set(-1.65, 4.9, 0);
  const yellowLens = new THREE.Mesh(lensGeo, yellowMat);
  yellowLens.position.set(-1.65, 4.45, 0);
  const greenLens = new THREE.Mesh(lensGeo, greenMat);
  greenLens.position.set(-1.65, 4.0, 0);

  root.add(plinth, pole, arm, head, redLens, yellowLens, greenLens);

  return { root, axis, redMat, yellowMat, greenMat };
}

/**
 * Builds composite Trailer (Cargo or Flatbed) with A-frame tow tongue facing +Z.
 */
export function buildTrailerRig(defId: TrailerTypeId, mats: MaterialBank): THREE.Group {
  const def = TRAILER_CATALOG[defId];
  const root = new THREE.Group();
  root.add(createContactShadow(mats, def.length * 0.5));

  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.62, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.88 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5 });

  // Bed deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(def.width, 0.18, def.length), steelMat);
  deck.position.y = 0.42;
  deck.castShadow = true;
  root.add(deck);

  if (defId === 'trailer_cargo') {
    const sideGeo = new THREE.BoxGeometry(0.12, 0.58, def.length);
    const sideL = new THREE.Mesh(sideGeo, bodyMat);
    sideL.position.set(-def.width / 2 + 0.06, 0.78, 0);
    const sideR = sideL.clone();
    sideR.position.x = def.width / 2 - 0.06;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(def.width, 0.58, 0.12), bodyMat);
    frontWall.position.set(0, 0.78, def.length / 2 - 0.06);
    const backWall = frontWall.clone();
    backWall.position.z = -def.length / 2 + 0.06;
    root.add(sideL, sideR, frontWall, backWall);
  } else {
    // Flatbed wooden planks + corner stakes
    const woodDeck = new THREE.Mesh(new THREE.BoxGeometry(def.width - 0.08, 0.1, def.length - 0.08), mats.wallWoodMat);
    woodDeck.position.y = 0.54;
    root.add(woodDeck);
  }

  // A-frame tow tongue reaching to +Z = tongueLength
  const tongueL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.15), steelMat);
  tongueL.position.set(-0.28, 0.4, def.length / 2 + 0.45);
  tongueL.rotation.y = 0.25;
  const tongueR = tongueL.clone();
  tongueR.position.x = 0.28;
  tongueR.rotation.y = -0.25;
  const coupler = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), steelMat);
  coupler.rotation.x = Math.PI / 2;
  coupler.position.set(0, 0.4, def.tongueLength);
  root.add(tongueL, tongueR, coupler);

  // Rear taillights
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), tailMat);
  tlL.position.set(-def.width / 2 + 0.22, 0.42, -def.length / 2 - 0.02);
  const tlR = tlL.clone();
  tlR.position.x = def.width / 2 - 0.22;
  root.add(tlL, tlR);

  // 2 Wheels
  for (const wx of [-def.width / 2 - 0.08, def.width / 2 + 0.08]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, 0.32, -0.1);
    tire.castShadow = true;
    root.add(tire);
  }

  return root;
}

/**
 * Builds composite 5 Zombie Archetypes with distinct silhouettes & colors.
 */
export function buildZombieRig(defId: ZombieArchetypeId, mats: MaterialBank): CharacterRig {
  const def = ZOMBIE_CATALOG[defId];
  const root = new THREE.Group();
  root.add(createContactShadow(mats, 0.65 * def.scale));

  const skinMat = new THREE.MeshStandardMaterial({ color: def.skinColor, roughness: 0.78 });
  const clothMat = new THREE.MeshStandardMaterial({ color: def.clothColor, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: defId === 'spitter' ? 0xd9f99d : 0xef4444,
    emissive: defId === 'spitter' ? 0x84cc16 : 0xb91c1c,
    emissiveIntensity: 0.85,
  });

  const hitMeshes: THREE.Mesh[] = [];
  const s = def.scale;

  const torsoW = defId === 'brute' ? 1.1 : defId === 'sprinter' ? 0.72 : 0.82;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW * s, 0.74 * s, 0.44 * s), clothMat);
  torso.position.y = 1.12 * s;
  torso.castShadow = true;
  root.add(torso);
  hitMeshes.push(torso);

  const head = new THREE.Group();
  head.position.y = 1.76 * s;
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54 * s, 0.54 * s, 0.54 * s), skinMat);
  headMesh.castShadow = true;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.08 * s, 0.05 * s), eyeMat);
  eyeL.position.set(-0.12 * s, 0.04 * s, 0.27 * s);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12 * s;
  head.add(headMesh, eyeL, eyeR);

  // Archetype-specific silhouette accents
  if (defId === 'brute') {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.22 * s, 0.26 * s, 0.56 * s),
      new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.6, roughness: 0.4 })
    );
    plate.position.y = 1.44 * s;
    root.add(plate);
  } else if (defId === 'spitter') {
    const sac = new THREE.Mesh(
      new THREE.SphereGeometry(0.32 * s, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xa3e635,
        emissive: 0x65a30d,
        emissiveIntensity: 0.7,
        roughness: 0.3,
      })
    );
    sac.position.set(0, 1.2 * s, -0.32 * s);
    root.add(sac);
  } else if (defId === 'screamer') {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.22 * s, 0.16 * s), clothMat);
    jaw.position.set(0, -0.18 * s, 0.25 * s);
    head.add(jaw);
  } else if (defId === 'sprinter') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.22 * s, 0.48 * s), clothMat);
    crest.position.set(0, 0.34 * s, 0);
    head.add(crest);
  }

  root.add(head);
  hitMeshes.push(headMesh);

  const armGeo = new THREE.BoxGeometry(0.28 * s, 0.68 * s, 0.28 * s);
  const leftArm = new THREE.Group();
  leftArm.position.set((torsoW * 0.5 + 0.16) * s, 1.4 * s, 0);
  const laMesh = new THREE.Mesh(armGeo, skinMat);
  laMesh.position.y = -0.3 * s;
  leftArm.rotation.x = -1.2; // Zombie outstretched arms
  leftArm.add(laMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(-(torsoW * 0.5 + 0.16) * s, 1.4 * s, 0);
  const raMesh = new THREE.Mesh(armGeo, skinMat);
  raMesh.position.y = -0.3 * s;
  rightArm.rotation.x = -1.2;
  rightArm.add(raMesh);

  const legGeo = new THREE.BoxGeometry(0.32 * s, 0.72 * s, 0.34 * s);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.2 * s, 0.74 * s, 0);
  const llMesh = new THREE.Mesh(legGeo, clothMat);
  llMesh.position.y = -0.36 * s;
  leftLeg.add(llMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.2 * s, 0.74 * s, 0);
  const rlMesh = new THREE.Mesh(legGeo, clothMat);
  rlMesh.position.y = -0.36 * s;
  rightLeg.add(rlMesh);

  root.add(leftArm, rightArm, leftLeg, rightLeg);

  return { root, leftArm, rightArm, leftLeg, rightLeg, head, hitMeshes };
}

/**
 * Builds composite Villagers & NPCs.
 */
export function buildNpcRig(defId: NpcArchetypeId, mats: MaterialBank): CharacterRig {
  const def = NPC_CATALOG[defId];
  const root = new THREE.Group();
  root.add(createContactShadow(mats, 0.65));

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c794, roughness: 0.68 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: def.shirtColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: def.pantsColor, roughness: 0.85 });
  const hatMat = new THREE.MeshStandardMaterial({ color: def.hatColor, roughness: 0.75 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.74, 0.42), shirtMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Group();
  head.position.y = 1.76;
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), skinMat);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.04), eyeMat);
  eyeL.position.set(-0.11, 0.04, 0.26);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  head.add(headMesh, eyeL, eyeR);

  if (defId === 'villager') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 12), hatMat);
    brim.position.y = 0.24;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.2, 12), hatMat);
    crown.position.y = 0.36;
    head.add(brim, crown);
  } else if (defId === 'builder') {
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.66), hatMat);
    brim.position.set(0, 0.25, 0.04);
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.54), hatMat);
    dome.position.y = 0.36;
    head.add(brim, dome);
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.14, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 })
    );
    belt.position.y = 0.82;
    root.add(belt);
  } else if (defId === 'medic') {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.16, 0.54),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
    );
    cap.position.y = 0.25;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.06), hatMat);
    crossH.position.set(0, 1.2, 0.22);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.06), hatMat);
    crossV.position.set(0, 1.2, 0.22);
    head.add(cap);
    root.add(crossH, crossV);
  } else {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), hatMat);
    cap.position.y = 0.24;
    head.add(cap);
  }
  root.add(head);

  const armGeo = new THREE.BoxGeometry(0.26, 0.66, 0.26);
  const leftArm = new THREE.Group();
  leftArm.position.set(0.54, 1.4, 0);
  const laMesh = new THREE.Mesh(armGeo, shirtMat);
  laMesh.position.y = -0.3;
  leftArm.add(laMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(-0.54, 1.4, 0);
  const raMesh = new THREE.Mesh(armGeo, shirtMat);
  raMesh.position.y = -0.3;
  rightArm.add(raMesh);

  if (defId === 'guard') {
    const baton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.4, roughness: 0.5 })
    );
    baton.rotation.x = Math.PI / 2;
    baton.position.set(0, -0.58, 0.25);
    rightArm.add(baton);
  }

  const legGeo = new THREE.BoxGeometry(0.32, 0.72, 0.34);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.2, 0.74, 0);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.36;
  leftLeg.add(llMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.2, 0.74, 0);
  const rlMesh = new THREE.Mesh(legGeo, pantsMat);
  rlMesh.position.y = -0.36;
  rightLeg.add(rlMesh);

  root.add(leftArm, rightArm, leftLeg, rightLeg);

  return { root, leftArm, rightArm, leftLeg, rightLeg, head, hitMeshes: [torso, headMesh] };
}

export interface ElektrichkaRig {
  root: THREE.Group;
  doorsL: THREE.Group[];
  doorsR: THREE.Group[];
  wheels: THREE.Mesh[];
  headlightMat: THREE.MeshStandardMaterial;
  interiorLightMat: THREE.MeshStandardMaterial;
}

/**
 * Builds composite Soviet/Russian suburban electric multiple unit (ER2 / ED4M style).
 */
export function buildElektrichkaRig(mats: MaterialBank): ElektrichkaRig {
  const root = new THREE.Group();
  root.add(createContactShadow(mats, 4.2));

  const bodyGreenMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.52,
    metalness: 0.28,
  });
  const yellowStripeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.45,
    metalness: 0.15,
  });
  const roofGreyMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.42,
  });
  const undercarriageMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.65,
  });
  const steelWheelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.42,
    roughness: 0.15,
    metalness: 0.1,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 3.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.2,
  });
  const interiorLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.4,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.82,
  });

  const CAR_WIDTH = 2.7;
  const CAR_HEIGHT = 2.45;
  const CAR_LENGTH = 14.8;
  const FLOOR_Y = 0.95;

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.1, 0.32, CAR_LENGTH),
    undercarriageMat
  );
  chassis.position.y = FLOOR_Y;
  chassis.castShadow = true;
  root.add(chassis);

  const interiorFloor = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.22, 0.08, CAR_LENGTH - 0.4),
    mats.wallWoodMat
  );
  interiorFloor.position.y = FLOOR_Y + 0.18;
  root.add(interiorFloor);

  const bodyShell = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH, CAR_HEIGHT, CAR_LENGTH - 1.2),
    bodyGreenMat
  );
  bodyShell.position.y = FLOOR_Y + CAR_HEIGHT / 2 + 0.12;
  bodyShell.castShadow = true;
  root.add(bodyShell);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH + 0.04, 0.24, CAR_LENGTH - 1.15),
    yellowStripeMat
  );
  stripe.position.y = FLOOR_Y + 0.72;
  root.add(stripe);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.08, 0.34, CAR_LENGTH - 0.8),
    roofGreyMat
  );
  roof.position.y = FLOOR_Y + CAR_HEIGHT + 0.22;
  roof.castShadow = true;
  root.add(roof);

  const cabNose = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.06, CAR_HEIGHT - 0.2, 1.35),
    bodyGreenMat
  );
  cabNose.position.set(0, FLOOR_Y + CAR_HEIGHT / 2, CAR_LENGTH / 2 - 0.1);
  cabNose.rotation.x = -0.16;
  cabNose.castShadow = true;
  root.add(cabNose);

  const cabWindshield = new THREE.Mesh(
    new THREE.BoxGeometry(CAR_WIDTH - 0.4, 0.65, 0.14),
    glassMat
  );
  cabWindshield.position.set(0, FLOOR_Y + CAR_HEIGHT * 0.72, CAR_LENGTH / 2 + 0.45);
  cabWindshield.rotation.x = -0.18;
  root.add(cabWindshield);

  const topLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.25, 0.28, 12),
    undercarriageMat
  );
  topLight.rotation.x = Math.PI / 2;
  topLight.position.set(0, FLOOR_Y + CAR_HEIGHT + 0.18, CAR_LENGTH / 2 + 0.22);
  const topLightLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12),
    headlightMat
  );
  topLightLens.rotation.x = Math.PI / 2;
  topLightLens.position.set(0, FLOOR_Y + CAR_HEIGHT + 0.18, CAR_LENGTH / 2 + 0.36);
  root.add(topLight, topLightLens);

  for (const bx of [-0.95, 0.95]) {
    const fLight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.08), headlightMat);
    fLight.position.set(bx, FLOOR_Y + 0.62, CAR_LENGTH / 2 + 0.52);
    root.add(fLight);

    const rLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.08), tailLightMat);
    rLight.position.set(bx, FLOOR_Y + 0.62, -CAR_LENGTH / 2 + 0.5);
    root.add(rLight);
  }

  const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1.8), undercarriageMat);
  pantoBase.position.set(0, FLOOR_Y + CAR_HEIGHT + 0.42, 1.8);
  const pantoArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), steelWheelMat);
  pantoArmL.position.set(-0.45, FLOOR_Y + CAR_HEIGHT + 0.82, 1.8);
  pantoArmL.rotation.z = 0.42;
  const pantoArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), steelWheelMat);
  pantoArmR.position.set(0.45, FLOOR_Y + CAR_HEIGHT + 0.82, 1.8);
  pantoArmR.rotation.z = -0.42;
  const pantoBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.18), steelWheelMat);
  pantoBar.position.set(0, FLOOR_Y + CAR_HEIGHT + 1.25, 1.8);
  root.add(pantoBase, pantoArmL, pantoArmR, pantoBar);

  const windowGeo = new THREE.BoxGeometry(0.08, 0.68, 1.1);
  for (let i = 0; i < 6; i++) {
    const wz = -4.4 + i * 1.76;
    const winL = new THREE.Mesh(windowGeo, glassMat);
    winL.position.set(-CAR_WIDTH / 2 - 0.02, FLOOR_Y + 1.48, wz);
    const winR = new THREE.Mesh(windowGeo, glassMat);
    winR.position.set(CAR_WIDTH / 2 + 0.02, FLOOR_Y + 1.48, wz);
    root.add(winL, winR);
  }

  const seatGeo = new THREE.BoxGeometry(0.82, 0.55, 0.44);
  for (let i = 0; i < 5; i++) {
    const sz = -4.0 + i * 1.76;
    const seatL1 = new THREE.Mesh(seatGeo, seatMat);
    seatL1.position.set(-0.78, FLOOR_Y + 0.46, sz);
    const seatL2 = new THREE.Mesh(seatGeo, seatMat);
    seatL2.position.set(-0.78, FLOOR_Y + 0.46, sz + 0.58);

    const seatR1 = new THREE.Mesh(seatGeo, seatMat);
    seatR1.position.set(0.78, FLOOR_Y + 0.46, sz);
    const seatR2 = new THREE.Mesh(seatGeo, seatMat);
    seatR2.position.set(0.78, FLOOR_Y + 0.46, sz + 0.58);

    root.add(seatL1, seatL2, seatR1, seatR2);
  }
  for (let i = 0; i < 3; i++) {
    const lLight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.8), interiorLightMat);
    lLight.position.set(0, FLOOR_Y + CAR_HEIGHT + 0.04, -3.0 + i * 3.2);
    root.add(lLight);
  }

  const doorsL: THREE.Group[] = [];
  const doorsR: THREE.Group[] = [];
  const doorPanelGeo = new THREE.BoxGeometry(0.06, 1.62, 0.62);
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.4,
    metalness: 0.75,
  });

  const vestibuleZPositions = [5.3, -5.3];
  for (const vz of vestibuleZPositions) {
    const groupL = new THREE.Group();
    groupL.position.set(-CAR_WIDTH / 2 - 0.03, FLOOR_Y + 0.98, vz);
    const panelL1 = new THREE.Mesh(doorPanelGeo, doorMat);
    panelL1.position.z = -0.32;
    const panelL2 = new THREE.Mesh(doorPanelGeo, doorMat);
    panelL2.position.z = 0.32;
    const panelLWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.35), glassMat);
    panelLWin1.position.set(0, 0.28, -0.32);
    const panelLWin2 = panelLWin1.clone();
    panelLWin2.position.z = 0.32;
    groupL.add(panelL1, panelL2, panelLWin1, panelLWin2);
    root.add(groupL);
    doorsL.push(groupL);

    const groupR = new THREE.Group();
    groupR.position.set(CAR_WIDTH / 2 + 0.03, FLOOR_Y + 0.98, vz);
    const panelR1 = new THREE.Mesh(doorPanelGeo, doorMat);
    panelR1.position.z = -0.32;
    const panelR2 = new THREE.Mesh(doorPanelGeo, doorMat);
    panelR2.position.z = 0.32;
    const panelRWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.35), glassMat);
    panelRWin1.position.set(0, 0.28, -0.32);
    const panelRWin2 = panelRWin1.clone();
    panelRWin2.position.z = 0.32;
    groupR.add(panelR1, panelR2, panelRWin1, panelRWin2);
    root.add(groupR);
    doorsR.push(groupR);
  }

  const wheels: THREE.Mesh[] = [];
  const bogieZPositions = [4.4, -4.4];
  for (const bz of bogieZPositions) {
    const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 2.5), undercarriageMat);
    bogieFrame.position.set(0, 0.44, bz);
    root.add(bogieFrame);

    for (const wz of [bz - 0.78, bz + 0.78]) {
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.05, 8), steelWheelMat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 0.38, wz);
      root.add(axle);

      for (const wx of [-1.02, 1.02]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 0.16, 16),
          steelWheelMat
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.38, wz);
        wheel.castShadow = true;
        root.add(wheel);
        wheels.push(wheel);
      }
    }
  }

  return {
    root,
    doorsL,
    doorsR,
    wheels,
    headlightMat,
    interiorLightMat,
  };
}

/**
 * Builds composite 3D Electric Rail Draisine ("Электро-дрезина") for riding both electrified
 * mainline rails and unpowered rusty forest spurs in forward & reverse.
 */
export function buildDraisineRig(mats: MaterialBank): DraisineRig {
  const root = new THREE.Group();

  const frameSteelMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.42,
    metalness: 0.45,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.72,
  });
  const steelWheelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.88,
  });
  const batteryMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.45,
    metalness: 0.35,
  });
  const chargeLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 2.0,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 2.8,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.6,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.85,
  });

  // 1. Chassis frame & end buffer beams (sits on y = 0.36 above 0.28m flanged wheels)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 3.2), frameSteelMat);
  frame.position.y = 0.36;
  frame.castShadow = true;
  root.add(frame);

  for (const bz of [-1.62, 1.62]) {
    const buffer = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.14), darkSteelMat);
    buffer.position.set(0, 0.36, bz);
    buffer.castShadow = true;
    root.add(buffer);
  }

  // 2. Wooden plank deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 3.04), mats.wallWoodMat);
  deck.position.y = 0.46;
  deck.receiveShadow = true;
  root.add(deck);

  // 3. Flanged steel wheels (exact 1.42m rail gauge) & axles
  const wheels: THREE.Mesh[] = [];
  for (const wz of [-1.05, 1.05]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.62, 8), darkSteelMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.28, wz);
    root.add(axle);

    for (const wx of [-0.71, 0.71]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16), steelWheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.28, wz);
      wheel.castShadow = true;
      root.add(wheel);
      wheels.push(wheel);

      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 14), steelWheelMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(wx > 0 ? wx - 0.06 : wx + 0.06, 0.28, wz);
      root.add(flange);
    }
  }

  // 4. Perimeter tubular safety handrails
  for (const rx of [-0.78, 0.78]) {
    for (const rz of [-1.25, 0, 1.25]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), darkSteelMat);
      post.position.set(rx, 0.88, rz);
      root.add(post);
    }
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.55, 6), frameSteelMat);
    topRail.rotation.x = Math.PI / 2;
    topRail.position.set(rx, 1.26, 0);
    root.add(topRail);
  }

  // 5. Electric battery pack + charge LED bar
  const batteryBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 0.72), batteryMat);
  batteryBox.position.set(0, 0.76, -0.82);
  batteryBox.castShadow = true;
  const chargeBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.05), chargeLedMat);
  chargeBar.position.set(0, 0.92, -0.45);
  root.add(batteryBox, chargeBar);

  // 6. Operator seat & bi-directional electric control console
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.52), seatMat);
  seatBase.position.set(-0.34, 0.76, 0.05);
  const seatStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 8), darkSteelMat);
  seatStem.position.set(-0.34, 0.6, 0.05);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.1), seatMat);
  seatBack.position.set(-0.34, 0.98, -0.18);
  root.add(seatBase, seatStem, seatBack);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.82, 0.42), darkSteelMat);
  consoleBox.position.set(0.28, 0.88, 0.45);
  consoleBox.castShadow = true;
  const throttleLever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), frameSteelMat);
  throttleLever.position.set(0.28, 1.38, 0.45);
  root.add(consoleBox, throttleLever);

  // 7. Front & rear bidirectional headlights + overhead mast & amber strobe beacon
  const hlGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10);
  hlGeo.rotateX(Math.PI / 2);
  const hlFront = new THREE.Mesh(hlGeo, headlightMat);
  hlFront.position.set(0, 0.56, 1.66);
  const hlRear = new THREE.Mesh(hlGeo, headlightMat);
  hlRear.position.set(0, 0.56, -1.66);
  root.add(hlFront, hlRear);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.35, 8), darkSteelMat);
  mast.position.set(0.62, 1.15, -1.15);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 10), beaconMat);
  beacon.position.set(0.62, 1.88, -1.15);
  root.add(mast, beacon);

  return {
    root,
    wheels,
    beaconMat,
    throttleLever,
  };
}
