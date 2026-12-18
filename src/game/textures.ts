import * as THREE from 'three';

export interface MallTextureSet {
  wallGrid: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  floorTerrazzo: THREE.CanvasTexture;
  mezzFloor: THREE.CanvasTexture;
  accentCover: THREE.CanvasTexture;
  escalatorTread: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createMallTextureSet(maxAnisotropy: number): MallTextureSet {
  // 1. Architectural Greybox Grid (Walls, Pillars, Ceiling) - represents 2m x 2m tile
  const [wallC, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#cfd4da';
  wCtx.fillRect(0, 0, 512, 512);

  // Subtle concrete grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 512;
    const y = ((i * 197) + Math.floor(i / 7) * 19) % 512;
    wCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,48,58,0.05)';
    wCtx.fillRect(x, y, 2, 2);
  }

  // Minor 0.5m grid (128px)
  wCtx.strokeStyle = 'rgba(72, 84, 98, 0.20)';
  wCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    wCtx.beginPath();
    wCtx.moveTo(g, 0);
    wCtx.lineTo(g, 512);
    wCtx.stroke();
    wCtx.beginPath();
    wCtx.moveTo(0, g);
    wCtx.lineTo(512, g);
    wCtx.stroke();
  }

  // Major 1m seams (256px)
  wCtx.strokeStyle = 'rgba(45, 55, 68, 0.42)';
  wCtx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 256) {
    wCtx.beginPath();
    wCtx.moveTo(g, 0);
    wCtx.lineTo(g, 512);
    wCtx.stroke();
    wCtx.beginPath();
    wCtx.moveTo(0, g);
    wCtx.lineTo(512, g);
    wCtx.stroke();
  }

  // Metric crosshair ticks at intersections
  wCtx.strokeStyle = 'rgba(234, 88, 12, 0.45)';
  wCtx.lineWidth = 2;
  for (const cx of [128, 384]) {
    for (const cy of [128, 384]) {
      wCtx.beginPath();
      wCtx.moveTo(cx - 8, cy);
      wCtx.lineTo(cx + 8, cy);
      wCtx.moveTo(cx, cy - 8);
      wCtx.lineTo(cx, cy + 8);
      wCtx.stroke();
    }
  }
  const wallGrid = finalizeTexture(wallC, true, maxAnisotropy);

  // 2. Bump map matching architectural panel seams
  const [bumpC, bCtx] = makeCanvas(512, 512);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 89) % 512;
    const y = (i * 137) % 512;
    bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#7a7a7a';
    bCtx.fillRect(x, y, 2, 2);
  }
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 4;
  for (let g = 0; g <= 512; g += 256) {
    bCtx.beginPath();
    bCtx.moveTo(g, 0);
    bCtx.lineTo(g, 512);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, g);
    bCtx.lineTo(512, g);
    bCtx.stroke();
  }
  const wallBump = finalizeTexture(bumpC, false, maxAnisotropy);

  // 3. Terrazzo Mall Atrium Floor (2m x 2m slab)
  const [floorC, fCtx] = makeCanvas(512, 512);
  fCtx.fillStyle = '#dde1e6';
  fCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) {
    const x = (i * 113) % 512;
    const y = (i * 179) % 512;
    const tone = i % 3 === 0 ? '#c3c9d1' : i % 3 === 1 ? '#eef1f5' : '#b2bac4';
    fCtx.fillStyle = tone;
    fCtx.fillRect(x, y, 3, 3);
  }
  // Subtle warm brass/slate joint grid
  fCtx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  fCtx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    fCtx.beginPath();
    fCtx.moveTo(g, 0);
    fCtx.lineTo(g, 512);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, g);
    fCtx.lineTo(512, g);
    fCtx.stroke();
  }
  fCtx.strokeStyle = 'rgba(180, 132, 62, 0.25)';
  fCtx.lineWidth = 2;
  fCtx.strokeRect(4, 4, 504, 504);
  const floorTerrazzo = finalizeTexture(floorC, true, maxAnisotropy);

  // 4. Mezzanine Upper Deck Floor (cooler slate greybox tile)
  const [mezzC, mCtx] = makeCanvas(512, 512);
  mCtx.fillStyle = '#b4bcc6';
  mCtx.fillRect(0, 0, 512, 512);
  mCtx.strokeStyle = 'rgba(42, 50, 62, 0.35)';
  mCtx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    mCtx.beginPath();
    mCtx.moveTo(g, 0);
    mCtx.lineTo(g, 512);
    mCtx.stroke();
    mCtx.beginPath();
    mCtx.moveTo(0, g);
    mCtx.lineTo(512, g);
    mCtx.stroke();
  }
  const mezzFloor = finalizeTexture(mezzC, true, maxAnisotropy);

  // 5. Tactical Orange Accent Cover Block (Greybox level-design standard!)
  const [accC, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#ea6c1e';
  aCtx.fillRect(0, 0, 256, 256);
  aCtx.fillStyle = '#d45a12';
  aCtx.fillRect(0, 196, 256, 60);
  // Crisp white metric grid overlay
  aCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  aCtx.lineWidth = 2;
  for (let g = 0; g <= 256; g += 64) {
    aCtx.beginPath();
    aCtx.moveTo(g, 0);
    aCtx.lineTo(g, 256);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, g);
    aCtx.lineTo(256, g);
    aCtx.stroke();
  }
  // Caution hash band near top edge
  aCtx.fillStyle = 'rgba(24, 28, 34, 0.22)';
  for (let x = -32; x < 280; x += 32) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x + 14, 0);
    aCtx.lineTo(x - 2, 22);
    aCtx.lineTo(x - 16, 22);
    aCtx.closePath();
    aCtx.fill();
  }
  const accentCover = finalizeTexture(accC, true, maxAnisotropy);

  // 6. Escalator Tread Texture
  const [escC, eCtx] = makeCanvas(256, 256);
  eCtx.fillStyle = '#333b46';
  eCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    eCtx.fillStyle = '#475261';
    eCtx.fillRect(14, y, 228, 7);
    eCtx.fillStyle = '#1f252d';
    eCtx.fillRect(14, y + 7, 228, 9);
  }
  // Safety yellow edge stripes
  eCtx.fillStyle = '#eab308';
  eCtx.fillRect(0, 0, 12, 256);
  eCtx.fillRect(244, 0, 12, 256);
  const escalatorTread = finalizeTexture(escC, true, maxAnisotropy);

  // 7. Soft Radial Contact Shadow Disc
  const [shC, sCtx] = makeCanvas(128, 128);
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(10, 14, 20, 0.72)');
  grad.addColorStop(0.55, 'rgba(10, 14, 20, 0.30)');
  grad.addColorStop(1, 'rgba(10, 14, 20, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    wallGrid,
    wallBump,
    floorTerrazzo,
    mezzFloor,
    accentCover,
    escalatorTread,
    contactShadow,
    dispose: () => {
      wallGrid.dispose();
      wallBump.dispose();
      floorTerrazzo.dispose();
      mezzFloor.dispose();
      accentCover.dispose();
      escalatorTread.dispose();
      contactShadow.dispose();
    },
  };
}

export function createSignTexture(
  title: string,
  subtext: string | undefined,
  accentColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#181e26';
  ctx.fillRect(0, 0, 512, 128);

  // Accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 14, 128);
  ctx.fillRect(14, 118, 498, 10);

  // Subtle architectural frame
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 10, 480, 100);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Space Grotesk", "Inter", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 38, subtext ? 48 : 64);

  if (subtext) {
    ctx.fillStyle = accentColor;
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(subtext, 38, 86);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
