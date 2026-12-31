import * as THREE from 'three';

const MOOD_IMAGES = {
  happy: './assets/images/avatar-3d-happy.webp',
  focused: './assets/images/avatar-3d-focused.webp',
  curious: './assets/images/avatar-3d-curious.webp',
  cool: './assets/images/avatar-3d-cool.webp',
};

const DEPTH_IMAGE = './assets/images/avatar-3d-depth.png';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Sample grayscale depth & foreground alpha from loaded 640x640 maps
 * to sculpt a true volumetric 3D front bust + solid curved back shell.
 */
function createVolumetricBustGeometries(depthImg, faceImg) {
  const res = 148;
  const width = 2.02;
  const height = 2.02;

  // Read depth & alpha pixels cleanly at sample resolution
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 640;
  dCanvas.height = 640;
  const dCtx = dCanvas.getContext('2d');
  dCtx.drawImage(depthImg, 0, 0, 640, 640);
  const depthPixels = dCtx.getImageData(0, 0, 640, 640).data;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = 640;
  aCanvas.height = 640;
  const aCtx = aCanvas.getContext('2d');
  aCtx.drawImage(faceImg, 0, 0, 640, 640);
  const alphaPixels = aCtx.getImageData(0, 0, 640, 640).data;

  function sampleDepth(u, v) {
    const px = Math.max(0, Math.min(639, Math.round(u * 639)));
    const py = Math.max(0, Math.min(639, Math.round((1 - v) * 639)));
    const idx = (py * 640 + px) * 4;
    const d = depthPixels[idx] / 255;
    const a = alphaPixels[idx + 3] / 255;
    return { d, a };
  }

  // Front sculpted 3D bust geometry
  const frontGeo = new THREE.PlaneGeometry(width, height, res, res);
  const fPos = frontGeo.attributes.position;
  const fUv = frontGeo.attributes.uv;

  for (let i = 0; i < fPos.count; i++) {
    const u = fUv.getX(i);
    const v = fUv.getY(i);
    const { d, a } = sampleDepth(u, v);
    // True 3D relief extrusion forward (+Z): nose reaches +0.84 forward, head ~+0.55, shoulders ~+0.28
    const zFront = a > 0.02 ? d * 0.84 : -0.02;
    fPos.setZ(i, zFront);
  }
  frontGeo.computeVertexNormals();

  // Solid closed curved back shell welded around the silhouette for clean 360° orbit/spin
  const backGeo = new THREE.PlaneGeometry(width, height, 96, 96);
  const bPos = backGeo.attributes.position;
  const bUv = backGeo.attributes.uv;
  const colors = [];

  for (let i = 0; i < bPos.count; i++) {
    const u = bUv.getX(i);
    const v = bUv.getY(i);
    const { d, a } = sampleDepth(u, v);
    const zBack = a > 0.06 ? -d * 0.44 : 0.01;
    bPos.setZ(i, zBack);

    // Paint back shell hair dark charcoal on upper cranium (v > 0.30) and polo slate on lower torso
    const isTorso = v < 0.30;
    const r = isTorso ? 0.25 : 0.10;
    const g = isTorso ? 0.32 : 0.09;
    const b = isTorso ? 0.41 : 0.10;
    colors.push(r, g, b);
  }
  backGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Flip triangle winding so back faces outward toward -Z cleanly
  const idx = backGeo.index;
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  }
  backGeo.computeVertexNormals();

  return { frontGeo, backGeo };
}

/**
 * Draw natural Pixar eyeball movement & blinking eyelids onto live 640x640 bust texture.
 */
