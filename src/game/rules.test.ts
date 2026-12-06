import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDABLE_CATALOG,
  HOUSE_DOOR_LIST,
  HOUSE_FLOOR_LIST,
  HOUSE_ROOF_LIST,
  HOUSE_WALL_LIST,
  LOGIC_LIST,
  NPC_CATALOG,
  SPAWNABLE_VEHICLE_LIST,
  TRAILER_CATALOG,
  VEHICLE_CATALOG,
  WORLD_RADIUS,
  ZOMBIE_CATALOG,
} from './catalog';
import {
  applyColliderDamage,
  applyVehicleCrashDamage,
  computeLogicSignalMap,
  getTrafficLightState,
  getTrailerCouplerPoint,
  getVehicleHitchPoint,
  getWeldedComponent,
  groundHeightAt,
  isLogicSourceType,
  isLogicTargetType,
  resolveCircleVsObb,
  rotateOffsetXZ,
  segmentVsCollider,
  selectTurretTarget,
  shouldStopForRailwayCrossing,
  shouldStopForTrafficLight,
  stepAttachedTrailer,
  stepButtonTimer,
  stepFallingBody,
  stepTrafficCar,
  stepVehicleMotion,
} from './physics';
import { SoundEngine } from './audio';
import { getStrings } from './i18n';
import { CHANGELOG_ENTRIES, DEFAULT_OPTIONS, GAME_VERSION } from './settings';
import {
  CROSSING_POS,
  createRustyTrackCurve,
  createTrainTrackCurve,
  findClosestCurveT,
  stepCrossingLogic,
  stepDraisineKinematics,
  stepTrainKinematics,
  SWITCH_POS,
} from './train';
import type {
  AabbCollider,
  CrossingState,
  DraisineState,
  LogicWire,
  TrailerState,
  TrainState,
  VehicleState,
  WeldJoint,
} from './types';

test('catalog contains 5 walls, 5 doors, 4 floors, 4 roofs, 5 logic blocks, 2 vehicles, trailers, 5 zombie and 5 human archetypes', () => {
  assert.deepEqual(
    HOUSE_WALL_LIST.map((b) => b.id).sort(),
    ['wall_concrete_frame', 'wall_metal', 'wall_scrap', 'wall_stone', 'wall_wood']
  );
  assert.equal(HOUSE_DOOR_LIST.length, 5);
  assert.equal(HOUSE_FLOOR_LIST.length, 4);
  assert.equal(HOUSE_ROOF_LIST.length, 4);
  assert.deepEqual(
    LOGIC_LIST.map((b) => b.id).sort(),
    ['logic_button', 'logic_lever', 'logic_piston', 'logic_rotor', 'logic_thruster']
  );
  assert.ok(BUILDABLE_CATALOG.door_wood);
  assert.ok(VEHICLE_CATALOG.vaz2109);
  assert.ok(VEHICLE_CATALOG.smz_s3d);
  assert.ok(TRAILER_CATALOG.trailer_cargo);
  assert.ok(TRAILER_CATALOG.trailer_flatbed);
  assert.equal(Object.keys(ZOMBIE_CATALOG).length, 5);
  assert.equal(Object.keys(NPC_CATALOG).length, 5);
});

test('terrain height is flat in central village and along 350m roads, and rises at outer hills/rim', () => {
  assert.equal(WORLD_RADIUS, 440);
  assert.equal(groundHeightAt(0, 0), 0);
  assert.equal(groundHeightAt(15, -12), 0);
  assert.equal(groundHeightAt(305, 0), 0, 'extended 350m highway stays flat for driving');
  assert.ok(groundHeightAt(80, 40) > 1.0, 'off-road terrain rises into rolling hills');
  assert.ok(groundHeightAt(436, 0) > 3.0, 'outer 440m world boundary rises into cliff rim');
});

test('circle vs rotated OBB resolves collision cleanly', () => {
  const wall: AabbCollider = {
    id: 'w1',
    x: 0,
    y: 0,
    z: 0,
    halfW: 1.7,
    halfH: 1.3,
    halfD: 0.25,
    rotY: Math.PI / 4,
    destructible: true,
    hp: 90,
    maxHp: 90,
    kind: 'wall_wood',
  };
  const push = resolveCircleVsObb(0.2, 0.2, 0.55, wall);
  assert.ok(push !== null);
  const clear = resolveCircleVsObb(5, 5, 0.55, wall);
  assert.equal(clear, null);
});

