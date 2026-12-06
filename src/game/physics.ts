import { BUILDABLE_CATALOG, TRAILER_CATALOG, VEHICLE_CATALOG, WORLD_RADIUS } from './catalog';
import type {
  AabbCollider,
  BuildableTypeId,
  LogicWire,
  TrafficSignalColor,
  TrailerState,
  VehicleState,
  WeldJoint,
} from './types';

/**
 * Deterministic terrain height function.
 * Keeps the central village plateau (radius < 54m) & main crossroads flat & road-friendly,
 * then gently rolls into forested hills, outer settlements, and outer cliff rim.
 */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const onMainRoad = Math.abs(x) < 7.8 || Math.abs(z) < 7.8;
  const nearVillageStation = x > 18 && x < 62 && z > 8 && z < 32;
  const nearCrossing = Math.abs(x - 96) < 14 && Math.abs(z) < 24;
  const plateauFactor = Math.max(0, Math.min(1, (dist - 58) / 46));
  const hill =
    (Math.sin(x * 0.031) * Math.cos(z * 0.031) * 4.1 +
      Math.sin((x + z) * 0.017) * 2.3) *
    plateauFactor;

  const rimFactor = Math.max(0, (dist - (WORLD_RADIUS - 20)) / 20);
  const rim = rimFactor * rimFactor * 12.5;

  if ((onMainRoad && dist < 385) || nearVillageStation || nearCrossing) {
    return rim;
  }
  const hillBlend = 1 - Math.min(1, rimFactor);
  return Math.max(0, hill * hillBlend + rim);
}

/**
 * Normalizes angle to [-PI, PI].
 */
export function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

/**
 * Snaps a world position onto a clean building grid if requested.
 */
export function snapToGrid(v: number, gridSize = 0.5): number {
  return Math.round(v / gridSize) * gridSize;
}

/**
 * Resolves a circle (x, z, radius) against an oriented box collider in XZ plane.
 * Returns push-out vector { dx, dz } if overlapping, or null if clear.
 */
export function resolveCircleVsObb(
  cx: number,
  cz: number,
  radius: number,
  box: Pick<AabbCollider, 'x' | 'z' | 'halfW' | 'halfD' | 'rotY'>
): { dx: number; dz: number } | null {
  const cos = Math.cos(-box.rotY);
  const sin = Math.sin(-box.rotY);
  const relX = cx - box.x;
  const relZ = cz - box.z;
  // Transform circle center into box local space
  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  const clampedX = Math.max(-box.halfW, Math.min(box.halfW, localX));
  const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, localZ));

  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return null;

  let pushLocalX = 0;
  let pushLocalZ = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLocalX = (diffX / dist) * overlap;
    pushLocalZ = (diffZ / dist) * overlap;
  } else {
    // Center is inside the box; push out along shortest axis
    const penX = box.halfW - Math.abs(localX);
    const penZ = box.halfD - Math.abs(localZ);
    if (penX < penZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (penX + radius);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (penZ + radius);
    }
  }

  // Transform push vector back to world space
  const cosW = Math.cos(box.rotY);
  const sinW = Math.sin(box.rotY);
  return {
    dx: pushLocalX * cosW - pushLocalZ * sinW,
    dz: pushLocalX * sinW + pushLocalZ * cosW,
  };
}

/**
 * Checks if a segment (from x0,y0,z0 to x1,y1,z1) hits an oriented box collider.
 * Returns hit fraction t in [0,1] or null.
 */
