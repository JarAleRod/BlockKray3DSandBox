import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  BUILDABLE_CATALOG,
  NPC_CATALOG,
  TRAILER_CATALOG,
  VEHICLE_CATALOG,
  WORLD_RADIUS,
  ZOMBIE_CATALOG,
} from './catalog';
import {
  buildBuildableMesh,
  buildDraisineRig,
  buildElektrichkaRig,
  buildNpcRig,
  buildPlayerRig,
  buildTrailerRig,
  buildTurretRig,
  buildVehicleRig,
  buildZombieRig,
  applyVehicleDamageVisual,
  type CharacterRig,
  type DraisineRig,
  type ElektrichkaRig,
  type PlayerRig,
  type TrafficLightRig,
  type TurretRig,
  type VehicleRig,
} from './models';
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
  normalizeAngle,
  resolveCircleVsObb,
  rotateOffsetXZ,
  segmentVsCollider,
  selectTurretTarget,
  shouldStopForRailwayCrossing,
  shouldStopForTrafficLight,
  snapToGrid,
  stepAttachedTrailer,
  stepButtonTimer,
  stepFallingBody,
  stepTrafficCar,
  stepVehicleMotion,
} from './physics';
import { DEFAULT_OPTIONS, type GameOptions } from './settings';
import { createMaterialBank, type MaterialBank } from './textures';
import {
  CROSSING_POS,
  findNearestTrackSpot,
  stepCrossingLogic,
  stepDraisineKinematics,
  stepTrainKinematics,
  type CrossingRig,
} from './train';
import type {
  AabbCollider,
  BuildableTypeId,
  BuildPaletteCategory,
  BuildTool,
  CrossingState,
  DraisineState,
  GamePhase,
  HandheldTool,
  HouseSubCategory,
  HudSnapshot,
  LogicWire,
  NpcArchetypeId,
  QualityPreset,
  SpawnableVehicleId,
  TrafficCarState,
  TrailerState,
  TrainState,
  TurretMode,
  TurretState,
  VehicleState,
  WeldJoint,
  ZombieArchetypeId,
} from './types';
import { buildOpenWorld } from './world';

// Pre-allocated scratch math objects (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

interface PlacedEntity {
  id: string;
  typeId: BuildableTypeId;
  mesh: THREE.Group;
  collider: AabbCollider;
  flashTimer: number;
  logicActive: boolean;
  buttonTimer: number;
  animProgress: number;
  frozen: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
}

interface ProjectileEntity {
  active: boolean;
  fromEnemy: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  mesh: THREE.Mesh;
}

interface ZombieEntity {
  id: string;
  defId: ZombieArchetypeId;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  windup: number;
  hitFlash: number;
  koTimer: number; // > 0 when dying/toppling
  phaseOffset: number;
  rallyTimer: number;
}

interface NpcEntity {
  id: string;
  defId: NpcArchetypeId;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  cooldown: number;
  greeting: string;
}

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

