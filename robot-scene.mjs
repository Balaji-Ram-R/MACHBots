// Homepage hero only. Every other page skips this file entirely.
// The Spline runtime is fetched after the page is usable, while a still image of
// the robot holds its place.

const hero = document.querySelector('.robot-hero');

let storedMotion = null;
try { storedMotion = sessionStorage.getItem('motion'); } catch {}

// One source of truth for "should the hero be animating right now?"
const motion = {
  inView: true,
  // Data-saver visitors keep the still image unless they press play.
  // A choice made earlier in the visit wins (app.js stores it).
  paused: storedMotion ? storedMotion === 'paused' : Boolean(navigator.connection?.saveData),
  listeners: new Set(),
  get running() {
    return this.inView && !this.paused && !document.hidden;
  },
  update() {
    this.listeners.forEach((listener) => listener(this.running));
  },
  onChange(listener) {
    this.listeners.add(listener);
    listener(this.running);
  },
};

// ==========================================================================
// 3D robot face (logo-inspired visor, eyes and ear pods)
// ==========================================================================
const faceCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const faceNormVec = (v) => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};

// Analytic fit to Head 2's subdivided Catmull-Clark front visor contour
const headFrontSurface = (x, y) => {
  const x2 = x * x;
  const dy = y - 4.5;
  const z =
    42.6974 -
    0.013357 * x2 -
    0.00000769797 * x2 * x2 +
    0.018522 * dy -
    0.00579048 * dy * dy -
    0.00000118051 * x2 * dy * dy;
  const dzdx = -0.026714 * x - 0.00003079188 * x2 * x - 0.00000236102 * x * dy * dy;
  const dzdy = 0.018522 - 0.01158096 * dy - 0.00000236102 * x2 * dy;
  return { pos: [x, y, z], norm: faceNormVec([-dzdx, -dzdy, 1]) };
};

// Analytic fit to Head 2's subdivided side temple/ear bays
const headSideSurface = (sideSign, y, z) => {
  const dy = y - 9.5;
  const dz = z + 6.0;
  const xMag =
    38.6305 +
    0.118108 * dy -
    0.00662578 * dy * dy +
    0.0141619 * dz -
    0.0192174 * dz * dz -
    0.00955664 * dy * dz;
  const dxdy = 0.118108 - 0.01325156 * dy - 0.00955664 * dz;
  const dxdz = 0.0141619 - 0.0384348 * dz - 0.00955664 * dy;
  return {
    pos: [sideSign * xMag, y, z],
    norm: faceNormVec([sideSign, -sideSign * dxdy, -sideSign * dxdz]),
  };
};

const sampleRoundedRect = (halfW, halfH, radius, steps) => {
  const r = Math.min(radius, halfW - 0.01, halfH - 0.01);
  const straightH = Math.max(0.01, (halfW - r) * 2);
  const straightV = Math.max(0.01, (halfH - r) * 2);
  const arcLen = Math.PI * 0.5 * r;
  const total = 2 * straightH + 2 * straightV + 4 * arcLen;
  const ix = halfW - r;
  const iy = halfH - r;
  const pts = [];

  for (let i = 0; i < steps; i++) {
    let s = (i / steps) * total;
    if (s < straightH) {
      pts.push([-ix + s, halfH]);
    } else if ((s -= straightH) < arcLen) {
      const a = Math.PI * 0.5 - (s / arcLen) * (Math.PI * 0.5);
      pts.push([ix + r * Math.cos(a), iy + r * Math.sin(a)]);
    } else if ((s -= arcLen) < straightV) {
      pts.push([halfW, iy - s]);
    } else if ((s -= straightV) < arcLen) {
      const a = -(s / arcLen) * (Math.PI * 0.5);
      pts.push([ix + r * Math.cos(a), -iy + r * Math.sin(a)]);
    } else if ((s -= arcLen) < straightH) {
      pts.push([ix - s, -halfH]);
    } else if ((s -= straightH) < arcLen) {
      const a = -Math.PI * 0.5 - (s / arcLen) * (Math.PI * 0.5);
      pts.push([-ix + r * Math.cos(a), -iy + r * Math.sin(a)]);
    } else if ((s -= arcLen) < straightV) {
      pts.push([-halfW, -iy + s]);
    } else {
      s -= straightV;
      const a = Math.PI - (s / arcLen) * (Math.PI * 0.5);
      pts.push([-ix + r * Math.cos(a), iy + r * Math.sin(a)]);
    }
  }
  return pts;
};

