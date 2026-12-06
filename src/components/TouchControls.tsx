import React, { useRef, useState } from 'react';
import { getStrings } from '../game/i18n';
import type { GameOptions } from '../game/settings';
import type { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  options: GameOptions;
  onMove: (x: number, y: number) => void;
  onCameraDelta: (dx: number, dy: number) => void;
  onFireHeld: (held: boolean) => void;
  onBuildAction: () => void;
  onRotate: () => void;
  onJump: () => void;
  onArmButton: () => void;
  onRecallTurrets: () => void;
  onToggleBuild: () => void;
  onInteract: () => void;
  onHitchToggle: () => void;
  onGravThrow: () => void;
  onFreezeTarget: () => void;
  onFreezeAll: () => void;
  onGravDist: (delta: number) => void;
  onRepairVehicle?: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  options,
  onMove,
  onCameraDelta,
  onFireHeld,
  onBuildAction,
  onRotate,
  onJump,
  onArmButton,
  onRecallTurrets,
  onToggleBuild,
  onInteract,
  onHitchToggle,
  onGravThrow,
  onFreezeTarget,
  onFreezeAll,
  onGravDist,
  onRepairVehicle,
}) => {
  const s = getStrings(options.lang);
  const isEn = options.lang === 'en';
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const joyOrigin = useRef<{ x: number; y: number; id: number } | null>(null);
  const camTouch = useRef<{ x: number; y: number; id: number } | null>(null);
  const maxRadius = 42;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    joyOrigin.current = { x: cx, y: cy, id: e.pointerId };
    updateJoy(e.clientX, e.clientY, cx, cy);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY, joyOrigin.current.x, joyOrigin.current.y);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    e.stopPropagation();
    joyOrigin.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateJoy = (px: number, py: number, cx: number, cy: number) => {
    let dx = px - cx;
    let dy = py - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxRadius, -dy / maxRadius);
  };

  const handleCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    camTouch.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  const handleCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!camTouch.current || camTouch.current.id !== e.pointerId) return;
    const dx = e.clientX - camTouch.current.x;
    const dy = e.clientY - camTouch.current.y;
    camTouch.current.x = e.clientX;
    camTouch.current.y = e.clientY;
    onCameraDelta(dx, dy);
  };

  const handleCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camTouch.current?.id === e.pointerId) {
      camTouch.current = null;
    }
  };

  const isBlockCategory =
    hud.buildCategory === 'house' || hud.buildCategory === 'logic' || hud.buildCategory === 'props';

  const gravActive =
    !hud.inVehicleId &&
    !hud.inDraisineId &&
    !hud.inTrain &&
    ((hud.buildMode && hud.buildTool === 'gravgun') || (!hud.buildMode && hud.handheldTool === 'gravgun'));

  const primaryBuildLabel = !isBlockCategory
    ? isEn
      ? 'Spawn'
      : 'Создать'
    : hud.buildTool === 'wire'
      ? hud.wiringSourceId
        ? isEn
          ? 'Link'
          : 'Соединить'
        : isEn
          ? 'Pick'
          : 'Выбрать'
      : hud.buildTool === 'weld'
        ? hud.weldSourceId
          ? isEn
            ? 'Weld'
            : 'Сварить'
          : isEn
            ? 'Pick'
            : 'Выбрать'
        : hud.buildTool === 'gravgun'
          ? hud.gravHeldId
            ? isEn
              ? 'Drop'
              : 'Отпустить'
            : isEn
              ? 'Grab'
              : 'Взять'
          : hud.buildTool === 'place'
            ? isEn
              ? 'Place'
              : 'Ставить'
            : hud.buildTool === 'move'
              ? isEn
                ? 'Move'
                : 'Двигать'
              : hud.buildTool === 'rotate'
                ? isEn
                  ? 'Rotate'
                  : 'Повернуть'
                : isEn
                  ? 'Delete'
                  : 'Удалить';

  const primaryPlayLabel =
    hud.handheldTool === 'gravgun'
      ? hud.gravHeldId
        ? isEn
          ? 'Drop'
          : 'Отпустить'
        : isEn
          ? 'Grab'
          : 'Взять'
      : hud.handheldTool === 'weld'
        ? hud.weldSourceId
          ? isEn
            ? 'Weld'
            : 'Сварить'
          : isEn
            ? 'Pick'
            : 'Выбрать'
        : isEn
          ? 'FIRE'
          : 'ОГОНЬ';

  const primaryButtonCls = hud.buildMode
    ? hud.buildTool === 'wire'
      ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
      : hud.buildTool === 'weld'
        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
        : hud.buildTool === 'gravgun'
          ? 'bg-orange-400 hover:bg-orange-300 text-slate-950'
          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
    : hud.handheldTool === 'gravgun'
      ? 'bg-orange-400 hover:bg-orange-300 text-slate-950'
      : hud.handheldTool === 'weld'
        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
        : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950';

  return (
    <div className="fixed inset-0 pointer-events-none z-20">
      {/* Right-half touch swipe zone for camera orbit (touch/mobile only) */}
      <div
        className="hidden [@media(pointer:coarse)]:block absolute right-0 top-14 bottom-0 w-1/2 pointer-events-auto touch-none"
        onPointerDown={handleCamDown}
        onPointerMove={handleCamMove}
        onPointerUp={handleCamUp}
        onPointerCancel={handleCamUp}
      />

      {/* Left Virtual Thumbstick */}
      <div
        data-testid="virtual-joystick"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto absolute left-3 bottom-4 sm:left-7 sm:bottom-7 w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-slate-900/80 flex items-center justify-center shadow-lg"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.48)' }}
      >
        <div
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-slate-900 shadow-md"
          style={{
            backgroundColor: '#f8fafc',
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Contextual Gravity Gun / Logic Switch / Vehicle / Trailer Hitch Prompts */}
      <div className="pointer-events-auto absolute right-3 bottom-40 sm:right-7 sm:bottom-48 flex flex-col items-end gap-1.5">
        {gravActive && (
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              {(hud.gravHeldId || hud.gravAimedName) && (
                <button
                  type="button"
                  data-testid="freeze-target-btn"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onFreezeTarget}
                  className="min-h-[36px] sm:min-h-[40px] px-2.5 py-1 rounded-xl bg-sky-300 hover:bg-sky-200 active:translate-y-0.5 text-slate-950 font-display font-bold text-[11px] sm:text-xs border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
                >
                  {hud.gravHeldId
                    ? 'Заморозить [Q]'
                    : hud.gravAimedFrozen
                      ? 'Разморозить [Q]'
                      : 'Заморозить [Q]'}
                </button>
              )}
              <button
                type="button"
                data-testid="freeze-all-btn"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onFreezeAll}
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 py-1 rounded-xl active:translate-y-0.5 text-slate-950 font-display font-bold text-[11px] sm:text-xs border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap ${
                  hud.allFrozen ? 'bg-sky-400 hover:bg-sky-300' : 'bg-orange-400 hover:bg-orange-300'
                }`}
              >
                Фикс. всех: {hud.allFrozen ? 'ВКЛ' : 'ВЫКЛ'}
              </button>
            </div>

            {hud.gravHeldId ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onGravDist(-1.2)}
                  aria-label="Приблизить объект"
                  className="min-h-[36px] w-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border-2 border-slate-950 shadow-[0_3px_0_rgba(15,23,42,0.9)]"
                >
                  −
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onGravDist(1.2)}
                  aria-label="Отдалить объект"
                  className="min-h-[36px] w-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border-2 border-slate-950 shadow-[0_3px_0_rgba(15,23,42,0.9)]"
                >
                  +
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onRotate}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-sky-300 hover:bg-sky-200 text-slate-950 font-display font-bold text-[11px] sm:text-xs border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
                >
                  45° [R]
                </button>
                <button
                  type="button"
                  data-testid="grav-throw-btn"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onGravThrow}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-rose-400 hover:bg-rose-300 text-slate-950 font-display font-bold text-[11px] sm:text-xs border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
                >
                  Кинуть [G]
                </button>
              </div>
            ) : (
              hud.gravAimedName && (
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={onRotate}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-sky-300 hover:bg-sky-200 text-slate-950 font-display font-bold text-[11px] sm:text-xs border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
                >
                  Повернуть 45° [R]
                </button>
              )
            )}
          </div>
        )}

        {hud.nearBoothControlLabel && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && !hud.buildMode && (
          <button
            type="button"
            data-testid="booth-interact-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {hud.nearBoothControlLabel}
          </button>
        )}

        {hud.interactLogicLabel && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && !hud.buildMode && (
          <button
            type="button"
            data-testid="logic-interact-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {hud.interactLogicLabel}
          </button>
        )}

        {hud.canBoardTrain && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
          <button
            type="button"
            data-testid="board-train-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {s.trainBoardBtn}
          </button>
        )}

        {hud.inTrain && (
          <button
            type="button"
            data-testid="exit-train-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-400 hover:bg-rose-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {s.trainExitBtn}
          </button>
        )}

        {hud.canEnterDraisineName && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
          <button
            type="button"
            data-testid="draisine-enter-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {s.draisineEnterPrefix}: {hud.canEnterDraisineName} [E]
          </button>
        )}

        {hud.inDraisineId && (
          <button
            type="button"
            data-testid="draisine-exit-btn"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-400 hover:bg-rose-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {s.draisineExitBtn}
          </button>
        )}

        {hud.canRepairVehicleName && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
          <button
            type="button"
            data-testid="repair-vehicle-btn"
            onClick={onRepairVehicle ?? onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {isEn ? 'Repair' : 'Починить'}: {hud.canRepairVehicleName} [E]
          </button>
        )}

        {hud.canEnterVehicleName && !hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
          <button
            type="button"
            onClick={onInteract}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
          >
            {isEn ? 'Drive' : 'Сесть'}: {hud.canEnterVehicleName} [E]
          </button>
        )}

        {hud.inVehicleId && (
          <div className="flex items-center gap-2">
            {(hud.canHitchTrailer || hud.canDetachTrailer) && (
              <button
                type="button"
                onClick={onHitchToggle}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
              >
                {hud.canDetachTrailer
                  ? isEn
                    ? 'Detach [H]'
                    : 'Отцепить [H]'
                  : isEn
                    ? 'Hitch [H]'
                    : 'Прицепить [H]'}
              </button>
            )}
            <button
              type="button"
              onClick={onInteract}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-400 hover:bg-rose-300 active:translate-y-0.5 text-slate-950 font-display font-bold text-xs sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
            >
              {isEn ? 'Exit [E]' : 'Выйти [E]'}
            </button>
          </div>
        )}
      </div>

      {/* Right Action Buttons Cluster */}
      <div className="pointer-events-auto absolute right-3 bottom-4 sm:right-7 sm:bottom-7 flex items-end gap-2">
        <div className="flex flex-col gap-1.5 items-end">
          <div className="flex items-center gap-1.5">
            {hud.activeTurrets > 0 && (
              <button
                type="button"
                onClick={onRecallTurrets}
                aria-label={isEn ? 'Recall turrets' : 'Собрать турели'}
                className="min-h-[38px] sm:min-h-[42px] px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] sm:text-xs font-bold border-2 border-slate-950 shadow-[0_3px_0_rgba(15,23,42,0.9)] whitespace-nowrap"
              >
                {isEn ? 'Recall' : 'Собрать'}
              </button>
            )}
            <button
              type="button"
              data-testid="arm-turret-btn"
              onClick={onArmButton}
              className={`min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3.5 py-1.5 rounded-xl font-display font-bold text-[11px] sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] active:translate-y-0.5 whitespace-nowrap ${
                hud.turretMode === 'overdrive' && hud.activeTurrets === 2
                  ? 'bg-rose-500 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {isEn ? 'Turrets' : 'Турели'} {hud.activeTurrets}/2
              {hud.activeTurrets === 2
                ? hud.turretMode === 'overdrive'
                  ? isEn
                    ? ' · Turbo'
                    : ' · Турбо'
                  : isEn
                    ? ' · Auto'
                    : ' · Авто'
                : ''}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {!hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
              <button
                type="button"
                data-testid="toggle-build-btn"
                onClick={onToggleBuild}
                className={`min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3.5 py-1.5 rounded-xl font-display font-bold text-[11px] sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] active:translate-y-0.5 whitespace-nowrap ${
                  hud.buildMode ? 'bg-emerald-400 text-slate-950' : 'bg-slate-100 text-slate-900'
                }`}
              >
                {hud.buildMode ? (isEn ? 'Done' : 'Выход') : isEn ? 'Build' : 'Стройка'}
              </button>
            )}

            {hud.buildMode &&
              (isBlockCategory || hud.buildCategory === 'vehicles') &&
              hud.buildTool !== 'wire' &&
              hud.buildTool !== 'weld' &&
              hud.buildTool !== 'gravgun' && (
                <button
                  type="button"
                  onClick={onRotate}
                  aria-label={isEn ? 'Rotate object' : 'Повернуть объект'}
                  className="min-h-[38px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 rounded-xl bg-sky-300 hover:bg-sky-200 text-slate-950 font-display font-bold text-[11px] sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] active:translate-y-0.5 whitespace-nowrap"
                >
                  45°
                </button>
              )}

            {!hud.inTrain && (
              <button
                type="button"
                onClick={onJump}
                className="min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-white text-slate-950 font-display font-bold text-[11px] sm:text-sm border-2 border-slate-900 shadow-[0_3px_0_rgba(15,23,42,0.9)] active:translate-y-0.5 whitespace-nowrap"
              >
                {hud.inVehicleId || hud.inDraisineId ? (isEn ? 'Brake' : 'Тормоз') : isEn ? 'Jump' : 'Прыжок'}
              </button>
            )}
          </div>
        </div>

        {/* Big Primary Fire / Build / Gravity Gun / Welder Action Button */}
        {!hud.inVehicleId && !hud.inDraisineId && !hud.inTrain && (
          <button
            type="button"
            data-testid="primary-action-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (hud.buildMode) onBuildAction();
              else onFireHeld(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (!hud.buildMode) onFireHeld(false);
            }}
            onPointerLeave={() => {
              if (!hud.buildMode) onFireHeld(false);
            }}
            onPointerCancel={() => {
              if (!hud.buildMode) onFireHeld(false);
            }}
            className={`w-14 h-14 sm:w-20 sm:h-20 rounded-2xl font-display font-extrabold text-[11px] sm:text-sm border-2 border-slate-950 shadow-[0_4px_0_rgba(15,23,42,0.95)] active:translate-y-0.5 flex items-center justify-center text-center leading-tight px-1 ${primaryButtonCls}`}
          >
            {hud.buildMode ? primaryBuildLabel : primaryPlayLabel}
          </button>
        )}
      </div>
    </div>
  );
};