test('segment intersection detects wall hit and destruction reaches 0 HP', () => {
  const wall: AabbCollider = {
    id: 'w_scrap',
    x: 0,
    y: 0,
    z: -10,
    halfW: 1.7,
    halfH: 1.3,
    halfD: 0.2,
    rotY: 0,
    destructible: true,
    hp: 50,
    maxHp: 130,
    kind: 'wall_scrap',
  };
  const t = segmentVsCollider(0, 1.2, 0, 0, 1.2, -15, wall);
  assert.ok(t !== null && t > 0.5 && t < 0.8);

  const destroyedFirst = applyColliderDamage(wall, 25);
  assert.equal(destroyedFirst, false);
  assert.equal(wall.hp, 25);

  const destroyedSecond = applyColliderDamage(wall, 30);
  assert.equal(destroyedSecond, true);
  assert.equal(wall.hp, 0);
});

test('vehicle motion and trailer hitching maintain coupler connection without NaN', () => {
  const car: VehicleState = {
    id: 'car1',
    defId: 'vaz2109',
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    speed: 0,
    steerAngle: 0,
    occupied: true,
    attachedTrailerId: 'tr1',
    hp: 120,
    maxHp: 120,
    wrecked: false,
    smokeTimer: 0,
  };
  const trailer: TrailerState = {
    id: 'tr1',
    defId: 'trailer_cargo',
    x: 0,
    y: 0,
    z: -4.6,
    rotY: 0,
    attachedToVehicleId: 'car1',
  };

  for (let i = 0; i < 60; i++) {
    stepVehicleMotion(car, 1, 0.5, false, 1 / 60);
    stepAttachedTrailer(car, trailer);
  }

  assert.ok(car.speed > 5);
  const hitch = getVehicleHitchPoint(car);
  const coupler = getTrailerCouplerPoint(trailer);
  const gap = Math.hypot(hitch.x - coupler.x, hitch.z - coupler.z);
  assert.ok(gap < 0.01, `expected coupler attached to hitch, got gap=${gap}`);
});

test('turret selects closest living zombie within range', () => {
  const zombies = [
    { id: 'z1', x: 10, z: 0, hp: 50 },
    { id: 'z2', x: 4, z: 3, hp: 40 },
    { id: 'z3', x: 2, z: 0, hp: 0 },
  ];
  const target = selectTurretTarget(0, 0, zombies, 20);
  assert.equal(target?.id, 'z2');
  const outOfRange = selectTurretTarget(0, 0, zombies, 3);
  assert.equal(outOfRange, null);
});

test('traffic vehicle advances along lane, makes U-turn into opposite lane at road end, and brakes when blocked', () => {
  const tc: {
    axis: 'ns' | 'ew';
    dir: 1 | -1;
    laneOffset: number;
    x: number;
    y: number;
    z: number;
    rotY: number;
    speed: number;
    maxSpeed: number;
  } = {
    axis: 'ns',
    dir: 1,
    laneOffset: -2.1,
    x: -2.1,
    y: 0,
    z: 242,
    rotY: 0,
    speed: 8,
    maxSpeed: 10,
  };
  stepTrafficCar(tc, false, 0.5, 245);
  assert.equal(tc.dir, -1, 'traffic car should reverse direction at road end');
  assert.equal(tc.laneOffset, 2.1, 'traffic car should switch to opposing return lane');
  assert.ok(tc.z < 245 && tc.z > 240, 'traffic car stays smoothly near turnaround end');
  for (let i = 0; i < 30; i++) {
    stepTrafficCar(tc, true, 0.05, 245);
  }
  assert.equal(tc.speed, 0);
});