const sampleCircle2D = (radius, steps) =>
  Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  });

const ensureOutwardWinding = ({ vertices, normals = undefined, indices }) => {
  let vol = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = 3 * indices[i];
    const b = 3 * indices[i + 1];
    const c = 3 * indices[i + 2];
    vol +=
      vertices[a] * (vertices[b + 1] * vertices[c + 2] - vertices[b + 2] * vertices[c + 1]) +
      vertices[a + 1] * (vertices[b + 2] * vertices[c] - vertices[b] * vertices[c + 2]) +
      vertices[a + 2] * (vertices[b] * vertices[c + 1] - vertices[b + 1] * vertices[c]);
  }
  if (vol < 0) {
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }
  return normals ? { vertices, normals, indices } : { vertices, indices };
};

const buildClosedTubeMesh = ({ spineSamples, rx, rz, zOffset = 0, ringSegs = 8 }) => {
  const n = spineSamples.length;
  const vertices = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i < n; i++) {
    const prev = spineSamples[(i - 1 + n) % n].pos;
    const curr = spineSamples[i].pos;
    const next = spineSamples[(i + 1) % n].pos;
    const N = spineSamples[i].norm;
    const T = faceNormVec([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]);
    const B = faceNormVec(faceCross(N, T));
    const Northo = faceNormVec(faceCross(T, B));

    for (let j = 0; j < ringSegs; j++) {
      const th = (j / ringSegs) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      vertices.push(
        curr[0] + B[0] * (rx * c) + Northo[0] * (rz * s + zOffset),
        curr[1] + B[1] * (rx * c) + Northo[1] * (rz * s + zOffset),
        curr[2] + B[2] * (rx * c) + Northo[2] * (rz * s + zOffset),
      );
      const nr = faceNormVec([
        B[0] * (c / rx) + Northo[0] * (s / rz),
        B[1] * (c / rx) + Northo[1] * (s / rz),
        B[2] * (c / rx) + Northo[2] * (s / rz),
      ]);
      normals.push(nr[0], nr[1], nr[2]);
    }
  }

  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < ringSegs; j++) {
      const j2 = (j + 1) % ringSegs;
      const a = i * ringSegs + j;
      const b = i2 * ringSegs + j;
      const c = i2 * ringSegs + j2;
      const d = i * ringSegs + j2;
      indices.push(a, b, c, a, c, d);
    }
  }

  return ensureOutwardWinding({ vertices, normals, indices });
};

const buildClosedPillMesh = ({
  perimeter2D,
  center2D,
  mapSurface,
  baseOffset,
  domeHeight,
  backDepth,
  radialRings = 3,
  localOrigin = null,
}) => {
  const n = perimeter2D.length;
  const vertices = [];
  const indices = [];
  const ox = localOrigin ? localOrigin[0] : 0;
  const oy = localOrigin ? localOrigin[1] : 0;
  const oz = localOrigin ? localOrigin[2] : 0;

  const pushPt = (surf, offset) => {
    vertices.push(
      surf.pos[0] + surf.norm[0] * offset - ox,
      surf.pos[1] + surf.norm[1] * offset - oy,
      surf.pos[2] + surf.norm[2] * offset - oz,
    );
  };

  const cSurf = mapSurface(center2D[0], center2D[1]);
  pushPt(cSurf, baseOffset + domeHeight);

  for (let r = 1; r <= radialRings; r++) {
    const t = r / radialRings;
    const lift = baseOffset + domeHeight * Math.sqrt(Math.max(0, 1 - t * t));
    for (let i = 0; i < n; i++) {
      const s = mapSurface(
        center2D[0] + (perimeter2D[i][0] - center2D[0]) * t,
        center2D[1] + (perimeter2D[i][1] - center2D[1]) * t,
      );
      pushPt(s, lift);
    }
  }

  const backStart = 1 + radialRings * n;
  for (let i = 0; i < n; i++) {
    const s = mapSurface(perimeter2D[i][0], perimeter2D[i][1]);
    pushPt(s, backDepth);
  }
  const backCenter = backStart + n;
  pushPt(cSurf, backDepth);

  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    indices.push(0, 1 + i2, 1 + i);
  }
  for (let r = 1; r < radialRings; r++) {
    const r0 = 1 + (r - 1) * n;
    const r1 = 1 + r * n;
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;
      indices.push(r0 + i, r0 + i2, r1 + i2, r0 + i, r1 + i2, r1 + i);
    }
  }
  const fOut = 1 + (radialRings - 1) * n;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    indices.push(
      fOut + i,
      fOut + i2,
      backStart + i2,
      fOut + i,
      backStart + i2,
      backStart + i,
    );
  }
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    indices.push(backCenter, backStart + i, backStart + i2);
  }

  return ensureOutwardWinding({ vertices, indices });
};

