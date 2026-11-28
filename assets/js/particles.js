/**
 * Nakib Md Ashik — HD Studio Portrait + Interactive 3D Particle System
 * 1. Preloader: Luminous royal-cobalt & platinum cosmic particles swirl inward into
 *    Nakib's silhouette and smoothly materialize his crisp HD studio cutout photo
 *    (zero blocky pixelation!), surrounded by an orbiting particle aura.
 * 2. 1st-Page Hero: Renders Nakib's razor-sharp HD studio cutout with gentle 3D
 *    mouse parallax inside a live interactive 3D particle system (deep cosmic stardust +
 *    silhouette-hugging particles + mouse-repulsion & spark trails across the whole screen).
 */
(function () {
  'use strict';

  const SEEN_KEY = 'nakib_preloader_seen_v4';

  function loadHDPortrait() {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        if (window.NAKIB_PORTRAIT_DATA_URI && img.src !== window.NAKIB_PORTRAIT_DATA_URI) {
          img.src = window.NAKIB_PORTRAIT_DATA_URI;
        } else {
          reject(new Error('Could not load studio cutout portrait'));
        }
      };
      // Prefer full-resolution 840x1088 studio cutout PNG (sharp HD!)
      img.src = 'assets/images/nakib-cutout.png';
    });
  }

  /**
   * Sample subtle outline/aura anchor coordinates from the inline CORS-safe data URI
   * so particles spawn organically along Nakib's exact silhouette even over offline file://.
   */
  function loadSilhouetteAnchors() {
    return new Promise((resolve) => {
      const fallback = () => {
        const pts = [];
        for (let i = 0; i < 600; i++) {
          const a = (i / 600) * Math.PI * 2;
          pts.push({ nx: 0.5 + Math.cos(a) * 0.24, ny: 0.48 + Math.sin(a) * 0.38, edge: true });
        }
        resolve(pts);
      };

      const src = window.NAKIB_PORTRAIT_DATA_URI;
      if (!src) return fallback();

      const sImg = new Image();
      sImg.onload = () => {
        try {
          const sw = 120;
          const sh = Math.round(sw * (sImg.height / sImg.width));
          const off = document.createElement('canvas');
          off.width = sw;
          off.height = sh;
          const octx = off.getContext('2d', { willReadFrequently: true });
          octx.drawImage(sImg, 0, 0, sw, sh);
          const data = octx.getImageData(0, 0, sw, sh).data;

          const edgePts = [];
          const bodyPts = [];
          for (let y = 1; y < sh - 1; y++) {
            for (let x = 1; x < sw - 1; x++) {
              const a = data[(y * sw + x) * 4 + 3];
              if (a < 90) continue;
              const aL = data[(y * sw + (x - 1)) * 4 + 3];
              const aR = data[(y * sw + (x + 1)) * 4 + 3];
              const aU = data[((y - 1) * sw + x) * 4 + 3];
              const aD = data[((y + 1) * sw + x) * 4 + 3];
              const isEdge = aL < 70 || aR < 70 || aU < 70 || aD < 70;
              if (isEdge) {
                edgePts.push({ nx: x / sw, ny: y / sh, edge: true });
              } else if ((x + y) % 3 === 0) {
                bodyPts.push({ nx: x / sw, ny: y / sh, edge: false });
              }
            }
          }
          resolve(edgePts.length ? { edgePts, bodyPts } : { edgePts: bodyPts, bodyPts });
        } catch (_) {
          fallback();
        }
      };
      sImg.onerror = fallback;
      sImg.src = src;
    });
  }

  function createHDParticleStage(canvas, options) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const opts = Object.assign(
      {
        mode: 'hero', // 'preloader' | 'hero'
        repulsionRadius: 135,
        onComplete: null,
        onStageText: null,
      },
      options || {}
    );

    let width = canvas.clientWidth || window.innerWidth;
    let height = canvas.clientHeight || window.innerHeight;
    let hdImg = null;
    let anchorData = { edgePts: [], bodyPts: [] };
    let particles = [];
    let trailSparks = [];
    let paused = false;
    let destroyed = false;
    let rafId = 0;
    let timer = 0;
    let progress = 0;
    let exiting = false;
    let inView = true;

    const mouse = { x: -9999, y: -9999, prevX: -9999, prevY: -9999, active: false, nx: 0, ny: 0 };
    const parallax = { x: 0, y: 0 };
    const fov = 860;

    function getPortraitBox() {
      const isMobile = width < 960;
      const aspect = hdImg ? hdImg.width / hdImg.height : 0.77;
      const drawH =
        opts.mode === 'preloader'
          ? Math.min(height * 0.80, (width * 0.76) / aspect)
          : isMobile
            ? Math.min(height * 0.56, (width * 0.76) / aspect)
            : Math.min(height * 0.86, (width * 0.46) / aspect);
      const drawW = drawH * aspect;
      const cx = opts.mode === 'hero' && !isMobile ? width * 0.72 : width * 0.50;
      const cy = opts.mode === 'hero' && isMobile ? height * 0.35 : height * 0.52;
      return { cx, cy, drawW, drawH, left: cx - drawW / 2, top: cy - drawH / 2 };
    }

    function initParticles() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const box = getPortraitBox();
      const edgePool = anchorData.edgePts && anchorData.edgePts.length ? anchorData.edgePts : [];
      const bodyPool = anchorData.bodyPts && anchorData.bodyPts.length ? anchorData.bodyPts : edgePool;

      const isMobile = width < 768;
      const silhouetteCount = opts.mode === 'preloader' ? (isMobile ? 950 : 1850) : (isMobile ? 420 : 880);
      const ambientCount = isMobile ? 220 : 520;
      const total = silhouetteCount + ambientCount;

      const palette = ['#4f7cff', '#60a5fa', '#93c5fd', '#dbeafe', '#ffffff', '#3b82f6'];
      particles = new Array(total);

      for (let i = 0; i < total; i++) {
        const isAura = i < silhouetteCount;
        let tx, ty, tz, isEdge = false;

        if (isAura && (edgePool.length > 0 || bodyPool.length > 0)) {
          // 70% along crisp rim/silhouette edge, 30% gentle luminous veil (preloader converges body too)
          isEdge = opts.mode === 'hero' ? i % 5 !== 0 : i % 3 !== 0;
          const pool = isEdge && edgePool.length ? edgePool : bodyPool;
          const pt = pool[(i * 131) % pool.length];
          const spread = isEdge ? (opts.mode === 'hero' ? 18 : 10) : 8;
          tx = box.left + pt.nx * box.drawW + (Math.random() - 0.5) * spread - width / 2;
          ty = box.top + pt.ny * box.drawH + (Math.random() - 0.5) * spread - height / 2;
          tz = (Math.random() - 0.5) * 60 + (isEdge ? 18 : -10);
        } else {
          // Full-viewport deep-space cobalt & platinum stardust field
          tx = (Math.random() - 0.5) * width * 1.12;
          ty = (Math.random() - 0.5) * height * 1.12;
          tz = (Math.random() - 0.5) * 260 - 30;
        }

        const scatterX = (Math.random() - 0.5) * width * 1.35;
        const scatterY = (Math.random() - 0.5) * height * 1.35;
        const scatterZ = (Math.random() - 0.5) * 320;

        particles[i] = {
          x: opts.mode === 'preloader' ? scatterX : tx,
          y: opts.mode === 'preloader' ? scatterY : ty,
          z: opts.mode === 'preloader' ? scatterZ : tz,
          sx: scatterX,
          sy: scatterY,
          sz: scatterZ,
          tx,
          ty,
          tz,
          vx: 0,
          vy: 0,
          vz: 0,
          size: isAura ? (isEdge ? 1.15 + Math.random() * 1.65 : 1.0 + Math.random() * 1.3) : 0.9 + Math.random() * 1.6,
          color: palette[i % palette.length],
          alpha: isAura ? (isEdge ? 0.45 + Math.random() * 0.48 : 0.25 + Math.random() * 0.35) : 0.22 + Math.random() * 0.52,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.02 + Math.random() * 0.035,
          isAura,
          isEdge,
          inFront: isEdge && i % 4 === 0,
        };
      }
    }

    function spawnTrailSparks(x, y, vx, vy) {
      if (trailSparks.length > 90) return;
      for (let k = 0; k < 2; k++) {
        trailSparks.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: vx * 0.14 + (Math.random() - 0.5) * 1.6,
          vy: vy * 0.14 + (Math.random() - 0.5) * 1.6 - 0.4,
          life: 1.0,
          decay: 0.024 + Math.random() * 0.022,
          size: 1.4 + Math.random() * 2.0,
          color: k === 0 ? '#93c5fd' : '#ffffff',
        });
      }
    }

    function onPointerMove(e) {
      const rect = canvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      if (!pt) return;
      const nxPos = pt.clientX - rect.left;
      const nyPos = pt.clientY - rect.top;
      if (mouse.active) {
        const mvx = nxPos - mouse.x;
        const mvy = nyPos - mouse.y;
        if (Math.abs(mvx) + Math.abs(mvy) > 3) {
          spawnTrailSparks(nxPos, nyPos, mvx, mvy);
        }
      }
      mouse.prevX = mouse.x;
      mouse.prevY = mouse.y;
      mouse.x = nxPos;
      mouse.y = nyPos;
      mouse.nx = (nxPos / Math.max(rect.width, 1) - 0.5) * 2;
      mouse.ny = (nyPos / Math.max(rect.height, 1) - 0.5) * 2;
      mouse.active = true;
    }

    function onPointerLeave() {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
      mouse.nx = 0;
      mouse.ny = 0;
    }

    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('touchmove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
    canvas.addEventListener('touchend', onPointerLeave, { passive: true });

    let io = null;
    if (opts.mode === 'hero' && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => { inView = entries.some((en) => en.isIntersecting); },
        { threshold: 0.04 }
      );
      io.observe(canvas);
    }

    function drawBackground(box) {
      const grad = ctx.createRadialGradient(box.cx, box.cy * 0.9, 20, box.cx, height * 0.5, Math.max(width, height) * 0.74);
      grad.addColorStop(0, '#162854');
      grad.addColorStop(0.34, '#0c142a');
      grad.addColorStop(0.72, '#060912');
      grad.addColorStop(1, '#03050a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Luminous studio royal-cobalt rim glow directly behind Nakib
      const halo = ctx.createRadialGradient(
        box.cx + parallax.x * 0.4,
        box.cy * 0.92 + parallax.y * 0.4,
        16,
        box.cx + parallax.x * 0.4,
        box.cy * 0.94 + parallax.y * 0.4,
        Math.min(width, height) * 0.42
      );
      halo.addColorStop(0, 'rgba(79, 124, 255, 0.30)');
      halo.addColorStop(0.50, 'rgba(37, 71, 235, 0.12)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);
    }

    function drawParticleSubset(centerX, centerY, drawFront, portraitAlpha) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (Boolean(p.inFront) !== drawFront) continue;

        const depth = fov + p.z;
        if (depth <= 80) continue;
        const scale = fov / depth;
        const sx = centerX + p.x * scale;
        const sy = centerY + p.y * scale;
        if (sx < -16 || sx > width + 16 || sy < -16 || sy > height + 16) continue;

        // Keep particles off Nakib's crisp HD face once photo has materialized (keep rim + ambient glowing!)
        if (opts.mode === 'preloader' && p.isAura && !p.isEdge && portraitAlpha > 0.55) {
          const fade = Math.max(0, 1 - (portraitAlpha - 0.55) * 2.2);
          if (fade <= 0.02) continue;
          ctx.globalAlpha = p.alpha * fade;
        } else {
          const shimmer = 0.58 + 0.42 * Math.sin(p.phase);
          ctx.globalAlpha = Math.min(1, p.alpha * shimmer);
        }

        const r = Math.max(0.8, p.size * scale);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame() {
      if (destroyed) return;
      rafId = requestAnimationFrame(frame);
      if (paused || document.hidden || (opts.mode === 'hero' && !inView)) return;

      timer += 0.016;

      // Preloader sequence: 0-16% scatter, 16-58% converge silhouette, 42-92% HD portrait materializes, 100% finish
      let portraitAlpha = 1;
      let portraitScale = 1;
      let isScatter = false;

      if (opts.mode === 'preloader') {
        if (!exiting) {
          progress = Math.min(100, progress + 0.85);
          if (progress < 16) {
            isScatter = true;
            portraitAlpha = 0;
            if (opts.onStageText) opts.onStageText(`INITIALIZING PARTICLES // ${Math.round(progress)}%`);
          } else if (progress < 52) {
            portraitAlpha = Math.max(0, (progress - 26) / 36);
            portraitScale = 0.96 + 0.04 * portraitAlpha;
            if (opts.onStageText) opts.onStageText(`CONVERGING SILHOUETTE // ${Math.round(progress)}%`);
          } else if (progress < 100) {
            portraitAlpha = Math.min(1, (progress - 26) / 36);
            portraitScale = 1;
            if (opts.onStageText) opts.onStageText(`MATERIALIZING PORTRAIT // ${Math.round(progress)}%`);
          } else if (opts.onComplete) {
            portraitAlpha = 1;
            if (opts.onStageText) opts.onStageText('READY // 100%');
            exiting = true;
            setTimeout(() => {
              if (!destroyed && opts.onComplete) opts.onComplete();
            }, 520);
          }
        }
      }

      // Smooth 3D mouse parallax for HD portrait & particles
      const targetPx = mouse.active ? -mouse.nx * 14 : Math.sin(timer * 0.55) * 4;
      const targetPy = mouse.active ? -mouse.ny * 9 : Math.cos(timer * 0.45) * 3;
      parallax.x += (targetPx - parallax.x) * 0.07;
      parallax.y += (targetPy - parallax.y) * 0.07;

      const box = getPortraitBox();
      const centerX = width / 2;
      const centerY = height / 2;
      const mx = mouse.x - centerX;
      const my = mouse.y - centerY;
      const repR = opts.repulsionRadius;
      const repRSq = repR * repR;

      const spring = exiting ? 0.025 : isScatter ? 0.038 : 0.088;
      const damping = isScatter ? 0.89 : 0.82;

      // Update particle physics
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let gx, gy, gz;

        if (isScatter) {
          gx = p.sx + Math.sin(timer * 0.9 + p.phase) * 20;
          gy = p.sy + Math.cos(timer * 0.8 + p.phase) * 20;
          gz = p.sz;
        } else if (p.isAura) {
          // Gentle breathing orbital drift along Nakib's crisp silhouette
          const drift = p.isEdge ? 9 : 4;
          gx = p.tx + parallax.x * 1.15 + Math.sin(timer * 1.35 + p.phase) * drift;
          gy = p.ty + parallax.y * 1.15 + Math.cos(timer * 1.2 + p.phase) * drift;
          gz = p.tz + Math.sin(timer * 0.9 + p.phase) * 14;
        } else {
          // Deep ambient cosmic stardust
          gx = p.tx + parallax.x * 0.45 + Math.sin(timer * 0.55 + p.phase) * 16;
          gy = p.ty + parallax.y * 0.45 + Math.cos(timer * 0.48 + p.phase) * 16;
          gz = p.tz + Math.sin(timer * 0.4 + p.phase) * 18;
        }

        if (exiting) {
          gx *= 2.1;
          gy *= 2.1;
          gz += 340;
        }

        p.vx += (gx - p.x) * spring;
        p.vy += (gy - p.y) * spring;
        p.vz += (gz - p.z) * spring;

        // Interactive cursor repulsion wave
        if (mouse.active && !exiting) {
          const dx = p.x - mx;
          const dy = p.y - my;
          const distSq = dx * dx + dy * dy;
          if (distSq < repRSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const force = Math.pow((repR - dist) / repR, 1.5);
            const angle = Math.atan2(dy, dx);
            p.vx += Math.cos(angle) * force * 13.5;
            p.vy += Math.sin(angle) * force * 13.5;
            p.vz += Math.sin(p.phase) * force * 9.0;
          }
        }

        p.vx *= damping;
        p.vy *= damping;
        p.vz *= damping;

        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
        p.phase += p.phaseSpeed;
      }

      // 1. Studio Midnight Cobalt backdrop + rim halo
      drawBackground(box);

      // 2. Back-layer particles (ambient cosmic field + rear silhouette rim aura)
      drawParticleSubset(centerX, centerY, false, portraitAlpha);

      // 3. Crisp HD Studio Cutout Portrait (ZERO pixelation!)
      if (hdImg && portraitAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, portraitAlpha);
        const wScaled = box.drawW * portraitScale;
        const hScaled = box.drawH * portraitScale;
        const drawX = box.cx - wScaled / 2 + parallax.x;
        const drawY = box.cy - hScaled / 2 + parallax.y;
        ctx.shadowColor = 'rgba(59, 130, 246, 0.34)';
        ctx.shadowBlur = 32;
        ctx.drawImage(hdImg, drawX, drawY, wScaled, hScaled);
        ctx.restore();
      }

      // 4. Front-layer glowing cobalt/platinum rim particles floating subtly around edges
      drawParticleSubset(centerX, centerY, true, portraitAlpha);

      // 5. Mouse cursor spark trail particles
      for (let i = trailSparks.length - 1; i >= 0; i--) {
        const sp = trailSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.96;
        sp.vy *= 0.96;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          trailSparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life * 0.85;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    let resizeTimer = 0;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (hdImg && !destroyed) initParticles();
      }, 150);
    }
    window.addEventListener('resize', onResize, { passive: true });

    return {
      start(img, anchors) {
        hdImg = img;
        anchorData = anchors || { edgePts: [], bodyPts: [] };
        initParticles();
        rafId = requestAnimationFrame(frame);
      },
      replay() {
        exiting = false;
        progress = 0;
        for (let i = 0; i < particles.length; i++) {
          particles[i].x = particles[i].sx;
          particles[i].y = particles[i].sy;
          particles[i].z = particles[i].sz;
          particles[i].vx = 0;
          particles[i].vy = 0;
          particles[i].vz = 0;
        }
      },
      triggerWarpExit() { exiting = true; },
      setPaused(val) { paused = Boolean(val); },
      isPaused() { return paused; },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(rafId);
        if (io) io.disconnect();
        window.removeEventListener('resize', onResize);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('touchmove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('touchend', onPointerLeave);
      },
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    const preloaderEl = document.getElementById('particle-preloader');
    const preloaderCanvas = document.getElementById('preloader-canvas');
    const preloaderStatus = document.getElementById('preloader-status-text');
    const skipBtn = document.getElementById('preloader-skip-btn');

    const heroStage = document.getElementById('hero-portrait-stage');
    const heroCanvas = document.getElementById('hero-portrait-canvas');
    const pauseHeroBtn = document.getElementById('hero-pause-btn');
    const replayIntroBtns = document.querySelectorAll('[data-replay-preloader]');

    if (!preloaderCanvas && !heroCanvas) return;

    let preloaderEngine = null;
    let heroEngine = null;
    let loadedImg = null;
    let loadedAnchors = null;

    function closePreloader() {
      if (!preloaderEl || preloaderEl.hidden) return;
      try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (_) {}
      if (preloaderEngine) preloaderEngine.triggerWarpExit();
      if (heroEngine) heroEngine.setPaused(false);
      preloaderEl.classList.add('is-leaving');
      setTimeout(() => {
        preloaderEl.hidden = true;
        preloaderEl.classList.remove('is-leaving');
        if (preloaderEngine) preloaderEngine.setPaused(true);
      }, 480);
    }

    function openPreloader() {
      if (!preloaderEl || !preloaderCanvas) return;
      preloaderEl.hidden = false;
      preloaderEl.classList.remove('is-leaving');
      if (heroEngine) heroEngine.setPaused(true);
      if (preloaderEngine) {
        preloaderEngine.setPaused(false);
        preloaderEngine.replay();
      } else if (loadedImg) {
        preloaderEngine = createHDParticleStage(preloaderCanvas, {
          mode: 'preloader',
          onStageText: (txt) => {
            if (preloaderStatus) preloaderStatus.textContent = txt;
          },
          onComplete: closePreloader,
        });
        preloaderEngine.start(loadedImg, loadedAnchors);
      }
    }

    if (skipBtn) skipBtn.addEventListener('click', closePreloader);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && preloaderEl && !preloaderEl.hidden) closePreloader();
    });

    replayIntroBtns.forEach((btn) => {
      btn.addEventListener('click', () => openPreloader());
    });

    Promise.all([loadHDPortrait(), loadSilhouetteAnchors()])
      .then(([img, anchors]) => {
        loadedImg = img;
        loadedAnchors = anchors;

        if (heroCanvas) {
          heroEngine = createHDParticleStage(heroCanvas, {
            mode: 'hero',
            repulsionRadius: 135,
          });
          heroEngine.start(img, anchors);
        }

        const params = new URLSearchParams(window.location.search);
        let seen = false;
        try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch (_) {}

        if (preloaderEl && params.get('skip') !== '1' && (!seen || params.get('intro') === '1')) {
          openPreloader();
        } else if (preloaderEl) {
          preloaderEl.hidden = true;
        }
      })
      .catch(() => {
        if (preloaderEl) preloaderEl.hidden = true;
        if (heroStage) heroStage.classList.add('is-static');
      });

    if (pauseHeroBtn) {
      pauseHeroBtn.addEventListener('click', () => {
        if (!heroEngine) {
          if (heroStage) heroStage.classList.toggle('is-static');
          return;
        }
        const nextPaused = !heroEngine.isPaused();
        heroEngine.setPaused(nextPaused);
        if (heroStage) heroStage.classList.toggle('is-static', nextPaused);
        pauseHeroBtn.textContent = nextPaused ? 'Play Particles' : 'Pause Particles';
      });
    }
  });
})();