function drawEyeSocketOverlay(ctx, cx, cy, rx, ry, lookX, lookY, blinkAmt, isFocused) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const scleraGrad = ctx.createRadialGradient(cx, cy + 2, 2, cx, cy, rx * 1.15);
  scleraGrad.addColorStop(0, 'rgb(242, 234, 232)');
  scleraGrad.addColorStop(0.7, 'rgb(220, 208, 206)');
  scleraGrad.addColorStop(1, 'rgba(176, 152, 146, 0.85)');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);

  const ix = cx + lookX;
  const iy = cy + lookY;
  const irisR = 12.6;
  const pupilR = 6.8;

  const irisGrad = ctx.createRadialGradient(ix - 2, iy - 2, 1, ix, iy, irisR);
  irisGrad.addColorStop(0, '#5a3522');
  irisGrad.addColorStop(0.65, '#2b160c');
  irisGrad.addColorStop(1, '#120905');
  ctx.beginPath();
  ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(ix, iy, pupilR, 0, Math.PI * 2);
  ctx.fillStyle = '#090605';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(ix - 3.9, iy - 4.0, 3.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(ix + 3.8, iy + 3.7, 1.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fill();

  if (isFocused) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);
  }

  const lidShadow = ctx.createLinearGradient(0, cy - ry, 0, cy - ry + 6.5);
  lidShadow.addColorStop(0, 'rgba(38, 16, 12, 0.45)');
  lidShadow.addColorStop(1, 'rgba(38, 16, 12, 0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, 7.5);

  if (blinkAmt > 0.02) {
    const lidBottom = cy - ry + (ry * 2 + 5) * blinkAmt;
    const skinGrad = ctx.createLinearGradient(0, cy - ry - 4, 0, lidBottom);
    skinGrad.addColorStop(0, 'rgb(162, 98, 66)');
    skinGrad.addColorStop(0.65, 'rgb(142, 82, 54)');
    skinGrad.addColorStop(1, 'rgb(118, 64, 42)');
    ctx.fillStyle = skinGrad;
    ctx.fillRect(cx - rx - 3, cy - ry - 4, rx * 2 + 6, lidBottom - (cy - ry - 4));

    ctx.beginPath();
    ctx.moveTo(cx - rx - 1, lidBottom - 1.5);
    ctx.quadraticCurveTo(cx, lidBottom + 3.5 * (1 - blinkAmt * 0.45), cx + rx + 1, lidBottom - 1.5);
    ctx.strokeStyle = 'rgb(38, 18, 13)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  ctx.restore();
}

export async function mountAvatar3D(container, initialOpts = {}) {
  const baseHref = (initialOpts && initialOpts.baseUrl) || document.baseURI || window.location.href;
  const resolveAsset = (rel) => {
    try {
      return new URL(rel, baseHref).href;
    } catch {
      return rel;
    }
  };

  let currentMood = initialOpts.mood || 'happy';
  if (!MOOD_IMAGES[currentMood]) currentMood = 'happy';

  // Load depth map & initial mood bust before first WebGL frame
  const [depthImg, initialFaceImg] = await Promise.all([
    loadImage(resolveAsset(DEPTH_IMAGE)),
    loadImage(resolveAsset(MOOD_IMAGES[currentMood]))
  ]);

  const moodCache = { [currentMood]: initialFaceImg };
  // Warm remaining mood bust cutouts cleanly in background
  Object.entries(MOOD_IMAGES).forEach(([key, rel]) => {
    if (moodCache[key]) return;
    loadImage(resolveAsset(rel)).then((im) => {
      moodCache[key] = im;
    }).catch(() => {});
  });

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.domElement.className = 'hero__avatar-3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.set(0, 0.0, 4.45);
  camera.lookAt(0, 0.0, 0.15);

  // Subtle dynamic 3D lighting so facial relief responds naturally to rotation
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.55);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xfff4ea, 0.72);
  keyLight.position.set(-2.0, 2.5, 4.0);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
  rimLight.position.set(2.8, 0.4, -3.2);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xc7ddf7, 0.45);
  fillLight.position.set(2.2, -0.5, 3.0);
  scene.add(fillLight);

  // Live 640x640 texture canvas mapped onto sculpted front 3D mesh
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 640;
  texCanvas.height = 640;
  const texCtx = texCanvas.getContext('2d');
  texCtx.drawImage(initialFaceImg, 0, 0, 640, 640);

  const faceTexture = new THREE.CanvasTexture(texCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;

  const { frontGeo, backGeo } = createVolumetricBustGeometries(depthImg, initialFaceImg);

  const frontMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.FrontSide
  });

  const backMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    alphaMap: faceTexture,
    alphaTest: 0.25,
    roughness: 0.75,
    metalness: 0.08,
    side: THREE.FrontSide
  });

  const rootGroup = new THREE.Group();
  const bustGroup = new THREE.Group();
  bustGroup.add(new THREE.Mesh(frontGeo, frontMat));
  bustGroup.add(new THREE.Mesh(backGeo, backMat));
  rootGroup.add(bustGroup);

  // Volumetric 3D orbital halo framing softly behind head & neck (never crossing eyes)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.set(0, -0.02, -0.52);
  orbitGroup.rotation.x = 0.28;
  orbitGroup.rotation.y = -0.22;
  const orbitRingMat = new THREE.MeshBasicMaterial({
    color: 0x3b82f6,
    transparent: true,
    opacity: 0.24
  });
  orbitGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.008, 8, 96), orbitRingMat));
  const satNode1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  satNode1.position.set(0.96, 0, 0);
  orbitGroup.add(satNode1);
  const satNode2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf })
  );
  satNode2.position.set(-0.96, 0, 0);
  orbitGroup.add(satNode2);
  rootGroup.add(orbitGroup);

  scene.add(rootGroup);

  // Interactive Animation State
  let active = initialOpts.active !== false;
  let disposed = false;
  let rafId = 0;

  let curEyeX = 0;
  let curEyeY = 0;
  let targetEyeX = 0;
  let targetEyeY = 0;

  let curYaw = 0;
  let curPitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;

  let dragYaw = 0;
  let dragPitch = 0;
  let dragTargetYaw = 0;
  let dragTargetPitch = 0;
  let isDragging = false;
  let lastDragTime = 0;

  let pointerIdle = true;
  let lastPointerMove = 0;
  let nextGlanceAt = performance.now() + 450;

  let blinking = false;
  let blinkProgress = 0;
  let doubleBlinkQueued = false;
  let nextBlinkAt = performance.now() + 1700;

  // Smooth mood transition crossfade
  let prevMood = currentMood;
  let moodFade = 1;

  const motion = {
    id: '',
    start: 0,
    duration: 940
  };

  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  const onWindowPointerMove = (e) => {
    if (!active || isDragging) return;
    const rect = container.getBoundingClientRect();
    if (!rect.width) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 250));
    const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
    // Strong expressive eye tracking while keeping neck/head rotation very minimal
    targetEyeX = nx * 8.4;
    targetEyeY = ny * 4.9;
    targetYaw = nx * 0.055;
    targetPitch = ny * 0.032;
    pointerIdle = false;
    lastPointerMove = performance.now();
  };

  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  window.addEventListener('resize', resize, { passive: true });

  function update(now) {
    rafId = 0;
    if (disposed || !active) return;

    if (!pointerIdle && now - lastPointerMove > 1900) {
      pointerIdle = true;
    }

    if (pointerIdle && !isDragging && now >= nextGlanceAt) {
      const a = Math.random() * Math.PI * 2;
      const mag = Math.random() < 0.18 ? 0.15 : 0.72 + Math.random() * 0.28;
      targetEyeX = Math.cos(a) * 8.0 * mag;
      targetEyeY = Math.sin(a) * 4.5 * mag;
      // Keep neck practically still during idle eye glances
      targetYaw = (targetEyeX / 8.0) * 0.032;
      targetPitch = (targetEyeY / 4.5) * 0.018;
      nextGlanceAt = now + 1150 + Math.random() * 1150;
    }

    if (!isDragging && now - lastDragTime > 2200) {
      dragTargetYaw *= 0.93;
      dragTargetPitch *= 0.93;
    }

    // Crisp human saccadic eye snap + ultra-steady micro neck ease
    curEyeX += (targetEyeX - curEyeX) * 0.26;
    curEyeY += (targetEyeY - curEyeY) * 0.26;
    curYaw += (targetYaw - curYaw) * 0.06;
    curPitch += (targetPitch - curPitch) * 0.06;
    dragYaw += (dragTargetYaw - dragYaw) * 0.14;
    dragPitch += (dragTargetPitch - dragPitch) * 0.14;

    if (!blinking && now >= nextBlinkAt) {
      blinking = true;
      blinkProgress = 0;
      doubleBlinkQueued = Math.random() < 0.25;
    }
    let blinkAmt = 0;
    if (blinking) {
      blinkProgress += 0.22;
      if (blinkProgress >= 2) {
        blinking = false;
        blinkProgress = 0;
        nextBlinkAt = doubleBlinkQueued ? now + 140 : now + 2200 + Math.random() * 1800;
        doubleBlinkQueued = false;
      } else {
        blinkAmt = blinkProgress <= 1 ? blinkProgress : 2 - blinkProgress;
      }
    }

    // Repaint live face + eye animation onto bust CanvasTexture
    const activeImg = moodCache[currentMood] || initialFaceImg;
    const prevImg = moodCache[prevMood] || activeImg;
    texCtx.clearRect(0, 0, 640, 640);
    if (moodFade < 1 && prevImg !== activeImg) {
      moodFade = Math.min(1, moodFade + 0.08);
      texCtx.globalAlpha = 1 - moodFade;
      texCtx.drawImage(prevImg, 0, 0, 640, 640);
      texCtx.globalAlpha = moodFade;
      texCtx.drawImage(activeImg, 0, 0, 640, 640);
      texCtx.globalAlpha = 1;
    } else {
      texCtx.drawImage(activeImg, 0, 0, 640, 640);
    }

    const isFocused = currentMood === 'focused';
    const isWink = currentMood === 'cool';
    const eyeRy = currentMood === 'curious' ? 14.5 : 13.0;
    if (!isWink) {
      drawEyeSocketOverlay(texCtx, 269, 243, 21.5, eyeRy, curEyeX, curEyeY, blinkAmt, isFocused);
    }
    drawEyeSocketOverlay(texCtx, 372, 243, 21.5, eyeRy, curEyeX, curEyeY, blinkAmt, isFocused);
    faceTexture.needsUpdate = true;

    // Very subtle breathing & minimal steady neck posture
    const t = now * 0.001;
    const breathY = Math.sin(t * 1.4) * 0.007;
    const idleSwayZ = Math.sin(t * 0.7) * 0.006;
    const moodTiltZ = currentMood === 'curious' ? 0.045 : currentMood === 'cool' ? -0.025 : 0;

    let spinY = 0;
    let mRotX = 0;
    let mRotZ = 0;
    let mPosY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let orbitBoost = 1;

    if (motion.id) {
      const p = (now - motion.start) / motion.duration;
      if (p >= 1) {
        motion.id = '';
      } else {
        const s = Math.sin(p * Math.PI);
        switch (motion.id) {
          case 'holo-spin':
            spinY = THREE.MathUtils.smootherstep(p, 0, 1) * Math.PI * 2;
            scaleX = scaleY = scaleZ = 1 + 0.06 * s;
            orbitBoost = 4.8;
            break;
          case 'levitate':
            mPosY = Math.sin(p * Math.PI) * 0.16 - Math.sin(p * Math.PI * 2) * 0.04;
            mRotX = -0.10 * s;
            orbitBoost = 5.5;
            break;
          case 'wobble-swing':
            mRotZ = Math.sin(p * Math.PI * 3) * 0.22 * (1 - p);
            spinY = Math.sin(p * Math.PI * 2) * 0.20 * (1 - p);
            break;
          case 'gyro-zoom':
            spinY = Math.sin(p * Math.PI * 2) * 0.34;
            mRotX = Math.cos(p * Math.PI * 2) * 0.16 * (1 - p);
            scaleX = scaleY = scaleZ = 1 + 0.10 * s;
            break;
          case 'elastic-burst': {
            const wave = Math.sin(p * Math.PI * 2.5) * (1 - p);
            scaleX = 1 + wave * 0.12;
            scaleZ = 1 + wave * 0.12;
            scaleY = 1 - wave * 0.09;
            mPosY = Math.max(0, wave) * 0.09;
            break;
          }
          case 'cartoon-pop':
          default: {
            const pop = Math.sin(p * Math.PI * 2) * (1 - p * 0.6);
            scaleX = 1 + pop * 0.11;
            scaleZ = 1 + pop * 0.11;
            scaleY = 1 - pop * 0.09;
            mRotX = -0.08 * s;
            break;
          }
        }
      }
    }

    rootGroup.position.set(0, -0.04 + breathY + mPosY, 0);
    rootGroup.scale.set(scaleX, scaleY, scaleZ);
    bustGroup.rotation.y = curYaw + dragYaw + spinY;
    bustGroup.rotation.x = curPitch + dragPitch + mRotX;
    bustGroup.rotation.z = idleSwayZ + moodTiltZ + mRotZ;

    orbitGroup.rotation.z += 0.01 * orbitBoost;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(update);
  }

  function startLoop() {
    if (!rafId && active && !disposed) {
      rafId = requestAnimationFrame(update);
    }
  }

  resize();
  startLoop();

  return {
    setMood(mood) {
      const next = MOOD_IMAGES[mood] ? mood : 'happy';
      if (next === currentMood) return;
      prevMood = currentMood;
      currentMood = next;
      moodFade = 0;
      if (!moodCache[next]) {
        loadImage(resolveAsset(MOOD_IMAGES[next])).then((im) => {
          moodCache[next] = im;
        }).catch(() => {});
      }
    },
    triggerMotion(modeId) {
      motion.id = modeId || 'cartoon-pop';
      motion.start = performance.now();
      startLoop();
    },
    setActive(nextActive) {
      active = Boolean(nextActive);
      if (active) {
        resize();
        startLoop();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    setTheme(isDark) {
      rimLight.color.setHex(isDark ? 0x38bdf8 : 0x60a5fa);
      rimLight.intensity = isDark ? 0.92 : 0.45;
      ambientLight.intensity = isDark ? 1.42 : 1.58;
      orbitRingMat.opacity = isDark ? 0.36 : 0.22;
    },
    startDrag() {
      isDragging = true;
    },
    dragBy(dx, dy) {
      // Allow crisp 3D bust inspection (±38° yaw, ±22° pitch) without distorting side silhouette
      dragTargetYaw = THREE.MathUtils.clamp(dragTargetYaw + dx * 0.0085, -0.66, 0.66);
      dragTargetPitch = THREE.MathUtils.clamp(dragTargetPitch + dy * 0.006, -0.36, 0.36);
      lastDragTime = performance.now();
    },
    endDrag() {
      isDragging = false;
      lastDragTime = performance.now();
    },
    dispose() {
      disposed = true;
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('resize', resize);
      frontGeo.dispose();
      backGeo.dispose();
      faceTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    }
  };
}
