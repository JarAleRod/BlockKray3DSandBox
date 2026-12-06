import React, { useState } from 'react';
import { BookOpen, Info, Settings, X } from 'lucide-react';
import { getStrings } from '../game/i18n';
import {
  CHANGELOG_ENTRIES,
  GAME_VERSION,
  type DifficultyLevel,
  type GameLanguage,
  type GameOptions,
  type ParticleDensity,
  type ShadowQuality,
} from '../game/settings';
import type { HudSnapshot, QualityPreset } from '../game/types';

interface OverlaysProps {
  hud: HudSnapshot;
  options: GameOptions;
  onUpdateOptions: (opts: GameOptions) => void;
  onCheatAction: (action: 'heal' | 'repairAll' | 'tpVillage' | 'tpForest' | 'resetDefaults') => void;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onToTitle: () => void;
  onSelectQuality: (q: QualityPreset) => void;
}

type ModalKind = null | 'about' | 'help' | 'options';
type OptionsTab = 'graphics' | 'hud' | 'gameplay' | 'audio' | 'cheats';

const FlagIcon: React.FC<{ lang: GameLanguage }> = ({ lang }) => {
  if (lang === 'ru') {
    return (
      <svg width="16" height="11" viewBox="0 0 16 12" className="rounded-[2px] border border-slate-900 shrink-0" aria-hidden="true">
        <rect width="16" height="4" y="0" fill="#ffffff" />
        <rect width="16" height="4" y="4" fill="#1d4ed8" />
        <rect width="16" height="4" y="8" fill="#dc2626" />
      </svg>
    );
  }
  return (
    <svg width="16" height="11" viewBox="0 0 16 12" className="rounded-[2px] border border-slate-900 shrink-0" aria-hidden="true">
      <rect width="16" height="12" fill="#1e3a8a" />
      <path d="M0 0L16 12M16 0L0 12" stroke="#ffffff" strokeWidth="2.2" />
      <path d="M0 0L16 12M16 0L0 12" stroke="#dc2626" strokeWidth="1.0" />
      <path d="M8 0V12M0 6H16" stroke="#ffffff" strokeWidth="3.2" />
      <path d="M8 0V12M0 6H16" stroke="#dc2626" strokeWidth="1.8" />
    </svg>
  );
};

