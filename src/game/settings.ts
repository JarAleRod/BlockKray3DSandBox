export const GAME_VERSION = '3.0.0';

export type GameLanguage = 'ru' | 'en';
export type DifficultyLevel = 'peaceful' | 'easy' | 'normal' | 'hard';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type ParticleDensity = 'off' | 'low' | 'normal' | 'high';

export interface GameOptions {
  lang: GameLanguage;
  graphics: {
    renderScale: number; // 0.5 .. 1.5
    shadows: ShadowQuality;
    viewDistance: number; // 140 .. 340
    particles: ParticleDensity;
    exposure: number; // 0.8 .. 1.4
  };
  hud: {
    showCrosshair: boolean;
    showTrafficSignal: boolean;
    showFpsPanel: boolean;
    telemetryFps: boolean;
    telemetryFrameTime: boolean;
    telemetryCoords: boolean;
    telemetryEntities: boolean;
    telemetryTrain: boolean;
  };
  difficulty: DifficultyLevel;
  audio: {
    muted: boolean;
    volume: number; // 0 .. 1
  };
  cheats: {
    godMode: boolean;
    superSpeed: boolean;
    rapidFire: boolean;
    debugInfo: boolean;
  };
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'ru',
  graphics: {
    renderScale: 0.9,
    shadows: 'low',
    viewDistance: 240,
    particles: 'normal',
    exposure: 1.08,
  },
  hud: {
    showCrosshair: true,
    showTrafficSignal: true,
    showFpsPanel: true,
    telemetryFps: true,
    telemetryFrameTime: true,
    telemetryCoords: false,
    telemetryEntities: true,
    telemetryTrain: true,
  },
  difficulty: 'normal',
  audio: {
    muted: false,
    volume: 0.85,
  },
  cheats: {
    godMode: false,
    superSpeed: false,
    rapidFire: false,
    debugInfo: false,
  },
};

const STORAGE_KEY = 'blockkray_options_v1';

export function loadGameOptions(): GameOptions {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_OPTIONS);
    const parsed = JSON.parse(raw) as Partial<GameOptions>;
    return {
      lang: parsed.lang === 'en' ? 'en' : 'ru',
      graphics: { ...DEFAULT_OPTIONS.graphics, ...(parsed.graphics ?? {}) },
      hud: { ...DEFAULT_OPTIONS.hud, ...(parsed.hud ?? {}) },
      difficulty:
        parsed.difficulty === 'peaceful' ||
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'normal',
      audio: { ...DEFAULT_OPTIONS.audio, ...(parsed.audio ?? {}) },
      cheats: { ...DEFAULT_OPTIONS.cheats, ...(parsed.cheats ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_OPTIONS);
  }
}

export function saveGameOptions(opts: GameOptions): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
  } catch {
    // ignore storage quota errors
  }
}