const customizeRobotFace = async (spline) => {
  try {
    const head2 = spline.findObjectByName('Head 2');
    const headEmpty = spline.findObjectByName('Head');
    const parentTarget = head2 || headEmpty;
    if (!parentTarget) return;

    const faceGroup = await spline.createObject('Group', {
      name: 'MachFaceOverlay',
      parent: parentTarget,
      position: head2 ? [0, 0, 0] : [0, 42.94, 4.0],
    });

    const chromeFallbackMat = {
      color: '#111520',
      roughness: 0.18,
      metalness: 0.92,
      reflectivity: 1.0,
    };
    let useSharedChrome = true;
    let hasWebGPU = false;
    let opticMat;
    let hairlineMat;

    try {
      opticMat = await spline.createCustomMaterial(
        (three) =>
          new three.MeshStandardNodeMaterial({
            color: 0xdcebff,
            emissive: 0x8db9f0,
            emissiveIntensity: 1.45,
            roughness: 0.14,
            metalness: 0.08,
          }),
      );
      hairlineMat = await spline.createCustomMaterial(
        (three) =>
          new three.MeshStandardNodeMaterial({
            color: 0xc2dcfc,
            emissive: 0x8db9f0,
            emissiveIntensity: 1.05,
            roughness: 0.18,
            metalness: 0.12,
          }),
      );
      hasWebGPU = true;
    } catch {
      opticMat = { color: '#DCEBFF', roughness: 0.14, metalness: 0.06, reflectivity: 0.96 };
      hairlineMat = { color: '#A8CAFA', roughness: 0.18, metalness: 0.12, reflectivity: 0.94 };
    }

    const visorGlassMat = {
      color: '#05070d',
      roughness: 0.09,
      metalness: 0.28,
      reflectivity: 1.0,
    };

    const addCustomPart = async (name, meshData, material, parent = faceGroup) => {
      const resolvedMat = material === 'Parts' && !useSharedChrome ? chromeFallbackMat : material;
      const opts = {
        name,
        parent,
        vertices: meshData.vertices,
        indices: meshData.indices,
        material: resolvedMat,
        castShadow: false,
        receiveShadow: false,
        ...(meshData.normals ? { normals: meshData.normals } : {}),
      };
      try {
        return await spline.createObject('CustomMesh', opts);
      } catch (err) {
        if (resolvedMat === 'Parts') {
          useSharedChrome = false;
          return spline.createObject('CustomMesh', { ...opts, material: chromeFallbackMat });
        }
        throw err;
      }
    };

    // 1. Extended rounded-rectangle dark obsidian chrome bezel + smooth dark visor glass + luminous hairline outline
    const visorCenterY = 4.5;
    const visorBezelMesh = buildClosedTubeMesh({
      spineSamples: sampleRoundedRect(22.4, 15.0, 5.8, 56).map(([x, y]) =>
        headFrontSurface(x, y + visorCenterY),
      ),
      rx: 1.65,
      rz: 1.45,
      zOffset: 0.48,
      ringSegs: 8,
    });
    await addCustomPart('MachVisorBezel', visorBezelMesh, 'Parts');

    const visorGlassMesh = buildClosedPillMesh({
      perimeter2D: sampleRoundedRect(20.8, 13.7, 5.0, 48).map(([x, y]) => [x, y + visorCenterY]),
      center2D: [0, visorCenterY],
      mapSurface: headFrontSurface,
      baseOffset: 0.54,
      domeHeight: 0.08,
      backDepth: -0.65,
      radialRings: 3,
    });
    await addCustomPart('MachVisorGlass', visorGlassMesh, visorGlassMat);

    const visorRimMesh = buildClosedTubeMesh({
      spineSamples: sampleRoundedRect(20.6, 13.5, 4.9, 56).map(([x, y]) =>
        headFrontSurface(x, y + visorCenterY),
      ),
      rx: 0.46,
      rz: 0.46,
      zOffset: 0.98,
      ringSegs: 6,
    });
    await addCustomPart('MachVisorOutline', visorRimMesh, hairlineMat);

    // 2. Two larger extended vertical rounded-rectangle eyes anchored around local blink pivots
    const eyePivots = [];
    for (const side of [-1, 1]) {
      const cx = side * 8.5;
      const cy = visorCenterY;
      const label = side < 0 ? 'Left' : 'Right';
      const eyeCenterZ = headFrontSurface(cx, cy).pos[2];

      const socketMesh = buildClosedPillMesh({
        perimeter2D: sampleRoundedRect(4.2, 10.0, 2.85, 36).map(([x, y]) => [cx + x, cy + y]),
        center2D: [cx, cy],
        mapSurface: headFrontSurface,
        baseOffset: 0.66,
        domeHeight: 0.12,
        backDepth: -0.65,
        radialRings: 2,
      });
      await addCustomPart(`MachEyeSocket${label}`, socketMesh, 'Parts');

      const eyePivot = await spline.createObject('Group', {
        name: `MachEyePivot${label}`,
        parent: faceGroup,
        position: [cx, cy, eyeCenterZ],
      });

      const eyeMesh = buildClosedPillMesh({
        perimeter2D: sampleRoundedRect(3.65, 9.35, 2.15, 36).map(([x, y]) => [cx + x, cy + y]),
        center2D: [cx, cy],
        mapSurface: headFrontSurface,
        baseOffset: 0.92,
        domeHeight: 0.9,
        backDepth: -0.65,
        radialRings: 3,
        localOrigin: [cx, cy, eyeCenterZ],
      });
      await addCustomPart(`MachEye${label}`, eyeMesh, opticMat, eyePivot);
      eyePivots.push({ obj: eyePivot, baseZ: eyeCenterZ });
    }

    // 3. Left & right circular temple ear-pod housings with subtle hairline accent rings
    for (const side of [-1, 1]) {
      const y0 = 9.5;
      const z0 = -6.0;
      const label = side < 0 ? 'Left' : 'Right';
      const mapEar = (dy, dz) => headSideSurface(side, y0 + dy, z0 + dz);

      const earFrameMesh = buildClosedTubeMesh({
        spineSamples: sampleCircle2D(11.2, 36).map(([dy, dz]) => mapEar(dy, dz)),
        rx: 1.45,
        rz: 1.5,
        zOffset: 0.55,
        ringSegs: 8,
      });
      await addCustomPart(`MachEarFrame${label}`, earFrameMesh, 'Parts');

      const earDiscMesh = buildClosedPillMesh({
        perimeter2D: sampleCircle2D(9.6, 28).map(([dy, dz]) => [y0 + dy, z0 + dz]),
        center2D: [y0, z0],
        mapSurface: (y, z) => headSideSurface(side, y, z),
        baseOffset: 0.55,
        domeHeight: 0.55,
        backDepth: -1.1,
        radialRings: 2,
      });
      await addCustomPart(`MachEarDisc${label}`, earDiscMesh, 'Parts');

      const earGlowMesh = buildClosedTubeMesh({
        spineSamples: sampleCircle2D(9.95, 36).map(([dy, dz]) => mapEar(dy, dz)),
        rx: 0.44,
        rz: 0.44,
        zOffset: 1.38,
        ringSegs: 6,
      });
      await addCustomPart(`MachEarOutline${label}`, earGlowMesh, hairlineMat);
    }

    // 4. Scoped zero-shadow head catchlight so eyes & outlines glow cleanly on both WebGL and WebGPU
    await spline.createObject('PointLight', {
      name: 'MachVisorGlowLight',
      parent: faceGroup,
      position: [0, 5.5, 68],
      color: '#B8D6FA',
      intensity: hasWebGPU ? 0.9 : 1.9,
      distance: 88,
      decay: 2,
      shadows: false,
    });
    if (!hasWebGPU) {
      for (const side of [-1, 1]) {
        await spline.createObject('PointLight', {
          name: `MachEarFillLight${side < 0 ? 'Left' : 'Right'}`,
          parent: faceGroup,
          position: [side * 58, 10, -5],
          color: '#A8CAFA',
          intensity: 1.35,
          distance: 48,
          decay: 2,
          shadows: false,
        });
      }
    }
    return eyePivots;
  } catch (err) {
    console.warn('Skipped robot face overlay customization:', err);
    return [];
  }
};