export function segmentVsCollider(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  box: AabbCollider,
  pad = 0.12
): number | null {
  const cos = Math.cos(-box.rotY);
  const sin = Math.sin(-box.rotY);

  const rx0 = x0 - box.x;
  const rz0 = z0 - box.z;
  const lx0 = rx0 * cos - rz0 * sin;
  const lz0 = rx0 * sin + rz0 * cos;
  const ly0 = y0 - (box.y + box.halfH);

  const rx1 = x1 - box.x;
  const rz1 = z1 - box.z;
  const lx1 = rx1 * cos - rz1 * sin;
  const lz1 = rx1 * sin + rz1 * cos;
  const ly1 = y1 - (box.y + box.halfH);

  const dx = lx1 - lx0;
  const dy = ly1 - ly0;
  const dz = lz1 - lz0;

  let tmin = 0;
  let tmax = 1;

  const axes: [number, number, number][] = [
    [lx0, dx, box.halfW + pad],
    [ly0, dy, box.halfH + pad],
    [lz0, dz, box.halfD + pad],
  ];

  for (const [p, d, half] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (p < -half || p > half) return null;
    } else {
      let t1 = (-half - p) / d;
      let t2 = (half - p) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

/**
 * Computes world coordinates of a vehicle's rear tow hitch ball.
 */
export function getVehicleHitchPoint(vehicle: VehicleState): { x: number; z: number } {
  const def = VEHICLE_CATALOG[vehicle.defId];
  // Vehicle forward is (+sin(rotY), +cos(rotY)) -> rear is (-sin(rotY), -cos(rotY))
  return {
    x: vehicle.x - Math.sin(vehicle.rotY) * def.hitchOffsetZ,
    z: vehicle.z - Math.cos(vehicle.rotY) * def.hitchOffsetZ,
  };
}

/**
 * Computes world coordinates of a trailer's front tongue coupler.
 */
export function getTrailerCouplerPoint(trailer: TrailerState): { x: number; z: number } {
  const def = TRAILER_CATALOG[trailer.defId];
  return {
    x: trailer.x + Math.sin(trailer.rotY) * def.tongueLength,
    z: trailer.z + Math.cos(trailer.rotY) * def.tongueLength,
  };
}

/**
 * Updates an attached trailer's position & yaw to follow its towing vehicle's hitch ball.
 */
export function stepAttachedTrailer(vehicle: VehicleState, trailer: TrailerState): void {
  const def = TRAILER_CATALOG[trailer.defId];
  const hitch = getVehicleHitchPoint(vehicle);

  // Direction from current trailer center toward hitch ball
  const dx = hitch.x - trailer.x;
  const dz = hitch.z - trailer.z;
  const dist = Math.hypot(dx, dz);

  let desiredRot = trailer.rotY;
  if (dist > 0.001) {
    desiredRot = Math.atan2(dx, dz);
  }

  // Clamp jackknife angle relative to vehicle heading
  const relAngle = normalizeAngle(desiredRot - vehicle.rotY);
  const maxJackknife = (75 * Math.PI) / 180;
  const clampedRel = Math.max(-maxJackknife, Math.min(maxJackknife, relAngle));
  trailer.rotY = normalizeAngle(vehicle.rotY + clampedRel);

  // Position trailer center exactly tongueLength behind hitch ball
  trailer.x = hitch.x - Math.sin(trailer.rotY) * def.tongueLength;
  trailer.z = hitch.z - Math.cos(trailer.rotY) * def.tongueLength;
  trailer.y = groundHeightAt(trailer.x, trailer.z);
}

/**
 * Steps vehicle arcade-physics kinematics for a clamped dt.
 */
export function stepVehicleMotion(
  vehicle: VehicleState,
  throttle: number,
  steerInput: number,
  brake: boolean,
  dt: number
): void {
  const def = VEHICLE_CATALOG[vehicle.defId];
  const trailerLoadFactor = vehicle.attachedTrailerId ? 0.85 : 1.0;

  if (vehicle.wrecked) {
    const stopDrag = def.brakeDecel * dt;
    if (Math.abs(vehicle.speed) <= stopDrag) vehicle.speed = 0;
    else vehicle.speed -= Math.sign(vehicle.speed) * stopDrag;
  } else if (brake) {
    if (Math.abs(vehicle.speed) < 0.35) {
      vehicle.speed = 0;
    } else {
      vehicle.speed -= Math.sign(vehicle.speed) * def.brakeDecel * dt;
    }
  } else if (Math.abs(throttle) > 0.05) {
    vehicle.speed += throttle * def.accel * trailerLoadFactor * dt;
  } else {
    // Rolling drag
    const drag = 5.2 * dt;
    if (Math.abs(vehicle.speed) <= drag) vehicle.speed = 0;
    else vehicle.speed -= Math.sign(vehicle.speed) * drag;
  }

  vehicle.speed = Math.max(
    -def.reverseSpeed * trailerLoadFactor,
    Math.min(def.maxSpeed * trailerLoadFactor, vehicle.speed)
  );

  // Steering scales with speed and reverses direction when backing up
  const speedRatio = Math.min(1, Math.abs(vehicle.speed) / 4.5);
  const reverseSign = vehicle.speed >= -0.05 ? 1 : -1;
  vehicle.steerAngle = steerInput * 0.45;
  vehicle.rotY = normalizeAngle(
    vehicle.rotY + steerInput * def.turnSpeed * speedRatio * reverseSign * dt
  );

  vehicle.x += Math.sin(vehicle.rotY) * vehicle.speed * dt;
  vehicle.z += Math.cos(vehicle.rotY) * vehicle.speed * dt;

  // Keep inside playable map boundary
  const maxR = WORLD_RADIUS - 6;
  const r = Math.hypot(vehicle.x, vehicle.z);
  if (r > maxR) {
    vehicle.x = (vehicle.x / r) * maxR;
    vehicle.z = (vehicle.z / r) * maxR;
    vehicle.speed *= 0.4;
  }

  vehicle.y = groundHeightAt(vehicle.x, vehicle.z);
}

/**
 * Finds the nearest valid target in range for a turret.
 */
export function selectTurretTarget<T extends { x: number; z: number; hp: number }>(
  turretX: number,
  turretZ: number,
  candidates: readonly T[],
  maxRange: number
): T | null {
  let best: T | null = null;
  let bestDistSq = maxRange * maxRange;
  for (const c of candidates) {
    if (c.hp <= 0) continue;
    const dx = c.x - turretX;
    const dz = c.z - turretZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = c;
    }
  }
  return best;
}

/**
 * Applies damage to a destructible collider; returns true if destroyed.
 */
export function applyColliderDamage(collider: AabbCollider, damage: number): boolean {
  if (!collider.destructible) return false;
  collider.hp = Math.max(0, collider.hp - damage);
  return collider.hp <= 0;
}

/**
 * Returns the 4-way intersection traffic light colors for N-S and E-W roads.
 * 16-second cycle: 6s green, 2s yellow, 8s red per axis.
 */
export function getTrafficLightState(simTime: number): {
  ns: TrafficSignalColor;
  ew: TrafficSignalColor;
} {
  const phase = ((simTime % 16) + 16) % 16;
  if (phase < 6) return { ns: 'green', ew: 'red' };
  if (phase < 8) return { ns: 'yellow', ew: 'red' };
  if (phase < 14) return { ns: 'red', ew: 'green' };
  return { ns: 'red', ew: 'yellow' };
}

/**
 * Checks whether an approaching traffic vehicle should brake before the intersection stop line.
 * Vehicles already past the stop line (-6.8m) continue cleanly through to clear the junction.
 */
export function shouldStopForTrafficLight(
  car: { axis: 'ns' | 'ew'; dir: 1 | -1; x: number; z: number },
  signals: { ns: TrafficSignalColor; ew: TrafficSignalColor }
): boolean {
  const sig = car.axis === 'ns' ? signals.ns : signals.ew;
  if (sig === 'green') return false;
  const progress = (car.axis === 'ns' ? car.z : car.x) * car.dir;
  return progress >= -14.5 && progress <= -6.8;
}

/**
 * Checks whether an E-W traffic vehicle approaching the railway crossing (x = crossingX)
 * must stop because the level-crossing barrier gates are closed.
 */
export function shouldStopForRailwayCrossing(
  car: { axis: 'ns' | 'ew'; dir: 1 | -1; x: number },
  crossingX: number,
  barriersClosed: boolean
): boolean {
  if (!barriersClosed || car.axis !== 'ew') return false;
  if (car.dir === 1) {
    // Eastbound (+X) approaches west gate around crossingX - 5.5
    return car.x >= crossingX - 16.5 && car.x <= crossingX - 5.2;
  }
  // Westbound (-X) approaches east gate around crossingX + 5.5
  return car.x <= crossingX + 16.5 && car.x >= crossingX + 5.2;
}

/**
 * Applies collision crash damage to any vehicle (player or traffic).
 * Marks vehicle as wrecked and stops it when HP reaches 0.
 */
export function applyVehicleCrashDamage(
  target: { hp: number; maxHp: number; wrecked: boolean; speed: number },
  impactSpeed: number,
  multiplier = 5.5
): { damage: number; newlyWrecked: boolean } {
  if (impactSpeed <= 4.0) {
    return { damage: 0, newlyWrecked: false };
  }
  const damage = Math.max(6, Math.round((impactSpeed - 4.0) * multiplier));
  target.hp = Math.max(0, target.hp - damage);
  if (!target.wrecked && target.hp <= 0) {
    target.wrecked = true;
    target.speed = 0;
    return { damage, newlyWrecked: true };
  }
  return { damage, newlyWrecked: false };
}

/**
 * Steps an ambient traffic vehicle along its assigned road axis & lane.
 * Smoothly accelerates or brakes if blocked, and executes a smooth U-turn (разворот)
 * into the opposing return lane at road ends instead of instant teleporting.
 */
export function stepTrafficCar(
  car: {
    axis: 'ns' | 'ew';
    dir: 1 | -1;
    laneOffset: number;
    x: number;
    y: number;
    z: number;
    rotY: number;
    speed: number;
    maxSpeed: number;
    wrecked?: boolean;
  },
  blocked: boolean,
  dt: number,
  roadLimit = 355
): void {
  if (car.wrecked) {
    car.speed = 0;
    return;
  }
  const targetSpeed = blocked ? 0 : car.maxSpeed;
  const accelRate = blocked ? 20 : 8.2;
  if (car.speed < targetSpeed) {
    car.speed = Math.min(targetSpeed, car.speed + accelRate * dt);
  } else if (car.speed > targetSpeed) {
    car.speed = Math.max(targetSpeed, car.speed - accelRate * dt);
  }

  const delta = car.speed * car.dir * dt;
  if (car.axis === 'ns') {
    car.x = car.laneOffset;
    car.z += delta;
    car.rotY = car.dir > 0 ? 0 : Math.PI;

    // Road end turnaround into opposing return lane
    if (car.dir > 0 && car.z >= roadLimit) {
      car.dir = -1;
      car.laneOffset = -car.laneOffset;
      car.z = roadLimit - 1.0;
      car.x = car.laneOffset;
      car.rotY = Math.PI;
      car.speed = Math.max(3.0, car.speed * 0.45);
    } else if (car.dir < 0 && car.z <= -roadLimit) {
      car.dir = 1;
      car.laneOffset = -car.laneOffset;
      car.z = -roadLimit + 1.0;
      car.x = car.laneOffset;
      car.rotY = 0;
      car.speed = Math.max(3.0, car.speed * 0.45);
    }
  } else {
    car.z = car.laneOffset;
    car.x += delta;
    car.rotY = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

    // Road end turnaround into opposing return lane
    if (car.dir > 0 && car.x >= roadLimit) {
      car.dir = -1;
      car.laneOffset = -car.laneOffset;
      car.x = roadLimit - 1.0;
      car.z = car.laneOffset;
      car.rotY = -Math.PI / 2;
      car.speed = Math.max(3.0, car.speed * 0.45);
    } else if (car.dir < 0 && car.x <= -roadLimit) {
      car.dir = 1;
      car.laneOffset = -car.laneOffset;
      car.x = -roadLimit + 1.0;
      car.z = car.laneOffset;
      car.rotY = Math.PI / 2;
      car.speed = Math.max(3.0, car.speed * 0.45);
    }
  }
  car.y = groundHeightAt(car.x, car.z);
}

export function isLogicSourceType(typeId: BuildableTypeId): boolean {
  const kind = BUILDABLE_CATALOG[typeId]?.logicKind;
  return kind === 'lever' || kind === 'button';
}

export function isLogicTargetType(typeId: BuildableTypeId): boolean {
  const kind = BUILDABLE_CATALOG[typeId]?.logicKind;
  return kind === 'door' || kind === 'thruster' || kind === 'rotor' || kind === 'piston';
}

/**
 * Advances a 3-second momentary logic button timer; returns true when it releases.
 */
export function stepButtonTimer(
  state: { active: boolean; timer: number },
  dt: number
): boolean {
  if (!state.active) return false;
  state.timer -= dt;
  if (state.timer <= 0) {
    state.timer = 0;
    state.active = false;
    return true;
  }
  return false;
}

/**
 * Computes active powered state for every wired target block based on connected
 * active levers or pressed 3-second buttons.
 */
export function computeLogicSignalMap(
  nodes: readonly { id: string; typeId: BuildableTypeId; logicActive: boolean }[],
  wires: readonly LogicWire[]
): Map<string, boolean> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const result = new Map<string, boolean>();
  for (const n of nodes) {
    if (isLogicTargetType(n.typeId)) {
      result.set(n.id, false);
    }
  }
  for (const w of wires) {
    const src = byId.get(w.sourceId);
    const dst = byId.get(w.targetId);
    if (!src || !dst) continue;
    if (isLogicSourceType(src.typeId) && isLogicTargetType(dst.typeId) && src.logicActive) {
      result.set(dst.id, true);
    }
  }
  return result;
}