export interface ChangelogEntry {
  version: string;
  tag: 'major' | 'feature' | 'fix';
  titleRu: string;
  titleEn: string;
  itemsRu: string[];
  itemsEn: string[];
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '3.0.0',
    tag: 'major',
    titleRu: 'Реалистичная Ж/Д, переезд с будкой, стрелка, ржавые пути и дрезина',
    titleEn: 'Realistic Railway, Crossing Booth, Track Switch, Rusty Spur & Draisine',
    itemsRu: [
      'Реалистичный ж/д путь: балластная призма, шпалы, двойные рельсы и опоры с контактной сетью; станции «Деревня» и «Лесная» выровнены строго вдоль путей без пересечения домов.',
      'Ж/Д переезд на трассе со шлагбаумами, мигалками, звонком «ДР-ДР-ДР» и будкой дежурного с 4 рычагами (Авто/Ручной, Шлагбаум, Звонок, Стрелка). При закрытии шлагбаума машины останавливаются.',
      'Железнодорожная стрелка с переводом на старую заброшенную ветку со ржавыми рельсами в лесу без проводов.',
      'Расширена карта (радиус 440 м), удлинены трассы и увеличены лесные массивы с лесными домиками.',
      'Вкладка «Техника» в Стройке: спавн ВАЗ-2109, СМЗ С-3Д, прицепов и электро-дрезины (ездит вперёд и назад по главным и ржавым путям).',
    ],
    itemsEn: [
      'Realistic railway track (trapezoidal ballast, sleepers, twin rails & overhead catenary wires) cleanly separated from all station buildings and houses.',
      'Road-rail level crossing with animated barrier arms, red warning lights, metallic ringing bell, and attendant booth with 4 levers (Auto/Manual, Gates, Bell, Switch). Traffic stops cleanly when gates close.',
      'Interactive railway switch diverting onto an abandoned wire-free rusty spur deep in the forest.',
      'Expanded 440m map radius, longer 700m highways, and denser pine forests with forest cabins.',
      'Vehicles tab in Build Mode: spawn VAZ-2109, SMZ S-3D, trailers, and a rideable Electric Draisine driving forward & reverse on both mainline and rusty tracks.',
    ],
  },
  {
    version: '2.5.1',
    tag: 'fix',
    titleRu: 'Исправление посадки в электричку, отбытия со станции и рельефа',
    titleEn: 'Train Boarding, Station Departure & Terrain Rim Fixes',
    itemsRu: [
      'Исправлен телепорт на перрон станций Деревня и Лесная и расширена зона посадки в электричку.',
      'Исправлен мгновенный старт разгона электрички сразу после завершения 30-секундной стоянки.',
      'Сглажен внешний скальный контур границы карты (310 м) без провалов рельефа.',
    ],
    itemsEn: [
      'Fixed station platform teleport elevation and widened Elektrichka door boarding range.',
      'Fixed Elektrichka acceleration starting cleanly on the exact departure frame after 30s wait.',
      'Smoothed outer 310m cliff rim height blending along the world perimeter.',
    ],
  },
  {
    version: '2.5.0',
    tag: 'feature',
    titleRu: 'Электричка, станции, расширение карты и система опций',
    titleEn: 'Elektrichka Train, Stations, Map Expansion & Full Settings',
    itemsRu: [
      'Железная дорога с разворотными петлями и двумя станциями («Деревня» и «Лесная» с домиками в лесу).',
      'Пассажирская электричка со стоянкой 30 секунд на станциях, открывающимися дверьми и возможностью войти и поехать.',
      'Расширена карта (радиус 310 м), добавлены густые лесные массивы и разворот машин трафика в конце дорог.',
      'Кнопка «Удалить всё» в режиме строительства для мгновенной очистки поставленных объектов.',
      'Добавлены: версия игры, «Об Игре» с ченджлогом, «Справка», выбор языка (Рус/Eng), тонкие опции графики/HUD/сложности/читов и счётчик FPS.',
    ],
    itemsEn: [
      'Closed-loop railway with turnaround loops and two stations (Village Station & Forest Station with cottages).',
      'Rideable Elektrichka commuter train stopping for 30 seconds at each station with animated sliding doors.',
      'Expanded 310m map with dense forest zones and smooth road-end U-turns for ambient traffic.',
      'Clear All button in Build Mode to instantly wipe all placed structures and wires.',
      'Added Game Version, About & Changelog, Help Guide, RU/EN language toggle, fine Graphics/HUD/Difficulty/Cheat options, and customizable FPS telemetry.',
    ],
  },
  {
    version: '2.0.0',
    tag: 'major',
    titleRu: 'Светофоры, поломка машин и заморозка грави-пушкой',
    titleEn: 'Traffic Lights, Vehicle Crash Damage & Gravity Gun Aim-Freeze',
    itemsRu: [
      '4-сторонние светофоры на центральном перекрёстке со стоп-линиями и синхронным циклом.',
      'Повреждения и поломка всех машин (ВАЗ-2109, СМЗ С-3Д и трафик) при столкновениях на скорости, дым и починка на [E].',
      'Мгновенная заморозка/разморозка любого объекта по прицелу грави-пушки (ПКМ / Q).',
    ],
    itemsEn: [
      '4-way central intersection traffic lights with stop lines and 16s synchronized cycle.',
      'Collision crash damage, smoke, and wrecking for all player and traffic vehicles, plus repair on [E].',
      'Instant freeze/unfreeze on whatever object the Gravity Gun is aiming at (Right-Click / Q).',
    ],
  },
  {
    version: '1.5.0',
    tag: 'feature',
    titleRu: 'Логика, грави-пушка, сварка и ручной спавн',
    titleEn: 'Logic Wiring, Gravity Gun, Welder & Custom Spawning',
    itemsRu: [
      'Раздел «Логика»: рычаг, кнопка на 3 сек, соединитель, ускоритель, винт вертолёта и поршень.',
      '5 видов дверей, 4 вида полов и 4 вида крыш в разделе «Дома».',
      'Ручная грави-пушка и дистанционная сварка деталей; ручной спавн 5 видов людей и 5 видов зомби; трафик.',
    ],
    itemsEn: [
      'Logic category: Lever, 3s Button, Connector, Thruster, Rotor, and Piston.',
      '5 Doors, 4 Floors, and 4 Roofs added to the Houses build category.',
      'Handheld Gravity Gun and Remote Welder; manual spawning of 5 human and 5 zombie types; road traffic.',
    ],
  },
  {
    version: '1.0.0',
    tag: 'major',
    titleRu: 'Запуск БлокКрай 3D Песочницы',
    titleEn: 'BlockKray 3D Sandbox Launch',
    itemsRu: [
      'Открытый мир с деревней и лесом, персонаж с роборукой-бластером и 2 устанавливаемыми турелями.',
      '5 видов разрушаемых стен (дерево, металл, камень, ржавый лом с дырками и болтами, бетон-каркас).',
      'Управляемые машины ВАЗ-2109 и СМЗ С-3Д, прицепы и сенсорное управление под Android (Redmi Note 12S).',
    ],
    itemsEn: [
      'Open village & forest world, Roblox-style hero with blaster arm and 2 deployable turrets.',
      '5 destructible wall types (wood, metal, stone, rusty scrap with holes & bolts, concrete-frame).',
      'Drivable VAZ-2109 & SMZ S-3D vehicles with hitched trailers, optimized for Android touchscreens.',
    ],
  },
];