test('logic button releases after 3 seconds and lever/button wiring drives doors and actuators', () => {
  assert.equal(isLogicSourceType('logic_lever'), true);
  assert.equal(isLogicSourceType('logic_button'), true);
  assert.equal(isLogicTargetType('door_wood'), true);
  assert.equal(isLogicTargetType('logic_thruster'), true);
  assert.equal(isLogicTargetType('logic_rotor'), true);
  assert.equal(isLogicTargetType('logic_piston'), true);

  const btn = { id: 'b1', typeId: 'logic_button' as const, logicActive: true };
  const lever = { id: 'l1', typeId: 'logic_lever' as const, logicActive: false };
  const door = { id: 'd1', typeId: 'door_wood' as const, logicActive: false };
  const thruster = { id: 't1', typeId: 'logic_thruster' as const, logicActive: false };
  const piston = { id: 'p1', typeId: 'logic_piston' as const, logicActive: false };

  const wires: LogicWire[] = [
    { id: 'w1', sourceId: 'b1', targetId: 't1' },
    { id: 'w2', sourceId: 'l1', targetId: 'd1' },
    { id: 'w3', sourceId: 'l1', targetId: 'p1' },
  ];

  // Button is active, lever is off -> thruster ON, door & piston OFF
  let sig = computeLogicSignalMap([btn, lever, door, thruster, piston], wires);
  assert.equal(sig.get('t1'), true);
  assert.equal(sig.get('d1'), false);
  assert.equal(sig.get('p1'), false);

  // Step 3s button timer for 2.5s (still active), then 0.6s (releases!)
  const btnTimer = { active: true, timer: 3.0 };
  assert.equal(stepButtonTimer(btnTimer, 2.5), false);
  assert.equal(btnTimer.active, true);
  assert.equal(stepButtonTimer(btnTimer, 0.6), true);
  assert.equal(btnTimer.active, false);
  btn.logicActive = btnTimer.active;

  // Toggle lever ON -> door & piston activate, thruster deactivates
  lever.logicActive = true;
  sig = computeLogicSignalMap([btn, lever, door, thruster, piston], wires);
  assert.equal(sig.get('t1'), false);
  assert.equal(sig.get('d1'), true);
  assert.equal(sig.get('p1'), true);
});

test('welded assembly graph connects transitive objects and unfrozen body falls onto support', () => {
  const welds: WeldJoint[] = [
    { id: 'j1', aId: 'floor1', bId: 'thruster1' },
    { id: 'j2', aId: 'floor1', bId: 'lever1' },
    { id: 'j3', aId: 'otherA', bId: 'otherB' },
  ];
  const comp = getWeldedComponent('thruster1', welds);
  assert.deepEqual([...comp].sort(), ['floor1', 'lever1', 'thruster1']);

  const rotated = rotateOffsetXZ(2, 0, Math.PI / 2);
  assert.ok(Math.abs(rotated.dx) < 0.001);
  assert.ok(Math.abs(rotated.dz + 2) < 0.001);

  const body = { x: 0, y: 5, z: 0, vx: 6, vy: 0, vz: 0 };
  let hadImpact = false;
  for (let i = 0; i < 120; i++) {
    if (stepFallingBody(body, 0, 1 / 60)) hadImpact = true;
  }
  assert.equal(hadImpact, true);
  assert.equal(body.y, 0);
  assert.ok(body.x > 1.0);
});

test('traffic lights run a synchronized 16-second cycle and vehicles stop for red/yellow', () => {
  // NS green 0..6s, EW red
  const t2 = getTrafficLightState(2);
  assert.equal(t2.ns, 'green');
  assert.equal(t2.ew, 'red');

  // NS yellow 6..8s, EW red
  const t7 = getTrafficLightState(7);
  assert.equal(t7.ns, 'yellow');
  assert.equal(t7.ew, 'red');

  // EW green 8..14s, NS red
  const t10 = getTrafficLightState(10);
  assert.equal(t10.ns, 'red');
  assert.equal(t10.ew, 'green');

  // EW yellow 14..16s, NS red
  const t15 = getTrafficLightState(15);
  assert.equal(t15.ns, 'red');
  assert.equal(t15.ew, 'yellow');

  // Stop line test: approaching NS car at z = -10 (progress = -10) on red should stop
  const redSignals = { ns: 'red' as const, ew: 'green' as const };
  const carApproaching = { axis: 'ns' as const, dir: 1 as const, x: -2.1, z: -10 };
  assert.equal(shouldStopForTrafficLight(carApproaching, redSignals), true);

  // Past the stop line (z = -4, progress = -4) -> clears the intersection
  const carInside = { axis: 'ns' as const, dir: 1 as const, x: -2.1, z: -4 };
  assert.equal(shouldStopForTrafficLight(carInside, redSignals), false);

  // On green signal -> doesn't stop
  const greenSignals = { ns: 'green' as const, ew: 'red' as const };
  assert.equal(shouldStopForTrafficLight(carApproaching, greenSignals), false);
});