export class SandboxGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private mats!: MaterialBank;
  private sound = new SoundEngine();

  private isSoftwareGl = false;
  private quality: QualityPreset = 'eco';
  private options: GameOptions = structuredClone(DEFAULT_OPTIONS);
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private fps = 60;
  private frameTimeMs = 16.6;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private particleScaleMult = 1.0;

  // Game State
  private phase: GamePhase = 'title';
  private simTime = 0;
  private timeSurvived = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private score = 0;
  private zombiesEliminated = 0;
  private structuresBuilt = 0;
  private structuresDestroyed = 0;
  private lastHudEmit = 0;

  // Player State
  private playerRig!: PlayerRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 14;
  private playerVy = 0;
  private playerRotY = Math.PI; // Facing -Z (north toward village plaza & landmark)
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerGrounded = true;
  private fireCooldown = 0;
  private armRecoil = 0;
  private armButtonAnim = 0;
  private walkPhase = 0;
  private playerHurtCooldown = 0;
  private playerScaleY = 1;

  // Camera
  private camYaw = 0; // 0 looks toward -Z from +Z
  private camPitch = 0.28;
  private camDist = 7.5;
  private camTarget = new THREE.Vector3(0, 1.8, 14);
  private camPos = new THREE.Vector3(0, 4.5, 21.5);
  private raycastBlockers: THREE.Object3D[] = [];

  // Input
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private fireHeld = false;
  private jumpBuffered = 0;

  // World & Building
  private staticColliders: AabbCollider[] = [];
  private placedEntities: PlacedEntity[] = [];
  private placedCounter = 1;
  private buildMode = false;
  private buildCategory: BuildPaletteCategory = 'house';
  private houseSubCategory: HouseSubCategory = 'wall';
  private buildTool: BuildTool = 'place';
  private selectedBuildable: BuildableTypeId = 'wall_wood';
  private selectedSpawnVehicle: SpawnableVehicleId = 'vaz2109';
  private selectedHuman: NpcArchetypeId = 'villager';
  private selectedZombie: ZombieArchetypeId = 'walker';
  private buildRotation = 0;
  private ghostMesh: THREE.Group | null = null;
  private ghostMat!: THREE.MeshBasicMaterial;
  private selectionBox!: THREE.BoxHelper;
  private selectedPlacedId: string | null = null;
  private movingPlacedId: string | null = null;

  // Logic & Wiring
  private wires: LogicWire[] = [];
  private wireCounter = 1;
  private wireLinesGroup!: THREE.Group;
  private previewWireLine!: THREE.Line;
  private wiringSourceId: string | null = null;
  private wireTargetPrompt: string | null = null;
  private interactLogicTargetId: string | null = null;
  private interactLogicLabel: string | null = null;

  // Handheld Gravity Gun & Remote Welder
  private handheldTool: HandheldTool = 'blaster';
  private allFrozen = true;
  private gravHeldId: string | null = null;
  private gravHoldDist = 5.8;
  private gravBeamLine!: THREE.Line;
  private gravAimedId: string | null = null;
  private gravAimedName: string | null = null;
  private gravAimedFrozen: boolean | null = null;
  private gravVel = new THREE.Vector3();
  private gravPrevPos = new THREE.Vector3();
  private welds: WeldJoint[] = [];
  private weldCounter = 1;
  private weldLinesGroup!: THREE.Group;
  private previewWeldLine!: THREE.Line;
  private weldSourceId: string | null = null;
  private weldPrompt: string | null = null;

  // Turrets (2 deployable turrets controlled by left arm button)
  private turrets: TurretState[] = [];
  private turretRigs: TurretRig[] = [];
  private turretMode: TurretMode = 'auto';

  // Vehicles, Trailers, Ambient Road Traffic, Railway, Crossing Booth, Switch & Electric Draisine
  private vehicles: VehicleState[] = [];
  private vehicleRigs: Map<string, VehicleRig> = new Map();
  private trailers: TrailerState[] = [];
  private trailerRigs: Map<string, THREE.Group> = new Map();
  private draisines: DraisineState[] = [];
  private draisineRigs: Map<string, DraisineRig> = new Map();
  private inVehicleId: string | null = null;
  private inDraisineId: string | null = null;
  private vehicleSpawnCounter = 1;
  private trafficCars: { state: TrafficCarState; rig: VehicleRig }[] = [];
  private trafficLights: TrafficLightRig[] = [];
  private trackCurve!: THREE.CatmullRomCurve3;
  private rustyCurve!: THREE.CatmullRomCurve3;
  private crossingRig!: CrossingRig;
  private villageStationPos = new THREE.Vector3(38, 0, 22);
  private forestStationPos = new THREE.Vector3(264, 0, 120);
  private villageStationT = 0.01;
  private forestStationT = 0.58;
  private switchMainT = 0.22;
  private switchToRusty = false;
  private crossingState: CrossingState = {
    autoMode: true,
    manualBarriersClosed: false,
    manualBellOn: false,
    barrierAnim: 0,
    bellOn: false,
    trainApproaching: false,
    lightsTimer: 0,
    bellSoundTimer: 0,
  };
  private crossingBarrierColliders: AabbCollider[] = [];
  private nearBoothControlKind: 'auto' | 'barrier' | 'bell' | 'switch' | null = null;
  private nearBoothControlLabel: string | null = null;
  private trainRig!: ElektrichkaRig;
  private train: TrainState = {
    progress: 0,
    speed: 0,
    targetSpeed: 0,
    atStation: 'village',
    stationWaitTimer: 30,
    doorsOpen: true,
    doorAnim: 1,
    hornTimer: 0,
    chimePlayed: true,
    x: 38,
    y: 0,
    z: 22,
    rotY: Math.PI / 2,
  };
  private inTrain = false;
  private canBoardTrain = false;

  // Zombies & NPCs (zombies only spawn manually via Build Mode)
  private zombies: ZombieEntity[] = [];
  private zombieCounter = 1;
  private npcs: NpcEntity[] = [];
  private npcCounter = 1;
  private villageCenters: { x: number; z: number }[] = [];
  private nearbyGreeting: string | null = null;

  // Projectiles & Pooled Particles
  private projectiles: ProjectileEntity[] = [];
  private particlePool: ParticleItem[] = [];
  private particleInst!: THREE.InstancedMesh;
  private particleCursor = 0;
  private readonly PARTICLE_COUNT = 180;

  // Listeners cleanup
  private cleanupFns: (() => void)[] = [];

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void, autostart = false) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    if (autostart) {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'title';
    }
    this.initThree();
    this.initWorldAndEntities();
    this.bindEvents();
    this.emitHud(true);
    this.updateTitleCamera(0.016);
    this.renderer.render(this.scene, this.camera);
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initThree(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd2f2);
    this.scene.fog = new THREE.FogExp2(0x9bd2f2, 0.0085);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.applyQualitySettings();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    // Mandatory Studio PMREM Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm Sun Key + Cool Sky/Ground Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4b6b3c, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.sunLight.position.set(35, 52, 28);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 135;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.mats = createMaterialBank(this.renderer.capabilities.getMaxAnisotropy());
  }

  private applyQualitySettings(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scale = Math.max(0.5, Math.min(1.5, this.options.graphics.renderScale));
      this.renderer.setPixelRatio(Math.min(2, baseDpr * scale));
    }
    this.renderer.toneMappingExposure = this.options.graphics.exposure;
    if (this.camera) {
      this.camera.far = this.options.graphics.viewDistance;
      this.camera.updateProjectionMatrix();
    }
    if (this.scene?.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 2.0 / Math.max(120, this.options.graphics.viewDistance);
    }
    if (this.sunLight) {
      const shadowQuality = this.options.graphics.shadows;
      const allowShadows = !this.isSoftwareGl && shadowQuality !== 'off';
      this.renderer.shadowMap.enabled = allowShadows;
      this.sunLight.castShadow = allowShadows;
      const targetSize =
        shadowQuality === 'high' ? 2048 : shadowQuality === 'medium' ? 1024 : 512;
      if (
        this.sunLight.shadow.mapSize.x !== targetSize ||
        this.sunLight.shadow.mapSize.y !== targetSize
      ) {
        this.sunLight.shadow.mapSize.set(targetSize, targetSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      this.renderer.shadowMap.needsUpdate = true;
    }
    const pDens = this.options.graphics.particles;
    this.particleScaleMult =
      pDens === 'off' ? 0 : pDens === 'low' ? 0.45 : pDens === 'high' ? 1.5 : 1.0;
  }

  private initWorldAndEntities(): void {
    const world = buildOpenWorld(this.mats);
    this.scene.add(world.worldGroup);
    this.staticColliders = world.staticColliders;
    this.raycastBlockers = world.raycastBlockers;
    this.villageCenters = world.villageHouseCenters;
    this.trafficLights = world.trafficLights;
    this.trackCurve = world.trackCurve;
    this.rustyCurve = world.rustyCurve;
    this.crossingRig = world.crossingRig;
    this.villageStationPos.copy(world.villageStationPos);
    this.forestStationPos.copy(world.forestStationPos);
    this.villageStationT = world.villageStationT;
    this.forestStationT = world.forestStationT;
    this.switchMainT = world.switchMainT;

    // Two dynamic colliders for closed crossing barrier gates across the E-W highway
    this.crossingBarrierColliders = [
      {
        id: 'crossing_gate_west',
        x: CROSSING_POS.x - 5.2,
        y: 0,
        z: 0,
        halfW: 0.45,
        halfH: 1.5,
        halfD: 4.4,
        rotY: 0,
        destructible: false,
        hp: 9999,
        maxHp: 9999,
        kind: 'world_prop',
        isOpen: true,
      },
      {
        id: 'crossing_gate_east',
        x: CROSSING_POS.x + 5.2,
        y: 0,
        z: 0,
        halfW: 0.45,
        halfH: 1.5,
        halfD: 4.4,
        rotY: 0,
        destructible: false,
        hp: 9999,
        maxHp: 9999,
        kind: 'world_prop',
        isOpen: true,
      },
    ];

    // Elektrichka Commuter Train
    this.trainRig = buildElektrichkaRig(this.mats);
    this.scene.add(this.trainRig.root);

    // Player Rig
    this.playerRig = buildPlayerRig(this.mats);
    this.scene.add(this.playerRig.root);

    // Build Preview Ghost & Selection Wireframe
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.45,
      wireframe: false,
      depthWrite: false,
    });
    this.selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0xfbbf24);
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);

    // Logic Wire Visuals Group & Live Preview Cable
    this.wireLinesGroup = new THREE.Group();
    this.scene.add(this.wireLinesGroup);
    const previewGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const previewMat = new THREE.LineBasicMaterial({ color: 0xfbbf24 });
    this.previewWireLine = new THREE.Line(previewGeo, previewMat);
    this.previewWireLine.visible = false;
    this.previewWireLine.frustumCulled = false;
    this.scene.add(this.previewWireLine);

    // Weld Visuals Group, Preview Arc Line, & Gravity Gun Tractor Beam
    this.weldLinesGroup = new THREE.Group();
    this.scene.add(this.weldLinesGroup);
    const previewWeldGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.previewWeldLine = new THREE.Line(
      previewWeldGeo,
      new THREE.LineBasicMaterial({ color: 0xf97316 })
    );
    this.previewWeldLine.visible = false;
    this.previewWeldLine.frustumCulled = false;
    this.scene.add(this.previewWeldLine);

    const gravBeamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.gravBeamLine = new THREE.Line(
      gravBeamGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    this.gravBeamLine.visible = false;
    this.gravBeamLine.frustumCulled = false;
    this.scene.add(this.gravBeamLine);

    // 2 Deployable Turrets (pre-created and pooled)
    for (let i = 0; i < 2; i++) {
      const trig = buildTurretRig(this.mats);
      trig.root.visible = false;
      this.scene.add(trig.root);
      this.turretRigs.push(trig);
      this.turrets.push({
        id: i + 1,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        cooldown: 0,
        hp: 150,
        maxHp: 150,
      });
    }

    // Projectile Pool (42 projectiles)
    const projGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const playerProjMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const enemyProjMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(projGeo, i < 30 ? playerProjMat : enemyProjMat);
      m.visible = false;
      this.scene.add(m);
      this.projectiles.push({
        active: false,
        fromEnemy: i >= 30,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        damage: 25,
        mesh: m,
      });
    }

    // Zero-GC Pooled Particle Ring Buffer (InstancedMesh)
    const partGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const partMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    this.particleInst = new THREE.InstancedMesh(partGeo, partMat, this.PARTICLE_COUNT);
    this.particleInst.frustumCulled = false;
    for (let i = 0; i < this.PARTICLE_COUNT; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        color: 0xffffff,
      });
      _mat.makeScale(0, 0, 0);
      this.particleInst.setMatrixAt(i, _mat);
      this.particleInst.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleInst);

    // Spawn starter world state (placed walls, vehicles, trailers, NPCs, initial zombies)
    this.resetDynamicWorld(world.starterBuildables);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private starterCache: { typeId: BuildableTypeId; x: number; z: number; rotY: number }[] = [];

  private resetDynamicWorld(
    starterList?: { typeId: BuildableTypeId; x: number; z: number; rotY: number }[]
  ): void {
    if (starterList) {
      this.starterCache = starterList;
    }

    // Clear placed objects & logic wires
    for (const p of this.placedEntities) {
      this.scene.remove(p.mesh);
    }
    this.placedEntities = [];
    this.wires = [];
    this.welds = [];
    this.allFrozen = true;
    this.handheldTool = 'blaster';
    this.gravHeldId = null;
    this.gravAimedId = null;
    this.gravAimedName = null;
    this.gravAimedFrozen = null;
    this.gravBeamLine.visible = false;
    this.weldSourceId = null;
    this.weldPrompt = null;
    this.previewWeldLine.visible = false;
    this.wiringSourceId = null;
    this.wireTargetPrompt = null;
    this.interactLogicTargetId = null;
    this.interactLogicLabel = null;
    this.rebuildWireMeshes();
    this.rebuildWeldMeshes();
    this.selectedPlacedId = null;
    this.movingPlacedId = null;
    this.selectionBox.visible = false;

    for (const item of this.starterCache) {
      this.spawnPlacedObject(item.typeId, item.x, item.z, item.rotY, false);
    }

    // Reset Player on open central road facing north (-Z)
    this.playerX = 0;
    this.playerZ = 14;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVy = 0;
    this.playerRotY = Math.PI;
    this.playerHp = 100;
    this.playerGrounded = true;
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.inVehicleId = null;
    this.inDraisineId = null;
    this.inTrain = false;
    this.canBoardTrain = false;
    this.playerRig.root.visible = true;

    // Reset Crossing & Switch State
    this.switchToRusty = false;
    this.crossingState = {
      autoMode: true,
      manualBarriersClosed: false,
      manualBellOn: false,
      barrierAnim: 0,
      bellOn: false,
      trainApproaching: false,
      lightsTimer: 0,
      bellSoundTimer: 0,
    };
    this.syncCrossingRig(0);

    // Reset Elektrichka Train cleanly centered at Village Station (doors open, 30s stop)
    const startPos = this.trackCurve.getPointAt(this.villageStationT);
    const startTan = this.trackCurve.getTangentAt(this.villageStationT);
    this.train = {
      progress: this.villageStationT,
      speed: 0,
      targetSpeed: 0,
      atStation: 'village',
      stationWaitTimer: 30,
      doorsOpen: true,
      doorAnim: 1,
      hornTimer: 0,
      chimePlayed: true,
      x: startPos.x,
      y: startPos.y,
      z: startPos.z,
      rotY: Math.atan2(startTan.x, startTan.z),
    };
    this.syncTrainRig(0);

    // Reset Turrets
    for (let i = 0; i < this.turrets.length; i++) {
      this.turrets[i].active = false;
      this.turretRigs[i].root.visible = false;
    }
    this.turretMode = 'auto';

    // Reset Vehicles, Trailers, Draisines & Traffic
    this.vehicleSpawnCounter = 1;
    for (const r of this.vehicleRigs.values()) this.scene.remove(r.root);
    for (const r of this.trailerRigs.values()) this.scene.remove(r);
    for (const r of this.draisineRigs.values()) this.scene.remove(r.root);
    for (const tc of this.trafficCars) this.scene.remove(tc.rig.root);
    this.vehicleRigs.clear();
    this.trailerRigs.clear();
    this.draisineRigs.clear();
    this.draisines = [];
    this.trafficCars = [];

    // Starter Electric Draisines parked near Village & Rusty Spur entrance
    this.spawnDraisineEntity('rusty', 0.08, false);
    this.spawnDraisineEntity('main', (this.villageStationT + 0.94) % 1.0, false);

    this.vehicles = [
      {
        id: 'veh_vaz2109',
        defId: 'vaz2109',
        x: 19.5,
        y: groundHeightAt(19.5, 11.5),
        z: 11.5,
        rotY: Math.PI,
        speed: 0,
        steerAngle: 0,
        occupied: false,
        attachedTrailerId: null,
        hp: VEHICLE_CATALOG.vaz2109.maxHp,
        maxHp: VEHICLE_CATALOG.vaz2109.maxHp,
        wrecked: false,
        smokeTimer: 0,
      },
      {
        id: 'veh_smz',
        defId: 'smz_s3d',
        x: 27.5,
        y: groundHeightAt(27.5, -16.0),
        z: -16.0,
        rotY: Math.PI + 0.2,
        speed: 0,
        steerAngle: 0,
        occupied: false,
        attachedTrailerId: null,
        hp: VEHICLE_CATALOG.smz_s3d.maxHp,
        maxHp: VEHICLE_CATALOG.smz_s3d.maxHp,
        wrecked: false,
        smokeTimer: 0,
      },
    ];
    for (const v of this.vehicles) {
      const rig = buildVehicleRig(v.defId, this.mats);
      rig.root.position.set(v.x, v.y, v.z);
      rig.root.rotation.y = v.rotY;
      applyVehicleDamageVisual(rig, v.hp, v.maxHp, v.wrecked);
      this.scene.add(rig.root);
      this.vehicleRigs.set(v.id, rig);
    }

    this.trailers = [
      {
        id: 'trl_cargo',
        defId: 'trailer_cargo',
        x: 24.5,
        y: groundHeightAt(24.5, 11.5),
        z: 11.5,
        rotY: Math.PI,
        attachedToVehicleId: null,
      },
      {
        id: 'trl_flatbed',
        defId: 'trailer_flatbed',
        x: 31.5,
        y: groundHeightAt(31.5, -16.0),
        z: -16.0,
        rotY: Math.PI,
        attachedToVehicleId: null,
      },
    ];
    for (const t of this.trailers) {
      const rig = buildTrailerRig(t.defId, this.mats);
      rig.position.set(t.x, t.y, t.z);
      rig.rotation.y = t.rotY;
      this.scene.add(rig);
      this.trailerRigs.set(t.id, rig);
    }

    // Initialize Ambient Road Traffic across expanded N-S and E-W crossroads
    const trafficSpecs: Omit<TrafficCarState, 'y' | 'rotY' | 'waitTimer' | 'hp' | 'maxHp' | 'wrecked' | 'smokeTimer' | 'respawnTimer'>[] = [
      {
        id: 'tr_ns_1',
        defId: 'vaz2109',
        axis: 'ns',
        dir: 1,
        laneOffset: -2.1,
        x: -2.1,
        z: -32,
        speed: 8.5,
        maxSpeed: 8.5,
        colorHex: 0x2b6cb0,
      },
      {
        id: 'tr_ns_2',
        defId: 'smz_s3d',
        axis: 'ns',
        dir: 1,
        laneOffset: -2.1,
        x: -2.1,
        z: -96,
        speed: 7.0,
        maxSpeed: 7.0,
        colorHex: 0xd97706,
      },
      {
        id: 'tr_ns_3',
        defId: 'vaz2109',
        axis: 'ns',
        dir: -1,
        laneOffset: 2.1,
        x: 2.1,
        z: 42,
        speed: 9.0,
        maxSpeed: 9.0,
        colorHex: 0x15803d,
      },
      {
        id: 'tr_ns_4',
        defId: 'smz_s3d',
        axis: 'ns',
        dir: -1,
        laneOffset: 2.1,
        x: 2.1,
        z: 118,
        speed: 7.2,
        maxSpeed: 7.2,
        colorHex: 0x0284c7,
      },
      {
        id: 'tr_ew_1',
        defId: 'vaz2109',
        axis: 'ew',
        dir: 1,
        laneOffset: 2.1,
        x: -36,
        z: 2.1,
        speed: 8.8,
        maxSpeed: 8.8,
        colorHex: 0xeab308,
      },
      {
        id: 'tr_ew_2',
        defId: 'smz_s3d',
        axis: 'ew',
        dir: -1,
        laneOffset: -2.1,
        x: 28,
        z: -2.1,
        speed: 7.2,
        maxSpeed: 7.2,
        colorHex: 0x64748b,
      },
      {
        id: 'tr_ew_3',
        defId: 'vaz2109',
        axis: 'ew',
        dir: -1,
        laneOffset: -2.1,
        x: 92,
        z: -2.1,
        speed: 8.2,
        maxSpeed: 8.2,
        colorHex: 0x7c3aed,
      },
      {
        id: 'tr_ew_4',
        defId: 'smz_s3d',
        axis: 'ew',
        dir: 1,
        laneOffset: 2.1,
        x: -112,
        z: 2.1,
        speed: 7.4,
        maxSpeed: 7.4,
        colorHex: 0xec4899,
      },
    ];
    for (const spec of trafficSpecs) {
      const y = groundHeightAt(spec.x, spec.z);
      const rotY =
        spec.axis === 'ns'
          ? spec.dir > 0
            ? 0
            : Math.PI
          : spec.dir > 0
            ? Math.PI / 2
            : -Math.PI / 2;
      const maxHp = VEHICLE_CATALOG[spec.defId].maxHp;
      const state: TrafficCarState = {
        ...spec,
        y,
        rotY,
        waitTimer: 0,
        hp: maxHp,
        maxHp,
        wrecked: false,
        smokeTimer: 0,
        respawnTimer: 0,
      };
      const rig = buildVehicleRig(spec.defId, this.mats, spec.colorHex);
      rig.root.position.set(state.x, state.y, state.z);
      rig.root.rotation.y = state.rotY;
      applyVehicleDamageVisual(rig, state.hp, state.maxHp, false);
      this.scene.add(rig.root);
      this.trafficCars.push({ state, rig });
    }

    // Reset NPCs (5 human roles around village courtyards — clear of traffic lanes)
    for (const n of this.npcs) this.scene.remove(n.rig.root);
    this.npcs = [];
    this.npcCounter = 1;
    const npcSpawns: { defId: NpcArchetypeId; x: number; z: number; greeting: string }[] = [
      { defId: 'villager', x: -16, z: -13, greeting: 'Житель: Привет! В Стройке можно ставить стены, людей и зомби.' },
      { defId: 'builder', x: -16, z: 13, greeting: 'Строитель: Я чиню повреждённые стены рядом со мной.' },
      { defId: 'medic', x: 15, z: -13, greeting: 'Медик: Подойди ко мне, если нужно восстановить здоровье!' },
      { defId: 'guard', x: -10, z: -24, greeting: 'Сторож: Охраняю деревню от монстров.' },
      { defId: 'wanderer', x: 14, z: 14, greeting: 'Горожанин: Девятка и прицепы стоят во дворах, на дороге трафик.' },
    ];
    npcSpawns.forEach((ns) => {
      this.spawnNpc(ns.defId, ns.x, ns.z, ns.greeting);
    });

    // Zombies do NOT appear automatically — player spawns them manually via Build Mode
    for (const z of this.zombies) this.scene.remove(z.rig.root);
    this.zombies = [];

    // Reset stats
    this.score = 0;
    this.zombiesEliminated = 0;
    this.structuresBuilt = 0;
    this.structuresDestroyed = 0;
    this.timeSurvived = 0;

    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  private getDefaultNpcGreeting(defId: NpcArchetypeId): string {
    switch (defId) {
      case 'villager':
        return 'Житель: Привет! Хорошего дня в деревне!';
      case 'wanderer':
        return 'Горожанин: Осторожнее на перекрёстке — там ездят машины.';
      case 'guard':
        return 'Сторож: Держу периметр под защитой!';
      case 'builder':
        return 'Строитель: Могу подлатать стены и постройки поблизости.';
      case 'medic':
        return 'Медик: Если поранишься, подойди ко мне — подлечу!';
    }
  }

  private spawnNpc(defId: NpcArchetypeId, x: number, z: number, greeting?: string): void {
    const rig = buildNpcRig(defId, this.mats);
    const y = groundHeightAt(x, z);
    rig.root.position.set(x, y, z);
    this.scene.add(rig.root);
    this.npcs.push({
      id: `npc_${this.npcCounter++}`,
      defId,
      rig,
      x,
      y,
      z,
      rotY: Math.random() * Math.PI * 2,
      targetX: x,
      targetZ: z,
      waitTimer: 0.4,
      cooldown: 0,
      greeting: greeting ?? this.getDefaultNpcGreeting(defId),
    });
  }

  private spawnZombie(defId: ZombieArchetypeId, x: number, z: number): void {
    const def = ZOMBIE_CATALOG[defId];
    const rig = buildZombieRig(defId, this.mats);
    const y = groundHeightAt(x, z);
    rig.root.position.set(x, y, z);
    this.scene.add(rig.root);
    this.zombies.push({
      id: `zom_${this.zombieCounter++}`,
      defId,
      rig,
      x,
      y,
      z,
      rotY: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      cooldown: 0.5,
      windup: 0,
      hitFlash: 0,
      koTimer: 0,
      phaseOffset: Math.random() * 10,
      rallyTimer: 0,
    });
  }

  private spawnDraisineEntity(
    branch: 'main' | 'rusty',
    progress: number,
    isPlayerSpawned: boolean
  ): DraisineState {
    const curve = branch === 'main' ? this.trackCurve : this.rustyCurve;
    const pos = curve.getPointAt(progress);
    const tan = curve.getTangentAt(progress);
    const rotY = Math.atan2(tan.x, tan.z);
    const id = `dr_${this.vehicleSpawnCounter++}`;
    const state: DraisineState = {
      id,
      name: this.options.lang === 'en' ? 'Electric Draisine' : 'Электро-дрезина',
      branch,
      progress,
      speed: 0,
      occupied: false,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      rotY,
      isPlayerSpawned,
    };
    const rig = buildDraisineRig(this.mats);
    rig.root.position.set(state.x, state.y, state.z);
    rig.root.rotation.y = state.rotY;
    this.scene.add(rig.root);
    this.draisines.push(state);
    this.draisineRigs.set(id, rig);
    return state;
  }

  private spawnVehicleFromBuild(id: SpawnableVehicleId, x: number, z: number, rotY: number): void {
    if (id === 'draisine') {
      const spot = findNearestTrackSpot(this.trackCurve, this.rustyCurve, x, z);
      const dr = this.spawnDraisineEntity(spot.branch, spot.progress, true);
      this.sound.playBuild();
      this.spawnParticles(dr.x, dr.y + 0.9, dr.z, 0xf59e0b, 12, 3.6);
      return;
    }
    if (id === 'trailer_cargo' || id === 'trailer_flatbed') {
      const y = groundHeightAt(x, z);
      const trlId = `trl_sp_${this.vehicleSpawnCounter++}`;
      const trl: TrailerState = {
        id: trlId,
        defId: id,
        x,
        y,
        z,
        rotY,
        attachedToVehicleId: null,
        isPlayerSpawned: true,
      };
      const rig = buildTrailerRig(id, this.mats);
      rig.position.set(x, y, z);
      rig.rotation.y = rotY;
      this.scene.add(rig);
      this.trailers.push(trl);
      this.trailerRigs.set(trlId, rig);
      this.sound.playBuild();
      this.spawnParticles(x, y + 0.6, z, TRAILER_CATALOG[id].color, 10, 3.2);
      return;
    }
    const def = VEHICLE_CATALOG[id];
    const y = groundHeightAt(x, z);
    const vehId = `veh_sp_${this.vehicleSpawnCounter++}`;
    const veh: VehicleState = {
      id: vehId,
      defId: id,
      x,
      y,
      z,
      rotY,
      speed: 0,
      steerAngle: 0,
      occupied: false,
      attachedTrailerId: null,
      hp: def.maxHp,
      maxHp: def.maxHp,
      wrecked: false,
      smokeTimer: 0,
      isPlayerSpawned: true,
    };
    const rig = buildVehicleRig(id, this.mats);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = rotY;
    applyVehicleDamageVisual(rig, veh.hp, veh.maxHp, false);
    this.scene.add(rig.root);
    this.vehicles.push(veh);
    this.vehicleRigs.set(vehId, rig);
    this.sound.playBuild();
    this.spawnParticles(x, y + 0.8, z, def.primaryColor, 12, 3.4);
  }

  private spawnPlacedObject(
    typeId: BuildableTypeId,
    x: number,
    z: number,
    rotY: number,
    countAsBuilt: boolean,
    yOverride?: number
  ): PlacedEntity {
    const def = BUILDABLE_CATALOG[typeId];
    const y = yOverride !== undefined ? yOverride : groundHeightAt(x, z);
    const mesh = buildBuildableMesh(typeId, this.mats);
    mesh.position.set(x, y, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = rotY;
    this.scene.add(mesh);

    const id = `placed_${this.placedCounter++}`;
    mesh.userData.placedId = id;

    const collider: AabbCollider = {
      id,
      x,
      y,
      z,
      halfW: def.width / 2,
      halfH: def.height / 2,
      halfD: def.depth / 2,
      rotY,
      destructible: true,
      hp: def.maxHp,
      maxHp: def.maxHp,
      kind: typeId,
      isRamp: typeId === 'prop_ramp',
      isPlatform: def.category === 'floor' || typeId === 'roof_flat',
      isOpen: false,
    };

    const ent: PlacedEntity = {
      id,
      typeId,
      mesh,
      collider,
      flashTimer: 0,
      logicActive: false,
      buttonTimer: 0,
      animProgress: 0,
      frozen: this.allFrozen,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: 0,
      rotZ: 0,
    };
    this.placedEntities.push(ent);
    if (countAsBuilt) {
      this.structuresBuilt++;
      this.sound.playBuild();
      this.spawnParticles(x, y + 0.6, z, def.colorHex, 8, 3.2);
    }
    return ent;
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number
  ): void {
    const scaledCount = Math.round(count * this.particleScaleMult);
    if (scaledCount <= 0) return;
    for (let i = 0; i < scaledCount; i++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.PARTICLE_COUNT;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = (Math.random() - 0.5) * speed * 1.8;
      p.vy = (0.4 + Math.random() * 0.9) * speed;
      p.vz = (Math.random() - 0.5) * speed * 1.8;
      p.maxLife = 0.4 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.size = 0.5 + Math.random() * 0.7;
      p.color = colorHex;
    }
  }

  private spawnProjectile(
    fromEnemy: boolean,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    speed: number,
    damage: number
  ): void {
    const startIdx = fromEnemy ? 30 : 0;
    const endIdx = fromEnemy ? this.projectiles.length : 30;
    for (let i = startIdx; i < endIdx; i++) {
      const p = this.projectiles[i];
      if (!p.active) {
        const len = Math.hypot(dx, dy, dz) || 1;
        p.active = true;
        p.fromEnemy = fromEnemy;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = (dx / len) * speed;
        p.vy = (dy / len) * speed;
        p.vz = (dz / len) * speed;
        p.life = 1.8;
        p.damage = damage;
        p.mesh.position.set(x, y, z);
        p.mesh.visible = true;
        return;
      }
    }
  }

  // ==================== PUBLIC CONTROLS API FOR HUD / TOUCH ====================

  public startGame(): void {
    this.sound.unlock();
    if (this.phase === 'gameover') {
      this.resetDynamicWorld();
    }
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.fireHeld = false;
    this.emitHud(true);
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.keys.clear();
    this.fireHeld = false;
    this.emitHud(true);
  }

  public restart(): void {
    this.sound.unlock();
    this.resetDynamicWorld();
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.emitHud(true);
  }

  public setMoveInput(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public addCameraDelta(dx: number, dy: number): void {
    this.camYaw = normalizeAngle(this.camYaw - dx * 0.0065);
    this.camPitch = Math.max(-0.15, Math.min(1.05, this.camPitch + dy * 0.005));
  }

  public setFireHeld(held: boolean): void {
    this.sound.unlock();
    this.fireHeld = held;
    if (held && this.phase === 'playing' && !this.buildMode && !this.inVehicleId && !this.inDraisineId) {
      if (this.handheldTool === 'gravgun') {
        this.performGravAction();
      } else if (this.handheldTool === 'weld') {
        this.performWeldClick();
      } else {
        this.tryPlayerFire();
      }
    }
  }

  public jump(): void {
    this.sound.unlock();
    this.jumpBuffered = 0.14;
  }

  public setHandheldTool(tool: HandheldTool): void {
    this.sound.unlock();
    if (this.handheldTool === tool && !this.buildMode) return;
    if (tool !== 'gravgun' && this.gravHeldId) {
      this.releaseGravHeld(false);
    }
    if (tool !== 'weld') {
      this.weldSourceId = null;
      this.weldPrompt = null;
      this.previewWeldLine.visible = false;
    }
    this.handheldTool = tool;
    if (this.buildMode) {
      if (tool === 'gravgun') this.buildTool = 'gravgun';
      else if (tool === 'weld') this.buildTool = 'weld';
      else if (this.buildTool === 'gravgun' || this.buildTool === 'weld') this.buildTool = 'place';
      this.refreshGhostMesh();
    }
    this.sound.playArmButton();
    this.updateBuildPreviewAndSelection();
    this.emitHud(true);
  }

  public toggleFreezeAll(force?: boolean): void {
    this.sound.unlock();
    const next = force !== undefined ? force : !this.allFrozen;
    this.allFrozen = next;
    if (next && this.gravHeldId) {
      this.releaseGravHeld(true);
    }
    for (const p of this.placedEntities) {
      p.frozen = next;
      if (next) {
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
      }
    }
    this.sound.playFreezeToggle(next);
    if (this.placedEntities.length > 0) {
      const sample = this.placedEntities[this.placedEntities.length - 1];
      this.spawnParticles(
        sample.collider.x,
        sample.collider.y + 1.0,
        sample.collider.z,
        next ? 0x38bdf8 : 0xf97316,
        10,
        3.5
      );
    }
    this.emitHud(true);
  }

  public toggleFreezeTargeted(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (this.gravHeldId) {
      const held = this.placedEntities.find((p) => p.id === this.gravHeldId);
      if (held) {
        this.setAssemblyFrozen(held.id, true);
        this.gravHeldId = null;
        this.gravBeamLine.visible = false;
        this.sound.playFreezeToggle(true);
        this.spawnParticles(held.collider.x, held.collider.y + 0.8, held.collider.z, 0x38bdf8, 12, 3.2);
        this.emitHud(true);
      }
      return;
    }
    const targetId = this.gravAimedId ?? this.selectedPlacedId;
    if (!targetId) return;
    const target = this.placedEntities.find((p) => p.id === targetId);
    if (!target) return;
    const nextFrozen = !target.frozen;
    this.setAssemblyFrozen(target.id, nextFrozen);
    this.sound.playFreezeToggle(nextFrozen);
    this.spawnParticles(
      target.collider.x,
      target.collider.y + 0.8,
      target.collider.z,
      nextFrozen ? 0x38bdf8 : 0xf97316,
      10,
      3.0
    );
    this.emitHud(true);
  }

  private setAssemblyFrozen(rootId: string, frozen: boolean): void {
    const comp = getWeldedComponent(rootId, this.welds);
    for (const p of this.placedEntities) {
      if (!comp.has(p.id)) continue;
      p.frozen = frozen;
      if (frozen) {
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
      }
    }
  }

  public gravAdjustDistance(delta: number): void {
    this.gravHoldDist = Math.max(2.6, Math.min(18, this.gravHoldDist + delta));
  }

  public gravRotateHeld(deltaYaw = Math.PI / 4, deltaPitch = 0): void {
    const targetId = this.gravHeldId ?? this.gravAimedId ?? this.selectedPlacedId;
    if (!targetId) return;
    const target = this.placedEntities.find((p) => p.id === targetId);
    if (!target) return;
    this.rotateAssembly(target, deltaYaw, deltaPitch);
    this.sound.playBuild();
  }

  public performGravAction(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.inVehicleId) return;

    if (this.gravHeldId) {
      this.releaseGravHeld(false);
      return;
    }

    const picked = this.findAimedPlacedEntity(undefined, 0.2, 26);
    if (!picked) return;

    this.gravHeldId = picked.id;
    this.setAssemblyFrozen(picked.id, false);
    const dist = Math.hypot(
      picked.collider.x - this.camera.position.x,
      picked.collider.z - this.camera.position.z
    );
    this.gravHoldDist = Math.max(3.2, Math.min(14, dist - 2.0));
    this.gravPrevPos.set(picked.collider.x, picked.collider.y, picked.collider.z);
    this.gravVel.set(0, 0, 0);
    this.sound.playGravGrab(true);
    this.spawnParticles(picked.collider.x, picked.collider.y + 0.8, picked.collider.z, 0x38bdf8, 10, 3.0);
    this.emitHud(true);
  }

  public gravThrow(): void {
    this.sound.unlock();
    if (!this.gravHeldId) return;
    const held = this.placedEntities.find((p) => p.id === this.gravHeldId);
    this.gravHeldId = null;
    this.gravBeamLine.visible = false;
    if (!held) {
      this.emitHud(true);
      return;
    }
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(
      new THREE.Euler(-this.camPitch * 0.72 + 0.14, this.camYaw, 0, 'YXZ')
    ).normalize();
    const throwSpeed = 22.5;
    const comp = getWeldedComponent(held.id, this.welds);
    for (const p of this.placedEntities) {
      if (!comp.has(p.id)) continue;
      p.frozen = false;
      p.vx = dir.x * throwSpeed;
      p.vy = Math.max(3.5, dir.y * throwSpeed + 3.2);
      p.vz = dir.z * throwSpeed;
    }
    this.armRecoil = 1.0;
    this.sound.playGravThrow();
    this.spawnParticles(held.collider.x, held.collider.y + 0.8, held.collider.z, 0xf97316, 14, 4.8);
    this.emitHud(true);
  }

  private releaseGravHeld(freezeOnRelease: boolean): void {
    if (!this.gravHeldId) return;
    const held = this.placedEntities.find((p) => p.id === this.gravHeldId);
    this.gravHeldId = null;
    this.gravBeamLine.visible = false;
    if (held) {
      const comp = getWeldedComponent(held.id, this.welds);
      for (const p of this.placedEntities) {
        if (!comp.has(p.id)) continue;
        if (freezeOnRelease || this.allFrozen) {
          p.frozen = freezeOnRelease || this.allFrozen;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
        } else {
          p.frozen = false;
          p.vx = Math.max(-14, Math.min(14, this.gravVel.x * 0.65));
          p.vy = Math.max(-10, Math.min(12, this.gravVel.y * 0.65));
          p.vz = Math.max(-14, Math.min(14, this.gravVel.z * 0.65));
        }
      }
      this.sound.playGravGrab(false);
    }
    this.emitHud(true);
  }

  public toggleBuildMode(force?: boolean): void {
    this.sound.unlock();
    if (this.inVehicleId || this.inDraisineId || this.inTrain) return;
    this.buildMode = force !== undefined ? force : !this.buildMode;
    this.movingPlacedId = null;
    this.selectedPlacedId = null;
    this.wiringSourceId = null;
    this.wireTargetPrompt = null;
    this.weldSourceId = null;
    this.weldPrompt = null;
    this.previewWireLine.visible = false;
    this.previewWeldLine.visible = false;
    this.selectionBox.visible = false;
    if (!this.buildMode && (this.buildTool === 'wire' || this.buildTool === 'move' || this.buildTool === 'rotate' || this.buildTool === 'delete')) {
      // Keep Gravity Gun or Welder if active, otherwise reset build subtool cleanly
    } else if (this.buildMode && (this.handheldTool === 'gravgun' || this.handheldTool === 'weld')) {
      this.buildTool = this.handheldTool;
    }
    this.refreshGhostMesh();
    this.updateBuildPreviewAndSelection();
    this.emitHud(true);
  }

  private isBlockCategory(cat: BuildPaletteCategory): boolean {
    return cat === 'house' || cat === 'logic' || cat === 'props';
  }

  public setBuildCategory(category: BuildPaletteCategory): void {
    this.buildCategory = category;
    this.wiringSourceId = null;
    this.wireTargetPrompt = null;
    this.previewWireLine.visible = false;
    if (!this.isBlockCategory(category)) {
      this.buildTool = 'place';
      if (this.gravHeldId) this.releaseGravHeld(false);
      this.handheldTool = 'blaster';
      this.weldSourceId = null;
      this.weldPrompt = null;
      this.previewWeldLine.visible = false;
      this.movingPlacedId = null;
      this.selectedPlacedId = null;
      this.selectionBox.visible = false;
    } else if (this.buildTool === 'wire' && category !== 'logic') {
      this.buildTool = 'place';
    }
    // Auto-select sensible default item for the chosen block category
    if (category === 'house') {
      const cat = BUILDABLE_CATALOG[this.selectedBuildable]?.category;
      if (cat !== this.houseSubCategory) {
        this.setHouseSubCategory(this.houseSubCategory);
        return;
      }
    } else if (category === 'logic') {
      if (BUILDABLE_CATALOG[this.selectedBuildable]?.category !== 'logic') {
        this.selectedBuildable = 'logic_lever';
      }
    } else if (category === 'props') {
      if (BUILDABLE_CATALOG[this.selectedBuildable]?.category !== 'prop') {
        this.selectedBuildable = 'prop_crate';
      }
    }
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public setHouseSubCategory(sub: HouseSubCategory): void {
    this.buildCategory = 'house';
    this.houseSubCategory = sub;
    if (this.buildTool === 'wire') this.buildTool = 'place';
    const defaults: Record<HouseSubCategory, BuildableTypeId> = {
      wall: 'wall_wood',
      door: 'door_wood',
      floor: 'floor_wood',
      roof: 'roof_gable',
    };
    if (BUILDABLE_CATALOG[this.selectedBuildable]?.category !== sub) {
      this.selectedBuildable = defaults[sub];
    }
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public setBuildTool(tool: BuildTool): void {
    if (!this.isBlockCategory(this.buildCategory)) {
      this.buildCategory = tool === 'wire' ? 'logic' : 'house';
    }
    this.buildTool = tool;
    this.movingPlacedId = null;
    if (tool !== 'wire') {
      this.wiringSourceId = null;
      this.wireTargetPrompt = null;
      this.previewWireLine.visible = false;
    }
    if (tool !== 'weld') {
      this.weldSourceId = null;
      this.weldPrompt = null;
      this.previewWeldLine.visible = false;
    }
    if (tool === 'gravgun') {
      this.handheldTool = 'gravgun';
    } else if (tool === 'weld') {
      this.handheldTool = 'weld';
      if (this.gravHeldId) this.releaseGravHeld(false);
    } else if (this.handheldTool !== 'blaster') {
      if (this.gravHeldId) this.releaseGravHeld(false);
      this.handheldTool = 'blaster';
    }
    this.refreshGhostMesh();
    this.updateBuildPreviewAndSelection();
    this.emitHud(true);
  }

  public setBuildableType(typeId: BuildableTypeId): void {
    const def = BUILDABLE_CATALOG[typeId];
    if (def.category === 'logic') {
      this.buildCategory = 'logic';
    } else if (def.category === 'prop') {
      this.buildCategory = 'props';
    } else {
      this.buildCategory = 'house';
      this.houseSubCategory = def.category;
    }
    this.selectedBuildable = typeId;
    this.buildTool = 'place';
    if (this.gravHeldId) this.releaseGravHeld(false);
    this.handheldTool = 'blaster';
    this.wiringSourceId = null;
    this.wireTargetPrompt = null;
    this.previewWireLine.visible = false;
    this.weldSourceId = null;
    this.weldPrompt = null;
    this.previewWeldLine.visible = false;
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public setHumanType(id: NpcArchetypeId): void {
    this.buildCategory = 'humans';
    this.selectedHuman = id;
    this.buildTool = 'place';
    if (this.gravHeldId) this.releaseGravHeld(false);
    this.handheldTool = 'blaster';
    this.wiringSourceId = null;
    this.previewWireLine.visible = false;
    this.weldSourceId = null;
    this.previewWeldLine.visible = false;
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public setSpawnVehicleType(id: SpawnableVehicleId): void {
    this.buildCategory = 'vehicles';
    this.selectedSpawnVehicle = id;
    this.buildTool = 'place';
    if (this.gravHeldId) this.releaseGravHeld(false);
    this.handheldTool = 'blaster';
    this.wiringSourceId = null;
    this.previewWireLine.visible = false;
    this.weldSourceId = null;
    this.previewWeldLine.visible = false;
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public setZombieType(id: ZombieArchetypeId): void {
    this.buildCategory = 'zombies';
    this.selectedZombie = id;
    this.buildTool = 'place';
    if (this.gravHeldId) this.releaseGravHeld(false);
    this.handheldTool = 'blaster';
    this.wiringSourceId = null;
    this.previewWireLine.visible = false;
    this.weldSourceId = null;
    this.previewWeldLine.visible = false;
    this.refreshGhostMesh();
    this.emitHud(true);
  }

  public rotateBuildPreview(): void {
    if (this.gravHeldId || (this.handheldTool === 'gravgun' && this.gravAimedId)) {
      this.gravRotateHeld(Math.PI / 4, 0);
      return;
    }
    if (this.buildMode && this.isBlockCategory(this.buildCategory) && this.buildTool === 'rotate' && this.selectedPlacedId) {
      const target = this.placedEntities.find((p) => p.id === this.selectedPlacedId);
      if (target) {
        this.rotateAssembly(target, Math.PI / 4, 0);
        this.sound.playBuild();
        return;
      }
    }
    this.buildRotation = normalizeAngle(this.buildRotation + Math.PI / 4);
    this.sound.playBuild();
  }

  public performBuildAction(): void {
    this.sound.unlock();
    if (!this.buildMode || this.phase !== 'playing') return;

    if (this.buildCategory === 'vehicles') {
      const pt = this.getBuildPreviewPoint();
      this.spawnVehicleFromBuild(this.selectedSpawnVehicle, pt.x, pt.z, this.buildRotation);
      this.structuresBuilt++;
      this.emitHud(true);
      return;
    }

    if (this.buildCategory === 'humans') {
      const pt = this.getBuildPreviewPoint();
      this.spawnNpc(this.selectedHuman, pt.x, pt.z);
      const def = NPC_CATALOG[this.selectedHuman];
      this.sound.playBuild();
      this.spawnParticles(pt.x, pt.y + 1.0, pt.z, def.shirtColor, 10, 3.2);
      this.emitHud(true);
      return;
    }

    if (this.buildCategory === 'zombies') {
      const pt = this.getBuildPreviewPoint();
      this.spawnZombie(this.selectedZombie, pt.x, pt.z);
      const def = ZOMBIE_CATALOG[this.selectedZombie];
      this.sound.playArmButton();
      this.spawnParticles(pt.x, pt.y + 1.0, pt.z, def.skinColor, 10, 3.4);
      this.emitHud(true);
      return;
    }

    if (this.buildTool === 'wire') {
      this.performWireClick();
      return;
    }

    if (this.buildTool === 'weld') {
      this.performWeldClick();
      return;
    }

    if (this.buildTool === 'gravgun') {
      this.performGravAction();
      return;
    }

    if (this.buildTool === 'place') {
      const pt = this.getBuildPreviewPoint();
      this.spawnPlacedObject(this.selectedBuildable, pt.x, pt.z, this.buildRotation, true, pt.y);
      this.emitHud(true);
      return;
    }

    if (this.buildTool === 'move') {
      if (this.movingPlacedId) {
        this.movingPlacedId = null;
        this.rebuildWireMeshes();
        this.rebuildWeldMeshes();
        this.sound.playBuild();
        this.emitHud(true);
        return;
      }
      if (this.selectedPlacedId) {
        this.movingPlacedId = this.selectedPlacedId;
        this.sound.playArmButton();
        this.emitHud(true);
      }
      return;
    }

    if (this.buildTool === 'rotate') {
      if (this.selectedPlacedId) {
        const target = this.placedEntities.find((p) => p.id === this.selectedPlacedId);
        if (target) {
          this.rotateAssembly(target, Math.PI / 4, 0);
          this.sound.playBuild();
        }
      }
      return;
    }

    if (this.buildTool === 'delete' && this.selectedPlacedId) {
      this.removePlacedById(this.selectedPlacedId, true);
      this.selectedPlacedId = null;
      this.selectionBox.visible = false;
      this.emitHud(true);
    }
  }

  private performWeldClick(): void {
    const aimed = this.findAimedPlacedEntity(undefined, 0.2, 32);

    if (!this.weldSourceId) {
      if (aimed) {
        this.weldSourceId = aimed.id;
        this.sound.playArmButton();
        this.spawnParticles(aimed.collider.x, aimed.collider.y + 0.8, aimed.collider.z, 0xf97316, 10, 2.8);
        this.emitHud(true);
      }
      return;
    }

    if (!aimed) return;
    if (aimed.id === this.weldSourceId) {
      this.weldSourceId = null;
      this.previewWeldLine.visible = false;
      this.sound.playLogicClick(false);
      this.emitHud(true);
      return;
    }

    const existingIdx = this.welds.findIndex(
      (w) =>
        (w.aId === this.weldSourceId && w.bId === aimed.id) ||
        (w.aId === aimed.id && w.bId === this.weldSourceId)
    );
    if (existingIdx !== -1) {
      this.welds.splice(existingIdx, 1);
      this.sound.playDelete();
    } else {
      this.welds.push({
        id: `weld_${this.weldCounter++}`,
        aId: this.weldSourceId,
        bId: aimed.id,
      });
      this.sound.playWeld();
      this.spawnParticles(aimed.collider.x, aimed.collider.y + 0.9, aimed.collider.z, 0x67e8f9, 14, 3.6);
      this.spawnParticles(aimed.collider.x, aimed.collider.y + 0.9, aimed.collider.z, 0xf97316, 10, 3.4);
    }
    this.weldSourceId = null;
    this.previewWeldLine.visible = false;
    this.rebuildWeldMeshes();
    this.emitHud(true);
  }

  private performWireClick(): void {
    const aimed = this.selectedPlacedId
      ? this.placedEntities.find((p) => p.id === this.selectedPlacedId) ?? null
      : null;

    if (!this.wiringSourceId) {
      if (aimed && isLogicSourceType(aimed.typeId)) {
        this.wiringSourceId = aimed.id;
        this.sound.playArmButton();
        this.spawnParticles(aimed.collider.x, aimed.collider.y + 0.6, aimed.collider.z, 0xfbbf24, 8, 2.5);
        this.emitHud(true);
      }
      return;
    }

    if (!aimed) return;
    if (aimed.id === this.wiringSourceId) {
      // Cancel selection
      this.wiringSourceId = null;
      this.previewWireLine.visible = false;
      this.sound.playLogicClick(false);
      this.emitHud(true);
      return;
    }

    if (isLogicTargetType(aimed.typeId)) {
      const existingIdx = this.wires.findIndex(
        (w) => w.sourceId === this.wiringSourceId && w.targetId === aimed.id
      );
      if (existingIdx !== -1) {
        this.wires.splice(existingIdx, 1);
        this.sound.playDelete();
      } else {
        this.wires.push({
          id: `wire_${this.wireCounter++}`,
          sourceId: this.wiringSourceId,
          targetId: aimed.id,
        });
        this.sound.playWireConnect();
        this.spawnParticles(aimed.collider.x, aimed.collider.y + 1.0, aimed.collider.z, 0x38bdf8, 12, 3.0);
      }
      this.wiringSourceId = null;
      this.previewWireLine.visible = false;
      this.rebuildWireMeshes();
      this.emitHud(true);
    }
  }

  private removePlacedById(id: string, byDeleteTool: boolean): void {
    const idx = this.placedEntities.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const item = this.placedEntities[idx];
    this.scene.remove(item.mesh);
    this.placedEntities.splice(idx, 1);
    if (this.gravHeldId === id) {
      this.gravHeldId = null;
      this.gravBeamLine.visible = false;
    }
    const prevWires = this.wires.length;
    this.wires = this.wires.filter((w) => w.sourceId !== id && w.targetId !== id);
    if (this.wiringSourceId === id) {
      this.wiringSourceId = null;
      this.previewWireLine.visible = false;
    }
    if (this.wires.length !== prevWires) {
      this.rebuildWireMeshes();
    }
    const prevWelds = this.welds.length;
    this.welds = this.welds.filter((w) => w.aId !== id && w.bId !== id);
    if (this.weldSourceId === id) {
      this.weldSourceId = null;
      this.previewWeldLine.visible = false;
    }
    if (this.welds.length !== prevWelds) {
      this.rebuildWeldMeshes();
    }
    const def = BUILDABLE_CATALOG[item.typeId];
    this.spawnParticles(
      item.collider.x,
      item.collider.y + 1.0,
      item.collider.z,
      def.colorHex,
      byDeleteTool ? 10 : 18,
      4.8
    );
    if (byDeleteTool) {
      this.sound.playDelete();
    } else {
      this.sound.playBreak();
      this.structuresDestroyed++;
      this.trauma = Math.min(1, this.trauma + 0.25);
    }
  }

  public clearAllPlacedObjects(): void {
    this.sound.unlock();
    const hasSpawnedVeh =
      this.vehicles.some((v) => v.isPlayerSpawned) ||
      this.trailers.some((t) => t.isPlayerSpawned) ||
      this.draisines.some((d) => d.isPlayerSpawned);
    if (
      this.placedEntities.length === 0 &&
      this.wires.length === 0 &&
      this.welds.length === 0 &&
      !hasSpawnedVeh
    ) {
      return;
    }
    const sampleCount = Math.min(6, this.placedEntities.length);
    for (let i = 0; i < sampleCount; i++) {
      const item = this.placedEntities[i];
      const def = BUILDABLE_CATALOG[item.typeId];
      this.spawnParticles(item.collider.x, item.collider.y + 0.8, item.collider.z, def.colorHex, 6, 3.8);
    }
    for (const p of this.placedEntities) {
      this.scene.remove(p.mesh);
    }
    this.placedEntities = [];
    this.wires = [];
    this.welds = [];

    // Remove player-spawned vehicles, trailers & draisines cleanly
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (!v.isPlayerSpawned) continue;
      if (this.inVehicleId === v.id) {
        this.inVehicleId = null;
        this.playerRig.root.visible = true;
      }
      if (v.attachedTrailerId) {
        const trl = this.trailers.find((t) => t.id === v.attachedTrailerId);
        if (trl) trl.attachedToVehicleId = null;
      }
      const rig = this.vehicleRigs.get(v.id);
      if (rig) this.scene.remove(rig.root);
      this.vehicleRigs.delete(v.id);
      this.vehicles.splice(i, 1);
    }
    for (let i = this.trailers.length - 1; i >= 0; i--) {
      const t = this.trailers[i];
      if (!t.isPlayerSpawned) continue;
      if (t.attachedToVehicleId) {
        const veh = this.vehicles.find((v) => v.id === t.attachedToVehicleId);
        if (veh) veh.attachedTrailerId = null;
      }
      const rig = this.trailerRigs.get(t.id);
      if (rig) this.scene.remove(rig);
      this.trailerRigs.delete(t.id);
      this.trailers.splice(i, 1);
    }
    for (let i = this.draisines.length - 1; i >= 0; i--) {
      const d = this.draisines[i];
      if (!d.isPlayerSpawned) continue;
      if (this.inDraisineId === d.id) {
        this.inDraisineId = null;
        this.playerRig.root.visible = true;
      }
      const rig = this.draisineRigs.get(d.id);
      if (rig) this.scene.remove(rig.root);
      this.draisineRigs.delete(d.id);
      this.draisines.splice(i, 1);
    }

    this.gravHeldId = null;
    this.gravAimedId = null;
    this.gravAimedName = null;
    this.gravAimedFrozen = null;
    this.gravBeamLine.visible = false;
    this.selectedPlacedId = null;
    this.movingPlacedId = null;
    this.wiringSourceId = null;
    this.wireTargetPrompt = null;
    this.weldSourceId = null;
    this.weldPrompt = null;
    this.interactLogicTargetId = null;
    this.interactLogicLabel = null;
    this.selectionBox.visible = false;
    this.previewWireLine.visible = false;
    this.previewWeldLine.visible = false;
    this.rebuildWireMeshes();
    this.rebuildWeldMeshes();
    this.sound.playTrash();
    this.emitHud(true);
  }

  /**
   * Left-Arm Wrist Button: deploys up to 2 turrets, or toggles Overdrive mode!
   */
  public triggerArmButton(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    this.armButtonAnim = 0.45;
    this.sound.playArmButton();

    const inactiveIdx = this.turrets.findIndex((t) => !t.active);
    if (inactiveIdx !== -1) {
      const t = this.turrets[inactiveIdx];
      const trig = this.turretRigs[inactiveIdx];
      const ahead = 2.5;
      const side = inactiveIdx === 0 ? -0.95 : 0.95;
      t.x = this.playerX + Math.sin(this.playerRotY) * ahead + Math.cos(this.playerRotY) * side;
      t.z = this.playerZ + Math.cos(this.playerRotY) * ahead - Math.sin(this.playerRotY) * side;
      t.y = groundHeightAt(t.x, t.z);
      t.yaw = this.playerRotY;
      t.hp = t.maxHp;
      t.cooldown = 0.2;
      t.active = true;
      trig.root.position.set(t.x, t.y, t.z);
      trig.head.rotation.y = t.yaw;
      trig.root.visible = true;
      this.spawnParticles(t.x, t.y + 0.8, t.z, 0xf59e0b, 10, 3.5);
    } else {
      // Toggle Auto <-> Overdrive mode on the 2 deployed turrets
      this.turretMode = this.turretMode === 'auto' ? 'overdrive' : 'auto';
      for (let i = 0; i < this.turretRigs.length; i++) {
        const ledMat = this.turretRigs[i].statusLed.material as THREE.MeshStandardMaterial;
        const c = this.turretMode === 'overdrive' ? 0xf43f5e : 0x22c55e;
        ledMat.color.setHex(c);
        ledMat.emissive.setHex(c);
      }
    }
    this.emitHud(true);
  }

  public recallTurrets(): void {
    this.sound.unlock();
    this.armButtonAnim = 0.45;
    this.sound.playArmButton();
    for (let i = 0; i < this.turrets.length; i++) {
      if (this.turrets[i].active) {
        this.spawnParticles(this.turrets[i].x, this.turrets[i].y + 0.7, this.turrets[i].z, 0x38bdf8, 8, 3);
      }
      this.turrets[i].active = false;
      this.turretRigs[i].root.visible = false;
    }
    this.emitHud(true);
  }

  public toggleBoothControl(kind: 'auto' | 'barrier' | 'bell' | 'switch'): void {
    this.sound.unlock();
    if (kind === 'auto') {
      this.crossingState.autoMode = !this.crossingState.autoMode;
      this.sound.playLogicClick(this.crossingState.autoMode);
    } else if (kind === 'barrier') {
      if (this.crossingState.autoMode) {
        this.crossingState.autoMode = false;
      }
      this.crossingState.manualBarriersClosed = !this.crossingState.manualBarriersClosed;
      this.sound.playBarrierMotor(this.crossingState.manualBarriersClosed);
    } else if (kind === 'bell') {
      if (this.crossingState.autoMode) {
        this.crossingState.autoMode = false;
      }
      this.crossingState.manualBellOn = !this.crossingState.manualBellOn;
      this.sound.playLogicClick(this.crossingState.manualBellOn);
    } else if (kind === 'switch') {
      this.switchToRusty = !this.switchToRusty;
      this.sound.playSwitchClunk();
    }
    this.syncCrossingRig(0);
    this.emitHud(true);
  }

  public interact(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;

    if (this.inTrain) {
      // Exit train safely onto station platform when stopped, or beside track
      if (this.train.atStation) {
        const px = this.train.x - Math.cos(this.train.rotY) * 3.4;
        const pz = this.train.z + Math.sin(this.train.rotY) * 3.4;
        this.playerX = px;
        this.playerZ = pz;
        this.playerY = groundHeightAt(px, pz) + 0.78;
      } else {
        const px = this.train.x - Math.cos(this.train.rotY) * 2.8;
        const pz = this.train.z + Math.sin(this.train.rotY) * 2.8;
        this.playerX = px;
        this.playerZ = pz;
        this.playerY = groundHeightAt(px, pz);
      }
      this.playerVy = 0;
      this.playerGrounded = true;
      this.inTrain = false;
      this.playerRig.root.visible = true;
      this.sound.playTrainDoors(true);
      this.emitHud(true);
      return;
    }

    if (this.inDraisineId) {
      const dr = this.draisines.find((d) => d.id === this.inDraisineId);
      if (dr) {
        dr.occupied = false;
        this.playerX = dr.x - Math.cos(dr.rotY) * 2.1;
        this.playerZ = dr.z + Math.sin(dr.rotY) * 2.1;
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
        this.playerRotY = dr.rotY;
      }
      this.inDraisineId = null;
      this.playerRig.root.visible = true;
      this.sound.playHitch();
      this.emitHud(true);
      return;
    }

    if (this.inVehicleId) {
      // Exit vehicle safely to the left side
      const veh = this.vehicles.find((v) => v.id === this.inVehicleId);
      if (veh) {
        veh.occupied = false;
        this.playerX = veh.x - Math.cos(veh.rotY) * 2.1;
        this.playerZ = veh.z + Math.sin(veh.rotY) * 2.1;
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
        this.playerRotY = veh.rotY;
      }
      this.inVehicleId = null;
      this.playerRig.root.visible = true;
      this.sound.playHitch();
      this.emitHud(true);
      return;
    }

    // Check Crossing Attendant Booth levers & Track Switch stand
    if (this.nearBoothControlKind) {
      this.toggleBoothControl(this.nearBoothControlKind);
      return;
    }

    // Check interactive Lever / 3s Button first if aiming or standing next to one
    if (this.interactLogicTargetId) {
      this.toggleLogicSource(this.interactLogicTargetId);
      return;
    }

    // Check boarding Elektrichka commuter train when at/near platform with open doors
    if (this.canBoardTrain) {
      this.buildMode = false;
      this.refreshGhostMesh();
      this.inTrain = true;
      this.playerRig.root.visible = false;
      this.playerX = this.train.x;
      this.playerY = this.train.y + 1.15;
      this.playerZ = this.train.z;
      this.sound.playTrainDoors(false);
      this.emitHud(true);
      return;
    }

    // Check nearby Electric Draisine
    const nearDr = this.findNearestEnterableDraisine();
    if (nearDr) {
      this.buildMode = false;
      this.refreshGhostMesh();
      nearDr.occupied = true;
      this.inDraisineId = nearDr.id;
      this.playerRig.root.visible = false;
      this.sound.playSwitchClunk();
      this.emitHud(true);
      return;
    }

    // If standing near a wrecked car, repair it first!
    const repairVeh = this.findNearestRepairableVehicle();
    if (repairVeh && repairVeh.wrecked) {
      this.repairNearbyVehicle();
      return;
    }

    // Find nearby vehicle to enter
    const nearVeh = this.findNearestEnterableVehicle();
    if (nearVeh) {
      this.buildMode = false;
      this.refreshGhostMesh();
      nearVeh.occupied = true;
      this.inVehicleId = nearVeh.id;
      this.playerRig.root.visible = false;
      this.sound.playCarHorn(nearVeh.defId === 'smz_s3d');
      this.emitHud(true);
    }
  }

  public repairNearbyVehicle(): void {
    const near = this.findNearestRepairableVehicle();
    if (!near) return;
    near.hp = near.maxHp;
    near.wrecked = false;
    near.smokeTimer = 0;
    const rig = this.vehicleRigs.get(near.id);
    if (rig) {
      applyVehicleDamageVisual(rig, near.hp, near.maxHp, false);
    }
    this.sound.playBuild();
    this.spawnParticles(near.x, near.y + 1.0, near.z, 0x38bdf8, 14, 3.2);
    this.emitHud(true);
  }

  public toggleLogicSource(id: string): void {
    this.sound.unlock();
    const ent = this.placedEntities.find((p) => p.id === id);
    if (!ent || !isLogicSourceType(ent.typeId)) return;
    if (ent.typeId === 'logic_lever') {
      ent.logicActive = !ent.logicActive;
      this.sound.playLogicClick(ent.logicActive);
    } else if (ent.typeId === 'logic_button') {
      ent.logicActive = true;
      ent.buttonTimer = 3.0;
      this.sound.playLogicClick(true);
    }
    this.spawnParticles(
      ent.collider.x,
      ent.collider.y + 0.65,
      ent.collider.z,
      ent.logicActive ? 0x22c55e : 0xef4444,
      6,
      2.2
    );
    this.rebuildWireMeshes();
    this.emitHud(true);
  }

  public hitchToggle(): void {
    this.sound.unlock();
    if (!this.inVehicleId || this.phase !== 'playing') return;
    const veh = this.vehicles.find((v) => v.id === this.inVehicleId);
    if (!veh) return;

    if (veh.attachedTrailerId) {
      const trl = this.trailers.find((t) => t.id === veh.attachedTrailerId);
      if (trl) trl.attachedToVehicleId = null;
      veh.attachedTrailerId = null;
      this.sound.playHitch();
      this.emitHud(true);
      return;
    }

    const nearTrl = this.findHitchableTrailer(veh);
    if (nearTrl) {
      veh.attachedTrailerId = nearTrl.id;
      nearTrl.attachedToVehicleId = veh.id;
      stepAttachedTrailer(veh, nearTrl);
      const trig = this.trailerRigs.get(nearTrl.id);
      if (trig) {
        trig.position.set(nearTrl.x, nearTrl.y, nearTrl.z);
        trig.rotation.y = nearTrl.rotY;
      }
      this.sound.playHitch();
      this.emitHud(true);
    }
  }

  public setMuted(muted: boolean): void {
    this.sound.muted = muted;
    this.options.audio.muted = muted;
    this.emitHud(true);
  }

  public setQuality(q: QualityPreset): void {
    this.quality = q;
    this.options.graphics.renderScale = q === 'eco' ? 0.9 : 1.2;
    this.options.graphics.shadows = q === 'eco' ? 'low' : 'medium';
    this.options.graphics.viewDistance = q === 'eco' ? 240 : 300;
    this.applyQualitySettings();
    this.emitHud(true);
  }

  public setOptions(opts: GameOptions): void {
    this.options = structuredClone(opts);
    this.sound.muted = opts.audio.muted;
    this.sound.volume = opts.audio.volume;
    this.quality =
      opts.graphics.renderScale <= 0.95 && opts.graphics.shadows === 'low' ? 'eco' : 'high';
    this.applyQualitySettings();
    this.emitHud(true);
  }

  public healFull(): void {
    this.sound.unlock();
    this.playerHp = this.playerMaxHp;
    this.sound.playBuild();
    this.spawnParticles(this.playerX, this.playerY + 1.4, this.playerZ, 0x22c55e, 14, 3.0);
    this.emitHud(true);
  }

  public repairAllVehicles(): void {
    this.sound.unlock();
    for (const v of this.vehicles) {
      v.hp = v.maxHp;
      v.wrecked = false;
      v.smokeTimer = 0;
      const rig = this.vehicleRigs.get(v.id);
      if (rig) applyVehicleDamageVisual(rig, v.hp, v.maxHp, false);
    }
    for (const tc of this.trafficCars) {
      tc.state.hp = tc.state.maxHp;
      tc.state.wrecked = false;
      tc.state.smokeTimer = 0;
      tc.state.respawnTimer = 0;
      applyVehicleDamageVisual(tc.rig, tc.state.hp, tc.state.maxHp, false);
    }
    this.sound.playBuild();
    this.emitHud(true);
  }

  public teleportTo(dest: 'village' | 'forest'): void {
    this.sound.unlock();
    if (this.inTrain) {
      this.inTrain = false;
      this.playerRig.root.visible = true;
    }
    if (this.inDraisineId) {
      const dr = this.draisines.find((d) => d.id === this.inDraisineId);
      if (dr) dr.occupied = false;
      this.inDraisineId = null;
      this.playerRig.root.visible = true;
    }
    if (this.inVehicleId) {
      const veh = this.vehicles.find((v) => v.id === this.inVehicleId);
      if (veh) veh.occupied = false;
      this.inVehicleId = null;
      this.playerRig.root.visible = true;
    }
    if (dest === 'village') {
      this.playerX = this.villageStationPos.x;
      this.playerZ = this.villageStationPos.z + 3.65;
    } else {
      this.playerX = this.forestStationPos.x;
      this.playerZ = this.forestStationPos.z - 3.65;
    }
    this.playerY = groundHeightAt(this.playerX, this.playerZ) + 0.85;
    this.playerVy = 0;
    this.playerGrounded = true;
    this.spawnParticles(this.playerX, this.playerY + 1.0, this.playerZ, 0x38bdf8, 12, 3.2);
    this.emitHud(true);
  }

  // ==================== INTERNAL HELPERS ====================

  public findNearestRepairableVehicle(): VehicleState | null {
    let best: VehicleState | null = null;
    let bestDist = 4.5;
    for (const v of this.vehicles) {
      if (v.hp < v.maxHp || v.wrecked) {
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < bestDist) {
          bestDist = d;
          best = v;
        }
      }
    }
    return best;
  }

  private findNearestEnterableVehicle(): VehicleState | null {
    let best: VehicleState | null = null;
    let bestDist = 4.2;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private findNearestEnterableDraisine(): DraisineState | null {
    let best: DraisineState | null = null;
    let bestDist = 4.2;
    for (const d of this.draisines) {
      const dist = Math.hypot(d.x - this.playerX, d.z - this.playerZ);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  private findHitchableTrailer(veh: VehicleState): TrailerState | null {
    const hitch = getVehicleHitchPoint(veh);
    let best: TrailerState | null = null;
    let bestDist = 3.6;
    for (const t of this.trailers) {
      if (t.attachedToVehicleId) continue;
      const coupler = getTrailerCouplerPoint(t);
      const d = Math.hypot(coupler.x - hitch.x, coupler.z - hitch.z);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  private getBuildPreviewPoint(): { x: number; y: number; z: number } {
    // Place 5.2m ahead of player along camera look direction, snapping onto walkable floors/flat roofs when present
    const forwardX = -Math.sin(this.camYaw);
    const forwardZ = -Math.cos(this.camYaw);
    const x = snapToGrid(this.playerX + forwardX * 5.2, 0.5);
    const z = snapToGrid(this.playerZ + forwardZ * 5.2, 0.5);
    let y = groundHeightAt(x, z);
    for (const p of this.placedEntities) {
      if (!p.collider.isPlatform) continue;
      if (resolveCircleVsObb(x, z, 0.25, p.collider)) {
        const topY = p.collider.y + p.collider.halfH * 2;
        if (topY <= this.playerY + 2.2) {
          y = Math.max(y, topY);
        }
      }
    }
    return { x, y, z };
  }

  private refreshGhostMesh(): void {
    if (this.ghostMesh) {
      this.scene.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    const shouldShowGhost =
      this.buildMode && (!this.isBlockCategory(this.buildCategory) || this.buildTool === 'place');
    if (shouldShowGhost) {
      let m: THREE.Group;
      if (this.buildCategory === 'vehicles') {
        if (this.selectedSpawnVehicle === 'draisine') {
          m = buildDraisineRig(this.mats).root;
        } else if (
          this.selectedSpawnVehicle === 'trailer_cargo' ||
          this.selectedSpawnVehicle === 'trailer_flatbed'
        ) {
          m = buildTrailerRig(this.selectedSpawnVehicle, this.mats);
        } else {
          m = buildVehicleRig(this.selectedSpawnVehicle, this.mats).root;
        }
        this.ghostMat.color.setHex(0xfbbf24);
      } else if (this.buildCategory === 'humans') {
        m = buildNpcRig(this.selectedHuman, this.mats).root;
        this.ghostMat.color.setHex(0x38bdf8);
      } else if (this.buildCategory === 'zombies') {
        m = buildZombieRig(this.selectedZombie, this.mats).root;
        this.ghostMat.color.setHex(0xf43f5e);
      } else {
        m = buildBuildableMesh(this.selectedBuildable, this.mats);
        this.ghostMat.color.setHex(this.buildCategory === 'logic' ? 0xfbbf24 : 0x34d399);
      }
      m.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = this.ghostMat;
          child.castShadow = false;
          child.receiveShadow = false;
        }
      });
      this.ghostMesh = m;
      this.scene.add(m);
    }
  }

  private tryPlayerFire(): void {
    if (this.fireCooldown > 0) return;
    this.fireCooldown = this.options.cheats.rapidFire ? 0.08 : 0.22;
    this.armRecoil = 1.0;
    this.sound.playShoot();

    // Align player to camera aim direction when firing
    this.playerRotY = normalizeAngle(this.camYaw + Math.PI);
    this.playerRig.root.rotation.y = this.playerRotY;
    this.playerRig.root.updateMatrixWorld(true);

    this.playerRig.muzzlePoint.getWorldPosition(_v1);

    // Compute camera center aim ray point
    _v2.set(0, 0, -1).applyEuler(new THREE.Euler(-this.camPitch * 0.75, this.camYaw, 0, 'YXZ'));
    _v3.copy(this.camera.position).addScaledVector(_v2, 40);
    _v2.copy(_v3).sub(_v1).normalize();

    this.spawnProjectile(false, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, 42, 28);
    this.spawnParticles(_v1.x, _v1.y, _v1.z, 0x38bdf8, 4, 2.5);
  }

  // ==================== INPUT & LIFECYCLE EVENTS ====================

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.keys.add(e.code);

      if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.startGame();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.phase === 'playing') this.setPhase('paused');
        else if (this.phase === 'paused') this.setPhase('playing');
        return;
      }

      if (this.phase !== 'playing') return;

      if (e.code === 'Space') this.jump();
      if (e.code === 'Digit1') this.setHandheldTool('blaster');
      if (e.code === 'Digit2') this.setHandheldTool('gravgun');
      if (e.code === 'Digit3') this.setHandheldTool('weld');
      if (e.code === 'KeyB') this.toggleBuildMode();
      if (e.code === 'KeyT') this.triggerArmButton();
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyH') this.hitchToggle();
      if (e.code === 'KeyQ' && (this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun'))) {
        this.toggleFreezeTargeted();
      }
      if (e.code === 'KeyZ' && (this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun'))) {
        this.toggleFreezeAll();
      }
      if (e.code === 'KeyG' && (this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun'))) {
        this.gravThrow();
      }
      if (e.code === 'KeyR' && (this.buildMode || this.handheldTool === 'gravgun')) {
        this.rotateBuildPreview();
      }
      if (e.code === 'KeyX' && this.buildMode) {
        this.setBuildTool('delete');
        this.performBuildAction();
      }
      if (e.code === 'KeyF') {
        if (this.buildMode) this.performBuildAction();
        else if (this.handheldTool === 'gravgun') this.performGravAction();
        else if (this.handheldTool === 'weld') this.performWeldClick();
        else this.setFireHeld(true);
      }
      if (e.code === 'KeyM') {
        this.setMuted(!this.sound.muted);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') this.setFireHeld(false);
    };

    const onBlur = () => {
      this.keys.clear();
      this.fireHeld = false;
      this.joyX = 0;
      this.joyY = 0;
    };

    const canvas = this.renderer.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing') return;
      this.sound.unlock();
      if (e.pointerType === 'mouse') {
        if (e.button === 2) {
          if (this.gravHeldId) {
            this.gravThrow();
            return;
          }
          if (this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun')) {
            this.toggleFreezeTargeted();
            return;
          }
        }
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        dragDist = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || e.pointerType !== 'mouse') return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragDist += Math.hypot(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
      this.addCameraDelta(dx, dy);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (dragging && dragDist < 8 && e.button === 0 && this.phase === 'playing') {
        if (this.buildMode) {
          this.performBuildAction();
        } else if (this.handheldTool === 'gravgun') {
          this.performGravAction();
        } else if (this.handheldTool === 'weld') {
          this.performWeldClick();
        } else if (!this.inVehicleId && !this.inDraisineId && !this.inTrain) {
          // Allow directly clicking an aimed booth control lever, track switch, or logic lever/button!
          const boothCtrl = this.findAimedCrossingControl(10.5);
          if (boothCtrl) {
            this.toggleBoothControl(boothCtrl);
            dragging = false;
            return;
          }
          const picked = this.findAimedPlacedEntity((p) => isLogicSourceType(p.typeId), 0.18, 13);
          if (picked) {
            this.toggleLogicSource(picked.id);
            dragging = false;
            return;
          }
          this.tryPlayerFire();
        }
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.phase !== 'playing') return;
      if (this.gravHeldId) {
        e.preventDefault();
        this.gravAdjustDistance(e.deltaY < 0 ? 1.0 : -1.0);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun')) {
        e.preventDefault();
      }
    };

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.renderer.render(this.scene, this.camera);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.cleanupFns.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    });
  }

  // ==================== MAIN SIMULATION LOOP ====================

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const ms = Math.max(0.5, Math.min(200, rawDt * 1000));
      this.frameTimeMs = this.frameTimeMs * 0.88 + ms * 0.12;
      this.fpsAccumTime += rawDt;
      this.fpsAccumFrames++;
      if (this.fpsAccumTime >= 0.4) {
        this.fps = Math.round(this.fpsAccumFrames / this.fpsAccumTime);
        this.fpsAccumTime = 0;
        this.fpsAccumFrames = 0;
      }
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number, nowMs: number): void {
    this.simTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.8);

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
      this.updateTraffic(dt);
      this.updateTrain(dt);
      this.updateCrossing(dt);
      this.updateNpcs(dt * 0.7);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Hitstop pauses gameplay physics briefly on heavy impacts while particles & camera keep ticking
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt);
      this.updateGameplayCamera(dt);
      return;
    }

    this.timeSurvived += dt;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.armRecoil = Math.max(0, this.armRecoil - dt * 5);
    this.armButtonAnim = Math.max(0, this.armButtonAnim - dt);
    this.playerHurtCooldown = Math.max(0, this.playerHurtCooldown - dt);
    this.jumpBuffered = Math.max(0, this.jumpBuffered - dt);

    if (
      this.fireHeld &&
      !this.buildMode &&
      !this.inVehicleId &&
      !this.inDraisineId &&
      !this.inTrain &&
      this.handheldTool === 'blaster'
    ) {
      this.tryPlayerFire();
    }

    // Gather unified move vector from keyboard + virtual joystick
    let inputX = this.joyX;
    let inputY = this.joyY; // +1 forward/up on joystick
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY -= 1;

    const mag = Math.hypot(inputX, inputY);
    if (mag > 1) {
      inputX /= mag;
      inputY /= mag;
    }

    this.updateTrain(dt);
    this.updateCrossing(dt);
    this.updateDraisines(inputY, dt);

    if (this.inTrain) {
      this.playerX = this.train.x;
      this.playerY = this.train.y + 1.15;
      this.playerZ = this.train.z;
      this.playerRotY = this.train.rotY;
    } else if (this.inDraisineId) {
      // Player position is synced inside updateDraisines
    } else if (this.inVehicleId) {
      this.updateActiveVehicle(inputX, inputY, dt);
    } else {
      this.updatePlayerOnFoot(inputX, inputY, dt);
    }

    this.updateTraffic(dt);
    this.updateLogicAndActuators(dt);
    this.updateGravityGunAndPhysics(dt);
    this.updateBuildPreviewAndSelection();
    this.updateTurrets(dt);
    this.updateProjectiles(dt);
    this.updateZombies(dt);
    this.updateNpcs(dt);
    this.updateParticles(dt);
    this.updatePlacedFlashes(dt);
    this.updateGameplayCamera(dt);

    // Move Sun Shadow frustum snapped to 1m texel steps to follow player without shimmer
    const snapX = Math.round(this.playerX);
    const snapZ = Math.round(this.playerZ);
    this.sunLight.position.set(snapX + 35, 52, snapZ + 28);
    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.target.updateMatrixWorld();

    if (nowMs - this.lastHudEmit > 100) {
      this.emitHud(false);
    }
  }

  private updateTitleCamera(dt: number): void {
    const angle = this.simTime * 0.16;
    const tx = Math.cos(angle) * 24;
    const tz = Math.sin(angle) * 24;
    _v1.set(tx, 10.5, tz);
    this.camera.position.lerp(_v1, 1 - Math.exp(-3 * dt));
    this.camera.lookAt(0, 2.2, 0);
  }

  private updatePlayerOnFoot(inputX: number, inputY: number, dt: number): void {
    const moveSpeed = this.options.cheats.superSpeed ? 15.0 : 8.4;
    // Camera-relative movement
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    // Forward is (-sinY, -cosY), Right is (cosY, -sinY)
    const worldDx = -sinY * inputY + cosY * inputX;
    const worldDz = -cosY * inputY - sinY * inputX;

    this.playerX += worldDx * moveSpeed * dt;
    this.playerZ += worldDz * moveSpeed * dt;

    // Map perimeter clamp
    const r = Math.hypot(this.playerX, this.playerZ);
    if (r > WORLD_RADIUS - 4) {
      this.playerX = (this.playerX / r) * (WORLD_RADIUS - 4);
      this.playerZ = (this.playerZ / r) * (WORLD_RADIUS - 4);
    }

    // Collisions against static world & placed buildables (skip ramps as solid walls!)
    this.resolveCharacterCollisions(this.playerX, this.playerZ, 0.52, (nx, nz) => {
      this.playerX = nx;
      this.playerZ = nz;
    });

    // Ground + Ramp + Walkable Floor / Flat Roof elevation check
    let floorY = groundHeightAt(this.playerX, this.playerZ);
    for (const p of this.placedEntities) {
      if (p.collider.isRamp) {
        const push = resolveCircleVsObb(this.playerX, this.playerZ, 0.35, p.collider);
        if (push) {
          // Compute ramp elevation along local Z
          const cos = Math.cos(-p.collider.rotY);
          const sin = Math.sin(-p.collider.rotY);
          const lz = (this.playerX - p.collider.x) * sin + (this.playerZ - p.collider.z) * cos;
          const frac = Math.max(0, Math.min(1, (lz + p.collider.halfD) / (p.collider.halfD * 2)));
          floorY = Math.max(floorY, p.collider.y + frac * (p.collider.halfH * 2));
        }
      } else if (p.collider.isPlatform) {
        const topY = p.collider.y + p.collider.halfH * 2;
        if (
          this.playerY + 0.55 >= topY &&
          resolveCircleVsObb(this.playerX, this.playerZ, 0.35, p.collider)
        ) {
          floorY = Math.max(floorY, topY);
        }
      }
    }

    if (this.jumpBuffered > 0 && this.playerGrounded) {
      this.playerVy = 8.6;
      this.playerGrounded = false;
      this.jumpBuffered = 0;
      this.playerScaleY = 1.18;
      this.sound.playJump();
    }

    this.playerVy -= 22 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= floorY) {
      if (!this.playerGrounded && this.playerVy < -5) {
        this.playerScaleY = 0.8;
      }
      this.playerY = floorY;
      this.playerVy = 0;
      this.playerGrounded = true;
    } else if (this.playerY > floorY + 0.15) {
      this.playerGrounded = false;
    }

    this.playerScaleY = THREE.MathUtils.damp(this.playerScaleY, 1, 12, dt);
    const invScaleXZ = 1 / Math.sqrt(this.playerScaleY);
    this.playerRig.body.scale.set(invScaleXZ, this.playerScaleY, invScaleXZ);

    // Facing & Walk animation
    const speedMag = Math.hypot(worldDx, worldDz);
    if (speedMag > 0.1) {
      const targetRot = Math.atan2(worldDx, worldDz);
      const diff = normalizeAngle(targetRot - this.playerRotY);
      this.playerRotY = normalizeAngle(this.playerRotY + diff * (1 - Math.exp(-12 * dt)));
      this.walkPhase += speedMag * dt * 10;
    }

    const swing = speedMag > 0.1 && this.playerGrounded ? Math.sin(this.walkPhase) * 0.65 : 0;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;

    // Right Robotic Arm aims forward/up + Gravity Gun prongs when active
    this.playerRig.rightArm.rotation.x = -1.35 + this.armRecoil * 0.35;
    const holdingGravGun =
      this.handheldTool === 'gravgun' || (this.buildMode && this.buildTool === 'gravgun');
    this.playerRig.gravGunMount.visible = holdingGravGun;
    if (this.gravHeldId) {
      this.playerRotY = normalizeAngle(this.camYaw + Math.PI);
    }

    // Left Arm holds Connector or Welder Torch OR wrist button up briefly when pressed
    const holdingWireTool = this.buildMode && this.buildTool === 'wire';
    const holdingWeldTool =
      (this.buildMode && this.buildTool === 'weld') ||
      (!this.buildMode && this.handheldTool === 'weld');
    this.playerRig.connectorProbe.visible = holdingWireTool;
    this.playerRig.welderTorchProbe.visible = holdingWeldTool;
    if (this.armButtonAnim > 0) {
      this.playerRig.leftArm.rotation.x = -1.25;
      this.playerRig.leftArm.rotation.z = -0.35;
      this.playerRig.armButtonMesh.scale.setScalar(1.35);
    } else if (holdingWireTool || holdingWeldTool) {
      this.playerRig.leftArm.rotation.x = -1.18;
      this.playerRig.leftArm.rotation.z = -0.14;
      this.playerRig.armButtonMesh.scale.setScalar(1.15);
    } else {
      this.playerRig.leftArm.rotation.x = -swing * 0.55;
      this.playerRig.leftArm.rotation.z = 0;
      this.playerRig.armButtonMesh.scale.setScalar(1.0);
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerRotY;
  }

  private resolveCharacterCollisions(
    x: number,
    z: number,
    radius: number,
    apply: (nx: number, nz: number) => void
  ): void {
    let cx = x;
    let cz = z;
    for (const c of this.staticColliders) {
      const push = resolveCircleVsObb(cx, cz, radius, c);
      if (push) {
        cx += push.dx;
        cz += push.dz;
      }
    }
    for (const c of this.crossingBarrierColliders) {
      if (c.isOpen) continue;
      const push = resolveCircleVsObb(cx, cz, radius, c);
      if (push) {
        cx += push.dx;
        cz += push.dz;
      }
    }
    for (const p of this.placedEntities) {
      if (p.collider.isRamp || p.collider.isPlatform || p.collider.isOpen) continue;
      const push = resolveCircleVsObb(cx, cz, radius, p.collider);
      if (push) {
        cx += push.dx;
        cz += push.dz;
      }
    }
    for (const tc of this.trafficCars) {
      const def = VEHICLE_CATALOG[tc.state.defId];
      const push = resolveCircleVsObb(cx, cz, radius, {
        x: tc.state.x,
        z: tc.state.z,
        halfW: def.width / 2,
        halfD: def.length / 2,
        rotY: tc.state.rotY,
      });
      if (push) {
        cx += push.dx;
        cz += push.dz;
      }
    }
    apply(cx, cz);
  }

  private updateActiveVehicle(inputX: number, inputY: number, dt: number): void {
    const veh = this.vehicles.find((v) => v.id === this.inVehicleId);
    if (!veh) return;
    const def = VEHICLE_CATALOG[veh.defId];
    const brake = this.keys.has('Space');

    stepVehicleMotion(veh, inputY, -inputX, brake, dt);

    const radius = def.width * 0.62;
    const impactSpeed = Math.abs(veh.speed);
    const rig = this.vehicleRigs.get(veh.id);

    // Vehicle collision with closed crossing barrier gates & static world
    for (const c of this.crossingBarrierColliders) {
      if (c.isOpen) continue;
      const push = resolveCircleVsObb(veh.x, veh.z, radius, c);
      if (push) {
        veh.x += push.dx;
        veh.z += push.dz;
        veh.speed *= 0.25;
        if (impactSpeed > 4.0) {
          const crash = applyVehicleCrashDamage(veh, impactSpeed);
          if (crash.damage > 0) {
            this.sound.playCrash(veh.wrecked);
            this.trauma = Math.min(1.0, this.trauma + (veh.wrecked ? 0.65 : 0.28));
            this.spawnParticles(veh.x, veh.y + 0.8, veh.z, 0xef4444, 10, 3.8);
            if (rig) applyVehicleDamageVisual(rig, veh.hp, veh.maxHp, veh.wrecked);
          }
        }
      }
    }
    for (const c of this.staticColliders) {
      const push = resolveCircleVsObb(veh.x, veh.z, radius, c);
      if (push) {
        veh.x += push.dx;
        veh.z += push.dz;
        veh.speed *= 0.45;
        if (impactSpeed > 4.0) {
          const crash = applyVehicleCrashDamage(veh, impactSpeed);
          if (crash.damage > 0) {
            this.sound.playCrash(veh.wrecked);
            this.trauma = Math.min(1.0, this.trauma + (veh.wrecked ? 0.65 : 0.28));
            this.spawnParticles(veh.x, veh.y + 0.8, veh.z, veh.wrecked ? 0xef4444 : 0x94a3b8, 12, 4.0);
            if (rig) applyVehicleDamageVisual(rig, veh.hp, veh.maxHp, veh.wrecked);
          }
        }
      }
    }

    // Vehicle collision with ambient traffic cars
    for (const tc of this.trafficCars) {
      const tdef = VEHICLE_CATALOG[tc.state.defId];
      const push = resolveCircleVsObb(veh.x, veh.z, radius, {
        x: tc.state.x,
        z: tc.state.z,
        halfW: tdef.width / 2,
        halfD: tdef.length / 2,
        rotY: tc.state.rotY,
      });
      if (push) {
        veh.x += push.dx;
        veh.z += push.dz;
        veh.speed *= 0.4;
        tc.state.speed = 0;
        if (impactSpeed > 4.0) {
          const crash = applyVehicleCrashDamage(veh, impactSpeed);
          const tcCrash = applyVehicleCrashDamage(tc.state, impactSpeed);
          this.sound.playCrash(veh.wrecked || tc.state.wrecked);
          this.trauma = Math.min(1.0, this.trauma + (veh.wrecked ? 0.65 : 0.3));
          this.spawnParticles(veh.x, veh.y + 0.8, veh.z, 0xef4444, 14, 4.2);
          if (rig) applyVehicleDamageVisual(rig, veh.hp, veh.maxHp, veh.wrecked);
          applyVehicleDamageVisual(tc.rig, tc.state.hp, tc.state.maxHp, tc.state.wrecked);
        }
      }
    }

    // Vehicle collision with placed walls and structures
    for (let i = this.placedEntities.length - 1; i >= 0; i--) {
      const p = this.placedEntities[i];
      if (p.collider.isRamp || p.collider.isPlatform || p.collider.isOpen) continue;
      const push = resolveCircleVsObb(veh.x, veh.z, radius, p.collider);
      if (push) {
        if (impactSpeed > 4.0) {
          const crash = applyVehicleCrashDamage(veh, impactSpeed);
          if (crash.damage > 0) {
            this.sound.playCrash(veh.wrecked);
            this.trauma = Math.min(1.0, this.trauma + (veh.wrecked ? 0.65 : 0.28));
            this.spawnParticles(veh.x, veh.y + 0.8, veh.z, veh.wrecked ? 0xef4444 : 0x94a3b8, 12, 4.0);
            if (rig) applyVehicleDamageVisual(rig, veh.hp, veh.maxHp, veh.wrecked);
          }
        }
        if (impactSpeed > 8.5) {
          // Vehicle ramming damages placed structures!
          const dead = applyColliderDamage(p.collider, impactSpeed * 4.2);
          p.flashTimer = 0.08;
          if (dead) {
            this.removePlacedById(p.id, false);
            veh.speed *= 0.7;
            continue;
          }
        }
        veh.x += push.dx;
        veh.z += push.dz;
        veh.speed *= 0.4;
      }
    }

    // Ram zombies with vehicle!
    if (Math.abs(veh.speed) > 5.5) {
      for (const z of this.zombies) {
        if (z.koTimer > 0) continue;
        const d = Math.hypot(z.x - veh.x, z.z - veh.z);
        if (d < 2.1) {
          this.damageZombie(z, Math.abs(veh.speed) * 3.5);
        }
      }
    }

    // Sync player position to vehicle cab
    this.playerX = veh.x;
    this.playerY = veh.y;
    this.playerZ = veh.z;

    if (rig) {
      rig.root.position.set(veh.x, veh.y, veh.z);
      rig.root.rotation.y = veh.rotY;
      rig.frontWheelPivots.forEach((p) => {
        p.rotation.y = veh.steerAngle;
      });
      rig.wheels.forEach((w) => {
        w.rotation.x += veh.speed * dt * 2.2;
      });
    }

    // Engine smoke from hood when damaged or wrecked
    if (veh.wrecked || veh.hp < veh.maxHp * 0.45) {
      veh.smokeTimer += dt;
      if (veh.smokeTimer > (veh.wrecked ? 0.08 : 0.22)) {
        veh.smokeTimer = 0;
        const hoodX = veh.x + Math.sin(veh.rotY) * (def.length * 0.4);
        const hoodZ = veh.z + Math.cos(veh.rotY) * (def.length * 0.4);
        this.spawnParticles(hoodX, veh.y + 0.9, hoodZ, veh.wrecked ? 0xef4444 : 0x64748b, 1, 1.2);
      }
    }

    // Update attached trailer
    if (veh.attachedTrailerId) {
      const trl = this.trailers.find((t) => t.id === veh.attachedTrailerId);
      if (trl) {
        stepAttachedTrailer(veh, trl);
        const trig = this.trailerRigs.get(trl.id);
        if (trig) {
          trig.position.set(trl.x, trl.y, trl.z);
          trig.rotation.y = trl.rotY;
        }
      }
    }
  }

  private findAimedPlacedEntity(
    filterFn?: (p: PlacedEntity) => boolean,
    maxCone = 0.16,
    maxDist = 26
  ): PlacedEntity | null {
    const candidates = filterFn ? this.placedEntities.filter(filterFn) : this.placedEntities;
    if (candidates.length === 0) return null;

    this.camera.updateMatrixWorld();
    _raycaster.far = maxDist;
    _raycaster.setFromCamera(_ndcCenter, this.camera);
    const meshes = candidates.map((p) => p.mesh);
    const hits = _raycaster.intersectObjects(meshes, true);
    _raycaster.far = Infinity;
    if (hits.length > 0 && hits[0].distance < maxDist) {
      let cur: THREE.Object3D | null = hits[0].object;
      while (cur && !cur.userData.placedId) cur = cur.parent;
      if (cur?.userData.placedId) {
        const hitEnt = candidates.find((p) => p.id === (cur!.userData.placedId as string));
        if (hitEnt) return hitEnt;
      }
    }

    // Soft screen-center cone fallback so small floor switches and mechanisms lock smoothly
    let best: PlacedEntity | null = null;
    let bestScore = maxCone;
    for (const p of candidates) {
      const dist = Math.hypot(
        p.collider.x - this.camera.position.x,
        p.collider.y + p.collider.halfH - this.camera.position.y,
        p.collider.z - this.camera.position.z
      );
      if (dist > maxDist || dist < 0.8) continue;
      _v1.set(p.collider.x, p.collider.y + Math.max(0.25, p.collider.halfH * 0.85), p.collider.z);
      _v1.project(this.camera);
      if (_v1.z < -1 || _v1.z > 1) continue;
      const ndcDist = Math.hypot(_v1.x, _v1.y);
      if (ndcDist < bestScore) {
        bestScore = ndcDist;
        best = p;
      }
    }
    return best;
  }

  private updateBuildPreviewAndSelection(): void {
    const isWeldActive =
      (this.buildMode && this.buildTool === 'weld') ||
      (!this.buildMode && this.handheldTool === 'weld');
    const isGravActive =
      (this.buildMode && this.buildTool === 'gravgun') ||
      (!this.buildMode && this.handheldTool === 'gravgun');

    if (!isWeldActive) {
      this.previewWeldLine.visible = false;
    }

    if (!this.buildMode) {
      this.previewWireLine.visible = false;
      if (isWeldActive) {
        const aimed = this.findAimedPlacedEntity(undefined, 0.2, 32);
        if (aimed) {
          this.selectedPlacedId = aimed.id;
          this.selectionBox.setFromObject(aimed.mesh);
          this.selectionBox.visible = true;
        } else {
          this.selectedPlacedId = null;
          this.selectionBox.visible = false;
        }
        this.updateWeldPreviewLineAndPrompt(aimed);
      } else if (isGravActive) {
        const held = this.gravHeldId
          ? this.placedEntities.find((p) => p.id === this.gravHeldId) ?? null
          : null;
        const aimed = held ?? this.findAimedPlacedEntity(undefined, 0.2, 26);
        this.gravAimedId = aimed ? aimed.id : null;
        this.gravAimedName = aimed ? BUILDABLE_CATALOG[aimed.typeId].name : null;
        this.gravAimedFrozen = aimed ? aimed.frozen : null;
        if (aimed) {
          this.selectedPlacedId = aimed.id;
          this.selectionBox.setFromObject(aimed.mesh);
          this.selectionBox.visible = true;
        } else {
          this.selectedPlacedId = null;
          this.selectionBox.visible = false;
        }
      } else {
        this.gravAimedId = null;
        this.gravAimedName = null;
        this.gravAimedFrozen = null;
        this.selectionBox.visible = false;
      }
      return;
    }

    if (this.buildTool !== 'wire') {
      this.previewWireLine.visible = false;
    }

    if ((!this.isBlockCategory(this.buildCategory) || this.buildTool === 'place') && this.ghostMesh) {
      const pt = this.getBuildPreviewPoint();
      if (this.buildCategory === 'vehicles' && this.selectedSpawnVehicle === 'draisine') {
        const spot = findNearestTrackSpot(this.trackCurve, this.rustyCurve, pt.x, pt.z);
        this.ghostMesh.position.set(spot.point.x, spot.point.y, spot.point.z);
        this.ghostMesh.rotation.y = spot.rotY;
      } else {
        this.ghostMesh.position.set(pt.x, pt.y, pt.z);
        this.ghostMesh.rotation.y =
          this.isBlockCategory(this.buildCategory) || this.buildCategory === 'vehicles'
            ? this.buildRotation
            : normalizeAngle(this.camYaw);
      }
      this.selectionBox.visible = false;
      return;
    }

    if (this.buildTool === 'move' && this.movingPlacedId) {
      const target = this.placedEntities.find((p) => p.id === this.movingPlacedId);
      if (target) {
        const pt = this.getBuildPreviewPoint();
        this.moveAssembly(target, pt.x, pt.y, pt.z);
        this.selectionBox.setFromObject(target.mesh);
        this.selectionBox.visible = true;
      }
      return;
    }

    // Raycast + soft screen-center cone against placed entities (especially helpful for small floor switches)
    const wireFilter =
      this.buildTool === 'wire'
        ? !this.wiringSourceId
          ? (p: PlacedEntity) => isLogicSourceType(p.typeId)
          : (p: PlacedEntity) => isLogicTargetType(p.typeId) || p.id === this.wiringSourceId
        : undefined;
    const aimedEntity =
      this.findAimedPlacedEntity(
        wireFilter,
        this.buildTool === 'wire' || this.buildTool === 'weld' || this.buildTool === 'gravgun' ? 0.2 : 0.14,
        32
      ) ??
      (wireFilter ? this.findAimedPlacedEntity(undefined, 0.1, 32) : null);

    if (this.buildTool === 'weld') {
      if (aimedEntity) {
        this.selectedPlacedId = aimedEntity.id;
        this.selectionBox.setFromObject(aimedEntity.mesh);
        this.selectionBox.visible = true;
      } else {
        this.selectedPlacedId = null;
        this.selectionBox.visible = false;
      }
      this.updateWeldPreviewLineAndPrompt(aimedEntity);
      return;
    }

    if (this.buildTool === 'gravgun') {
      const target = (this.gravHeldId ? this.placedEntities.find((p) => p.id === this.gravHeldId) : null) ?? aimedEntity;
      this.gravAimedId = target ? target.id : null;
      this.gravAimedName = target ? BUILDABLE_CATALOG[target.typeId].name : null;
      this.gravAimedFrozen = target ? target.frozen : null;
      if (target) {
        this.selectedPlacedId = target.id;
        this.selectionBox.setFromObject(target.mesh);
        this.selectionBox.visible = true;
      } else {
        this.selectedPlacedId = null;
        this.selectionBox.visible = false;
      }
      return;
    }

    if (this.buildTool === 'wire') {
      if (aimedEntity) {
        this.selectedPlacedId = aimedEntity.id;
        this.selectionBox.setFromObject(aimedEntity.mesh);
        this.selectionBox.visible = true;
      } else {
        this.selectedPlacedId = null;
        this.selectionBox.visible = false;
      }

      if (!this.wiringSourceId) {
        this.previewWireLine.visible = false;
        if (aimedEntity && isLogicSourceType(aimedEntity.typeId)) {
          this.wireTargetPrompt = `Выбрать: ${BUILDABLE_CATALOG[aimedEntity.typeId].name}`;
        } else {
          this.wireTargetPrompt = 'Наведи камеру на Рычаг или Кнопку';
        }
      } else {
        const src = this.placedEntities.find((p) => p.id === this.wiringSourceId);
        if (src) {
          this.getEntityWireAnchor(src, _v1);
          if (aimedEntity) {
            this.getEntityWireAnchor(aimedEntity, _v2);
          } else {
            _v2.set(0, 0, -1).applyEuler(new THREE.Euler(-this.camPitch * 0.75, this.camYaw, 0, 'YXZ'));
            _v2.multiplyScalar(9).add(this.camera.position);
          }
          const posAttr = this.previewWireLine.geometry.attributes.position as THREE.BufferAttribute;
          posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
          posAttr.setXYZ(1, _v2.x, _v2.y, _v2.z);
          posAttr.needsUpdate = true;
          this.previewWireLine.visible = true;
        }
        if (aimedEntity && isLogicTargetType(aimedEntity.typeId)) {
          this.wireTargetPrompt = `Соединить с: ${BUILDABLE_CATALOG[aimedEntity.typeId].name}`;
        } else if (aimedEntity && aimedEntity.id === this.wiringSourceId) {
          this.wireTargetPrompt = 'Нажми снова, чтобы отменить';
        } else {
          this.wireTargetPrompt = 'Наведи на Дверь, Ускоритель, Винт или Поршень';
        }
      }
      return;
    }

    if (aimedEntity) {
      this.selectedPlacedId = aimedEntity.id;
      this.selectionBox.setFromObject(aimedEntity.mesh);
      this.selectionBox.visible = true;
    } else {
      this.selectedPlacedId = null;
      this.selectionBox.visible = false;
    }
  }

  private updateWeldPreviewLineAndPrompt(aimed: PlacedEntity | null): void {
    if (!this.weldSourceId) {
      this.previewWeldLine.visible = false;
      this.weldPrompt = aimed
        ? `Сварить 1: ${BUILDABLE_CATALOG[aimed.typeId].name}`
        : 'Наведи на 1-й объект и нажми';
      return;
    }
    const src = this.placedEntities.find((p) => p.id === this.weldSourceId);
    if (src) {
      _v1.set(src.collider.x, src.collider.y + src.collider.halfH, src.collider.z);
      if (aimed) {
        _v2.set(aimed.collider.x, aimed.collider.y + aimed.collider.halfH, aimed.collider.z);
      } else {
        _v2.set(0, 0, -1).applyEuler(new THREE.Euler(-this.camPitch * 0.75, this.camYaw, 0, 'YXZ'));
        _v2.multiplyScalar(11).add(this.camera.position);
      }
      const posAttr = this.previewWeldLine.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
      posAttr.setXYZ(1, _v2.x, _v2.y, _v2.z);
      posAttr.needsUpdate = true;
      this.previewWeldLine.visible = true;
    }
    if (aimed && aimed.id === this.weldSourceId) {
      this.weldPrompt = 'Нажми снова, чтобы отменить';
    } else if (aimed) {
      this.weldPrompt = `Сварить с: ${BUILDABLE_CATALOG[aimed.typeId].name}`;
    } else {
      this.weldPrompt = 'Наведи на 2-й объект на расстоянии';
    }
  }

  private updateTurrets(dt: number): void {
    const rate = this.turretMode === 'overdrive' ? 0.22 : 0.48;
    const dmg = this.turretMode === 'overdrive' ? 24 : 20;

    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i];
      if (!t.active) continue;
      const rig = this.turretRigs[i];
      t.cooldown = Math.max(0, t.cooldown - dt);

      const target = selectTurretTarget(t.x, t.z, this.zombies, 24);
      if (target) {
        const desiredYaw = Math.atan2(target.x - t.x, target.z - t.z);
        const diff = normalizeAngle(desiredYaw - t.yaw);
        t.yaw = normalizeAngle(t.yaw + diff * (1 - Math.exp(-10 * dt)));
        rig.head.rotation.y = t.yaw;

        if (t.cooldown <= 0 && Math.abs(diff) < 0.35) {
          t.cooldown = rate;
          rig.root.updateMatrixWorld(true);
          rig.muzzle.getWorldPosition(_v1);
          this.spawnProjectile(
            false,
            _v1.x,
            _v1.y,
            _v1.z,
            target.x - _v1.x,
            target.y + 1.1 - _v1.y,
            target.z - _v1.z,
            40,
            dmg
          );
          this.sound.playTurretShoot();
        }
      } else {
        // Gentle idle scan sweep
        t.yaw = normalizeAngle(t.yaw + dt * 0.65);
        rig.head.rotation.y = t.yaw;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const nz = p.z + p.vz * dt;

      if (ny <= groundHeightAt(nx, nz)) {
        this.spawnParticles(nx, ny + 0.1, nz, p.fromEnemy ? 0xa3e635 : 0x38bdf8, 4, 2.5);
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.fromEnemy) {
        // Check hit on player or placed walls
        if (Math.hypot(nx - this.playerX, nz - this.playerZ) < 0.9 && Math.abs(ny - (this.playerY + 1)) < 1.3) {
          this.damagePlayer(p.damage);
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
      } else {
        // Check hit on zombies
        let hitZombie = false;
        for (const z of this.zombies) {
          if (z.koTimer > 0) continue;
          const def = ZOMBIE_CATALOG[z.defId];
          if (
            Math.hypot(nx - z.x, nz - z.z) < def.radius + 0.42 &&
            ny >= z.y &&
            ny <= z.y + def.height + 0.3
          ) {
            this.damageZombie(z, p.damage);
            hitZombie = true;
            break;
          }
        }
        if (hitZombie) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
      }

      // Check hit on destructible placed objects & static houses
      let hitWall = false;
      for (let i = this.placedEntities.length - 1; i >= 0; i--) {
        const pe = this.placedEntities[i];
        if (pe.collider.isOpen) continue;
        const t = segmentVsCollider(p.x, p.y, p.z, nx, ny, nz, pe.collider);
        if (t !== null) {
          const dead = applyColliderDamage(pe.collider, p.damage);
          pe.flashTimer = 0.08;
          this.sound.playHit();
          this.spawnParticles(nx, ny, nz, BUILDABLE_CATALOG[pe.typeId].colorHex, 5, 3);
          if (dead) {
            this.removePlacedById(pe.id, false);
          }
          hitWall = true;
          break;
        }
      }
      if (!hitWall) {
        for (const sc of this.staticColliders) {
          if (segmentVsCollider(p.x, p.y, p.z, nx, ny, nz, sc) !== null) {
            this.spawnParticles(nx, ny, nz, 0x9ca3af, 4, 2.5);
            hitWall = true;
            break;
          }
        }
      }
      if (!hitWall) {
        for (const tc of this.trafficCars) {
          const def = VEHICLE_CATALOG[tc.state.defId];
          if (
            segmentVsCollider(p.x, p.y, p.z, nx, ny, nz, {
              id: tc.state.id,
              x: tc.state.x,
              y: tc.state.y,
              z: tc.state.z,
              halfW: def.width / 2,
              halfH: def.height / 2,
              halfD: def.length / 2,
              rotY: tc.state.rotY,
              destructible: false,
              hp: 999,
              maxHp: 999,
              kind: 'world_prop',
            }) !== null
          ) {
            this.spawnParticles(nx, ny, nz, 0xfbbf24, 5, 3);
            hitWall = true;
            break;
          }
        }
      }

      if (hitWall) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.x = nx;
      p.y = ny;
      p.z = nz;
      p.mesh.position.set(nx, ny, nz);
    }
  }

  private damageZombie(z: ZombieEntity, dmg: number): void {
    z.hp -= dmg;
    z.hitFlash = 0.08;
    const def = ZOMBIE_CATALOG[z.defId];
    this.spawnParticles(z.x, z.y + 1.1, z.z, def.skinColor, 6, 3.4);
    this.sound.playHit();

    if (z.hp <= 0 && z.koTimer <= 0) {
      z.koTimer = 0.42;
      this.zombiesEliminated++;
      this.score += def.id === 'brute' ? 40 : 15;
      this.hitstopTimer = 0.035;
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.sound.playZombieDown();
      this.spawnParticles(z.x, z.y + 1.0, z.z, def.clothColor, 14, 4.5);
      this.emitHud(true);
    }
  }

  private damagePlayer(dmg: number): void {
    if (this.inVehicleId || this.inDraisineId || this.inTrain || this.playerHurtCooldown > 0) return;
    if (this.options.cheats.godMode || this.options.difficulty === 'peaceful') return;
    const diffMult =
      this.options.difficulty === 'easy'
        ? 0.6
        : this.options.difficulty === 'hard'
          ? 1.5
          : 1.0;
    this.playerHurtCooldown = 0.45;
    this.playerHp = Math.max(0, this.playerHp - Math.round(dmg * diffMult));
    this.trauma = Math.min(1, this.trauma + 0.4);
    this.sound.playPlayerHurt();
    this.emitHud(true);

    if (this.playerHp <= 0) {
      this.setPhase('gameover');
    }
  }

  private updateZombies(dt: number): void {
    // Zombies only exist when spawned by the player — no automatic spawning
    let attackTokens = 3;
    const diffSpeedMult =
      this.options.difficulty === 'peaceful'
        ? 0.65
        : this.options.difficulty === 'easy'
          ? 0.85
          : this.options.difficulty === 'hard'
            ? 1.22
            : 1.0;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.koTimer > 0) {
        z.koTimer -= dt;
        z.rig.root.rotation.x += dt * 3.4;
        z.rig.root.scale.setScalar(Math.max(0.05, z.koTimer / 0.42));
        if (z.koTimer <= 0) {
          this.scene.remove(z.rig.root);
          this.zombies.splice(i, 1);
        }
        continue;
      }

      const def = ZOMBIE_CATALOG[z.defId];
      z.cooldown = Math.max(0, z.cooldown - dt);
      z.rallyTimer = Math.max(0, z.rallyTimer - dt);

      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        z.rig.hitMeshes.forEach((m) => {
          (m.material as THREE.MeshStandardMaterial).emissive.setHex(z.hitFlash > 0 ? 0xffffff : 0x000000);
        });
      }

      const dx = this.playerX - z.x;
      const dz = this.playerZ - z.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      const speedMult = (z.rallyTimer > 0 ? 1.3 : 1.0) * diffSpeedMult;

      let moveX = dx / dist;
      let moveZ = dz / dist;
      let desiredSpeed = def.speed * speedMult;

      // Distinct AI behaviors per archetype
      if (def.policy === 'sprint') {
        const weave = Math.sin(this.simTime * 5.5 + z.phaseOffset) * 0.48;
        moveX += (-dz / dist) * weave;
        moveZ += (dx / dist) * weave;
      } else if (def.policy === 'kiter') {
        if (dist < 8.5) {
          moveX = -dx / dist;
          moveZ = -dz / dist;
        } else if (dist < 14) {
          // Strafe while preparing acid spit
          moveX = -dz / dist;
          moveZ = dx / dist;
          desiredSpeed *= 0.65;
          if (z.cooldown <= 0) {
            z.cooldown = def.attackCooldown;
            this.spawnProjectile(
              true,
              z.x,
              z.y + 1.4,
              z.z,
              dx,
              this.playerY + 1.0 - (z.y + 1.4),
              dz,
              18,
              def.damage
            );
          }
        }
      } else if (def.policy === 'flanker') {
        if (dist > 4 && dist < 16) {
          const orbit = 0.65;
          moveX += (-dz / dist) * orbit;
          moveZ += (dx / dist) * orbit;
        }
        // Screamer periodically rallies nearby zombies
        if (z.cooldown <= 0 && dist < 20) {
          z.cooldown = 4.0;
          this.spawnParticles(z.x, z.y + 1.8, z.z, 0xfbbf24, 8, 4.5);
          for (const ally of this.zombies) {
            if (Math.hypot(ally.x - z.x, ally.z - z.z) < 14) {
              ally.rallyTimer = 3.5;
            }
          }
        }
      } else if (def.policy === 'smash') {
        // Brute targets nearby placed walls to smash through!
        for (const pe of this.placedEntities) {
          const wd = Math.hypot(pe.collider.x - z.x, pe.collider.z - z.z);
          if (wd < 2.8 && z.cooldown <= 0) {
            z.cooldown = def.attackCooldown;
            const dead = applyColliderDamage(pe.collider, 45);
            pe.flashTimer = 0.1;
            this.sound.playHit();
            if (dead) this.removePlacedById(pe.id, false);
            break;
          }
        }
      }

      const mLen = Math.hypot(moveX, moveZ) || 1;
      z.x += (moveX / mLen) * desiredSpeed * dt;
      z.z += (moveZ / mLen) * desiredSpeed * dt;

      this.resolveCharacterCollisions(z.x, z.z, def.radius, (nx, nz) => {
        z.x = nx;
        z.z = nz;
      });
      z.y = groundHeightAt(z.x, z.z);
      z.rotY = Math.atan2(dx, dz);

      // Melee attack with windup & attack token pool
      if (def.policy !== 'kiter' && dist < def.attackRange && z.cooldown <= 0 && attackTokens > 0) {
        attackTokens--;
        if (z.windup <= 0) {
          z.windup = 0.28;
        }
      }
      if (z.windup > 0) {
        z.windup -= dt;
        z.rig.leftArm.rotation.x = -2.1;
        z.rig.rightArm.rotation.x = -2.1;
        if (z.windup <= 0) {
          z.cooldown = def.attackCooldown;
          if (Math.hypot(this.playerX - z.x, this.playerZ - z.z) <= def.attackRange + 0.5) {
            this.damagePlayer(def.damage);
          }
        }
      } else {
        const stride = Math.sin(this.simTime * desiredSpeed * 2.2 + z.phaseOffset) * 0.55;
        z.rig.leftLeg.rotation.x = stride;
        z.rig.rightLeg.rotation.x = -stride;
        z.rig.leftArm.rotation.x = -1.2;
        z.rig.rightArm.rotation.x = -1.2;
      }

      z.rig.root.position.set(z.x, z.y, z.z);
      z.rig.root.rotation.y = z.rotY;
    }
  }

  private updateTraffic(dt: number): void {
    const signals = getTrafficLightState(this.simTime);
    for (const tl of this.trafficLights) {
      const sig = tl.axis === 'ns' ? signals.ns : signals.ew;
      tl.redMat.emissiveIntensity = sig === 'red' ? 3.6 : 0.15;
      tl.yellowMat.emissiveIntensity = sig === 'yellow' ? 3.6 : 0.15;
      tl.greenMat.emissiveIntensity = sig === 'green' ? 3.6 : 0.15;
    }

    for (const tc of this.trafficCars) {
      const car = tc.state;

      // Wrecked traffic car logic: stays stalled, emits smoke, respawns after 28 seconds
      if (car.wrecked) {
        car.speed = 0;
        car.smokeTimer += dt;
        if (car.smokeTimer > 0.16) {
          car.smokeTimer = 0;
          this.spawnParticles(car.x, car.y + 0.9, car.z, 0xef4444, 1, 1.2);
        }
        car.respawnTimer += dt;
        if (car.respawnTimer > 28) {
          car.hp = car.maxHp;
          car.wrecked = false;
          car.smokeTimer = 0;
          car.respawnTimer = 0;
          car.speed = car.maxSpeed * 0.75;
          const roadLimit = 335;
          car.x = car.axis === 'ns' ? car.laneOffset : -car.dir * roadLimit;
          car.z = car.axis === 'ns' ? -car.dir * roadLimit : car.laneOffset;
          applyVehicleDamageVisual(tc.rig, car.hp, car.maxHp, false);
        }
        continue;
      }

      const fx = car.axis === 'ns' ? 0 : car.dir;
      const fz = car.axis === 'ns' ? car.dir : 0;
      const rx = -fz;
      const rz = fx;

      let blocked = false;
      const checkEntityAhead = (ex: number, ez: number, maxForward: number, maxLat: number) => {
        const dx = ex - car.x;
        const dz = ez - car.z;
        const fwd = dx * fx + dz * fz;
        const lat = Math.abs(dx * rx + dz * rz);
        return fwd > 0.5 && fwd < maxForward && lat < maxLat;
      };

      // Yield to crossroads traffic light at the stop line (-14.5m to -6.8m)
      if (!blocked && shouldStopForTrafficLight(car, signals)) {
        blocked = true;
      }

      // Yield to Railway Crossing closed barrier gates on E-W highway at x = CROSSING_POS.x
      if (
        !blocked &&
        shouldStopForRailwayCrossing(car, CROSSING_POS.x, this.crossingState.barrierAnim > 0.25)
      ) {
        blocked = true;
      }

      // Yield to player (on foot or in car)
      if (!blocked && this.phase === 'playing' && !this.inTrain && checkEntityAhead(this.playerX, this.playerZ, 7.5, 2.3)) {
        blocked = true;
      }

      // Yield to parked drivable vehicles & trailers
      if (!blocked) {
        for (const v of this.vehicles) {
          if (checkEntityAhead(v.x, v.z, 8.2, 2.5)) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        for (const t of this.trailers) {
          if (checkEntityAhead(t.x, t.z, 7.5, 2.4)) {
            blocked = true;
            break;
          }
        }
      }

      // Yield to placed player structures
      if (!blocked) {
        for (const pe of this.placedEntities) {
          if (checkEntityAhead(pe.collider.x, pe.collider.z, 7.5, 2.6)) {
            blocked = true;
            break;
          }
        }
      }

      // Yield to NPCs and zombies
      if (!blocked) {
        for (const n of this.npcs) {
          if (checkEntityAhead(n.x, n.z, 6.2, 1.9)) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        for (const z of this.zombies) {
          if (z.koTimer <= 0 && checkEntityAhead(z.x, z.z, 6.2, 1.9)) {
            blocked = true;
            break;
          }
        }
      }

      // Yield to other traffic cars in lane & perpendicular traffic crossing center intersection
      if (!blocked) {
        const distToCross = Math.hypot(car.x, car.z);
        for (const otherTc of this.trafficCars) {
          const other = otherTc.state;
          if (other.id === car.id) continue;
          if (checkEntityAhead(other.x, other.z, 9.5, 2.4)) {
            blocked = true;
            break;
          }
          if (other.axis !== car.axis && distToCross > 4.2 && distToCross < 10.5) {
            const otherCrossDist = Math.hypot(other.x, other.z);
            if (otherCrossDist < 6.8) {
              blocked = true;
              break;
            }
          }
        }
      }

      // Collision damage with placed objects if road was blocked at speed
      for (const pe of this.placedEntities) {
        if (pe.collider.isRamp || pe.collider.isPlatform || pe.collider.isOpen) continue;
        const push = resolveCircleVsObb(car.x, car.z, 1.4, pe.collider);
        if (push) {
          const impact = Math.abs(car.speed);
          if (impact > 4.0) {
            const crash = applyVehicleCrashDamage(car, impact);
            applyVehicleDamageVisual(tc.rig, car.hp, car.maxHp, car.wrecked);
            if (crash.damage > 0) {
              this.sound.playCrash(car.wrecked);
              this.spawnParticles(car.x, car.y + 0.8, car.z, car.wrecked ? 0xef4444 : 0x94a3b8, 8, 3.0);
            }
            if (impact > 8.0) {
              applyColliderDamage(pe.collider, impact * 3.5);
            }
          }
          car.x += push.dx;
          car.z += push.dz;
          car.speed = 0;
          break;
        }
      }

      stepTrafficCar(car, blocked, dt, 335);
      tc.rig.root.position.set(car.x, car.y, car.z);
      tc.rig.root.rotation.y = car.rotY;
      tc.rig.wheels.forEach((w) => {
        w.rotation.x += car.speed * dt * 2.2;
      });
    }
  }

  private findAimedCrossingControl(maxDist = 10.5): 'auto' | 'barrier' | 'bell' | 'switch' | null {
    if (!this.crossingRig) return null;
    let bestKind: 'auto' | 'barrier' | 'bell' | 'switch' | null = null;
    let bestScore = 0.22;
    for (const a of this.crossingRig.controlAnchors) {
      const dist = Math.hypot(
        a.x - this.camera.position.x,
        a.y - this.camera.position.y,
        a.z - this.camera.position.z
      );
      if (dist > maxDist) continue;
      _v1.set(a.x, a.y, a.z).project(this.camera);
      if (_v1.z < -1 || _v1.z > 1) continue;
      const ndcDist = Math.hypot(_v1.x, _v1.y);
      if (ndcDist < bestScore) {
        bestScore = ndcDist;
        bestKind = a.kind;
      }
    }
    return bestKind;
  }

  private syncCrossingRig(dt: number): void {
    if (!this.crossingRig) return;
    const anim = this.crossingState.barrierAnim;
    this.crossingRig.armWest.rotation.x = -(1 - anim) * 1.48;
    this.crossingRig.armEast.rotation.x = (1 - anim) * 1.48;

    const flashOn = this.crossingState.bellOn || anim > 0.05;
    const phaseA = flashOn && Math.floor(this.crossingState.lightsTimer * 2.6) % 2 === 0;
    const phaseB = flashOn && !phaseA;
    for (const m of this.crossingRig.redLightsA) {
      m.emissiveIntensity = phaseA ? 3.8 : 0.08;
    }
    for (const m of this.crossingRig.redLightsB) {
      m.emissiveIntensity = phaseB ? 3.8 : 0.08;
    }

    // Booth levers & LEDs
    this.crossingRig.autoSwitchHandle.rotation.x = this.crossingState.autoMode ? -0.45 : 0.45;
    const barriersClosedNow = this.crossingState.autoMode
      ? anim > 0.5
      : this.crossingState.manualBarriersClosed;
    this.crossingRig.barrierLeverHandle.rotation.x = barriersClosedNow ? 0.48 : -0.48;
    this.crossingRig.bellSwitchHandle.rotation.x = this.crossingState.bellOn ? 0.48 : -0.48;
    this.crossingRig.trackSwitchLeverHandle.rotation.x = this.switchToRusty ? 0.48 : -0.48;

    this.crossingRig.autoLedMat.color.setHex(this.crossingState.autoMode ? 0x22c55e : 0xf59e0b);
    this.crossingRig.autoLedMat.emissive.setHex(this.crossingState.autoMode ? 0x22c55e : 0xf59e0b);
    this.crossingRig.bellLedMat.color.setHex(this.crossingState.bellOn ? 0xef4444 : 0x64748b);
    this.crossingRig.bellLedMat.emissive.setHex(this.crossingState.bellOn ? 0xef4444 : 0x1e293b);
    this.crossingRig.switchLedMat.color.setHex(this.switchToRusty ? 0xf59e0b : 0x22c55e);
    this.crossingRig.switchLedMat.emissive.setHex(this.switchToRusty ? 0xf59e0b : 0x22c55e);

    const targetBladeYaw = this.switchToRusty ? -0.14 : 0;
    this.crossingRig.switchBladeGroup.rotation.y =
      dt > 0
        ? THREE.MathUtils.damp(this.crossingRig.switchBladeGroup.rotation.y, targetBladeYaw, 14, dt)
        : targetBladeYaw;
    const swHex = this.switchToRusty ? 0xf59e0b : 0x22c55e;
    this.crossingRig.switchLanternMat.color.setHex(swHex);
    this.crossingRig.switchLanternMat.emissive.setHex(swHex);
  }

  private updateCrossing(dt: number): void {
    if (!this.crossingRig) return;
    const prevAnim = this.crossingState.barrierAnim;
    const barriersClosed = stepCrossingLogic(this.crossingState, this.train, this.draisines, dt);

    if (prevAnim <= 0.05 && this.crossingState.barrierAnim > 0.05) {
      this.sound.playBarrierMotor(true);
    } else if (prevAnim >= 0.95 && this.crossingState.barrierAnim < 0.95) {
      this.sound.playBarrierMotor(false);
    }

    for (const col of this.crossingBarrierColliders) {
      col.isOpen = !barriersClosed;
    }

    if (this.crossingState.bellOn && this.phase === 'playing') {
      this.crossingState.bellSoundTimer -= dt;
      if (this.crossingState.bellSoundTimer <= 0) {
        this.crossingState.bellSoundTimer = 0.55;
        const dist = Math.hypot(this.playerX - CROSSING_POS.x, this.playerZ - CROSSING_POS.z);
        if (dist < 110) {
          this.sound.playCrossingBell();
        }
      }
    } else {
      this.crossingState.bellSoundTimer = 0;
    }

    let nearKind: 'auto' | 'barrier' | 'bell' | 'switch' | null = null;
    let nearLabel: string | null = null;
    if (
      this.phase === 'playing' &&
      !this.inVehicleId &&
      !this.inTrain &&
      !this.inDraisineId &&
      !this.buildMode
    ) {
      nearKind = this.findAimedCrossingControl(9.5);
      if (!nearKind) {
        let bestD = 2.8;
        for (const a of this.crossingRig.controlAnchors) {
          const d = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
          if (d < bestD && Math.abs(a.y - (this.playerY + 1.1)) < 2.8) {
            bestD = d;
            nearKind = a.kind;
          }
        }
      }
      if (nearKind) {
        const isEn = this.options.lang === 'en';
        if (nearKind === 'auto') {
          nearLabel = this.crossingState.autoMode
            ? isEn
              ? 'Crossing: AUTO -> Manual [E]'
              : 'Переезд: АВТО -> Ручной [E]'
            : isEn
              ? 'Crossing: MANUAL -> Auto [E]'
              : 'Переезд: РУЧНОЙ -> Авто [E]';
        } else if (nearKind === 'barrier') {
          nearLabel = barriersClosed
            ? isEn
              ? 'Open Barriers [E]'
              : 'Открыть шлагбаумы [E]'
            : isEn
              ? 'Close Barriers [E]'
              : 'Закрыть шлагбаумы [E]';
        } else if (nearKind === 'bell') {
          nearLabel = this.crossingState.bellOn
            ? isEn
              ? 'Bell & Lights OFF [E]'
              : 'Выкл. ДР-ДР и свет [E]'
            : isEn
              ? 'Bell & Lights ON [E]'
              : 'Вкл. ДР-ДР и свет [E]';
        } else if (nearKind === 'switch') {
          nearLabel = this.switchToRusty
            ? isEn
              ? 'Switch -> Mainline [E]'
              : 'Стрелка: Главный путь [E]'
            : isEn
              ? 'Switch -> Rusty Spur [E]'
              : 'Стрелка: Ржавые пути [E]';
        }
      }
    }
    this.nearBoothControlKind = nearKind;
    this.nearBoothControlLabel = nearLabel;

    this.syncCrossingRig(dt);
  }

  private updateDraisines(inputY: number, dt: number): void {
    if (!this.trackCurve || !this.rustyCurve) return;
    const brake = this.keys.has('Space');
    for (const d of this.draisines) {
      const isDriver = d.id === this.inDraisineId;
      stepDraisineKinematics(
        d,
        this.trackCurve,
        this.rustyCurve,
        isDriver ? inputY : 0,
        isDriver ? brake : false,
        this.switchMainT,
        this.switchToRusty,
        dt
      );
      const rig = this.draisineRigs.get(d.id);
      if (rig) {
        rig.root.position.set(d.x, d.y, d.z);
        rig.root.rotation.y = d.rotY;
        for (const w of rig.wheels) {
          w.rotation.x += d.speed * dt * 2.8;
        }
        rig.throttleLever.rotation.x = THREE.MathUtils.clamp(-d.speed * 0.04, -0.5, 0.5);
        rig.beaconMat.emissiveIntensity = isDriver
          ? 1.5 + Math.sin(this.simTime * 8) * 1.1
          : 0.45;
      }
      if (isDriver) {
        this.playerX = d.x;
        this.playerY = d.y + 0.65;
        this.playerZ = d.z;
        this.playerRotY = d.rotY;
      }
    }
  }

  private syncTrainRig(dt: number): void {
    this.trainRig.root.position.set(this.train.x, this.train.y, this.train.z);
    this.trainRig.root.rotation.y = this.train.rotY;
    for (const w of this.trainRig.wheels) {
      w.rotation.x += this.train.speed * dt * 2.6;
    }
    const slideOffset = this.train.doorAnim * 0.56;
    for (const grp of this.trainRig.doorsL) {
      if (grp.children[0]) grp.children[0].position.z = -0.32 - slideOffset;
      if (grp.children[2]) grp.children[2].position.z = -0.32 - slideOffset;
      if (grp.children[1]) grp.children[1].position.z = 0.32 + slideOffset;
      if (grp.children[3]) grp.children[3].position.z = 0.32 + slideOffset;
    }
    for (const grp of this.trainRig.doorsR) {
      if (grp.children[0]) grp.children[0].position.z = -0.32 - slideOffset;
      if (grp.children[2]) grp.children[2].position.z = -0.32 - slideOffset;
      if (grp.children[1]) grp.children[1].position.z = 0.32 + slideOffset;
      if (grp.children[3]) grp.children[3].position.z = 0.32 + slideOffset;
    }
  }

  private updateTrain(dt: number): void {
    if (!this.trackCurve || !this.trainRig) return;
    stepTrainKinematics(
      this.train,
      this.trackCurve,
      dt,
      this.sound,
      this.villageStationT,
      this.forestStationT
    );
    this.syncTrainRig(dt);

    // Detect if player is standing next to the train doors or on the station platform
    let boardable = false;
    if (
      !this.inVehicleId &&
      !this.inDraisineId &&
      !this.inTrain &&
      (this.train.doorsOpen || Math.abs(this.train.speed) < 1.2)
    ) {
      const dx = this.playerX - this.train.x;
      const dz = this.playerZ - this.train.z;
      const cos = Math.cos(-this.train.rotY);
      const sin = Math.sin(-this.train.rotY);
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      if (Math.abs(localX) < 5.5 && Math.abs(localZ) < 10.5 && Math.abs(this.playerY - this.train.y) < 3.5) {
        boardable = true;
      }
    }
    this.canBoardTrain = boardable;
  }

  private updateNpcs(dt: number): void {
    let activeGreeting: string | null = null;

    for (const n of this.npcs) {
      const def = NPC_CATALOG[n.defId];
      n.cooldown = Math.max(0, n.cooldown - dt);

      // Greeting if player is close
      const pDist = Math.hypot(this.playerX - n.x, this.playerZ - n.z);
      if (pDist < 5.5 && !activeGreeting) {
        activeGreeting = n.greeting;
      }

      // Check nearest zombie
      let nearZ: ZombieEntity | null = null;
      let nearZDist = 14;
      for (const z of this.zombies) {
        if (z.koTimer > 0) continue;
        const d = Math.hypot(z.x - n.x, z.z - n.z);
        if (d < nearZDist) {
          nearZDist = d;
          nearZ = z;
        }
      }

      let speed = def.speed;
      if (nearZ && (def.role === 'villager' || def.role === 'medic')) {
        // Villagers & Medics step away from zombies
        const fx = n.x - nearZ.x;
        const fz = n.z - nearZ.z;
        n.targetX = Math.max(-28, Math.min(28, n.x + fx * 1.8));
        n.targetZ = Math.max(-28, Math.min(28, n.z + fz * 1.8));
        speed = def.speed * 1.4;
      } else if (nearZ && def.role === 'guard') {
        // Guards chase & fend off zombies inside the village
        n.targetX = nearZ.x;
        n.targetZ = nearZ.z;
        speed = def.speed * 1.15;
        if (nearZDist < 2.0 && n.cooldown <= 0) {
          n.cooldown = 1.1;
          this.damageZombie(nearZ, 18);
        }
      } else if (def.role === 'medic' && this.playerHp < this.playerMaxHp && pDist < 12) {
        // Medics move toward wounded player & heal +6 HP every 1.4s
        n.targetX = this.playerX + 1.6;
        n.targetZ = this.playerZ + 1.6;
        if (pDist < 4.5 && n.cooldown <= 0) {
          n.cooldown = 1.4;
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 6);
          this.spawnParticles(this.playerX, this.playerY + 1.5, this.playerZ, 0x22c55e, 6, 2.2);
          this.emitHud(true);
        }
      } else if (def.role === 'builder') {
        // Builders inspect & repair damaged placed structures
        let damaged: PlacedEntity | null = null;
        for (const pe of this.placedEntities) {
          if (pe.collider.hp < pe.collider.maxHp) {
            damaged = pe;
            break;
          }
        }
        if (damaged) {
          n.targetX = damaged.collider.x;
          n.targetZ = damaged.collider.z;
          const dDamaged = Math.hypot(damaged.collider.x - n.x, damaged.collider.z - n.z);
          if (dDamaged < 3.2 && n.cooldown <= 0) {
            n.cooldown = 1.2;
            damaged.collider.hp = Math.min(damaged.collider.maxHp, damaged.collider.hp + 12);
            damaged.flashTimer = 0.08;
            this.spawnParticles(damaged.collider.x, damaged.collider.y + 1.0, damaged.collider.z, 0xfacc15, 5, 2.0);
          }
        } else {
          n.waitTimer -= dt;
          const distToGoal = Math.hypot(n.targetX - n.x, n.targetZ - n.z);
          if (distToGoal < 1.2 || n.waitTimer <= 0) {
            n.targetX = (Math.random() - 0.5) * 40;
            n.targetZ = (Math.random() - 0.5) * 40;
            n.waitTimer = 4 + Math.random() * 4;
          }
        }
      } else {
        n.waitTimer -= dt;
        const distToGoal = Math.hypot(n.targetX - n.x, n.targetZ - n.z);
        if (distToGoal < 1.2 || n.waitTimer <= 0) {
          if (def.role === 'villager' && this.villageCenters.length > 0) {
            const vc = this.villageCenters[Math.floor(Math.random() * this.villageCenters.length)];
            n.targetX = vc.x + (Math.random() - 0.5) * 12;
            n.targetZ = vc.z + (Math.random() - 0.5) * 12;
          } else {
            n.targetX = (Math.random() - 0.5) * 44;
            n.targetZ = (Math.random() - 0.5) * 44;
          }
          n.waitTimer = 4 + Math.random() * 4;
        }
      }

      const dx = n.targetX - n.x;
      const dz = n.targetZ - n.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        n.x += (dx / dist) * speed * dt;
        n.z += (dz / dist) * speed * dt;
        this.resolveCharacterCollisions(n.x, n.z, def.radius, (nx, nz) => {
          n.x = nx;
          n.z = nz;
        });
        n.y = groundHeightAt(n.x, n.z);
        n.rotY = Math.atan2(dx, dz);
        const swing = Math.sin(this.simTime * speed * 2.5) * 0.5;
        n.rig.leftLeg.rotation.x = swing;
        n.rig.rightLeg.rotation.x = -swing;
        n.rig.leftArm.rotation.x = -swing * 0.6;
        n.rig.rightArm.rotation.x = swing * 0.6;
      } else {
        n.rig.leftLeg.rotation.x = 0;
        n.rig.rightLeg.rotation.x = 0;
      }

      n.rig.root.position.set(n.x, n.y, n.z);
      n.rig.root.rotation.y = n.rotY;
    }

    this.nearbyGreeting = activeGreeting;
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.PARTICLE_COUNT; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat.makeScale(0, 0, 0);
        this.particleInst.setMatrixAt(i, _mat);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _v1.set(p.x, p.y, p.z);
      _scale.setScalar(s);
      _mat.compose(_v1, _quat.identity(), _scale);
      this.particleInst.setMatrixAt(i, _mat);
      this.particleInst.setColorAt(i, _color.setHex(p.color));
    }
    if (anyChanged) {
      this.particleInst.instanceMatrix.needsUpdate = true;
      if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private updatePlacedFlashes(dt: number): void {
    for (const p of this.placedEntities) {
      if (p.flashTimer > 0) {
        p.flashTimer -= dt;
        const s = p.flashTimer > 0 ? 1.03 : 1.0;
        p.mesh.scale.setScalar(s);
      }
    }
  }

  private getEntityWireAnchor(ent: PlacedEntity, out: THREE.Vector3): THREE.Vector3 {
    const localAnchor = ent.mesh.userData.wireAnchor as THREE.Vector3 | undefined;
    if (localAnchor) {
      out.copy(localAnchor);
      ent.mesh.updateMatrixWorld(true);
      return ent.mesh.localToWorld(out);
    }
    return out.set(ent.collider.x, ent.collider.y + ent.collider.halfH, ent.collider.z);
  }

  private rebuildWireMeshes(): void {
    while (this.wireLinesGroup.children.length > 0) {
      const child = this.wireLinesGroup.children.pop()!;
      if (child instanceof THREE.Line) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();
    for (const w of this.wires) {
      const src = this.placedEntities.find((p) => p.id === w.sourceId);
      const dst = this.placedEntities.find((p) => p.id === w.targetId);
      if (!src || !dst) continue;
      this.getEntityWireAnchor(src, a);
      this.getEntityWireAnchor(dst, b);
      mid.addVectors(a, b).multiplyScalar(0.5);
      mid.y = Math.max(a.y, b.y) + 0.35;
      const geo = new THREE.BufferGeometry().setFromPoints([a.clone(), mid.clone(), b.clone()]);
      const mat = new THREE.LineBasicMaterial({
        color: src.logicActive ? 0x22c55e : 0x38bdf8,
      });
      this.wireLinesGroup.add(new THREE.Line(geo, mat));
    }
  }

  private rebuildWeldMeshes(): void {
    while (this.weldLinesGroup.children.length > 0) {
      const child = this.weldLinesGroup.children.pop()!;
      if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();
    for (const w of this.welds) {
      const entA = this.placedEntities.find((p) => p.id === w.aId);
      const entB = this.placedEntities.find((p) => p.id === w.bId);
      if (!entA || !entB) continue;
      a.set(entA.collider.x, entA.collider.y + entA.collider.halfH, entA.collider.z);
      b.set(entB.collider.x, entB.collider.y + entB.collider.halfH, entB.collider.z);
      const geo = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
      const mat = new THREE.LineBasicMaterial({ color: 0xf97316 });
      this.weldLinesGroup.add(new THREE.Line(geo, mat));

      mid.addVectors(a, b).multiplyScalar(0.5);
      const node = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xfdba74 })
      );
      node.position.copy(mid);
      this.weldLinesGroup.add(node);
    }
  }

  private moveAssembly(rootEnt: PlacedEntity, nx: number, ny: number, nz: number): void {
    const dx = nx - rootEnt.collider.x;
    const dy = ny - rootEnt.collider.y;
    const dz = nz - rootEnt.collider.z;
    if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5 && Math.abs(dz) < 1e-5) return;
    const comp = getWeldedComponent(rootEnt.id, this.welds);
    let touchesLinks = false;
    for (const p of this.placedEntities) {
      if (!comp.has(p.id)) continue;
      p.collider.x += dx;
      p.collider.y += dy;
      p.collider.z += dz;
      p.mesh.position.set(p.collider.x, p.collider.y, p.collider.z);
      if (!touchesLinks) {
        touchesLinks =
          this.wires.some((w) => w.sourceId === p.id || w.targetId === p.id) ||
          this.welds.some((w) => w.aId === p.id || w.bId === p.id);
      }
    }
    if (touchesLinks) {
      this.rebuildWireMeshes();
      this.rebuildWeldMeshes();
    }
  }

  private rotateAssembly(rootEnt: PlacedEntity, deltaYaw: number, deltaPitch = 0): void {
    const pivotX = rootEnt.collider.x;
    const pivotZ = rootEnt.collider.z;
    const comp = getWeldedComponent(rootEnt.id, this.welds);
    for (const p of this.placedEntities) {
      if (!comp.has(p.id)) continue;
      if (p.id !== rootEnt.id) {
        const rel = rotateOffsetXZ(p.collider.x - pivotX, p.collider.z - pivotZ, deltaYaw);
        p.collider.x = pivotX + rel.dx;
        p.collider.z = pivotZ + rel.dz;
        p.mesh.position.set(p.collider.x, p.collider.y, p.collider.z);
      }
      p.collider.rotY = normalizeAngle(p.collider.rotY + deltaYaw);
      p.rotX = normalizeAngle(p.rotX + deltaPitch);
      p.mesh.rotation.y = p.collider.rotY;
      p.mesh.rotation.x = p.rotX;
    }
    this.rebuildWireMeshes();
    this.rebuildWeldMeshes();
  }

  private updateGravityGunAndPhysics(dt: number): void {
    // 1. Update actively held Gravity Gun target & tractor beam
    if (this.gravHeldId) {
      const held = this.placedEntities.find((p) => p.id === this.gravHeldId);
      if (!held) {
        this.gravHeldId = null;
        this.gravBeamLine.visible = false;
      } else {
        const dir = _v2
          .set(0, 0, -1)
          .applyEuler(new THREE.Euler(-this.camPitch * 0.72, this.camYaw, 0, 'YXZ'))
          .normalize();
        const targetX = this.camera.position.x + dir.x * (this.gravHoldDist + 4.5);
        const targetZ = this.camera.position.z + dir.z * (this.gravHoldDist + 4.5);
        const minY = groundHeightAt(targetX, targetZ);
        const targetY = Math.max(
          minY,
          this.camera.position.y + dir.y * (this.gravHoldDist + 4.5) - held.collider.halfH * 0.7
        );

        const lerpRate = 1 - Math.exp(-15 * dt);
        const nx = THREE.MathUtils.lerp(held.collider.x, targetX, lerpRate);
        const ny = THREE.MathUtils.lerp(held.collider.y, targetY, lerpRate);
        const nz = THREE.MathUtils.lerp(held.collider.z, targetZ, lerpRate);

        this.gravVel.set(
          (nx - this.gravPrevPos.x) / Math.max(0.005, dt),
          (ny - this.gravPrevPos.y) / Math.max(0.005, dt),
          (nz - this.gravPrevPos.z) / Math.max(0.005, dt)
        );
        this.gravPrevPos.set(nx, ny, nz);

        this.moveAssembly(held, nx, ny, nz);

        this.playerRig.muzzlePoint.updateMatrixWorld(true);
        this.playerRig.muzzlePoint.getWorldPosition(_v1);
        const posAttr = this.gravBeamLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
        posAttr.setXYZ(1, held.collider.x, held.collider.y + held.collider.halfH, held.collider.z);
        posAttr.needsUpdate = true;
        this.gravBeamLine.visible = true;
      }
    } else {
      this.gravBeamLine.visible = false;
    }

    // 2. Step unfrozen single objects & welded assemblies under gravity + propulsion
    const visited = new Set<string>();
    for (const root of this.placedEntities) {
      if (visited.has(root.id)) continue;
      const compIds = getWeldedComponent(root.id, this.welds);
      for (const id of compIds) visited.add(id);

      if (this.gravHeldId && compIds.has(this.gravHeldId)) continue;

      const members = this.placedEntities.filter((p) => compIds.has(p.id));
      const anyUnfrozen = members.some((m) => !m.frozen);
      if (!anyUnfrozen) continue;

      // Thruster & Rotor propulsion summed across the welded assembly
      let thrustX = 0;
      let thrustZ = 0;
      let liftCount = 0;
      for (const m of members) {
        if (m.typeId === 'logic_thruster' && m.logicActive) {
          thrustX += Math.sin(m.collider.rotY) * 26;
          thrustZ += Math.cos(m.collider.rotY) * 26;
        }
        if (m.typeId === 'logic_rotor' && m.logicActive) {
          liftCount++;
        }
      }

      root.vx += thrustX * dt;
      root.vz += thrustZ * dt;
      if (liftCount > 0) {
        root.vy += 29 * Math.min(2, liftCount) * dt;
        root.vy = Math.min(8.5, root.vy);
      }

      // Find minimum clearance above ground or frozen platforms beneath any member
      let minDropClearance = Infinity;
      for (const m of members) {
        let restY = groundHeightAt(m.collider.x, m.collider.z);
        for (const other of this.placedEntities) {
          if (compIds.has(other.id)) continue;
          if (!other.collider.isPlatform) continue;
          const topY = other.collider.y + other.collider.halfH * 2;
          if (
            m.collider.y + 0.35 >= topY &&
            resolveCircleVsObb(m.collider.x, m.collider.z, 0.25, other.collider)
          ) {
            restY = Math.max(restY, topY);
          }
        }
        minDropClearance = Math.min(minDropClearance, m.collider.y - restY);
      }
      if (!Number.isFinite(minDropClearance)) minDropClearance = 0;

      const body = {
        x: root.collider.x,
        y: root.collider.y,
        z: root.collider.z,
        vx: root.vx,
        vy: root.vy,
        vz: root.vz,
      };
      const supportY = root.collider.y - minDropClearance;
      const hadImpact = stepFallingBody(body, supportY, dt);
      if (body.y > 28) {
        body.y = 28;
        body.vy = Math.min(0, body.vy);
      }
      root.vx = body.vx;
      root.vy = body.vy;
      root.vz = body.vz;

      // Sync velocity & apply movement to entire welded assembly
      for (const m of members) {
        m.vx = root.vx;
        m.vy = root.vy;
        m.vz = root.vz;
      }
      const stepDx = body.x - root.collider.x;
      const stepDy = body.y - root.collider.y;
      const stepDz = body.z - root.collider.z;
      this.moveAssembly(root, body.x, body.y, body.z);

      if (!this.inVehicleId && (Math.abs(stepDx) > 1e-4 || Math.abs(stepDy) > 1e-4 || Math.abs(stepDz) > 1e-4)) {
        for (const m of members) {
          if (!m.collider.isPlatform) continue;
          const topY = m.collider.y + m.collider.halfH * 2;
          if (
            Math.abs(this.playerY - (topY - stepDy)) < 0.75 &&
            resolveCircleVsObb(this.playerX, this.playerZ, 0.35, m.collider)
          ) {
            this.playerX += stepDx;
            this.playerZ += stepDz;
            this.playerY = Math.max(this.playerY, topY);
            break;
          }
        }
      }

      if (hadImpact) {
        this.sound.playHit();
        this.spawnParticles(body.x, body.y + 0.3, body.z, 0x94a3b8, 6, 3.0);
      }

      // Fast-moving thrown/propelled objects knock & damage zombies!
      const speed = Math.hypot(root.vx, root.vy, root.vz);
      if (speed > 5.5) {
        for (const m of members) {
          for (const z of this.zombies) {
            if (z.koTimer > 0) continue;
            const d = Math.hypot(z.x - m.collider.x, z.z - m.collider.z);
            if (d < Math.max(m.collider.halfW, m.collider.halfD) + 1.0 && Math.abs(z.y - m.collider.y) < 2.6) {
              this.damageZombie(z, Math.round(speed * 2.4));
              z.x += (root.vx / speed) * 1.1;
              z.z += (root.vz / speed) * 1.1;
            }
          }
        }
      }
    }
  }

  private updateLogicAndActuators(dt: number): void {
    // 1. Step 3-second momentary buttons & find aimed/nearby switch for [E] / Touch interact
    let anyButtonReleased = false;
    for (const ent of this.placedEntities) {
      if (ent.typeId === 'logic_button') {
        const state = { active: ent.logicActive, timer: ent.buttonTimer };
        const released = stepButtonTimer(state, dt);
        ent.logicActive = state.active;
        ent.buttonTimer = state.timer;
        if (released) {
          anyButtonReleased = true;
          this.sound.playLogicClick(false);
        }
      }
    }
    if (anyButtonReleased) {
      this.rebuildWireMeshes();
    }

    // Detect aimed or nearby lever/button when not driving
    let nextInteractId: string | null = null;
    let nextInteractLabel: string | null = null;
    if (!this.inVehicleId && !this.buildMode) {
      let picked = this.findAimedPlacedEntity((p) => isLogicSourceType(p.typeId), 0.22, 13);
      if (!picked) {
        let bestDist = 7.2;
        for (const p of this.placedEntities) {
          if (!isLogicSourceType(p.typeId)) continue;
          const d = Math.hypot(p.collider.x - this.playerX, p.collider.z - this.playerZ);
          if (d < bestDist && Math.abs(p.collider.y - this.playerY) < 3.0) {
            bestDist = d;
            picked = p;
          }
        }
      }
      if (picked) {
        nextInteractId = picked.id;
        if (picked.typeId === 'logic_lever') {
          nextInteractLabel = picked.logicActive ? 'Выключить рычаг [E]' : 'Включить рычаг [E]';
        } else {
          nextInteractLabel = picked.logicActive
            ? `Кнопка: ${Math.max(1, Math.ceil(picked.buttonTimer))}с`
            : 'Нажать кнопку 3с [E]';
        }
      }
    }
    this.interactLogicTargetId = nextInteractId;
    this.interactLogicLabel = nextInteractLabel;

    // 2. Evaluate all wired signals
    const signals = computeLogicSignalMap(this.placedEntities, this.wires);

    const setLed = (ent: PlacedEntity, on: boolean) => {
      const led = ent.mesh.userData.statusLed as THREE.Mesh | undefined;
      if (!led) return;
      const mat = led.material as THREE.MeshStandardMaterial;
      const hex = on ? 0x22c55e : 0xef4444;
      mat.color.setHex(hex);
      mat.emissive.setHex(hex);
    };

    // 3. Animate switches, doors, thrusters, helicopter rotors, and pistons
    for (const ent of this.placedEntities) {
      const kind = BUILDABLE_CATALOG[ent.typeId].logicKind;
      if (!kind) continue;

      if (kind === 'lever') {
        ent.animProgress = THREE.MathUtils.damp(ent.animProgress, ent.logicActive ? 1 : 0, 12, dt);
        const pivot = ent.mesh.userData.leverPivot as THREE.Group | undefined;
        if (pivot) pivot.rotation.x = -0.58 + ent.animProgress * 1.16;
        setLed(ent, ent.logicActive);
        continue;
      }

      if (kind === 'button') {
        ent.animProgress = THREE.MathUtils.damp(ent.animProgress, ent.logicActive ? 1 : 0, 16, dt);
        const cap = ent.mesh.userData.buttonCap as THREE.Mesh | undefined;
        if (cap) {
          cap.position.y = 0.56 - ent.animProgress * 0.12;
          const capMat = cap.material as THREE.MeshStandardMaterial;
          capMat.color.setHex(ent.logicActive ? 0x22c55e : 0xef4444);
          capMat.emissive.setHex(ent.logicActive ? 0x16a34a : 0xb91c1c);
        }
        setLed(ent, ent.logicActive);
        continue;
      }

      const powered = signals.get(ent.id) ?? false;

      if (kind === 'door') {
        if (powered !== ent.logicActive) {
          ent.logicActive = powered;
          this.sound.playDoorSlide();
        }
        ent.animProgress = THREE.MathUtils.damp(ent.animProgress, powered ? 1 : 0, 7, dt);
        const pivot = ent.mesh.userData.doorPivot as THREE.Group | undefined;
        if (pivot) {
          pivot.rotation.y = -ent.animProgress * Math.PI * 0.52;
        }
        const slide = ent.mesh.userData.doorSlide as THREE.Group | undefined;
        if (slide) {
          const closedY = (ent.mesh.userData.doorClosedY as number) || 1.23;
          slide.position.y = closedY + ent.animProgress * 1.95;
          slide.scale.y = Math.max(0.16, 1 - ent.animProgress * 0.75);
        }
        ent.collider.isOpen = ent.animProgress > 0.55;
        setLed(ent, powered);
      } else if (kind === 'thruster') {
        ent.logicActive = powered;
        const glow = ent.mesh.userData.nozzleGlow as THREE.Mesh | undefined;
        if (glow) {
          const mat = glow.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = powered ? 1.8 : 0.1;
          mat.color.setHex(powered ? 0x38bdf8 : 0x64748b);
        }
        if (powered) {
          const fx = Math.sin(ent.collider.rotY);
          const fz = Math.cos(ent.collider.rotY);
          if (Math.random() < 0.65) {
            this.spawnParticles(
              ent.collider.x - fx * 0.9,
              ent.collider.y + 0.55,
              ent.collider.z - fz * 0.9,
              0xf97316,
              2,
              4.2
            );
          }
          const pushRadius = 4.4;
          const pDist = Math.hypot(this.playerX - ent.collider.x, this.playerZ - ent.collider.z);
          if (!this.inVehicleId && pDist < pushRadius && Math.abs(this.playerY - ent.collider.y) < 2.6) {
            this.playerX += fx * 15 * dt;
            this.playerZ += fz * 15 * dt;
          } else if (this.inVehicleId) {
            const veh = this.vehicles.find((v) => v.id === this.inVehicleId);
            if (veh && Math.hypot(veh.x - ent.collider.x, veh.z - ent.collider.z) < 5.2) {
              veh.x += fx * 18 * dt;
              veh.z += fz * 18 * dt;
            }
          }
          for (const z of this.zombies) {
            if (z.koTimer <= 0 && Math.hypot(z.x - ent.collider.x, z.z - ent.collider.z) < pushRadius) {
              z.x += fx * 16 * dt;
              z.z += fz * 16 * dt;
            }
          }
          for (const n of this.npcs) {
            if (Math.hypot(n.x - ent.collider.x, n.z - ent.collider.z) < pushRadius) {
              n.x += fx * 14 * dt;
              n.z += fz * 14 * dt;
            }
          }
        }
      } else if (kind === 'rotor') {
        ent.logicActive = powered;
        ent.animProgress = THREE.MathUtils.damp(ent.animProgress, powered ? 1 : 0, 5, dt);
        const spin = ent.mesh.userData.rotorSpin as THREE.Group | undefined;
        if (spin) {
          spin.rotation.y += ent.animProgress * 22 * dt;
        }
        setLed(ent, powered);
        if (powered) {
          if (Math.random() < 0.45) {
            this.spawnParticles(
              ent.collider.x + (Math.random() - 0.5) * 2.2,
              ent.collider.y + 0.85,
              ent.collider.z + (Math.random() - 0.5) * 2.2,
              0x38bdf8,
              1,
              2.6
            );
          }
          const rDist = Math.hypot(this.playerX - ent.collider.x, this.playerZ - ent.collider.z);
          if (
            !this.inVehicleId &&
            rDist < 3.4 &&
            this.playerY >= ent.collider.y - 0.5 &&
            this.playerY < ent.collider.y + 14
          ) {
            this.playerVy = Math.min(9.5, Math.max(this.playerVy + 34 * dt, 5.2));
            this.playerGrounded = false;
          }
          for (const z of this.zombies) {
            if (z.koTimer <= 0 && Math.hypot(z.x - ent.collider.x, z.z - ent.collider.z) < 3.0) {
              z.y = Math.max(z.y, ent.collider.y + 1.4 + Math.sin(this.simTime * 6) * 0.4);
            }
          }
        }
      } else if (kind === 'piston') {
        if (powered !== ent.logicActive) {
          ent.logicActive = powered;
          this.sound.playPiston();
        }
        ent.animProgress = THREE.MathUtils.damp(ent.animProgress, powered ? 1 : 0, 10, dt);
        const head = ent.mesh.userData.pistonHead as THREE.Group | undefined;
        if (head) {
          head.position.z = 0.45 + ent.animProgress * 2.1;
        }
        setLed(ent, powered);

        // Extended piston head physically pushes entities forward along +Z
        if (ent.animProgress > 0.12) {
          const fx = Math.sin(ent.collider.rotY);
          const fz = Math.cos(ent.collider.rotY);
          const reach = 0.65 + ent.animProgress * 2.15;
          const px = ent.collider.x + fx * reach;
          const pz = ent.collider.z + fz * reach;
          const pushForce = powered ? 18 * dt : 0;

          const pushEnt = (ex: number, ez: number, rad: number): { dx: number; dz: number } | null => {
            const d = Math.hypot(ex - px, ez - pz);
            if (d < rad) {
              return { dx: fx * Math.max(rad - d, pushForce), dz: fz * Math.max(rad - d, pushForce) };
            }
            return null;
          };

          if (!this.inVehicleId && Math.abs(this.playerY - ent.collider.y) < 2.2) {
            const pPush = pushEnt(this.playerX, this.playerZ, 1.35);
            if (pPush) {
              this.playerX += pPush.dx;
              this.playerZ += pPush.dz;
            }
          }
          for (const v of this.vehicles) {
            const vPush = pushEnt(v.x, v.z, 2.2);
            if (vPush) {
              v.x += vPush.dx;
              v.z += vPush.dz;
            }
          }
          for (const z of this.zombies) {
            if (z.koTimer > 0) continue;
            const zPush = pushEnt(z.x, z.z, 1.3);
            if (zPush) {
              z.x += zPush.dx;
              z.z += zPush.dz;
            }
          }
          for (const n of this.npcs) {
            const nPush = pushEnt(n.x, n.z, 1.3);
            if (nPush) {
              n.x += nPush.dx;
              n.z += nPush.dz;
            }
          }
        }
      }
    }
  }

  private updateGameplayCamera(dt: number): void {
    const targetDist = this.inTrain
      ? 14.5
      : this.inVehicleId
        ? 10.2
        : this.inDraisineId
          ? 9.0
          : this.camDist;
    const targetY = this.inTrain
      ? this.playerY + 2.5
      : this.inVehicleId || this.inDraisineId
        ? this.playerY + 1.65
        : this.playerY + 2.05;
    const shoulder = this.inVehicleId || this.inDraisineId || this.inTrain ? 0 : 0.68;
    const shX = Math.cos(this.camYaw) * shoulder;
    const shZ = -Math.sin(this.camYaw) * shoulder;

    _v1.set(this.playerX + shX, targetY, this.playerZ + shZ);
    this.camTarget.lerp(_v1, 1 - Math.exp(-16 * dt));

    const horiz = Math.cos(this.camPitch) * targetDist;
    const vert = Math.sin(this.camPitch) * targetDist;
    const desiredX = this.camTarget.x + Math.sin(this.camYaw) * horiz;
    const desiredZ = this.camTarget.z + Math.cos(this.camYaw) * horiz;
    const desiredY = Math.max(groundHeightAt(desiredX, desiredZ) + 0.7, this.camTarget.y + vert);

    _v2.set(desiredX, desiredY, desiredZ);

    // Wall pull-in raycast against static buildings
    if (this.raycastBlockers.length > 0 && !this.inTrain) {
      _v3.copy(_v2).sub(this.camTarget);
      const len = _v3.length();
      if (len > 0.2) {
        _raycaster.set(this.camTarget, _v3.normalize());
        _raycaster.far = len;
        const hits = _raycaster.intersectObjects(this.raycastBlockers, true);
        _raycaster.far = Infinity;
        if (hits.length > 0) {
          _v2.copy(this.camTarget).addScaledVector(_v3, Math.max(1.5, hits[0].distance - 0.5));
        }
      }
    }

    this.camPos.lerp(_v2, 1 - Math.exp(-14 * dt));
    this.camera.position.copy(this.camPos);

    if (this.trauma > 0.01) {
      const shake = this.trauma * this.trauma * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }

    this.camera.lookAt(this.camTarget);
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 95) return;
    this.lastHudEmit = now;

    const veh = this.inVehicleId ? this.vehicles.find((v) => v.id === this.inVehicleId) : null;
    const nearVeh =
      !this.inVehicleId && !this.inDraisineId && !this.inTrain
        ? this.findNearestEnterableVehicle()
        : null;
    const repairVeh =
      !this.inVehicleId && !this.inDraisineId && !this.inTrain
        ? this.findNearestRepairableVehicle()
        : null;
    const activeDr = this.inDraisineId
      ? this.draisines.find((d) => d.id === this.inDraisineId) ?? null
      : null;
    const nearDr =
      !this.inVehicleId && !this.inDraisineId && !this.inTrain
        ? this.findNearestEnterableDraisine()
        : null;
    const hitchable = veh && !veh.attachedTrailerId ? this.findHitchableTrailer(veh) : null;
    const signals = getTrafficLightState(this.simTime);

    this.onHudUpdate({
      phase: this.phase,
      hp: Math.round(this.playerHp),
      maxHp: this.playerMaxHp,
      score: Math.round(this.score),
      zombiesEliminated: this.zombiesEliminated,
      structuresBuilt: this.structuresBuilt,
      structuresDestroyed: this.structuresDestroyed,
      placedCount: this.placedEntities.length,
      timeSurvived: Math.round(this.timeSurvived),
      buildMode: this.buildMode,
      buildCategory: this.buildCategory,
      houseSubCategory: this.houseSubCategory,
      buildTool: this.buildTool,
      selectedBuildable: this.selectedBuildable,
      selectedSpawnVehicle: this.selectedSpawnVehicle,
      selectedHuman: this.selectedHuman,
      selectedZombie: this.selectedZombie,
      selectedPlacedId: this.selectedPlacedId,
      wiringSourceId: this.wiringSourceId,
      wireTargetPrompt: this.wireTargetPrompt,
      interactLogicLabel: this.interactLogicLabel,
      logicWireCount: this.wires.length,
      handheldTool: this.handheldTool,
      allFrozen: this.allFrozen,
      gravHeldId: this.gravHeldId,
      gravHeldName: this.gravHeldId
        ? BUILDABLE_CATALOG[
            this.placedEntities.find((p) => p.id === this.gravHeldId)?.typeId ?? 'wall_wood'
          ].name
        : null,
      gravAimedName: this.gravAimedName,
      gravAimedFrozen: this.gravAimedFrozen,
      weldSourceId: this.weldSourceId,
      weldPrompt: this.weldPrompt,
      weldCount: this.welds.length,
      activeTurrets: this.turrets.filter((t) => t.active).length,
      turretMode: this.turretMode,
      armButtonFlash: this.armButtonAnim,
      inVehicleId: this.inVehicleId,
      vehicleName: veh ? VEHICLE_CATALOG[veh.defId].name : null,
      vehicleSpeedKmh: veh ? Math.round(Math.abs(veh.speed) * 3.6) : 0,
      vehicleHp: veh ? Math.round(veh.hp) : 0,
      vehicleMaxHp: veh ? veh.maxHp : 100,
      vehicleWrecked: Boolean(veh?.wrecked),
      canRepairVehicleName: repairVeh ? VEHICLE_CATALOG[repairVeh.defId].name : null,
      trafficSignalNs: signals.ns,
      trafficSignalEw: signals.ew,
      hasTrailerAttached: Boolean(veh?.attachedTrailerId),
      canEnterVehicleName: nearVeh ? VEHICLE_CATALOG[nearVeh.defId].name : null,
      canHitchTrailer: Boolean(hitchable),
      canDetachTrailer: Boolean(veh?.attachedTrailerId),
      trainAtStation: this.train.atStation,
      trainWaitSeconds: Math.ceil(this.train.stationWaitTimer),
      trainDoorsOpen: this.train.doorsOpen,
      inTrain: this.inTrain,
      canBoardTrain: this.canBoardTrain,
      inDraisineId: this.inDraisineId,
      draisineSpeedKmh: activeDr ? Math.round(activeDr.speed * 3.6) : 0,
      draisineBranch: activeDr ? activeDr.branch : null,
      canEnterDraisineName: nearDr ? nearDr.name : null,
      crossingAutoMode: this.crossingState.autoMode,
      crossingBarriersClosed: this.crossingState.barrierAnim > 0.25,
      crossingBellOn: this.crossingState.bellOn,
      switchToRusty: this.switchToRusty,
      nearBoothControlLabel: this.nearBoothControlLabel,
      fps: Math.round(this.fps),
      frameTimeMs: Math.round(this.frameTimeMs * 10) / 10,
      playerX: Math.round(this.playerX * 10) / 10,
      playerY: Math.round(this.playerY * 10) / 10,
      playerZ: Math.round(this.playerZ * 10) / 10,
      npcCount: this.npcs.length,
      zombieCount: this.zombies.length,
      drawCalls: this.renderer ? this.renderer.info.render.calls : 0,
      muted: this.sound.muted,
      quality: this.quality,
      nearbyNpcGreeting: this.nearbyGreeting,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    for (const fn of this.cleanupFns) fn();
    this.mats.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