const createEyeBlinkController = (eyePivots, spline) => {
  if (!eyePivots?.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return { pause: () => {}, resume: () => {} };
  }

  let timeoutId = null;
  let rafId = null;
  let active = true;
  let doubleQueued = false;

  const applyBlinkScale = (scaleY) => {
    const closeAmt = Math.max(0, Math.min(1, (1 - scaleY) / 0.94));
    const scaleX = 1 + 0.08 * closeAmt;
    const pushZ = 0.78 * closeAmt;
    for (const pivot of eyePivots) {
      pivot.obj.scale.y = scaleY;
      pivot.obj.scale.x = scaleX;
      pivot.obj.position.z = pivot.baseZ + pushZ;
    }
    try {
      spline?.requestRender();
    } catch {}
  };

  const resetEyes = () => {
    applyBlinkScale(1);
  };

  const scheduleNext = (delayMs) => {
    clearTimeout(timeoutId);
    if (!active) return;
    const wait = delayMs ?? 2800 + Math.random() * 2200;
    timeoutId = setTimeout(runBlink, wait);
  };

  const runBlink = () => {
    if (!active || document.hidden) return;
    cancelAnimationFrame(rafId);
    const start = performance.now();
    const closeDur = 85;
    const holdDur = 40;
    const openDur = 115;
    const totalDur = closeDur + holdDur + openDur;

    const tick = (now) => {
      if (!active) {
        resetEyes();
        return;
      }
      const elapsed = now - start;
      let scaleY = 1;
      if (elapsed < closeDur) {
        const t = elapsed / closeDur;
        scaleY = 1 - 0.94 * (t * t);
      } else if (elapsed < closeDur + holdDur) {
        scaleY = 0.06;
      } else if (elapsed < totalDur) {
        const t = (elapsed - closeDur - holdDur) / openDur;
        const easeOut = 1 - Math.pow(1 - t, 3);
        scaleY = 0.06 + 0.94 * easeOut;
      } else {
        resetEyes();
        rafId = null;
        if (doubleQueued) {
          doubleQueued = false;
          scheduleNext();
        } else if (Math.random() < 0.25) {
          doubleQueued = true;
          scheduleNext(150);
        } else {
          scheduleNext();
        }
        return;
      }
      applyBlinkScale(scaleY);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  };

  scheduleNext(1400);

  return {
    pause: () => {
      active = false;
      clearTimeout(timeoutId);
      cancelAnimationFrame(rafId);
      rafId = null;
      resetEyes();
    },
    resume: () => {
      if (active) return;
      active = true;
      resetEyes();
      scheduleNext(1200 + Math.random() * 1400);
    },
  };
};

// ==========================================================================
// 3. Robot loader
// ==========================================================================
const SCENE_URL = '/assets/robot.splinecode';
const WASM_PATH = '/assets/spline/';
const MAX_PIXEL_RATIO = 1.25;

// Spline renders at the full screen density and has no option to limit it. On a 3x
// phone that is over five times the pixels of 1.25x for no visible gain, so cap what it reads.
const capPixelRatio = () => {
  const native = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')?.get;
  if (!native) return;
  Object.defineProperty(window, 'devicePixelRatio', {
    configurable: true,
    get: () => Math.min(native.call(window), MAX_PIXEL_RATIO),
  });
};

// load() resolves before the GPU has finished preparing the body, which would show a
// floating face, and the scene then opens with a quick camera zoom. Watch a thumbnail of
// the canvas until the whole robot is drawn and has settled at its resting size.
const waitUntilDrawn = (canvas, timeoutMs = 8000) =>
  new Promise((resolve) => {
    const width = 46;
    const height = 50;
    const probe = document.createElement('canvas');
    probe.width = width;
    probe.height = height;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    const started = performance.now();
    let nextCheck = 0;
    let previous = 0;
    let steadyChecks = 0;
    const check = (now) => {
      if (now - started > timeoutMs) return resolve(previous > 0.16);
      if (now >= nextCheck) {
        nextCheck = now + 120;
        const cropWidth = Math.min(canvas.width, canvas.height * (width / height));
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(canvas, (canvas.width - cropWidth) / 2, 0, cropWidth, canvas.height, 0, 0, width, height);
        const { data } = ctx.getImageData(0, 0, width, height);
        let solid = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 200) solid++;
        const coverage = solid / (width * height);
        steadyChecks = coverage > 0.16 && Math.abs(coverage - previous) < 0.01 ? steadyChecks + 1 : 0;
        previous = coverage;
        if (steadyChecks >= 3) return resolve(true);
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });

const initRobot = async () => {
  const canvas = document.querySelector('#robot-canvas');
  if (!canvas) return;
  capPixelRatio();
  try {
    const [{ Application }, scene] = await Promise.all([
      import('@splinetool/runtime'),
      fetch(SCENE_URL).then((response) => {
        if (!response.ok) throw new Error(`Robot scene returned ${response.status}`);
        return response.arrayBuffer();
      }),
    ]);

    const spline = new Application(canvas, { renderMode: 'continuous', wasmPath: WASM_PATH });
    await spline.start(scene);
    // Track the pointer across the entire page, including the copy and navigation.
    spline.setGlobalEvents(true);
    const eyePivots = await customizeRobotFace(spline);
    const blink = createEyeBlinkController(eyePivots, spline);

    const syncMotion = (running) => {
      if (running) {
        spline.play();
        blink.resume();
      } else {
        blink.pause();
        spline.stop();
      }
    };
    motion.onChange(syncMotion);

    // Free the GPU as soon as the visitor leaves, so the next page isn't competing with
    // it. Pages kept for the back button are only paused (see visibilitychange).
    window.addEventListener('pagehide', (event) => {
      if (event.persisted || !motion.listeners.delete(syncMotion)) return;
      blink.pause();
      spline.dispose();
    });

    // Swap the still image for the live robot only once it is complete.
    if (!await waitUntilDrawn(canvas)) {
      motion.listeners.delete(syncMotion);
      blink.pause();
      spline.dispose();
      return;
    }
    hero.classList.add('robot-ready');
  } catch (error) {
    // The still image stays in place, so the hero is never empty.
    console.warn('3D robot unavailable, showing the still image instead.', error);
  }
};

const initMotionToggle = () => {
  const button = document.querySelector('#motion-toggle');
  if (!button) return;
  button.hidden = false;
  const render = () => {
    button.textContent = motion.paused ? 'Play motion' : 'Pause motion';
    hero.classList.toggle('motion-paused', motion.paused);
  };
  button.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('motionchange', { detail: { paused: !motion.paused } }));
  });
  // Also fired by the footer's button (app.js)
  document.addEventListener('motionchange', (event) => {
    motion.paused = event.detail.paused;
    render();
    motion.update();

  });
  render();
};

