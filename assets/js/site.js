/**
 * Nakib Md Ashik — Shared Multi-Page Portfolio Runtime
 * 1. Responsive Popover Navbar + ResizeObserver width measurement + smooth sliding cobalt pill
 * 2. Two-State Light/Dark Color-Scheme Toggle synced with <meta name="color-scheme"> & localStorage
 * 3. Target Reticle Cursor (4-corner magnetic crosshair) + Ambient Glow + Specular Card Spotlight + 3D Tilt
 *    (Active by default even when Windows OS animation flag is off; pausable cleanly via UI)
 * 4. Ctrl+K Command Palette Navigation Dialog
 * 5. Scroll Progress JS Fallback + Live Dhaka Clock + Ticker Pause Control + Scroll Reveal
 */
(function () {
  'use strict';

  // 1. Feature-Detected Popover Polyfill
  if (typeof HTMLElement !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const s = document.createElement('script');
    s.type = 'module';
    s.src = 'https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js';
    document.head.appendChild(s);
  }

  // 2. Responsive Navbar + Smooth Sliding Clip-Path Pill
  function initNavbar() {
    const header = document.querySelector('.site-header');
    const inner = header?.querySelector('.header-inner');
    const menu = document.getElementById('site-menu');
    const fillLayer = document.getElementById('nav-slide-fill');
    if (!header || !inner || !menu) return;

    const links = Array.from(menu.querySelectorAll('a'));
    const activeLink = links.find((a) => a.getAttribute('aria-current') === 'page') || links[0];

    let animState = null;
    let rafSlide = 0;

    function computeEdges(linkEl) {
      if (!linkEl || !fillLayer) return null;
      const fillRect = fillLayer.getBoundingClientRect();
      const linkRect = linkEl.getBoundingClientRect();
      return {
        t: Math.max(0, linkRect.top - fillRect.top),
        l: Math.max(0, linkRect.left - fillRect.left),
        r: Math.max(0, fillRect.right - linkRect.right),
        b: Math.max(0, fillRect.bottom - linkRect.bottom),
      };
    }

    function applyClip(e) {
      if (!fillLayer || !e) return;
      fillLayer.style.clipPath = `inset(${e.t.toFixed(1)}px ${e.r.toFixed(1)}px ${e.b.toFixed(1)}px ${e.l.toFixed(1)}px round 99px)`;
    }

    function slidePillTo(linkEl, immediate) {
      if (!fillLayer || !header.classList.contains('is-wide') || !linkEl) return;
      const to = computeEdges(linkEl);
      if (!to) return;
      links.forEach((a) => a.classList.toggle('is-pill-target', a === linkEl));
      fillLayer.style.opacity = '1';

      if (immediate || document.body.classList.contains('fx-paused') || !animState) {
        cancelAnimationFrame(rafSlide);
        animState = { ...to };
        applyClip(animState);
        return;
      }

      cancelAnimationFrame(rafSlide);
      const from = { ...animState };
      const movingRight = to.l > from.l;
      const startTime = performance.now();
      const leadDur = 240;
      const trailDur = 420;

      const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
      const easeInOutQuad = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

      function step(now) {
        const elapsed = now - startTime;
        const pLead = easeOutCubic(Math.min(1, elapsed / leadDur));
        const pTrail = easeInOutQuad(Math.min(1, elapsed / trailDur));

        if (movingRight) {
          animState.r = from.r + (to.r - from.r) * pLead;
          animState.l = from.l + (to.l - from.l) * pTrail;
        } else {
          animState.l = from.l + (to.l - from.l) * pLead;
          animState.r = from.r + (to.r - from.r) * pTrail;
        }
        animState.t = from.t + (to.t - from.t) * pLead;
        animState.b = from.b + (to.b - from.b) * pLead;

        applyClip(animState);
        if (elapsed < trailDur) {
          rafSlide = requestAnimationFrame(step);
        } else {
          animState = { ...to };
          applyClip(animState);
        }
      }
      rafSlide = requestAnimationFrame(step);
    }

    links.forEach((link) => {
      link.addEventListener('mouseenter', () => slidePillTo(link, false));
      link.addEventListener('focus', () => slidePillTo(link, false));
    });
    menu.addEventListener('mouseleave', () => slidePillTo(activeLink, false));
    menu.addEventListener('focusout', (e) => {
      if (!menu.contains(e.relatedTarget)) slidePillTo(activeLink, false);
    });

    let lastCollapsedWidth = 0;

    function measureLayout(forceMeasure) {
      const currentWidth = header.clientWidth;
      const wasWide = header.classList.contains('is-wide');
      if (!wasWide && !forceMeasure && currentWidth <= lastCollapsedWidth) return;

      const wasOpen = !wasWide && (menu.matches(':popover-open') || menu.classList.contains(':popover-open'));
      header.classList.add('is-measuring');

      menu.removeAttribute('popover');
      header.classList.add('is-wide');

      const fitsWide = inner.scrollWidth <= inner.clientWidth + 2 && window.innerWidth >= 820;

      if (fitsWide) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
        slidePillTo(activeLink, true);
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        lastCollapsedWidth = currentWidth;
        if (wasOpen && typeof menu.showPopover === 'function') {
          try { menu.showPopover(); } catch (_) {}
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
        if (fitsWide) slidePillTo(activeLink, true);
      });
    }

    measureLayout(true);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => measureLayout(true)).catch(() => {});
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measureLayout(false));
      ro.observe(header);
      ro.observe(menu);
    } else {
      window.addEventListener('resize', () => measureLayout(true), { passive: true });
    }
  }

  // 3. Two-State Light/Dark Color-Scheme Toggle
  function initThemeToggle() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const btn = document.getElementById('theme-toggle-btn');
    if (!meta || !btn) return;

    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    function getSystemScheme() {
      return mq.matches ? 'dark' : 'light';
    }

    function getStoredScheme() {
      try {
        const val = localStorage.getItem('color-scheme');
        return val === 'light' || val === 'dark' ? val : null;
      } catch (_) {
        return null;
      }
    }

    function applyScheme(storedVal) {
      meta.content = storedVal ?? 'light dark';
    }

    btn.addEventListener('click', () => {
      const currentRendered = getStoredScheme() || getSystemScheme();
      const target = currentRendered === 'dark' ? 'light' : 'dark';
      const system = getSystemScheme();

      try {
        if (target === system) {
          localStorage.removeItem('color-scheme');
          applyScheme(null);
        } else {
          localStorage.setItem('color-scheme', target);
          applyScheme(target);
        }
      } catch (_) {
        applyScheme(target === system ? null : target);
      }
    });

    window.addEventListener('storage', (e) => {
      if (e.key === 'color-scheme') {
        applyScheme(e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null);
      }
    });

    if (mq.addEventListener) {
      mq.addEventListener('change', () => applyScheme(getStoredScheme()));
    }
  }

  // 4. Target Reticle Cursor (Magnetic 4-Corner Crosshair) + Specular Card Spotlight + 3D Tilt
  function initMouseEffects() {
    // Only skip on touch-only screens (do NOT silently disable on Windows MinAnimate=0)
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

    const glow = document.createElement('div');
    glow.className = 'target-cursor-glow';
    glow.setAttribute('aria-hidden', 'true');

    const reticle = document.createElement('div');
    reticle.className = 'target-cursor';
    reticle.setAttribute('aria-hidden', 'true');
    reticle.innerHTML =
      '<div class="target-cursor-ring">' +
      '<span class="target-cursor-corner tl"></span>' +
      '<span class="target-cursor-corner tr"></span>' +
      '<span class="target-cursor-corner bl"></span>' +
      '<span class="target-cursor-corner br"></span>' +
      '</div>';

    const dot = document.createElement('div');
    dot.className = 'target-cursor-dot';
    dot.setAttribute('aria-hidden', 'true');

    document.body.append(glow, reticle, dot);

    let pointerX = -200;
    let pointerY = -200;
    let curX = -200;
    let curY = -200;
    let curW = 34;
    let curH = 34;
    let glowX = -400;
    let glowY = -400;
    let lockedEl = null;
    let activeCard = null;
    let rafCursor = 0;
    let rafCard = 0;

    const TARGET_SELECTOR = 'a, button, .filter-btn, .icon-pill-btn, .hero-hud-pill, .choice-item, input[type="submit"]';

    function tickCursor() {
      let targetX = pointerX;
      let targetY = pointerY;
      let targetW = 34;
      let targetH = 34;

      if (lockedEl && document.body.contains(lockedEl)) {
        const rect = lockedEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.width < 340) {
          targetX = rect.left + rect.width / 2;
          targetY = rect.top + rect.height / 2;
          targetW = rect.width + 12;
          targetH = rect.height + 10;
        }
      }

      curX += (targetX - curX) * 0.24;
      curY += (targetY - curY) * 0.24;
      curW += (targetW - curW) * 0.24;
      curH += (targetH - curH) * 0.24;
      glowX += (pointerX - glowX) * 0.14;
      glowY += (pointerY - glowY) * 0.14;

      reticle.style.width = `${curW.toFixed(1)}px`;
      reticle.style.height = `${curH.toFixed(1)}px`;
      reticle.style.transform = `translate3d(${(curX - curW / 2).toFixed(1)}px, ${(curY - curH / 2).toFixed(1)}px, 0)`;
      dot.style.transform = `translate3d(${(pointerX - 3).toFixed(1)}px, ${(pointerY - 3).toFixed(1)}px, 0)`;
      glow.style.transform = `translate3d(${(glowX - 120).toFixed(1)}px, ${(glowY - 120).toFixed(1)}px, 0)`;

      const settled =
        Math.abs(targetX - curX) < 0.25 &&
        Math.abs(targetY - curY) < 0.25 &&
        Math.abs(targetW - curW) < 0.25 &&
        Math.abs(pointerX - glowX) < 0.4;

      if (!settled) {
        rafCursor = requestAnimationFrame(tickCursor);
      } else {
        rafCursor = 0;
      }
    }

    function resetCard(card) {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--mx', '-999px');
      card.style.setProperty('--my', '-999px');
    }

    document.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (document.body.classList.contains('fx-paused')) return;

        pointerX = e.clientX;
        pointerY = e.clientY;
        reticle.classList.add('is-visible');
        dot.classList.add('is-visible');
        glow.classList.add('is-visible');

        const target = e.target?.closest?.(TARGET_SELECTOR);
        lockedEl = target || null;
        reticle.classList.toggle('is-locked', Boolean(lockedEl));

        if (!rafCursor) rafCursor = requestAnimationFrame(tickCursor);

        const card = e.target?.closest?.('.glass-card, .tilt-card, .surface');
        if (activeCard && activeCard !== card) resetCard(activeCard);
        activeCard = card || null;
        if (!card || rafCard) return;

        rafCard = requestAnimationFrame(() => {
          rafCard = 0;
          const r = card.getBoundingClientRect();
          const x = e.clientX - r.left;
          const y = e.clientY - r.top;
          card.style.setProperty('--mx', `${x.toFixed(1)}px`);
          card.style.setProperty('--my', `${y.toFixed(1)}px`);

          if (card.classList.contains('tilt-card')) {
            const nx = (x - r.width / 2) / (r.width / 2);
            const ny = (y - r.height / 2) / (r.height / 2);
            card.style.setProperty('--rx', `${(-ny * 4.2).toFixed(2)}deg`);
            card.style.setProperty('--ry', `${(nx * 4.2).toFixed(2)}deg`);
          }
        });
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerdown',
      () => {
        reticle.style.scale = '0.88';
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerup',
      () => {
        reticle.style.scale = '1';
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerleave',
      () => {
        reticle.classList.remove('is-visible');
        dot.classList.remove('is-visible');
        glow.classList.remove('is-visible');
        lockedEl = null;
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
      },
      { passive: true }
    );
  }

  // 5. Command Palette (Ctrl+K)
  function initCommandPalette() {
    const dialog = document.getElementById('cmd-dialog');
    const openBtns = document.querySelectorAll('[data-open-cmd]');
    const input = document.getElementById('cmd-search-input');
    const list = document.getElementById('cmd-list');
    if (!dialog || !list) return;

    const items = Array.from(list.querySelectorAll('li'));

    function openDialog() {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      if (input) {
        input.value = '';
        filterItems('');
        input.focus();
      }
    }

    function filterItems(query) {
      const q = query.trim().toLowerCase();
      items.forEach((li) => {
        const text = li.textContent.toLowerCase();
        li.hidden = q.length > 0 && !text.includes(q);
      });
    }

    openBtns.forEach((b) => b.addEventListener('click', openDialog));

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialog.open) dialog.close();
        else openDialog();
      }
    });

    if (input) input.addEventListener('input', () => filterItems(input.value));

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    dialog.querySelectorAll('[data-close-cmd]').forEach((b) => {
      b.addEventListener('click', () => dialog.close());
    });
  }

  // 6. Scroll Progress Fallback, Dhaka Clock, Ticker Pause, Copy Email & Scroll Reveal
  function initUtilities() {
    const progressEl = document.getElementById('scroll-progress');
    if (progressEl && (!window.CSS || !CSS.supports('animation-timeline', 'scroll()'))) {
      window.addEventListener(
        'scroll',
        () => {
          const scrollable = document.documentElement.scrollHeight - window.innerHeight;
          const pct = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
          progressEl.style.transform = `scaleX(${pct})`;
        },
        { passive: true }
      );
    }

    const clocks = document.querySelectorAll('[data-dhaka-clock]');
    if (clocks.length > 0) {
      const updateClock = () => {
        try {
          const formatted = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Dhaka',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          }).format(new Date());
          clocks.forEach((el) => (el.textContent = `Dhaka · ${formatted}`));
        } catch (_) {
          clocks.forEach((el) => (el.textContent = 'Dhaka · GMT+6'));
        }
      };
      updateClock();
      setInterval(updateClock, 1000);
    }

    document.querySelectorAll('[data-ticker-toggle]').forEach((btn) => {
      const band = btn.closest('.ticker-band');
      if (!band) return;
      btn.addEventListener('click', () => {
        const paused = band.classList.toggle('is-paused');
        btn.textContent = paused ? 'Play Ticker' : 'Pause Ticker';
      });
    });

    document.querySelectorAll('[data-copy-email]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const email = btn.getAttribute('data-copy-email') || 'ashiknakib25@gmail.com';
        try {
          await navigator.clipboard.writeText(email);
        } catch (_) {
          const ta = document.createElement('textarea');
          ta.value = email;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = orig), 1800);
      });
    });

    const revealEls = document.querySelectorAll('[data-reveal]');
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (revealEls.length > 0 && !prefersReduced && typeof IntersectionObserver !== 'undefined') {
      document.documentElement.classList.add('reveal-ready');
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-revealed');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
      );
      revealEls.forEach((el) => io.observe(el));
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initNavbar();
    initThemeToggle();
    initMouseEffects();
    initCommandPalette();
    initUtilities();
  });
})();