export const Overlays: React.FC<OverlaysProps> = ({
  hud,
  options,
  onUpdateOptions,
  onCheatAction,
  onStart,
  onResume,
  onRestart,
  onToTitle,
  onSelectQuality,
}) => {
  const [modal, setModal] = useState<ModalKind>(null);
  const [optTab, setOptTab] = useState<OptionsTab>('graphics');
  const s = getStrings(options.lang);

  const toggleLanguage = () => {
    const nextLang: GameLanguage = options.lang === 'ru' ? 'en' : 'ru';
    onUpdateOptions({ ...options, lang: nextLang });
  };

  const renderModal = () => {
    if (!modal) return null;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 pointer-events-auto"
        style={{ backgroundColor: 'rgba(10, 16, 28, 0.82)' }}
        data-testid={`modal-${modal}`}
      >
        <div
          className="w-full max-w-xl max-h-[88vh] rounded-2xl border-2 border-slate-950 shadow-2xl flex flex-col overflow-hidden"
          style={{ backgroundColor: '#131d2e' }}
        >
          {/* Header */}
          <div className="px-4 sm:px-5 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {modal === 'about' && <Info size={18} className="text-amber-400" />}
              {modal === 'help' && <BookOpen size={18} className="text-cyan-400" />}
              {modal === 'options' && <Settings size={18} className="text-emerald-400" />}
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                {modal === 'about' ? s.aboutTitle : modal === 'help' ? s.helpTitle : s.optionsTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label={s.close}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-700 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 flex flex-col gap-3 text-slate-200 text-xs sm:text-sm">
            {modal === 'about' && (
              <>
                <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between">
                  <span className="font-bold text-slate-300">{s.versionLabel}</span>
                  <span className="font-mono-num font-extrabold text-amber-300 text-sm">
                    v{GAME_VERSION}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{s.aboutDesc}</p>
                <div className="mt-1 font-display font-bold text-white text-sm">
                  {s.changelogTitle}
                </div>
                <div className="flex flex-col gap-2.5">
                  {CHANGELOG_ENTRIES.map((entry) => {
                    const title = options.lang === 'ru' ? entry.titleRu : entry.titleEn;
                    const items = options.lang === 'ru' ? entry.itemsRu : entry.itemsEn;
                    const tagColor =
                      entry.tag === 'major'
                        ? 'bg-amber-400 text-slate-950'
                        : entry.tag === 'feature'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-sky-400 text-slate-950';
                    return (
                      <div
                        key={entry.version}
                        className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-extrabold ${tagColor}`}>
                            v{entry.version}
                          </span>
                          <span className="font-bold text-white">{title}</span>
                        </div>
                        <ul className="list-disc list-inside text-[11px] sm:text-xs text-slate-300 space-y-1">
                          {items.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {modal === 'help' && (
              <div className="flex flex-col gap-2.5">
                {s.helpSections.map((sec, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-1"
                  >
                    <h3 className="font-display font-bold text-amber-300 text-xs sm:text-sm">
                      {sec.title}
                    </h3>
                    <p className="text-slate-300 text-[11px] sm:text-xs leading-relaxed">
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {modal === 'options' && (
              <>
                {/* Options Sub-Tabs */}
                <div className="flex flex-wrap gap-1.5 pb-1 border-b border-slate-800">
                  {(
                    [
                      ['graphics', s.tabGraphics],
                      ['hud', s.tabHud],
                      ['gameplay', s.tabGameplay],
                      ['audio', s.tabAudio],
                      ['cheats', s.tabCheats],
                    ] as [OptionsTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`opt-tab-${id}`}
                      onClick={() => setOptTab(id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        optTab === id
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {optTab === 'graphics' && (
                  <div className="flex flex-col gap-3">
                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-1.5">
                      <div className="flex justify-between font-bold">
                        <span>{s.renderScale}</span>
                        <span className="font-mono-num text-emerald-300">
                          {Math.round(options.graphics.renderScale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.5}
                        step={0.05}
                        value={options.graphics.renderScale}
                        onChange={(e) =>
                          onUpdateOptions({
                            ...options,
                            graphics: { ...options.graphics, renderScale: Number(e.target.value) },
                          })
                        }
                        className="accent-emerald-400"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                      <span className="font-bold">{s.shadowQuality}</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            ['off', s.shadowOff],
                            ['low', s.shadowLow],
                            ['medium', s.shadowMed],
                            ['high', s.shadowHigh],
                          ] as [ShadowQuality, string][]
                        ).map(([q, lbl]) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() =>
                              onUpdateOptions({
                                ...options,
                                graphics: { ...options.graphics, shadows: q },
                              })
                            }
                            className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              options.graphics.shadows === q
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-1.5">
                      <div className="flex justify-between font-bold">
                        <span>{s.viewDistance}</span>
                        <span className="font-mono-num text-cyan-300">
                          {options.graphics.viewDistance} м
                        </span>
                      </div>
                      <input
                        type="range"
                        min={140}
                        max={340}
                        step={20}
                        value={options.graphics.viewDistance}
                        onChange={(e) =>
                          onUpdateOptions({
                            ...options,
                            graphics: { ...options.graphics, viewDistance: Number(e.target.value) },
                          })
                        }
                        className="accent-cyan-400"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                      <span className="font-bold">{s.particlesDensity}</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['off', 'low', 'normal', 'high'] as ParticleDensity[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              onUpdateOptions({
                                ...options,
                                graphics: { ...options.graphics, particles: p },
                              })
                            }
                            className={`py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${
                              options.graphics.particles === p
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {p === 'off' ? s.shadowOff : p === 'low' ? s.shadowLow : p === 'high' ? s.shadowHigh : s.diffNormal}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-1.5">
                      <div className="flex justify-between font-bold">
                        <span>{s.exposureLabel}</span>
                        <span className="font-mono-num text-amber-300">
                          {options.graphics.exposure.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.4}
                        step={0.04}
                        value={options.graphics.exposure}
                        onChange={(e) =>
                          onUpdateOptions({
                            ...options,
                            graphics: { ...options.graphics, exposure: Number(e.target.value) },
                          })
                        }
                        className="accent-amber-400"
                      />
                    </div>
                  </div>
                )}

                {optTab === 'hud' && (
                  <div className="flex flex-col gap-2">
                    {(
                      [
                        ['showCrosshair', s.showCrosshair],
                        ['showTrafficSignal', s.showTrafficSignal],
                        ['showFpsPanel', s.showFpsPanel],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-bold">{label}</span>
                        <input
                          type="checkbox"
                          checked={options.hud[key]}
                          onChange={(e) =>
                            onUpdateOptions({
                              ...options,
                              hud: { ...options.hud, [key]: e.target.checked },
                            })
                          }
                          className="w-4 h-4 accent-emerald-400"
                        />
                      </label>
                    ))}

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                      <div className="font-bold text-slate-300">{s.telemetryItems}</div>
                      {(
                        [
                          ['telemetryFps', s.telFps],
                          ['telemetryFrameTime', s.telFrame],
                          ['telemetryCoords', s.telCoords],
                          ['telemetryEntities', s.telEntities],
                          ['telemetryTrain', s.telTrain],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex items-center justify-between text-xs cursor-pointer">
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={options.hud[key]}
                            onChange={(e) =>
                              onUpdateOptions({
                                ...options,
                                hud: { ...options.hud, [key]: e.target.checked },
                              })
                            }
                            className="w-4 h-4 accent-cyan-400"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {optTab === 'gameplay' && (
                  <div className="flex flex-col gap-3">
                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                      <span className="font-bold">{s.difficultyLabel}</span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(
                          [
                            ['peaceful', s.diffPeaceful],
                            ['easy', s.diffEasy],
                            ['normal', s.diffNormal],
                            ['hard', s.diffHard],
                          ] as [DifficultyLevel, string][]
                        ).map(([d, lbl]) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => onUpdateOptions({ ...options, difficulty: d })}
                            className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                              options.difficulty === d
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between">
                      <span className="font-bold">Язык / Language</span>
                      <button
                        type="button"
                        onClick={toggleLanguage}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-2 border border-slate-700 cursor-pointer"
                      >
                        <FlagIcon lang={options.lang} />
                        <span>{options.lang === 'ru' ? 'Русский' : 'English'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {optTab === 'audio' && (
                  <div className="flex flex-col gap-3">
                    <label className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between cursor-pointer">
                      <span className="font-bold">{s.audioMuted}</span>
                      <input
                        type="checkbox"
                        checked={options.audio.muted}
                        onChange={(e) =>
                          onUpdateOptions({
                            ...options,
                            audio: { ...options.audio, muted: e.target.checked },
                          })
                        }
                        className="w-4 h-4 accent-rose-400"
                      />
                    </label>
                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-1.5">
                      <div className="flex justify-between font-bold">
                        <span>{s.masterVolume}</span>
                        <span className="font-mono-num text-amber-300">
                          {Math.round(options.audio.volume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={options.audio.volume}
                        onChange={(e) =>
                          onUpdateOptions({
                            ...options,
                            audio: { ...options.audio, volume: Number(e.target.value) },
                          })
                        }
                        className="accent-amber-400"
                      />
                    </div>
                  </div>
                )}

                {optTab === 'cheats' && (
                  <div className="flex flex-col gap-2.5">
                    {(
                      [
                        ['godMode', s.cheatGodMode],
                        ['superSpeed', s.cheatSuperSpeed],
                        ['rapidFire', s.cheatRapidFire],
                        ['debugInfo', s.cheatDebug],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-bold text-xs sm:text-sm">{label}</span>
                        <input
                          type="checkbox"
                          checked={options.cheats[key]}
                          onChange={(e) =>
                            onUpdateOptions({
                              ...options,
                              cheats: { ...options.cheats, [key]: e.target.checked },
                            })
                          }
                          className="w-4 h-4 accent-amber-400"
                        />
                      </label>
                    ))}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onCheatAction('heal')}
                        className="py-2 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/50 font-bold text-xs cursor-pointer"
                      >
                        {s.cheatHeal}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCheatAction('repairAll')}
                        className="py-2 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 border border-sky-500/50 font-bold text-xs cursor-pointer"
                      >
                        {s.cheatRepairAll}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCheatAction('tpVillage')}
                        className="py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/50 font-bold text-xs cursor-pointer"
                      >
                        {s.cheatTpVillage}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCheatAction('tpForest')}
                        className="py-2 px-3 rounded-lg bg-lime-500/20 hover:bg-lime-500/35 text-lime-300 border border-lime-500/50 font-bold text-xs cursor-pointer"
                      >
                        {s.cheatTpForest}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCheatAction('resetDefaults')}
                      className="mt-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-xs cursor-pointer"
                    >
                      {s.resetDefaults}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-5 py-2.5 border-t border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm cursor-pointer"
            >
              {s.close}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (hud.phase === 'playing') return null;

  if (hud.phase === 'title') {
    return (
      <div className="fixed inset-0 z-40 flex flex-col justify-between p-4 sm:p-10 pointer-events-none">
        {/* Top Row: Title Emblem on left + tiny unobtrusive Flag Language Switcher on top-right */}
        <div className="flex items-start justify-between gap-4">
          <div className="pointer-events-auto max-w-md flex flex-col items-start gap-4 mt-1 sm:mt-5">
            <div
              className="p-4 sm:p-6 rounded-2xl border-2 border-slate-900 shadow-2xl flex flex-col gap-3.5"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
            >
              <div className="flex items-start justify-between gap-2">
                {/* Bespoke SVG Title Lockup */}
                <svg
                  viewBox="0 0 340 76"
                  className="w-60 sm:w-80 h-auto"
                  role="img"
                  aria-label={s.appTitle}
                >
                  <rect x="4" y="8" width="56" height="56" rx="12" fill="#f59e0b" stroke="#0f172a" strokeWidth="4" />
                  <rect x="16" y="20" width="32" height="22" rx="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="3" />
                  <circle cx="24" cy="31" r="3" fill="#0f172a" />
                  <circle cx="40" cy="31" r="3" fill="#0f172a" />
                  <rect x="20" y="48" width="24" height="8" rx="3" fill="#0f172a" />
                  <text
                    x="74"
                    y="40"
                    fill="#ffffff"
                    fontFamily="Rubik, sans-serif"
                    fontWeight="800"
                    fontSize="29"
                  >
                    {s.appTitle}
                  </text>
                  <text
                    x="76"
                    y="62"
                    fill="#cbd5e1"
                    fontFamily="Manrope, sans-serif"
                    fontWeight="700"
                    fontSize="12.5"
                  >
                    {s.appSubtitle}
                  </text>
                </svg>

                <span
                  data-testid="game-version-badge"
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 font-mono-num text-[10px] font-bold shrink-0"
                >
                  v{GAME_VERSION}
                </span>
              </div>

              {/* Quick Graphics Preset */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-300 mr-1">{s.graphicsPreset}</span>
                <button
                  type="button"
                  onClick={() => onSelectQuality('eco')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    hud.quality === 'eco'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {s.ecoLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectQuality('high')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    hud.quality === 'high'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {s.highLabel}
                </button>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="w-full py-3.5 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-display font-extrabold text-lg border-2 border-slate-950 shadow-[0_4px_0_rgba(15,23,42,0.95)] cursor-pointer"
              >
                {s.play}
              </button>

              {/* Secondary Menu Buttons: Options / Help / About */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  data-testid="menu-options-btn"
                  onClick={() => setModal('options')}
                  className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-bold text-xs border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Settings size={13} className="text-emerald-400" />
                  <span>{s.options}</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-help-btn"
                  onClick={() => setModal('help')}
                  className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-bold text-xs border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <BookOpen size={13} className="text-cyan-400" />
                  <span>{s.help}</span>
                </button>
                <button
                  type="button"
                  data-testid="menu-about-btn"
                  onClick={() => setModal('about')}
                  className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-bold text-xs border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Info size={13} className="text-amber-400" />
                  <span>{s.about}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Very small corner Flag + subtle Рус / Eng language switch */}
          <button
            type="button"
            data-testid="lang-toggle-btn"
            onClick={toggleLanguage}
            className="pointer-events-auto flex items-center gap-1.5 px-2 py-1 rounded-md opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
            title="Рус / Eng"
          >
            <FlagIcon lang={options.lang} />
            <span className="text-[10px] font-semibold tracking-wide text-slate-200/80">
              {options.lang === 'ru' ? 'Рус' : 'Eng'}
            </span>
          </button>
        </div>

        {/* Clean Single-Line Bottom Control Hint */}
        <div className="flex justify-center">
          <p className="text-xs sm:text-sm font-semibold text-white hud-stroke text-center">
            {s.hintFooter}
          </p>
        </div>

        {renderModal()}
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.68)' }}
      >
        <div
          className="w-full max-w-sm rounded-2xl border-2 border-slate-950 p-6 shadow-2xl flex flex-col gap-3.5"
          style={{ backgroundColor: '#1e293b' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono-num text-slate-400">v{GAME_VERSION}</span>
            <h2 className="font-display font-extrabold text-2xl text-white text-center">{s.pause}</h2>
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/70 text-[10px] text-slate-300 cursor-pointer"
            >
              <FlagIcon lang={options.lang} />
              <span>{options.lang === 'ru' ? 'Рус' : 'Eng'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center bg-slate-900/70 rounded-xl p-3">
            <div>
              <div className="text-[11px] text-slate-400 font-bold">{s.zombies}</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">
                {hud.zombiesEliminated}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-bold">{s.built}</div>
              <div className="font-mono-num text-lg font-bold text-emerald-300">
                {hud.structuresBuilt}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-bold">{s.destroyed}</div>
              <div className="font-mono-num text-lg font-bold text-rose-300">
                {hud.structuresDestroyed}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-950 shadow-[0_3px_0_rgba(15,23,42,0.9)] cursor-pointer"
          >
            {s.resume}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setModal('options')}
              className="py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-display font-bold text-xs border-2 border-slate-950 cursor-pointer"
            >
              {s.options}
            </button>
            <button
              type="button"
              onClick={() => setModal('help')}
              className="py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-display font-bold text-xs border-2 border-slate-950 cursor-pointer"
            >
              {s.help}
            </button>
          </div>

          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-display font-bold text-sm border-2 border-slate-950 cursor-pointer"
          >
            {s.restart}
          </button>
          <button
            type="button"
            onClick={onToTitle}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-display font-bold text-sm border-2 border-slate-950 cursor-pointer"
          >
            {s.toTitle}
          </button>
        </div>

        {renderModal()}
      </div>
    );
  }

  // Game Over
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.76)' }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border-2 border-slate-950 p-6 shadow-2xl flex flex-col gap-4"
        style={{ backgroundColor: '#1e293b' }}
      >
        <h2 className="font-display font-extrabold text-2xl text-rose-400 text-center">
          {s.gameOver}
        </h2>

        <div className="grid grid-cols-3 gap-2 text-center bg-slate-900/70 rounded-xl p-3">
          <div>
            <div className="text-[11px] text-slate-400 font-bold">{s.score}</div>
            <div className="font-mono-num text-lg font-bold text-amber-300">{hud.score}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-bold">{s.zombies}</div>
            <div className="font-mono-num text-lg font-bold text-cyan-300">
              {hud.zombiesEliminated}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-bold">{s.time}</div>
            <div className="font-mono-num text-lg font-bold text-white">{hud.timeSurvived}s</div>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onRestart}
          className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-950 shadow-[0_3px_0_rgba(15,23,42,0.9)] cursor-pointer"
        >
          {s.playAgain}
        </button>
        <button
          type="button"
          onClick={onToTitle}
          className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-display font-bold text-sm border-2 border-slate-950 cursor-pointer"
        >
          {s.toTitle}
        </button>
      </div>
    </div>
  );
};
