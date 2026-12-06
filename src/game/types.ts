export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type QualityPreset = 'eco' | 'high';

export type BuildTool = 'place' | 'move' | 'rotate' | 'delete' | 'wire' | 'weld' | 'gravgun';

export type HandheldTool = 'blaster' | 'gravgun' | 'weld';

export type BuildableCategory = 'wall' | 'door' | 'floor' | 'roof' | 'prop' | 'logic';

export type HouseSubCategory = 'wall' | 'door' | 'floor' | 'roof';

export type LogicBehaviorKind = 'lever' | 'button' | 'door' | 'thruster' | 'rotor' | 'piston';

export type BuildableTypeId =
  | 'wall_wood'
  | 'wall_metal'
  | 'wall_stone'
  | 'wall_scrap'
  | 'wall_concrete_frame'
  | 'door_wood'
  | 'door_metal'
  | 'door_glass'
  | 'door_garage'
  | 'door_bunker'
  | 'floor_wood'
  | 'floor_stone'
  | 'floor_metal'
  | 'floor_tile'
  | 'roof_gable'
  | 'roof_flat'
  | 'roof_metal'
  | 'roof_tile'
  | 'prop_crate'
  | 'prop_barrel'
  | 'prop_fence'
  | 'prop_ramp'
  | 'logic_lever'
  | 'logic_button'
  | 'logic_thruster'
  | 'logic_rotor'
  | 'logic_piston';

export type VehicleTypeId = 'vaz2109' | 'smz_s3d';

export type TrailerTypeId = 'trailer_cargo' | 'trailer_flatbed';

export type SpawnableVehicleId = VehicleTypeId | TrailerTypeId | 'draisine';

export type TrackBranchId = 'main' | 'rusty';

export type ZombieArchetypeId =
  | 'walker'
  | 'sprinter'
  | 'brute'
  | 'spitter'
  | 'screamer';

export type NpcArchetypeId = 'villager' | 'wanderer' | 'guard' | 'builder' | 'medic';

export type BuildPaletteCategory = 'house' | 'logic' | 'props' | 'vehicles' | 'humans' | 'zombies';

export type SpawnableEntityId = BuildableTypeId | SpawnableVehicleId | NpcArchetypeId | ZombieArchetypeId;

export type TurretMode = 'auto' | 'overdrive';

export interface BuildableDef {
  id: BuildableTypeId;
  name: string;
  shortName: string;
  category: BuildableCategory;
  width: number;
  height: number;
  depth: number;
  maxHp: number;
  colorHex: number;
  materialKind: 'wood' | 'metal' | 'stone' | 'scrap' | 'concrete_frame';
  description: string;
  logicKind?: LogicBehaviorKind;
}

