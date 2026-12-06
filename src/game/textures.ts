import * as THREE from 'three';

export interface MaterialBank {
  grassTex: THREE.CanvasTexture;
  roadTex: THREE.CanvasTexture;
  woodTex: THREE.CanvasTexture;
  metalTex: THREE.CanvasTexture;
  stoneTex: THREE.CanvasTexture;
  scrapColorTex: THREE.CanvasTexture;
  scrapAlphaTex: THREE.CanvasTexture;
  concreteTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  wallWoodMat: THREE.MeshStandardMaterial;
  wallMetalMat: THREE.MeshStandardMaterial;
  wallStoneMat: THREE.MeshStandardMaterial;
  wallScrapMat: THREE.MeshStandardMaterial;
  wallConcreteMat: THREE.MeshStandardMaterial;
  boltMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialBank(maxAnisotropy: number): MaterialBank {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Stylized Cartoon Grass & Meadow texture
  const [grassC, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#5e9c49';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    gCtx.fillStyle = i % 2 === 0 ? '#68a852' : '#559142';
    gCtx.fillRect(x, y, 6, 4);
  }
  const grassTex = finalizeTexture(grassC, true, 58, 58, aniso);

  // 2. Asphalt Village Road texture
  const [roadC, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#474e57';
  rCtx.fillRect(0, 0, 256, 256);
  // Subtle road edge shoulders
  rCtx.fillStyle = '#646c75';
  rCtx.fillRect(0, 0, 14, 256);
  rCtx.fillRect(242, 0, 14, 256);
  for (let i = 0; i < 220; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#3f454e' : '#505863';
    rCtx.fillRect(16 + ((i * 59) % 224), (i * 97) % 256, 4, 4);
  }
  // Dashed center line
  rCtx.fillStyle = '#facc15';
  rCtx.fillRect(122, 16, 12, 88);
  rCtx.fillRect(122, 144, 12, 88);
  const roadTex = finalizeTexture(roadC, true, 1, 48, aniso);

  // 3. Wood Planks texture
  const [woodC, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#a9703d';
  wCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    wCtx.fillStyle = row % 2 === 0 ? '#b57b46' : '#9c6435';
    wCtx.fillRect(0, y + 2, 256, 60);
    wCtx.fillStyle = '#6b411e';
    wCtx.fillRect(0, y, 256, 3);
    for (let g = 0; g < 16; g++) {
      wCtx.fillStyle = 'rgba(72,42,16,0.18)';
      wCtx.fillRect((g * 31 + row * 17) % 240, y + 8 + ((g * 7) % 44), 36, 2);
    }
  }
  const woodTex = finalizeTexture(woodC, true, 1, 1, aniso);

  // 4. Corrugated / Brushed Metal texture
  const [metalC, mCtx] = makeCanvas(256, 256);
  mCtx.fillStyle = '#6f8194';
  mCtx.fillRect(0, 0, 256, 256);
  for (let col = 0; col < 16; col++) {
    const x = col * 16;
    mCtx.fillStyle = col % 2 === 0 ? '#7e90a4' : '#5b6c7d';
    mCtx.fillRect(x, 0, 8, 256);
  }
  mCtx.strokeStyle = '#3e4c59';
  mCtx.lineWidth = 4;
  mCtx.strokeRect(4, 4, 248, 248);
  const metalTex = finalizeTexture(metalC, true, 1, 1, aniso);

  // 5. Stone Masonry texture
  const [stoneC, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#6e7278';
  sCtx.fillRect(0, 0, 256, 256);
  const stoneColors = ['#8c9096', '#7d828a', '#979ca3', '#737880'];
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 4; col++) {
      const x = col * 64 + offset;
      sCtx.fillStyle = stoneColors[(row + col + 4) % stoneColors.length];
      sCtx.fillRect(x + 3, y + 3, 58, 58);
    }
  }
  const stoneTex = finalizeTexture(stoneC, true, 1, 1, aniso);

  // 6. Rusty Scrap Metal with Holes & Bolts (Color + Alpha cutout map)
  const [scrapC, scCtx] = makeCanvas(256, 256);
  const [scrapAlphaC, saCtx] = makeCanvas(256, 256);
  scCtx.fillStyle = '#8b4a2b';
  scCtx.fillRect(0, 0, 256, 256);
  saCtx.fillStyle = '#ffffff';
  saCtx.fillRect(0, 0, 256, 256);

  // Patchwork rusty sheets
  const patches = [
    { x: 0, y: 0, w: 140, h: 130, c: '#9b5533' },
    { x: 135, y: 10, w: 121, h: 118, c: '#7a3f24' },
    { x: 10, y: 125, w: 120, h: 131, c: '#6e4c3b' },
    { x: 125, y: 120, w: 131, h: 136, c: '#a45d36' },
  ];
  for (const p of patches) {
    scCtx.fillStyle = p.c;
    scCtx.fillRect(p.x, p.y, p.w, p.h);
    scCtx.strokeStyle = '#3d1e12';
    scCtx.lineWidth = 3;
    scCtx.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
  }
  // Rust streaks
  for (let i = 0; i < 40; i++) {
    scCtx.fillStyle = i % 2 === 0 ? '#5c2b16' : '#c4713b';
    scCtx.fillRect((i * 47) % 240, (i * 83) % 240, 12, 5);
  }
  // See-through holes (jagged rust holes)
  const holes = [
    { x: 64, y: 68, r: 16 },
    { x: 190, y: 74, r: 13 },
    { x: 122, y: 168, r: 19 },
    { x: 52, y: 204, r: 11 },
    { x: 205, y: 196, r: 14 },
  ];
  for (const h of holes) {
    // Dark corroded rim in color texture
    scCtx.fillStyle = '#2d160c';
    scCtx.beginPath();
    scCtx.arc(h.x, h.y, h.r + 4, 0, Math.PI * 2);
    scCtx.fill();
    // Black transparent hole in alphaMap
    saCtx.fillStyle = '#000000';
    saCtx.beginPath();
    saCtx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
    saCtx.fill();
  }
  // Painted rivet/bolt dots on texture
  scCtx.fillStyle = '#bcc4cc';
  for (let bx = 18; bx < 250; bx += 44) {
    for (let by = 18; by < 250; by += 56) {
      scCtx.beginPath();
      scCtx.arc(bx, by, 4, 0, Math.PI * 2);
      scCtx.fill();
    }
  }
  const scrapColorTex = finalizeTexture(scrapC, true, 1, 1, aniso);
  const scrapAlphaTex = finalizeTexture(scrapAlphaC, false, 1, 1, aniso);

  // 7. Concrete Exterior texture
  const [concC, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#b4b9bf';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 360; i++) {
    cCtx.fillStyle = i % 2 === 0 ? '#a4aab0' : '#c3c8ce';
    cCtx.fillRect((i * 67) % 256, (i * 113) % 256, 4, 4);
  }
  cCtx.fillStyle = '#92989f';
  cCtx.fillRect(0, 126, 256, 4);
  const concreteTex = finalizeTexture(concC, true, 1, 1, aniso);

  // 8. Soft Radial Contact Shadow Disc
  const [shadC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 14, 20, 0.55)');
  grad.addColorStop(0.6, 'rgba(10, 14, 20, 0.22)');
  grad.addColorStop(1, 'rgba(10, 14, 20, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(shadC);
  contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTex.needsUpdate = true;

  const wallWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTex,
    roughness: 0.85,
    metalness: 0.04,
  });

