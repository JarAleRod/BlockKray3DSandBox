import React from 'react';
import { Cable, Flame, Lock, LockOpen, Magnet, Pause, RotateCw, TrainFront, Trash2, Volume2, VolumeX } from 'lucide-react';
import {
  HOUSE_DOOR_LIST,
  HOUSE_FLOOR_LIST,
  HOUSE_ROOF_LIST,
  HOUSE_WALL_LIST,
  LOGIC_LIST,
  NPC_LIST,
  PROP_LIST,
  SPAWNABLE_VEHICLE_LIST,
  ZOMBIE_LIST,
} from '../game/catalog';
import { getStrings } from '../game/i18n';
import type { GameOptions } from '../game/settings';
import type {
  BuildableDef,
  BuildableTypeId,
  BuildPaletteCategory,
  BuildTool,
  HandheldTool,
  HouseSubCategory,
  HudSnapshot,
  NpcArchetypeId,
  SpawnableVehicleId,
  ZombieArchetypeId,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  options: GameOptions;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onSelectHandheldTool: (tool: HandheldTool) => void;
  onToggleFreezeAll: () => void;
  onSelectBuildCategory: (cat: BuildPaletteCategory) => void;
  onSelectHouseSubCategory: (sub: HouseSubCategory) => void;
  onSelectBuildTool: (tool: BuildTool) => void;
  onSelectBuildable: (id: BuildableTypeId) => void;
  onSelectSpawnVehicle: (id: SpawnableVehicleId) => void;
  onSelectHuman: (id: NpcArchetypeId) => void;
  onSelectZombie: (id: ZombieArchetypeId) => void;
  onClearAll: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  options,
  onPause,
  onRestart,
  onToggleMute,
  onSelectHandheldTool,
  onToggleFreezeAll,
  onSelectBuildCategory,
  onSelectHouseSubCategory,
  onSelectBuildTool,
  onSelectBuildable,
  onSelectSpawnVehicle,
  onSelectHuman,
  onSelectZombie,
  onClearAll,
}) => {
  const s = getStrings(options.lang);
  const isEn = options.lang === 'en';

  const BUILD_CATEGORIES: { id: BuildPaletteCategory; label: string }[] = [
    { id: 'house', label: isEn ? 'Houses' : 'Дома' },
    { id: 'logic', label: isEn ? 'Logic' : 'Логика' },
    { id: 'props', label: isEn ? 'Yard' : 'Двор' },
    { id: 'vehicles', label: s.vehiclesTabLabel },
    { id: 'humans', label: isEn ? 'Humans (5)' : 'Люди (5)' },
    { id: 'zombies', label: isEn ? 'Zombies (5)' : 'Зомби (5)' },
  ];

  const HOUSE_SUB_TABS: { id: HouseSubCategory; label: string }[] = [
    { id: 'wall', label: isEn ? 'Walls (5)' : 'Стены (5)' },
    { id: 'door', label: isEn ? 'Doors (5)' : 'Двери (5)' },
    { id: 'floor', label: isEn ? 'Floors (4)' : 'Полы (4)' },
    { id: 'roof', label: isEn ? 'Roofs (4)' : 'Крыши (4)' },
  ];

  const BUILD_TOOLS: { id: BuildTool; label: string }[] = [
    { id: 'place', label: isEn ? 'Place' : 'Ставить' },
    { id: 'move', label: isEn ? 'Move' : 'Двигать' },
    { id: 'rotate', label: isEn ? 'Rotate' : 'Крутить' },
    { id: 'delete', label: isEn ? 'Delete' : 'Удалить' },
    { id: 'wire', label: isEn ? 'Wire' : 'Соединитель' },
    { id: 'weld', label: isEn ? 'Weld' : 'Сварка' },
    { id: 'gravgun', label: isEn ? 'GravGun' : 'Грави' },
  ];

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const isBlockCategory =
    hud.buildCategory === 'house' || hud.buildCategory === 'logic' || hud.buildCategory === 'props';

  const crosshairColor = !hud.buildMode
    ? hud.handheldTool === 'gravgun'
      ? hud.gravHeldId
        ? '#22d3ee'
        : '#f97316'
      : hud.handheldTool === 'weld'
        ? hud.weldSourceId
          ? '#fde047'
          : '#fb923c'
        : '#38bdf8'
    : hud.buildTool === 'wire'
      ? hud.wiringSourceId
        ? '#22d3ee'
        : '#facc15'
      : hud.buildTool === 'weld'
        ? hud.weldSourceId
          ? '#fde047'
          : '#fb923c'
        : hud.buildTool === 'gravgun'
          ? hud.gravHeldId
            ? '#22d3ee'
            : '#f97316'
          : hud.buildCategory === 'zombies'
            ? '#f43f5e'
            : hud.buildCategory === 'humans'
              ? '#38bdf8'
              : hud.buildCategory === 'logic'
                ? '#fbbf24'
                : '#34d399';

  const houseItems: BuildableDef[] =
    hud.houseSubCategory === 'wall'
      ? HOUSE_WALL_LIST
      : hud.houseSubCategory === 'door'
        ? HOUSE_DOOR_LIST
        : hud.houseSubCategory === 'floor'
          ? HOUSE_FLOOR_LIST
          : HOUSE_ROOF_LIST;

  const blockItems: BuildableDef[] =
    hud.buildCategory === 'house'
      ? houseItems
      : hud.buildCategory === 'logic'
        ? LOGIC_LIST
        : PROP_LIST;

  const hintText =
    hud.buildCategory === 'vehicles'
      ? isEn
        ? 'Pick car/trailer/draisine & click Spawn'
        : 'Выбери авто, прицеп или дрезину и поставь'
      : hud.buildCategory === 'humans'
        ? isEn
          ? 'Pick human & press Spawn'
          : 'Выбери человека и нажми «Создать»'
        : hud.buildCategory === 'zombies'
          ? isEn
            ? 'Pick zombie & press Spawn'
            : 'Выбери зомби и нажми «Создать»'
        : hud.buildTool === 'wire'
          ? hud.wireTargetPrompt ?? (isEn ? 'Aim at Lever/Button & click' : 'Наведи на Рычаг/Кнопку и кликни')
          : hud.buildTool === 'weld'
            ? hud.weldPrompt ?? (isEn ? 'Aim at object 1 to weld' : 'Наведи на объект 1 и кликни для сварки')
            : hud.buildTool === 'gravgun'
              ? hud.gravHeldName
                ? `${isEn ? 'Holding' : 'Грави-захват'}: ${hud.gravHeldName}`
                : hud.gravAimedName
                  ? `${hud.gravAimedName} (${hud.gravAimedFrozen ? (isEn ? 'Frozen' : 'Зафикс.') : isEn ? 'Free' : 'Свободен'})`
                  : isEn
                    ? 'Aim at block to grab or unfreeze'
                    : 'Наведи на объект, чтобы взять или открепить'
              : hud.buildTool === 'place'
                ? isEn
                  ? 'Aim & place'
                  : 'Наведи и ставь'
                : hud.selectedPlacedId
                  ? isEn
                    ? 'Object selected'
                    : 'Объект выбран'
                  : isEn
                    ? 'Aim at object'
                    : 'Наведи на объект';

  const trainStationLabel =
    hud.trainAtStation === 'village'
      ? s.trainVillageName
      : hud.trainAtStation === 'forest'
        ? s.trainForestName
        : s.trainEnRoute;

  return (
    <div className="fixed inset-0 pointer-events-none z-30">
      {/* Center Crosshair */}
      {options.hud.showCrosshair && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle
              cx="12"
              cy="12"
              r="3"
              fill={crosshairColor}
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <path
              d="M12 2v4M12 18v4M2 12h4M18 12h4"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {/* Top-Left Cluster: Vitality + Score + Handheld Tool Switcher + Vehicle/Tool Status */}
      <div className="pointer-events-auto absolute top-3 left-3 sm:top-4 sm:left-5 flex flex-col gap-1.5 max-w-[78vw] sm:max-w-md">
        <div
          className="px-2 sm:px-3 py-1 sm:py-2 rounded-xl border-2 border-slate-900 flex items-center gap-1.5 sm:gap-3 shadow-md self-start"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
        >
          <div>
            <div className="text-[9px] sm:text-[11px] font-bold tracking-wider uppercase text-slate-300">HP</div>
            <div className="font-mono-num text-sm sm:text-lg font-bold text-white leading-none">{hud.hp}</div>
          </div>
          <div className="w-12 sm:w-32 h-2.5 sm:h-3.5 bg-slate-800 rounded-md overflow-hidden border border-slate-950">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct > 45 ? '#22c55e' : hpPct > 20 ? '#f59e0b' : '#ef4444',
              }}
            />
          </div>
          <div className="pl-1.5 sm:pl-2 border-l border-slate-700">
            <div className="text-[9px] sm:text-[11px] font-bold tracking-wider uppercase text-slate-300">{s.score}</div>
            <div className="font-mono-num text-sm sm:text-lg font-bold text-amber-300 leading-none">
              {hud.score}
            </div>
          </div>
        </div>

        {/* Handheld Tool Selector (Blaster / Gravity Gun / Remote Welder) */}
        {!hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && !hud.buildMode && (
          <div
            data-testid="handheld-bar"
            className="flex items-center gap-1 p-1 rounded-xl border-2 border-slate-900 shadow-md self-start"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.85)' }}
          >
            <button
              type="button"
              data-testid="tool-blaster"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectHandheldTool('blaster')}
              className={`px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap transition-colors ${
                hud.handheldTool === 'blaster'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {isEn ? 'Blaster' : 'Бластер'} <span className="hidden sm:inline opacity-70">[1]</span>
            </button>
            <button
              type="button"
              data-testid="tool-gravgun"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectHandheldTool('gravgun')}
              className={`px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap transition-colors flex items-center gap-1 ${
                hud.handheldTool === 'gravgun'
                  ? 'bg-orange-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Magnet size={12} />
              <span>{isEn ? 'Grav' : 'Грави'}</span>
              <span className="hidden sm:inline opacity-70">[2]</span>
            </button>
            <button
              type="button"
              data-testid="tool-weld"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectHandheldTool('weld')}
              className={`px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold whitespace-nowrap transition-colors flex items-center gap-1 ${
                hud.handheldTool === 'weld'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Flame size={12} />
              <span>{isEn ? 'Weld' : 'Сварка'}</span>
              <span className="hidden sm:inline opacity-70">[3]</span>
              {hud.weldCount > 0 && (
                <span className="px-1 rounded bg-slate-950/75 text-amber-300 text-[9px] font-mono-num">
                  {hud.weldCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Gravity Gun Status Strip outside Build Mode */}
        {!hud.inVehicleId && !hud.inDraisineId && !hud.buildMode && hud.handheldTool === 'gravgun' && (
          <div
            data-testid="grav-status-strip"
            className="px-2.5 py-1.5 rounded-xl border-2 border-orange-500/70 text-[11px] sm:text-xs text-slate-100 font-semibold flex flex-wrap items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            <span className="text-orange-300">
              {hud.gravHeldName
                ? `Держу: ${hud.gravHeldName} [ПКМ/Q — заморозить, G — кинуть]`
                : hud.gravAimedName
                  ? `${hud.gravAimedName}: ${
                      hud.gravAimedFrozen
                        ? 'Заморожен [ПКМ/Q: Разморозить]'
                        : 'Свободен [ПКМ/Q: Заморозить]'
                    }`
                  : 'Наведи на объект: ПКМ/Q — заморозить / разморозить'}
            </span>
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onToggleFreezeAll}
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold flex items-center gap-1 border border-slate-950 ${
                hud.allFrozen ? 'bg-sky-400 text-slate-950' : 'bg-orange-400 text-slate-950'
              }`}
            >
              {hud.allFrozen ? <Lock size={11} /> : <LockOpen size={11} />}
              <span>Все: {hud.allFrozen ? 'ФИКС' : 'СВОБОДНЫ'}</span>
            </button>
          </div>
        )}

        {/* Remote Welder Status Strip outside Build Mode */}
        {!hud.inVehicleId && !hud.inDraisineId && !hud.buildMode && hud.handheldTool === 'weld' && (
          <div
            data-testid="weld-status-strip"
            className="px-2.5 py-1.5 rounded-xl border-2 border-amber-500/70 text-[11px] sm:text-xs text-amber-100 font-semibold flex items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            <span className="truncate">
              {hud.weldPrompt ?? 'Сварка: 1) Кликни объект на расстоянии → 2) Кликни второй'}
            </span>
            <span className="shrink-0 text-[10px] text-amber-300 font-bold">
              {hud.weldSourceId ? '2/2' : '1/2'}
            </span>
          </div>
        )}

        {/* Crossroads Traffic Signal Live Indicator */}
        {options.hud.showTrafficSignal && (
          <div
            data-testid="traffic-signal-indicator"
            className="px-2 sm:px-2.5 py-1 rounded-xl border-2 border-slate-900 text-[10px] sm:text-[11px] font-bold flex items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
          >
            <span className="text-slate-400 uppercase tracking-wider text-[9px]">
              {isEn ? 'Traffic:' : 'Светофор:'}
            </span>
            <span className="flex items-center gap-1 text-slate-200">
              {isEn ? 'N-S:' : 'С-Ю:'}
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block border border-slate-950 ${
                  hud.trafficSignalNs === 'green'
                    ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                    : hud.trafficSignalNs === 'yellow'
                      ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                      : 'bg-rose-500 shadow-[0_0_6px_#f43f5e]'
                }`}
              />
            </span>
            <span className="flex items-center gap-1 text-slate-200">
              {isEn ? 'E-W:' : 'З-В:'}
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block border border-slate-950 ${
                  hud.trafficSignalEw === 'green'
                    ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                    : hud.trafficSignalEw === 'yellow'
                      ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                      : 'bg-rose-500 shadow-[0_0_6px_#f43f5e]'
                }`}
              />
            </span>
          </div>
        )}

        {/* Riding Elektrichka Train Banner */}
        {hud.inTrain && (
          <div
            data-testid="train-riding-banner"
            className="px-3 py-1.5 rounded-xl border-2 border-emerald-500/80 text-xs sm:text-sm text-white font-semibold flex items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
          >
            <TrainFront size={15} className="text-emerald-400 shrink-0" />
            <span>{s.trainRidingLabel}</span>
            <span className="text-slate-400">·</span>
            <span className="text-amber-300 font-mono-num">
              {hud.trainAtStation
                ? `${trainStationLabel} (${hud.trainWaitSeconds}s)`
                : s.trainEnRoute}
            </span>
          </div>
        )}

        {/* Riding Electric Draisine Banner */}
        {hud.inDraisineId && (
          <div
            data-testid="draisine-riding-banner"
            className="px-3 py-1.5 rounded-xl border-2 border-amber-400/85 text-xs sm:text-sm text-white font-semibold flex flex-wrap items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
          >
            <span className="text-amber-300 font-bold">{s.draisineRidingLabel}</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num text-cyan-300">{hud.draisineSpeedKmh} км/ч</span>
            <span className="text-slate-400">·</span>
            <span className={hud.draisineBranch === 'rusty' ? 'text-orange-300' : 'text-emerald-300'}>
              {hud.draisineBranch === 'rusty' ? s.branchRustyLabel : s.branchMainLabel}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-[11px] text-slate-300">
              {hud.switchToRusty ? s.switchRustyLabel : s.switchMainLabel}
            </span>
          </div>
        )}

        {hud.inVehicleId && (
          <div
            className="px-3 py-1.5 rounded-xl border-2 border-slate-900 text-xs sm:text-sm text-white font-semibold flex items-center gap-2 self-start shadow-md"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            <span>{hud.vehicleName}</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num text-cyan-300">{hud.vehicleSpeedKmh} км/ч</span>
            <span className="text-slate-400">·</span>
            <span
              className={`font-mono-num font-bold ${
                hud.vehicleWrecked
                  ? 'text-rose-400'
                  : hud.vehicleHp < hud.vehicleMaxHp * 0.45
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {hud.vehicleWrecked ? (isEn ? 'WRECKED' : 'СЛОМАНА (0 HP)') : `HP ${hud.vehicleHp}/${hud.vehicleMaxHp}`}
            </span>
            {hud.hasTrailerAttached && (
              <>
                <span className="text-slate-400">·</span>
                <span className="text-amber-300">{isEn ? 'Trailer' : 'С прицепом'}</span>
              </>
            )}
          </div>
        )}

        {hud.nearbyNpcGreeting && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && !hud.buildMode && (
          <div
            className="max-w-xs px-3 py-1.5 rounded-xl border-2 border-slate-900 text-xs sm:text-sm text-amber-100 font-medium"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          >
            {hud.nearbyNpcGreeting}
          </div>
        )}
      </div>

      {/* Top-Right Compact Utility Buttons + Customizable FPS / Telemetry Panel */}
      <div className="pointer-events-auto absolute top-3 right-3 sm:top-4 sm:right-5 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Включить звук' : 'Выключить звук'}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 border-slate-900 flex items-center justify-center text-white hover:bg-slate-700 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
          >
            {hud.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button
            type="button"
            onClick={onRestart}
            aria-label="Перезапустить мир"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 border-slate-900 flex items-center justify-center text-white hover:bg-slate-700 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
          >
            <RotateCw size={17} />
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Пауза"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 border-slate-900 flex items-center justify-center text-white hover:bg-slate-700 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
          >
            <Pause size={17} />
          </button>
        </div>

        {options.hud.showFpsPanel && (
          <div
            data-testid="fps-telemetry"
            className="pointer-events-none px-2 py-1 rounded-lg border border-slate-800 text-[10px] font-mono-num text-slate-200 flex flex-col items-end gap-0.5 shadow"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)' }}
          >
            {(options.hud.telemetryFps || options.hud.telemetryFrameTime) && (
              <div className="flex items-center gap-1.5">
                {options.hud.telemetryFps && (
                  <span
                    className={`font-bold ${
                      hud.fps >= 50 ? 'text-emerald-400' : hud.fps >= 30 ? 'text-amber-300' : 'text-rose-400'
                    }`}
                  >
                    {hud.fps} FPS
                  </span>
                )}
                {options.hud.telemetryFrameTime && (
                  <span className="text-slate-400">{hud.frameTimeMs} ms</span>
                )}
              </div>
            )}
            {options.hud.telemetryCoords && (
              <div className="text-cyan-300">
                X:{hud.playerX} Y:{hud.playerY} Z:{hud.playerZ}
              </div>
            )}
            {options.hud.telemetryEntities && (
              <div className="text-slate-300">
                {isEn ? 'Blk' : 'Бл'}:{hud.placedCount} · NPC:{hud.npcCount} · Z:{hud.zombieCount}
              </div>
            )}
            {options.hud.telemetryTrain && (
              <div className="text-amber-300">
                🚆 {hud.trainAtStation ? `${trainStationLabel} ${hud.trainWaitSeconds}s` : s.trainEnRoute}
              </div>
            )}
            {options.cheats.debugInfo && (
              <div className="text-purple-300">DC: {hud.drawCalls}</div>
            )}
          </div>
        )}
      </div>

      {/* Build Mode Dock (Дома + Логика + Двор + 5 Люди + 5 Зомби) */}
      {hud.buildMode && (
        <div
          data-testid="build-palette"
          className="pointer-events-auto absolute top-[7.25rem] sm:top-16 left-1/2 -translate-x-1/2 w-[94vw] max-w-3xl rounded-2xl border-2 border-slate-900 p-2 shadow-xl flex flex-col gap-1.5"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          {/* Category Tabs + Clear All Button */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {BUILD_CATEGORIES.map((cat) => {
                const active = hud.buildCategory === cat.id;
                const activeCls =
                  cat.id === 'zombies'
                    ? 'bg-rose-400 text-slate-950'
                    : cat.id === 'humans'
                      ? 'bg-sky-400 text-slate-950'
                      : cat.id === 'logic'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-amber-300 text-slate-950';
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`build-cat-${cat.id}`}
                    onClick={() => onSelectBuildCategory(cat.id)}
                    className={`shrink-0 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition-colors ${
                      active ? activeCls : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-300 font-medium hidden md:inline truncate max-w-[190px]">
                {hintText}
              </span>
              <button
                type="button"
                data-testid="clear-all-btn"
                onClick={onClearAll}
                disabled={hud.placedCount === 0}
                className={`px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold flex items-center gap-1 whitespace-nowrap border border-slate-950 transition-colors cursor-pointer ${
                  hud.placedCount > 0
                    ? 'bg-rose-500 hover:bg-rose-400 text-white'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Trash2 size={12} />
                <span>{s.clearAllBtn}</span>
                {hud.placedCount > 0 && (
                  <span className="px-1 rounded bg-slate-950/60 text-[9px] font-mono-num">
                    {hud.placedCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Block Tools Row (Place / Move / Rotate / Delete / Connector / Welder / Gravity Gun) */}
          {isBlockCategory && (
            <>
              <div className="flex flex-wrap items-center gap-1">
                {BUILD_TOOLS.map((t) => {
                  const active = hud.buildTool === t.id;
                  const activeCls =
                    t.id === 'wire'
                      ? 'bg-cyan-400 text-slate-950'
                      : t.id === 'weld'
                        ? 'bg-amber-400 text-slate-950'
                        : t.id === 'gravgun'
                          ? 'bg-orange-400 text-slate-950'
                          : 'bg-emerald-400 text-slate-950';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`build-tool-${t.id}`}
                      onClick={() => onSelectBuildTool(t.id)}
                      className={`shrink-0 px-2 sm:px-2.5 py-1 rounded-lg text-[10.5px] sm:text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1 ${
                        active ? activeCls : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {t.id === 'wire' && <Cable size={12} />}
                      {t.id === 'weld' && <Flame size={12} />}
                      {t.id === 'gravgun' && <Magnet size={12} />}
                      {t.id === 'wire' ? (
                        <>
                          <span className="sm:hidden">Соедин.</span>
                          <span className="hidden sm:inline">Соединитель</span>
                        </>
                      ) : (
                        <span>{t.label}</span>
                      )}
                      {t.id === 'wire' && hud.logicWireCount > 0 && (
                        <span className="px-1 rounded bg-slate-950/75 text-cyan-300 text-[9px] font-mono-num">
                          {hud.logicWireCount}
                        </span>
                      )}
                      {t.id === 'weld' && hud.weldCount > 0 && (
                        <span className="px-1 rounded bg-slate-950/75 text-amber-300 text-[9px] font-mono-num">
                          {hud.weldCount}
                        </span>
                      )}
                    </button>
                  );
                })}
                <span className="ml-auto shrink-0 hidden md:inline px-2 py-0.5 rounded bg-slate-800/90 text-[10px] font-mono-num text-cyan-300">
                  Связей: {hud.logicWireCount} · Сварок: {hud.weldCount}
                </span>
              </div>

              {/* House Sub-Categories: Стены | Двери | Полы | Крыши */}
              {hud.buildCategory === 'house' && hud.buildTool === 'place' && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {HOUSE_SUB_TABS.map((sub) => {
                    const active = hud.houseSubCategory === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`house-sub-${sub.id}`}
                        onClick={() => onSelectHouseSubCategory(sub.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-emerald-300 text-slate-950'
                            : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Wire Tool Instruction Strip */}
              {hud.buildTool === 'wire' && (
                <div
                  data-testid="wire-tool-banner"
                  className="px-2.5 py-1.5 rounded-lg border border-cyan-500/60 bg-slate-950/75 text-[11px] sm:text-xs text-cyan-200 font-semibold flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {hud.wireTargetPrompt ?? 'В руке Соединитель: 1) Кликни на Рычаг/Кнопку → 2) Кликни на Дверь/Механизм'}
                  </span>
                  <span className="shrink-0 text-[10px] text-amber-300 font-bold">
                    {hud.wiringSourceId ? 'Шаг 2/2' : 'Шаг 1/2'}
                  </span>
                </div>
              )}

              {/* Weld Tool Instruction Strip */}
              {hud.buildTool === 'weld' && (
                <div
                  data-testid="weld-tool-banner"
                  className="px-2.5 py-1.5 rounded-lg border border-amber-500/60 bg-slate-950/75 text-[11px] sm:text-xs text-amber-200 font-semibold flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {hud.weldPrompt ?? 'Сварка на расстоянии: 1) Кликни на объект → 2) Кликни на второй'}
                  </span>
                  <span className="shrink-0 text-[10px] text-amber-300 font-bold">
                    {hud.weldSourceId ? 'Шаг 2/2' : 'Шаг 1/2'}
                  </span>
                </div>
              )}

              {/* Gravity Gun Instruction Strip */}
              {hud.buildTool === 'gravgun' && (
                <div
                  data-testid="grav-tool-banner"
                  className="px-2.5 py-1.5 rounded-lg border border-orange-500/60 bg-slate-950/75 text-[11px] sm:text-xs text-orange-200 font-semibold flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {hud.gravHeldName
                      ? `Держу: ${hud.gravHeldName} · R — крутить, G — кинуть, Q — фикс`
                      : hud.gravAimedName
                        ? `${hud.gravAimedName} (${hud.gravAimedFrozen ? 'Фикс' : 'Свободен'})`
                        : 'Грави-пушка: бери, крути, двигай, кидай и открепляй блоки'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleFreezeAll}
                    className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                      hud.allFrozen ? 'bg-sky-400 text-slate-950' : 'bg-orange-400 text-slate-950'
                    }`}
                  >
                    Все: {hud.allFrozen ? 'ФИКС' : 'СВОБ'}
                  </button>
                </div>
              )}

              {/* Block Item Picker */}
              {hud.buildTool === 'place' && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {blockItems.map((item) => {
                    const active = hud.selectedBuildable === item.id;
                    const swatch = `#${item.colorHex.toString(16).padStart(6, '0')}`;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`build-item-${item.id}`}
                        onClick={() => onSelectBuildable(item.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                          active
                            ? 'bg-amber-300 text-slate-950 border-slate-950'
                            : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-sm border border-slate-900 shrink-0"
                          style={{ backgroundColor: swatch }}
                        />
                        <span>{item.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Vehicles & Electric Draisine Spawner */}
          {hud.buildCategory === 'vehicles' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
              {SPAWNABLE_VEHICLE_LIST.map((veh) => {
                const active = hud.selectedSpawnVehicle === veh.id;
                const swatch = `#${veh.colorHex.toString(16).padStart(6, '0')}`;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    data-testid={`spawn-vehicle-${veh.id}`}
                    onClick={() => onSelectSpawnVehicle(veh.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? 'bg-amber-300 text-slate-950 border-slate-950'
                        : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-slate-900 shrink-0"
                      style={{ backgroundColor: swatch }}
                    />
                    <span>{isEn ? veh.shortEn : veh.shortRu}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 5 Human Types Spawner */}
          {hud.buildCategory === 'humans' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {NPC_LIST.map((human) => {
                const active = hud.selectedHuman === human.id;
                const swatch = `#${human.shirtColor.toString(16).padStart(6, '0')}`;
                return (
                  <button
                    key={human.id}
                    type="button"
                    data-testid={`spawn-human-${human.id}`}
                    onClick={() => onSelectHuman(human.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? 'bg-sky-300 text-slate-950 border-slate-950'
                        : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-slate-900 shrink-0"
                      style={{ backgroundColor: swatch }}
                    />
                    <span>{human.shortName}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 5 Zombie Types Spawner */}
          {hud.buildCategory === 'zombies' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {ZOMBIE_LIST.map((zombie) => {
                const active = hud.selectedZombie === zombie.id;
                const swatch = `#${zombie.skinColor.toString(16).padStart(6, '0')}`;
                return (
                  <button
                    key={zombie.id}
                    type="button"
                    data-testid={`spawn-zombie-${zombie.id}`}
                    onClick={() => onSelectZombie(zombie.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? 'bg-rose-300 text-slate-950 border-slate-950'
                        : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-slate-900 shrink-0"
                      style={{ backgroundColor: swatch }}
                    />
                    <span>{zombie.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
