import * as THREE from 'three';

// Deterministic RNG so the arena looks the same every run.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

// 3-step cel ramp used as gradientMap on every toon material.
export function createGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, rand: () => number, count: number, alpha: number, light: boolean) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3;
    ctx.fillStyle = light ? `rgba(255,240,210,${alpha * rand()})` : `rgba(10,8,6,${alpha * rand()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function crack(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, rand: () => number) {
  ctx.strokeStyle = 'rgba(12,10,8,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  let px = x;
  let py = y;
  let angle = rand() * Math.PI * 2;
  for (let d = 0; d < len; d += 8 + rand() * 10) {
    angle += (rand() - 0.5) * 1.1;
    px += Math.cos(angle) * 10;
    py += Math.sin(angle) * 10;
    ctx.lineTo(px, py);
  }
  ctx.stroke();
}

// Hand-painted concrete floor: warm grey slabs, cracks, stains, scuffs,
// a painted centre ring and hazard ticks. One tile, repeat 2x2.
export function createFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const [c, ctx] = canvas(size);
  const rand = rng(1337);
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#6b6252');
  base.addColorStop(0.5, '#5f5747');
  base.addColorStop(1, '#544c3e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Slab joints
  ctx.strokeStyle = 'rgba(30,26,20,0.65)';
  ctx.lineWidth = 5;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo((i * size) / 4, 0); ctx.lineTo((i * size) / 4, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, (i * size) / 4); ctx.lineTo(size, (i * size) / 4); ctx.stroke();
  }
  // Per-slab tint wash (painted, uneven)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,160,0.05)' : 'rgba(20,16,10,0.07)';
      ctx.fillRect((x * size) / 4 + 3, (y * size) / 4 + 3, size / 4 - 6, size / 4 - 6);
    }
  }
  speckle(ctx, size, rand, 2600, 0.14, true);
  speckle(ctx, size, rand, 3200, 0.18, false);
  // Oil / scorch stains
  for (let i = 0; i < 14; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(20,14,8,0.35)');
    g.addColorStop(1, 'rgba(20,14,8,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 7; i++) crack(ctx, rand() * size, rand() * size, 60 + rand() * 140, rand);
  // Painted centre target (tile centre = arena centre when repeat is even)
  ctx.strokeStyle = 'rgba(255,227,92,0.38)';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, 150, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,227,92,0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, 190, 0, Math.PI * 2); ctx.stroke();
  // Hazard ticks along edges
  ctx.fillStyle = 'rgba(255,170,40,0.55)';
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(20 + i * 128, 20);
    ctx.rotate(0.6);
    ctx.fillRect(0, -8, 60, 16);
    ctx.restore();
    ctx.save();
    ctx.translate(20 + i * 128, size - 20);
    ctx.rotate(-0.6);
    ctx.fillRect(0, -8, 60, 16);
    ctx.restore();
  }
  const t = toTexture(c, true);
  t.repeat.set(2, 2);
  return t;
}

// Bump companion for the floor: cracks / stains read as dents.
export function createFloorBumpTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const rand = rng(991);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const g = 90 + Math.floor(rand() * 80);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 2 + rand() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 5; i++) crack(ctx, rand() * size, rand() * size, 50 + rand() * 100, rand);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

// Painted wall panel: rusty teal panels, rivets, grime streaks, hazard stripe.
export function createWallTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const rand = rng(42);
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#5d7d8a');
  base.addColorStop(0.7, '#4a6878');
  base.addColorStop(1, '#3d5566');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Panels
  ctx.strokeStyle = 'rgba(15,20,24,0.7)';
  ctx.lineWidth = 4;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo((i * size) / 3, 0); ctx.lineTo((i * size) / 3, size); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, size * 0.55); ctx.lineTo(size, size * 0.55); ctx.stroke();
  // Rivets
  ctx.fillStyle = 'rgba(20,24,28,0.9)';
  for (let i = 0; i < 3; i++) {
    for (const y of [18, size * 0.55 - 12, size - 18]) {
      ctx.beginPath(); ctx.arc((i * size) / 3 + 14, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(((i + 1) * size) / 3 - 14, y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  speckle(ctx, size, rand, 1200, 0.12, true);
  speckle(ctx, size, rand, 1600, 0.16, false);
  // Rust streaks from rivets
  for (let i = 0; i < 10; i++) {
    const x = rand() * size;
    const y = rand() * size * 0.5;
    const g = ctx.createLinearGradient(0, y, 0, y + 120 + rand() * 140);
    g.addColorStop(0, 'rgba(150,70,30,0.35)');
    g.addColorStop(1, 'rgba(150,70,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 6 + rand() * 8, 120 + rand() * 140);
  }
  // Hazard stripe near the bottom
  for (let x = 0; x < size; x += 64) {
    ctx.fillStyle = (x / 64) % 2 === 0 ? '#e8a33d' : '#2c3136';
    ctx.save();
    ctx.translate(x, size - 34);
    ctx.transform(1, 0, -0.5, 1, 0, 0);
    ctx.fillRect(0, 0, 64, 34);
    ctx.restore();
  }
  return toTexture(c, true);
}

// Painted sky backdrop: warm sunset gradient, hand-brushed clouds, sun disc.
export function createSkyTexture(): THREE.CanvasTexture {
  const size = 1024;
  const [c, ctx] = canvas(size);
  const rand = rng(7);
  // Top of canvas = zenith (blue), warm horizon band at the middle, sand below.
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#243a66');
  g.addColorStop(0.32, '#4a7fa8');
  g.addColorStop(0.47, '#e08a4e');
  g.addColorStop(0.55, '#f2a65a');
  g.addColorStop(0.72, '#d9b27c');
  g.addColorStop(1, '#b99a68');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // Sun
  const sun = ctx.createRadialGradient(size * 0.68, size * 0.42, 10, size * 0.68, size * 0.42, 190);
  sun.addColorStop(0, 'rgba(255,240,190,1)');
  sun.addColorStop(0.25, 'rgba(255,210,120,0.9)');
  sun.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(size * 0.68, size * 0.42, 190, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(size * 0.68, size * 0.42, 62, 0, Math.PI * 2); ctx.fill();
  // Brushed clouds
  for (let i = 0; i < 16; i++) {
    const x = rand() * size;
    const y = rand() * size * 0.55;
    ctx.fillStyle = `rgba(255,${200 + Math.floor(rand() * 30)},170,${0.14 + rand() * 0.14})`;
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      ctx.ellipse(x + (rand() - 0.5) * 140, y + (rand() - 0.5) * 24, 40 + rand() * 60, 12 + rand() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  speckle(ctx, size, rand, 500, 0.08, true);
  return toTexture(c);
}

// Painted wall sign / billboard texture (2D hand-drawn prop).
export function createSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(512);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 14;
  ctx.strokeRect(22, 22, 468, 468);
  ctx.fillStyle = fg;
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.split(' ');
  words.forEach((w, i) => ctx.fillText(w, 256, 256 + (i - (words.length - 1) / 2) * 104));
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.arc(256, 90, 16, 0, Math.PI * 2); ctx.fill();
  return toTexture(c);
}

// Soft scorch decal: irregular burnt blob with ember rim.
export function createScorchTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  const rand = rng(55);
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const r = 30 + rand() * 80;
    const x = size / 2 + Math.cos(a) * r * 0.4;
    const y = size / 2 + Math.sin(a) * r * 0.4;
    const rad = 18 + rand() * 42;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(8,6,5,0.85)');
    g.addColorStop(0.7, 'rgba(20,12,8,0.5)');
    g.addColorStop(1, 'rgba(30,16,8,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,140,50,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, 96 + rand() * 10, 0, Math.PI * 2); ctx.stroke();
  return toTexture(c);
}

// Chalk / paint decal: ring + scuff, transparent.
export function createChalkTexture(color: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  const rand = rng(77);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.2) {
    const r = 90 + (rand() - 0.5) * 14;
    const x = size / 2 + Math.cos(a) * r;
    const y = size / 2 + Math.sin(a) * r;
    if (a === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 2 + rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c);
}

// Crate / barrel painted texture.
export function createCrateTexture(base: string, band: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(20,14,8,0.6)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(size - 10, size - 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(size - 10, 10); ctx.lineTo(10, size - 10); ctx.stroke();
  ctx.fillStyle = band;
  ctx.fillRect(0, size * 0.42, size, 26);
  speckle(ctx, size, rng(3), 300, 0.15, false);
  return toTexture(c);
}