  const wallMetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: metalTex,
    roughness: 0.36,
    metalness: 0.68,
  });

  const wallStoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex,
    roughness: 0.9,
    metalness: 0.05,
  });

  const wallScrapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: scrapColorTex,
    alphaMap: scrapAlphaTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.52,
  });

  const wallConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: concreteTex,
    roughness: 0.88,
    metalness: 0.04,
  });

  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7de,
    roughness: 0.28,
    metalness: 0.85,
  });

  return {
    grassTex,
    roadTex,
    woodTex,
    metalTex,
    stoneTex,
    scrapColorTex,
    scrapAlphaTex,
    concreteTex,
    contactShadowTex,
    wallWoodMat,
    wallMetalMat,
    wallStoneMat,
    wallScrapMat,
    wallConcreteMat,
    boltMat,
    dispose: () => {
      grassTex.dispose();
      roadTex.dispose();
      woodTex.dispose();
      metalTex.dispose();
      stoneTex.dispose();
      scrapColorTex.dispose();
      scrapAlphaTex.dispose();
      concreteTex.dispose();
      contactShadowTex.dispose();
      wallWoodMat.dispose();
      wallMetalMat.dispose();
      wallStoneMat.dispose();
      wallScrapMat.dispose();
      wallConcreteMat.dispose();
      boltMat.dispose();
    },
  };
}