export interface LogicWire {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface WeldJoint {
  id: string;
  aId: string;
  bId: string;
}

export type TrafficSignalColor = 'green' | 'yellow' | 'red';

export interface VehicleDef {
  id: VehicleTypeId;
  name: string;
  maxHp: number;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeDecel: number;
  turnSpeed: number;
  width: number;
  length: number;
  height: number;
  hitchOffsetZ: number; // local Z behind vehicle where trailer attaches
  primaryColor: number;
  accentColor: number;
}

export interface TrailerDef {
  id: TrailerTypeId;
  name: string;
  width: number;
  length: number;
  height: number;
  tongueLength: number; // distance from trailer center to hitch pin
  color: number;
}

export interface ZombieDef {
  id: ZombieArchetypeId;
  name: string;
  maxHp: number;
  speed: number;
  radius: number;
  height: number;
  damage: number;
  attackCooldown: number;
  attackRange: number;
  policy: 'chase' | 'sprint' | 'smash' | 'kiter' | 'flanker';
  skinColor: number;
  clothColor: number;
  scale: number;
}

export interface NpcDef {
  id: NpcArchetypeId;
  name: string;
  shortName: string;
  speed: number;
  radius: number;
  height: number;
  shirtColor: number;
  pantsColor: number;
  hatColor: number;
  role: 'villager' | 'wanderer' | 'guard' | 'builder' | 'medic';
}

export interface TrafficCarState {
  id: string;
  defId: VehicleTypeId;
  axis: 'ns' | 'ew';
  dir: 1 | -1;
  laneOffset: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  maxSpeed: number;
  colorHex: number;
  waitTimer: number;
  hp: number;
  maxHp: number;
  wrecked: boolean;
  smokeTimer: number;
  respawnTimer: number;
}

export interface AabbCollider {
  id: string;
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfH: number;
  halfD: number;
  rotY: number;
  destructible: boolean;
  hp: number;
  maxHp: number;
  kind: BuildableTypeId | 'house' | 'tree' | 'rock' | 'world_prop';
  isRamp?: boolean;
  isPlatform?: boolean;
  isOpen?: boolean;
}

export interface VehicleState {
  id: string;
  defId: VehicleTypeId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  occupied: boolean;
  attachedTrailerId: string | null;
  hp: number;
  maxHp: number;
  wrecked: boolean;
  smokeTimer: number;
  isPlayerSpawned?: boolean;
}

export interface TrailerState {
  id: string;
  defId: TrailerTypeId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  attachedToVehicleId: string | null;
  isPlayerSpawned?: boolean;
}

export interface DraisineState {
  id: string;
  name: string;
  branch: TrackBranchId;
  progress: number;
  speed: number;
  occupied: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
  isPlayerSpawned?: boolean;
}

export interface CrossingState {
  autoMode: boolean;
  manualBarriersClosed: boolean;
  manualBellOn: boolean;
  barrierAnim: number; // 0 = open, 1 = closed
  bellOn: boolean;
  trainApproaching: boolean;
  lightsTimer: number;
  bellSoundTimer: number;
}

export interface TurretState {
  id: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cooldown: number;
  hp: number;
  maxHp: number;
}

export interface TrainState {
  progress: number;
  speed: number;
  targetSpeed: number;
  atStation: 'village' | 'forest' | null;
  stationWaitTimer: number;
  doorsOpen: boolean;
  doorAnim: number;
  hornTimer: number;
  chimePlayed: boolean;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  score: number;
  zombiesEliminated: number;
  structuresBuilt: number;
  structuresDestroyed: number;
  placedCount: number;
  timeSurvived: number;
  buildMode: boolean;
  buildCategory: BuildPaletteCategory;
  houseSubCategory: HouseSubCategory;
  buildTool: BuildTool;
  selectedBuildable: BuildableTypeId;
  selectedSpawnVehicle: SpawnableVehicleId;
  selectedHuman: NpcArchetypeId;
  selectedZombie: ZombieArchetypeId;
  selectedPlacedId: string | null;
  wiringSourceId: string | null;
  wireTargetPrompt: string | null;
  interactLogicLabel: string | null;
  logicWireCount: number;
  handheldTool: HandheldTool;
  allFrozen: boolean;
  gravHeldId: string | null;
  gravHeldName: string | null;
  gravAimedName: string | null;
  gravAimedFrozen: boolean | null;
  weldSourceId: string | null;
  weldPrompt: string | null;
  weldCount: number;
  activeTurrets: number;
  turretMode: TurretMode;
  armButtonFlash: number;
  inVehicleId: string | null;
  vehicleName: string | null;
  vehicleSpeedKmh: number;
  vehicleHp: number;
  vehicleMaxHp: number;
  vehicleWrecked: boolean;
  canRepairVehicleName: string | null;
  trafficSignalNs: TrafficSignalColor;
  trafficSignalEw: TrafficSignalColor;
  hasTrailerAttached: boolean;
  canEnterVehicleName: string | null;
  canHitchTrailer: boolean;
  canDetachTrailer: boolean;
  trainAtStation: 'village' | 'forest' | null;
  trainWaitSeconds: number;
  trainDoorsOpen: boolean;
  inTrain: boolean;
  canBoardTrain: boolean;
  inDraisineId: string | null;
  draisineSpeedKmh: number;
  draisineBranch: TrackBranchId | null;
  canEnterDraisineName: string | null;
  crossingAutoMode: boolean;
  crossingBarriersClosed: boolean;
  crossingBellOn: boolean;
  switchToRusty: boolean;
  nearBoothControlLabel: string | null;
  fps: number;
  frameTimeMs: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  npcCount: number;
  zombieCount: number;
  drawCalls: number;
  muted: boolean;
  quality: QualityPreset;
  nearbyNpcGreeting: string | null;
}