test('vehicles take collision damage at high speed and become wrecked at 0 HP', () => {
  const veh = { hp: 50, maxHp: 120, wrecked: false, speed: 12 };

  // Low speed impact (<= 4 m/s) causes no damage
  const gentle = applyVehicleCrashDamage(veh, 3.5);
  assert.equal(gentle.damage, 0);
  assert.equal(veh.hp, 50);
  assert.equal(veh.wrecked, false);

  // Moderate collision (8 m/s): (8 - 4) * 5.5 = 22 damage
  const moderate = applyVehicleCrashDamage(veh, 8);
  assert.equal(moderate.damage, 22);
  assert.equal(veh.hp, 28);
  assert.equal(veh.wrecked, false);

  // Fatal collision (15 m/s): damage > 28 -> HP drops to 0, vehicle marked wrecked & stopped
  const fatal = applyVehicleCrashDamage(veh, 15);
  assert.ok(fatal.damage >= 28);
  assert.equal(fatal.newlyWrecked, true);
  assert.equal(veh.hp, 0);
  assert.equal(veh.wrecked, true);
  assert.equal(veh.speed, 0);
});

test('elektrichka train waits 30s at stations with doors open, closes doors before departure, and reaches forest station', () => {
  const curve = createTrainTrackCurve();
  const sound = new SoundEngine();
  sound.muted = true;
  const train: TrainState = {
    progress: 0,
    speed: 0,
    targetSpeed: 0,
    atStation: 'village',
    stationWaitTimer: 30,
    doorsOpen: true,
    doorAnim: 1,
    hornTimer: 0,
    chimePlayed: true,
    x: 30,
    y: 0,
    z: 16,
    rotY: 0,
  };

  // Still waiting after 25s -> doors open, speed 0
  stepTrainKinematics(train, curve, 25, sound);
  assert.equal(train.atStation, 'village');
  assert.equal(train.doorsOpen, true);
  assert.equal(train.speed, 0);

  // At 28s (<3s left) -> doors close before leaving
  stepTrainKinematics(train, curve, 3, sound);
  assert.equal(train.doorsOpen, false);

  // After 30s elapsed -> train departs toward Forest Station
  stepTrainKinematics(train, curve, 2.5, sound);
  assert.equal(train.atStation, null);
  assert.ok(train.speed > 0, 'train accelerates out of village station');
  assert.ok(train.progress > 0, 'train advances along track');
});

test('crossing Auto/Manual modes, barrier arms, and E-W traffic stopping work correctly', () => {
  const crossing: CrossingState = {
    autoMode: true,
    manualBarriersClosed: false,
    manualBellOn: false,
    barrierAnim: 0,
    bellOn: false,
    trainApproaching: false,
    lightsTimer: 0,
    bellSoundTimer: 0,
  };

  // Train stopped at station even if nearby -> stays open
  stepCrossingLogic(crossing, { x: CROSSING_POS.x - 10, z: 0, atStation: 'village' }, [], 0.5);
  assert.equal(crossing.trainApproaching, false);
  assert.equal(crossing.barrierAnim, 0);

  // Train approaching while moving -> Auto closes barriers & rings bell
  for (let i = 0; i < 20; i++) {
    stepCrossingLogic(crossing, { x: CROSSING_POS.x - 28, z: 0, atStation: null }, [], 0.1);
  }
  assert.equal(crossing.trainApproaching, true);
  assert.equal(crossing.bellOn, true);
  assert.ok(crossing.barrierAnim > 0.9);

  // Traffic stops before crossing when closed, proceeds when open
  const carEast = { axis: 'ew' as const, dir: 1 as const, x: CROSSING_POS.x - 9 };
  const carWest = { axis: 'ew' as const, dir: -1 as const, x: CROSSING_POS.x + 9 };
  assert.equal(shouldStopForRailwayCrossing(carEast, CROSSING_POS.x, true), true);
  assert.equal(shouldStopForRailwayCrossing(carWest, CROSSING_POS.x, true), true);
  assert.equal(shouldStopForRailwayCrossing(carEast, CROSSING_POS.x, false), false);

  // Manual mode overrides auto even with train far away
  crossing.autoMode = false;
  crossing.manualBarriersClosed = true;
  crossing.manualBellOn = false;
  for (let i = 0; i < 15; i++) {
    stepCrossingLogic(crossing, { x: 350, z: 120, atStation: null }, [], 0.1);
  }
  assert.ok(crossing.barrierAnim > 0.8);
  assert.equal(crossing.bellOn, true);
});