/**
 * Finds all object IDs connected directly or transitively via weld joints.
 */
export function getWeldedComponent(
  startId: string,
  welds: readonly WeldJoint[]
): Set<string> {
  const visited = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const w of welds) {
      if (w.aId === cur && !visited.has(w.bId)) {
        visited.add(w.bId);
        queue.push(w.bId);
      } else if (w.bId === cur && !visited.has(w.aId)) {
        visited.add(w.aId);
        queue.push(w.aId);
      }
    }
  }
  return visited;
}

/**
 * Rotates a relative (dx, dz) offset around the Y axis by deltaRotY radians.
 */
export function rotateOffsetXZ(
  dx: number,
  dz: number,
  deltaRotY: number
): { dx: number; dz: number } {
  const c = Math.cos(deltaRotY);
  const s = Math.sin(deltaRotY);
  return {
    dx: dx * c + dz * s,
    dz: -dx * s + dz * c,
  };
}

/**
 * Advances an unfrozen physical object under gravity, horizontal air/ground drag, and support rest.
 * Returns true if a significant ground impact occurred.
 */
export function stepFallingBody(
  body: { x: number; y: number; z: number; vx: number; vy: number; vz: number },
  supportY: number,
  dt: number
): boolean {
  body.vy -= 22.0 * dt;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.z += body.vz * dt;

  // Air drag
  const airDamp = Math.exp(-0.9 * dt);
  body.vx *= airDamp;
  body.vz *= airDamp;

  let heavyImpact = false;
  if (body.y <= supportY) {
    if (body.vy < -5.5) heavyImpact = true;
    body.y = supportY;
    if (body.vy < -2.6) {
      body.vy = -body.vy * 0.22;
    } else {
      body.vy = 0;
    }
    const groundDamp = Math.exp(-7.0 * dt);
    body.vx *= groundDamp;
    body.vz *= groundDamp;
    if (Math.hypot(body.vx, body.vz) < 0.08) {
      body.vx = 0;
      body.vz = 0;
    }
  }
  return heavyImpact;
}