if (hero) {
  new IntersectionObserver(([entry]) => {
    motion.inView = entry.isIntersecting;
    hero.classList.toggle('offstage', !motion.inView);
    motion.update();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => motion.update());

  initMotionToggle();

  const settings = hero.querySelector('#scene-settings');
  const options = hero.querySelector('#scene-options');
  const setOpen = open => {
    settings.setAttribute('aria-expanded', String(open));
    options.hidden = !open;
  };
  settings.hidden = false;
  settings.addEventListener('click', () => setOpen(options.hidden));
  const dismiss = event => {
    if (!options.hidden && !settings.parentElement.contains(event.target)) setOpen(false);
  };
  document.addEventListener('click', dismiss);
  document.addEventListener('focusin', dismiss);
  const closeAndFocus = () => {
    setOpen(false);
    settings.focus({ preventScroll: true });
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !options.hidden) closeAndFocus();
  });
  options.addEventListener('click', event => {
    if (event.target.closest('button')) closeAndFocus();
  });

  const start = hero.querySelector('#start-robot');
  start.hidden = false;
  start.addEventListener('click', async () => {
    if (motion.paused) {
      document.dispatchEvent(new CustomEvent('motionchange', { detail: { paused: false } }));
    }
    settings.setAttribute('aria-busy', 'true');
    start.disabled = true;
    start.textContent = 'Loading 3D...';
    await initRobot();
    start.hidden = hero.classList.contains('robot-ready');
    settings.removeAttribute('aria-busy');
    if (!start.hidden) start.textContent = '3D unavailable';
  }, { once: true });
}