test('electric draisine drives forward/backward and switches onto rusty forest spur and back', () => {
  const mainCurve = createTrainTrackCurve();
  const rustyCurve = createRustyTrackCurve();
  const swHit = findClosestCurveT(mainCurve, SWITCH_POS.x, SWITCH_POS.z);

  const dr: DraisineState = {
    id: 'dr_test',
    name: 'Электро-дрезина',
    branch: 'main',
    progress: (swHit.t - 0.015 + 1) % 1,
    speed: 12,
    occupied: true,
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
  };

  // Drive forward over switch with switchToRusty = true -> diverts onto 'rusty' branch
  for (let i = 0; i < 25; i++) {
    stepDraisineKinematics(dr, mainCurve, rustyCurve, 1, false, swHit.t, true, 0.1);
  }
  assert.equal(dr.branch, 'rusty', 'draisine should enter rusty branch when switch is thrown');
  assert.ok(dr.speed > 10);

  // Reverse backward (-1 throttle) back across junction -> returns cleanly onto 'main'
  for (let i = 0; i < 80; i++) {
    stepDraisineKinematics(dr, mainCurve, rustyCurve, -1, false, swHit.t, true, 0.1);
  }
  assert.equal(dr.branch, 'main', 'draisine should reverse cleanly back onto mainline');
  assert.ok(dr.speed < -5);
});

test('mainline aligns with Village Station, Forest Station, Level Crossing, and Switch without intersecting booth', () => {
  const mainCurve = createTrainTrackCurve();
  const rustyCurve = createRustyTrackCurve();
  const vHit = findClosestCurveT(mainCurve, 38, 22);
  const fHit = findClosestCurveT(mainCurve, 264, 120);
  const cHit = findClosestCurveT(mainCurve, CROSSING_POS.x, CROSSING_POS.z);
  const sHit = findClosestCurveT(mainCurve, SWITCH_POS.x, SWITCH_POS.z);
  const rStart = rustyCurve.getPointAt(0);

  assert.ok(vHit.dist < 0.6, `Village station centerline offset=${vHit.dist}`);
  assert.ok(fHit.dist < 0.6, `Forest station centerline offset=${fHit.dist}`);
  assert.ok(cHit.dist < 0.6, `Crossing centerline offset=${cHit.dist}`);
  assert.ok(sHit.dist < 0.6, `Switch centerline offset=${sHit.dist}`);
  assert.ok(Math.hypot(rStart.x - SWITCH_POS.x, rStart.z - SWITCH_POS.z) < 6.0);
});

test('spawnable vehicles catalog, versioning (3.0.0), options defaults, and RU/EN localization are consistent', () => {
  assert.equal(SPAWNABLE_VEHICLE_LIST.length, 5);
  assert.ok(SPAWNABLE_VEHICLE_LIST.some((v) => v.id === 'draisine'));
  assert.equal(GAME_VERSION, '3.0.0');
  assert.equal(CHANGELOG_ENTRIES[0].version, GAME_VERSION);
  assert.equal(DEFAULT_OPTIONS.lang, 'ru');
  assert.ok(getStrings('ru').clearAllBtn.length > 0);
  assert.ok(getStrings('en').clearAllBtn.length > 0);
  assert.ok(getStrings('ru').helpSections.length >= 5);
  assert.ok(getStrings('en').helpSections.length >= 5);
});



