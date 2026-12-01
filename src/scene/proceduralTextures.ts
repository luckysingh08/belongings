import * as THREE from 'three';

/**
 * High-Fidelity Procedural Botanical & PBR Textures
 * -------------------------------------------------
 * 100% self-contained CanvasTextures (zero external fetches or 404s):
 *  - Photorealistic ruffled 5-petal velvety meadow blossom (veins + velvet throat + golden eye)
 *  - Rich veined broadleaf emerald foliage rosette
 *  - Velvety rose petal grain
 *  - High-detail terrain micro-grain & bump map
 *  - Soft radial contact shadow & atmospheric mist puffs
 */

export interface ProceduralTexturePack {
  terrainDetailColor: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  petalGrain: THREE.CanvasTexture;
  blossomMap: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  lavenderMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createTerrainDetailTextures(maxAnisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#dddad3';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRand(4219);

  // Fine organic mineral & soil grain
  for (let i = 0; i < 8200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.0 + rand() * 4.8;
    const shade = Math.floor(192 + (rand() - 0.5) * 58);
    cCtx.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 4}, 0.22)`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const bShade = Math.floor(128 + (rand() - 0.5) * 105);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.3)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Wind-rippled soil / geological micro-strata
  for (let i = 0; i < 200; i++) {
    const yBase = rand() * size;
    const alpha = 0.05 + rand() * 0.08;
    const bright = rand() > 0.5 ? 238 : 148;
    cCtx.strokeStyle = `rgba(${bright}, ${bright - 2}, ${bright - 5}, ${alpha})`;
    cCtx.lineWidth = 1 + rand() * 2.2;
    cCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = yBase + Math.sin((x / size) * Math.PI * 2 + i) * 3.8;
      if (x === 0) cCtx.moveTo(x, y);
      else cCtx.lineTo(x, y);
    }
    cCtx.stroke();

    const bVal = rand() > 0.5 ? 195 : 65;
    bCtx.strokeStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.2)`;
    bCtx.lineWidth = 1.4 + rand() * 2.4;
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = yBase + Math.sin((x / size) * Math.PI * 2 + i) * 3.8;
      if (x === 0) bCtx.moveTo(x, y);
      else bCtx.lineTo(x, y);
    }
    bCtx.stroke();
  }

  const color = new THREE.CanvasTexture(colorCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(40, 64);
  color.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(40, 64);
  bump.anisotropy = maxAnisotropy;

  return { color, bump };
}

/**
 * Photorealistic 512x512 8-petal alpine cosmos / wild daisy / poppy texture.
 * Pure luminous sunlit white petals ensure every vibrant meadow tint (golden yellow,
 * hot pink, scarlet red, pure white, tangerine, lavender) renders crisp and true,
 * centered around a richly textured golden-amber pollen disc!
 */
function createBlossomTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const rand = seededRand(9137);

  ctx.clearRect(0, 0, size, size);

  const petalCount = 8;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const sc = 0.94 + rand() * 0.12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Pure white-to-warm-ivory gradient so any flower tint stays luminous & natural
    const grad = ctx.createRadialGradient(0, -34 * sc, 10, 0, -118 * sc, 138 * sc);
    grad.addColorStop(0.0, '#d8d2d0');
    grad.addColorStop(0.24, '#f2f0ee');
    grad.addColorStop(0.68, '#ffffff');
    grad.addColorStop(1.0, '#f5f4f6');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(
      -54 * sc, -48 * sc,
      -82 * sc, -154 * sc,
      -30 * sc, -214 * sc
    );
    // Natural cosmos scalloped tip
    ctx.quadraticCurveTo(-12 * sc, -204 * sc, 0, -218 * sc);
    ctx.quadraticCurveTo(12 * sc, -204 * sc, 30 * sc, -214 * sc);
    ctx.bezierCurveTo(
      82 * sc, -154 * sc,
      54 * sc, -48 * sc,
      0, -18
    );
    ctx.closePath();
    ctx.fill();

    // Subtle crisp petal overlap edge
    ctx.strokeStyle = 'rgba(130, 120, 125, 0.16)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Delicate sunlit botanical petal flutes/ribs
    ctx.strokeStyle = 'rgba(145, 138, 140, 0.22)';
    for (let v = -3; v <= 3; v++) {
      ctx.lineWidth = v === 0 ? 1.9 : 1.15;
      ctx.beginPath();
      ctx.moveTo(v * 3.2, -26);
      ctx.quadraticCurveTo(
        v * 11 * sc,
        -112 * sc,
        v * 15 * sc,
        -196 * sc + Math.abs(v) * 6
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  // Soft warm shadow ring directly beneath the raised pollen disc
  const ringGrad = ctx.createRadialGradient(cx, cy, 26, cx, cy, 66);
  ringGrad.addColorStop(0.0, 'rgba(92, 52, 18, 0.58)');
  ringGrad.addColorStop(0.55, 'rgba(115, 70, 24, 0.24)');
  ringGrad.addColorStop(1.0, 'rgba(115, 70, 24, 0.0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fill();

  // Rich textured sunlit golden-amber pollen disc (like cosmos, daisies & alpine flowers)
  const discGrad = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 48);
  discGrad.addColorStop(0.0, '#ffe878');
  discGrad.addColorStop(0.45, '#f2a41e');
  discGrad.addColorStop(0.84, '#b85c12');
  discGrad.addColorStop(1.0, '#78340c');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();

  // Tiny sunlit pollen grains speckling the disc
  for (let p = 0; p < 75; p++) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * 40;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(255, 244, 175, 0.85)' : 'rgba(128, 56, 12, 0.62)';
    ctx.beginPath();
    ctx.arc(px, py, 2.2 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Rich deep-emerald broadleaf foliage tuft texture (alpha-tested)
 * creating the lush shaded green bed beneath the flowers.
 */
function createFoliageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const leaves = [
    { x: 128, y: 248, ang: -0.58, len: 158, w: 46, c1: '#1d3a18', c2: '#396426' },
    { x: 128, y: 248, ang: 0.56, len: 162, w: 48, c1: '#1a3615', c2: '#355f23' },
    { x: 128, y: 248, ang: -0.22, len: 192, w: 54, c1: '#21441b', c2: '#46742e' },
    { x: 128, y: 248, ang: 0.24, len: 186, w: 52, c1: '#22471d', c2: '#4a7a31' },
    { x: 128, y: 248, ang: 0.0, len: 145, w: 44, c1: '#285221', c2: '#558738' },
  ];

  for (const lf of leaves) {
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.ang);

    const grad = ctx.createLinearGradient(0, 0, 0, -lf.len);
    grad.addColorStop(0, lf.c1);
    grad.addColorStop(0.65, lf.c2);
    grad.addColorStop(1, '#689942');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-lf.w, -lf.len * 0.32, -lf.w * 0.85, -lf.len * 0.78, 0, -lf.len);
    ctx.bezierCurveTo(lf.w * 0.85, -lf.len * 0.78, lf.w, -lf.len * 0.32, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Central leaf midrib vein
    ctx.strokeStyle = 'rgba(135, 178, 86, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, -lf.len * 0.88);
    ctx.stroke();

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(18, 14, 16, 0.58)');
  grad.addColorStop(0.45, 'rgba(18, 14, 16, 0.28)');
  grad.addColorStop(0.8, 'rgba(18, 14, 16, 0.06)');
  grad.addColorStop(1, 'rgba(18, 14, 16, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistSpriteTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rand = seededRand(8871);
  for (let i = 0; i < 18; i++) {
    const cx = size * (0.28 + rand() * 0.44);
    const cy = size * (0.34 + rand() * 0.32);
    const rad = size * (0.18 + rand() * 0.24);
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, 'rgba(255, 242, 228, 0.14)');
    grad.addColorStop(0.55, 'rgba(255, 236, 218, 0.06)');
    grad.addColorStop(1, 'rgba(255, 236, 218, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPetalGrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.62, '#f4eaee');
  grad.addColorStop(1, '#c7b0ba');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const x = (i / 28) * size;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size);
    ctx.quadraticCurveTo(x, size * 0.5, x, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Photorealistic 512x512 billowing lavender spike cluster texture:
 * multiple upright tapering stalks lined with layered sunlit florets & buds,
 * creating the lush feathery lavender mounds seen in the reference photograph.
 */
function createLavenderSpikeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(7741);

  ctx.clearRect(0, 0, size, size);

  const stalks = [
    { x0: 256, x1: 112, y1: 145, sc: 0.88 },
    { x0: 256, x1: 158, y1: 98, sc: 0.95 },
    { x0: 256, x1: 204, y1: 68, sc: 1.0 },
    { x0: 256, x1: 256, y1: 42, sc: 1.08 },
    { x0: 256, x1: 306, y1: 66, sc: 1.0 },
    { x0: 256, x1: 352, y1: 102, sc: 0.94 },
    { x0: 256, x1: 398, y1: 150, sc: 0.86 },
    { x0: 256, x1: 180, y1: 128, sc: 0.84 },
    { x0: 256, x1: 332, y1: 126, sc: 0.84 },
  ];

  // Slender silvery-sage stems & base foliage
  for (const st of stalks) {
    ctx.strokeStyle = 'rgba(84, 108, 72, 0.92)';
    ctx.lineWidth = 4.5 * st.sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(st.x0, size - 4);
    ctx.quadraticCurveTo((st.x0 + st.x1) * 0.5, size * 0.58, st.x1, st.y1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(72, 98, 64, 0.88)';
    ctx.beginPath();
    ctx.ellipse(
      st.x0 + (st.x1 - st.x0) * 0.22,
      size - 48,
      9 * st.sc,
      48 * st.sc,
      (st.x1 - st.x0) * 0.0032,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Dense tiered whorls of soft lavender florets along top 64% of each stalk
  for (const st of stalks) {
    const tiers = 14;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const curveT = 0.36 + f * 0.64;
      const omt = 1 - curveT;
      const cx = (st.x0 + st.x1) * 0.5;
      const cy = size * 0.58;
      const px = omt * omt * st.x0 + 2 * omt * curveT * cx + curveT * curveT * st.x1;
      const py = omt * omt * (size - 4) + 2 * omt * curveT * cy + curveT * curveT * st.y1;

      const taper = 1.0 - f * 0.42;
      for (let b = 0; b < 4; b++) {
        const ox = (rand() - 0.5) * 28 * taper * st.sc;
        const oy = (rand() - 0.5) * 14 * st.sc;
        const rx = (8 + rand() * 5.5) * taper * st.sc;
        const ry = (11 + rand() * 6.5) * taper * st.sc;

        const grad = ctx.createRadialGradient(
          px + ox - rx * 0.25,
          py + oy - ry * 0.3,
          1,
          px + ox,
          py + oy,
          ry * 1.1
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#f6f4f8');
        grad.addColorStop(1, '#c8c4cc');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(px + ox, py + oy, rx, ry, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createProceduralTexturePack(
  renderer: THREE.WebGLRenderer
): ProceduralTexturePack {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const { color, bump } = createTerrainDetailTextures(maxAniso);
  const contactShadow = createContactShadowTexture();
  const mistSprite = createMistSpriteTexture();
  const petalGrain = createPetalGrainTexture(maxAniso);
  const blossomMap = createBlossomTexture(maxAniso);
  const foliageMap = createFoliageTexture(maxAniso);
  const lavenderMap = createLavenderSpikeTexture(maxAniso);

  return {
    terrainDetailColor: color,
    terrainBump: bump,
    contactShadow,
    mistSprite,
    petalGrain,
    blossomMap,
    foliageMap,
    lavenderMap,
    dispose: () => {
      color.dispose();
      bump.dispose();
      contactShadow.dispose();
      mistSprite.dispose();
      petalGrain.dispose();
      blossomMap.dispose();
      foliageMap.dispose();
      lavenderMap.dispose();
    },
  };
}
