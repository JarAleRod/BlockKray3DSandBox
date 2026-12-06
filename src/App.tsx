import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { Overlays } from './components/Overlays';
import { TouchControls } from './components/TouchControls';
import { SandboxGameEngine } from './game/engine';
import {
  DEFAULT_OPTIONS,
  loadGameOptions,
  saveGameOptions,
  type GameOptions,
} from './game/settings';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: 100,
  maxHp: 100,
  score: 0,
  zombiesEliminated: 0,
  structuresBuilt: 0,
  structuresDestroyed: 0,
  placedCount: 0,
  timeSurvived: 0,
  buildMode: false,
  buildCategory: 'house',
  houseSubCategory: 'wall',
  buildTool: 'place',
  selectedBuildable: 'wall_wood',
  selectedSpawnVehicle: 'vaz2109',
  selectedHuman: 'villager',
  selectedZombie: 'walker',
  selectedPlacedId: null,
  wiringSourceId: null,
  wireTargetPrompt: null,
  interactLogicLabel: null,
  logicWireCount: 0,
  handheldTool: 'blaster',
  allFrozen: true,
  gravHeldId: null,
  gravHeldName: null,
  gravAimedName: null,
  gravAimedFrozen: null,
  weldSourceId: null,
  weldPrompt: null,
  weldCount: 0,
  activeTurrets: 0,
  turretMode: 'auto',
  armButtonFlash: 0,
  inVehicleId: null,
  vehicleName: null,
  vehicleSpeedKmh: 0,
  vehicleHp: 0,
  vehicleMaxHp: 100,
  vehicleWrecked: false,
  canRepairVehicleName: null,
  trafficSignalNs: 'green',
  trafficSignalEw: 'red',
  hasTrailerAttached: false,
  canEnterVehicleName: null,
  canHitchTrailer: false,
  canDetachTrailer: false,
  trainAtStation: 'village',
  trainWaitSeconds: 30,
  trainDoorsOpen: true,
  inTrain: false,
  canBoardTrain: false,
  inDraisineId: null,
  draisineSpeedKmh: 0,
  draisineBranch: null,
  canEnterDraisineName: null,
  crossingAutoMode: true,
  crossingBarriersClosed: false,
  crossingBellOn: false,
  switchToRusty: false,
  nearBoothControlLabel: null,
  fps: 60,
  frameTimeMs: 16.6,
  playerX: 0,
  playerY: 0,
  playerZ: 14,
  npcCount: 5,
  zombieCount: 0,
  drawCalls: 0,
  muted: false,
  quality: 'eco',
  nearbyNpcGreeting: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SandboxGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [options, setOptions] = useState<GameOptions>(() => loadGameOptions());

  const handleUpdateOptions = useCallback((next: GameOptions) => {
    setOptions(next);
    saveGameOptions(next);
    engineRef.current?.setOptions(next);
  }, []);

  const handleCheatAction = useCallback(
    (action: 'heal' | 'repairAll' | 'tpVillage' | 'tpForest' | 'resetDefaults') => {
      if (action === 'heal') engineRef.current?.healFull();
      else if (action === 'repairAll') engineRef.current?.repairAllVehicles();
      else if (action === 'tpVillage') engineRef.current?.teleportTo('village');
      else if (action === 'tpForest') engineRef.current?.teleportTo('forest');
      else if (action === 'resetDefaults') {
        const fresh = structuredClone(DEFAULT_OPTIONS);
        fresh.lang = options.lang;
        handleUpdateOptions(fresh);
      }
    },
    [handleUpdateOptions, options.lang]
  );

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new SandboxGameEngine(el, (snap) => {
      setHud(snap);
    }, autostart);
    engineRef.current = engine;
    engine.setOptions(options);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#162230]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {hud.phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            options={options}
            onPause={() => engineRef.current?.setPhase('paused')}
            onRestart={() => engineRef.current?.restart()}
            onToggleMute={() => {
              const nextMuted = !hud.muted;
              handleUpdateOptions({
                ...options,
                audio: { ...options.audio, muted: nextMuted },
              });
            }}
            onSelectHandheldTool={(tool) => engineRef.current?.setHandheldTool(tool)}
            onToggleFreezeAll={() => engineRef.current?.toggleFreezeAll()}
            onSelectBuildCategory={(c) => engineRef.current?.setBuildCategory(c)}
            onSelectHouseSubCategory={(s) => engineRef.current?.setHouseSubCategory(s)}
            onSelectBuildTool={(t) => engineRef.current?.setBuildTool(t)}
            onSelectBuildable={(id) => engineRef.current?.setBuildableType(id)}
            onSelectSpawnVehicle={(id) => engineRef.current?.setSpawnVehicleType(id)}
            onSelectHuman={(id) => engineRef.current?.setHumanType(id)}
            onSelectZombie={(id) => engineRef.current?.setZombieType(id)}
            onClearAll={() => engineRef.current?.clearAllPlacedObjects()}
          />
          <TouchControls
            hud={hud}
            options={options}
            onMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
            onCameraDelta={(dx, dy) => engineRef.current?.addCameraDelta(dx, dy)}
            onFireHeld={(held) => engineRef.current?.setFireHeld(held)}
            onBuildAction={() => engineRef.current?.performBuildAction()}
            onRotate={() => engineRef.current?.rotateBuildPreview()}
            onJump={() => engineRef.current?.jump()}
            onArmButton={() => engineRef.current?.triggerArmButton()}
            onRecallTurrets={() => engineRef.current?.recallTurrets()}
            onToggleBuild={() => engineRef.current?.toggleBuildMode()}
            onInteract={() => engineRef.current?.interact()}
            onHitchToggle={() => engineRef.current?.hitchToggle()}
            onGravThrow={() => engineRef.current?.gravThrow()}
            onFreezeTarget={() => engineRef.current?.toggleFreezeTargeted()}
            onFreezeAll={() => engineRef.current?.toggleFreezeAll()}
            onGravDist={(delta) => engineRef.current?.gravAdjustDistance(delta)}
            onRepairVehicle={() => engineRef.current?.repairNearbyVehicle()}
          />
        </>
      )}

      <Overlays
        hud={hud}
        options={options}
        onUpdateOptions={handleUpdateOptions}
        onCheatAction={handleCheatAction}
        onStart={() => engineRef.current?.startGame()}
        onResume={() => engineRef.current?.setPhase('playing')}
        onRestart={() => engineRef.current?.restart()}
        onToTitle={() => engineRef.current?.setPhase('title')}
        onSelectQuality={(q) => {
          const next: GameOptions = {
            ...options,
            graphics: {
              ...options.graphics,
              renderScale: q === 'eco' ? 0.9 : 1.2,
              shadows: q === 'eco' ? 'low' : 'medium',
              viewDistance: q === 'eco' ? 240 : 300,
            },
          };
          handleUpdateOptions(next);
        }}
      />
    </main>
  );
}

