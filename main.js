(() => {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsSDA = typeof CSS !== 'undefined' &&
    CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  if (!supportsSDA) {
    document.documentElement.classList.add('no-sda');
  }
  document.documentElement.classList.add('has-sliding-rails');

  function moveSlidingRail(railEl, targetEl, posProp, sizeProp, instant = false) {
    if (!railEl || !targetEl) return;
    const size = targetEl[sizeProp];
    const baseSize = railEl[sizeProp];
    if (!size || !baseSize) return;
    let pos = 0;
    let el = targetEl;
    const stopParent = railEl.offsetParent;
    while (el && el !== stopParent) {
      pos += el[posProp];
      el = el.offsetParent;
    }
    const scale = size / baseSize;
    if (instant) railEl.classList.add('is-instant');
    if (posProp === 'offsetTop') {
      railEl.style.transform = `translate3d(0, ${pos}px, 0) scaleY(${scale.toFixed(4)})`;
    } else {
      railEl.style.transform = `translate3d(${pos}px, 0, 0) scaleX(${scale.toFixed(4)})`;
    }
    if (!railEl.classList.contains('is-ready')) {
      void railEl.offsetWidth;
      railEl.classList.add('is-ready');
    }
    if (instant) {
      requestAnimationFrame(() => railEl.classList.remove('is-instant'));
    }
  }

  const activeMicroAnims = new WeakMap();
  function runMicroAnim(el, keyframes, options) {
    if (!el || prefersReduced || typeof el.animate !== 'function') return;
    const prev = activeMicroAnims.get(el);
    if (prev) prev.cancel();
    const anim = el.animate(keyframes, {
      duration: 200,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      fill: 'none',
      ...options
    });
    activeMicroAnims.set(el, anim);
    anim.onfinish = () => {
      if (activeMicroAnims.get(el) === anim) activeMicroAnims.delete(el);
    };
  }

  function createBezierEasing(x1, y1, x2, y2) {
    const cx = 3 * x1;
    const bx = 3 * (x2 - x1) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * y1;
    const by = 3 * (y2 - y1) - cy;
    const ay = 1 - cy - by;
    const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
    const sampleY = (t) => ((ay * t + by) * t + cy) * t;
    const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;

    return (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 6; i += 1) {
        const err = sampleX(t) - x;
        if (Math.abs(err) < 1e-5) return sampleY(t);
        const dx = sampleDX(t);
        if (Math.abs(dx) < 1e-6) break;
        t -= err / dx;
      }
      let lo = 0;
      let hi = 1;
      t = x;
      for (let i = 0; i < 12; i += 1) {
        const v = sampleX(t);
        if (Math.abs(v - x) < 1e-5) break;
        if (x > v) lo = t;
        else hi = t;
        t = 0.5 * (lo + hi);
      }
      return sampleY(t);
    };
  }

  const easePageTurn = createBezierEasing(0.38, 0.04, 0.14, 1);

  function getPageTurnDuration(deltaY) {
    const dist = Math.abs(deltaY);
    if (prefersReduced || dist < 2) return 0;
    return Math.round(Math.min(820, Math.max(380, 320 + Math.sqrt(dist) * 8.2)));
  }

  /* ---------- 1. Multi-Hall Chrome Breathing, Dual Darkroom Inversion & Right Scale ---------- */
  const siteHeader = document.getElementById('siteHeader');
  const heroSec = document.getElementById('hero');
  const indexSec = document.getElementById('index');
  const hall01 = document.getElementById('hall-01');
  const hall02 = document.getElementById('hall-02');
  const hall03 = document.getElementById('hall-03');
  const hall04 = document.getElementById('hall-04');
  const aboutSec = document.getElementById('about');
  const curatorialScale = document.getElementById('curatorialScale');
  const scaleReadout = document.getElementById('scaleReadout');
  const scaleNeedle = document.getElementById('scaleNeedle');
  const scaleSections = Array.from(document.querySelectorAll('[data-scale-label]'));
  const actOrderIds = ['hero', 'index', 'hall-01', 'hall-02', 'hall-03', 'hall-04', 'about'];
  const navLinks = Array.from(document.querySelectorAll('.site-nav .nav-link'));

  function findSectionAtViewportY(probeY) {
    if (!scaleSections.length) return null;

    if (window.innerWidth >= 1024) {
      // Visual sticky-stack paint order from front-most to back-most
      if (hall04) {
        const r4 = hall04.getBoundingClientRect();
        if (r4.top <= probeY && r4.bottom > probeY) return hall04;
      }
      if (aboutSec && (!hall04 || hall04.getBoundingClientRect().bottom <= probeY)) {
        const ra = aboutSec.getBoundingClientRect();
        if (ra.top <= probeY && ra.bottom > probeY) return aboutSec;
      }
      const stackTail = [hall03, hall02, hall01, indexSec, heroSec];
      for (const sec of stackTail) {
        if (!sec) continue;
        const r = sec.getBoundingClientRect();
        if (r.top <= probeY && r.bottom > probeY) return sec;
      }
      return heroSec || scaleSections[0];
    }

    for (const sec of scaleSections) {
      const r = sec.getBoundingClientRect();
      if (r.top <= probeY && r.bottom > probeY) {
        return sec;
      }
    }
    return scaleSections[0].getBoundingClientRect().top > probeY
      ? scaleSections[0]
      : scaleSections[scaleSections.length - 1];
  }

  function getDesktopSectionScrollTop(targetId) {
    if (targetId === 'top' || targetId === 'main-content') return 0;
    const targetEl = document.getElementById(targetId);
    const prevAnchor = targetEl && targetEl.previousElementSibling;
    if (prevAnchor && prevAnchor.classList.contains('snap-anchor')) {
      return Math.max(0, Math.round(prevAnchor.getBoundingClientRect().top + window.scrollY));
    }
    const mainEl = document.getElementById('main-content');
    const baseTop = mainEl ? Math.max(0, mainEl.getBoundingClientRect().top + window.scrollY) : 0;
    let offset = baseTop;
    for (const id of actOrderIds) {
      if (id === targetId) return offset;
      const el = document.getElementById(id);
      if (el) offset += el.offsetHeight;
    }
    return null;
  }

  function getDesktopActStops() {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return actOrderIds
      .map((id) => {
        const y = getDesktopSectionScrollTop(id);
        return y === null ? null : { id, y: Math.max(0, Math.min(y, maxScroll)) };
      })
      .filter(Boolean);
  }

  // Sticky stacking keeps earlier sections at top: 0 visually; resolve true document Y for desktop anchors
  // Custom interruptible cubic-eased glide so desktop jumps feel like Keynote/PPT Morph
  let jumpUnlockTimer = null;
  let smoothScrollRaf = 0;
  let scrollInterruptCleanup = null;
  let activeJumpTargetId = null;
  let activeScrollSource = null;

  let touchpadGestureUntil = 0;
  let wheelActiveDir = 0;
  let wheelTargetIdx = -1;
  let wheelCooldownUntil = 0;
  let wheelLastDir = 0;
  let tpAccumY = 0;
  let tpLastTime = 0;
  let tpLastAbsY = 0;
  let tpTailLockDir = 0;
  let tpTailMinAbsY = Infinity;

  function applyNavCurrent(sectionId) {
    if (!navLinks.length) return;
    let targetHref = '';
    if (sectionId === 'index') targetHref = '#index';
    else if (['hall-01', 'hall-02', 'hall-03', 'hall-04'].includes(sectionId)) targetHref = '#hall-01';
    else if (sectionId === 'about') targetHref = '#about';
    navLinks.forEach((a) => {
      const isCurr = a.getAttribute('href') === targetHref;
      a.classList.toggle('is-current', isCurr);
      if (isCurr) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }

  function applyScaleReadout(label, immediate = false) {
    if (!scaleReadout || !label) return;
    if (scaleReadout.textContent !== label) {
      scaleReadout.textContent = label;
      if (!immediate) {
        runMicroAnim(scaleReadout, [{ opacity: 0.55 }, { opacity: 1 }], { duration: 170 });
      }
    }
  }

  function syncScaleNeedleToScrollY(scrollYPos) {
    if (!curatorialScale || !scaleNeedle) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, scrollYPos / maxScroll));
    scaleNeedle.style.transform = `translateY(${Math.round(ratio * 113)}px)`;
  }

  function stopSmoothScroll() {
    if (smoothScrollRaf) {
      cancelAnimationFrame(smoothScrollRaf);
      smoothScrollRaf = 0;
    }
    if (scrollInterruptCleanup) {
      scrollInterruptCleanup();
      scrollInterruptCleanup = null;
    }
  }

  function unlockAnchorJump(targetY, snapToTarget = true) {
    clearTimeout(jumpUnlockTimer);
    jumpUnlockTimer = null;
    activeJumpTargetId = null;
    activeScrollSource = null;
    wheelActiveDir = 0;
    wheelTargetIdx = -1;
    stopSmoothScroll();
    if (snapToTarget && typeof targetY === 'number' && Math.abs(window.scrollY - targetY) > 1) {
      window.scrollTo({ top: targetY, behavior: 'instant' });
    }
    document.documentElement.classList.remove('is-anchor-jumping');
    syncChromeWithScroll();
    scheduleChromeSync();
  }

  function smoothScrollToY(targetY, duration, options = {}) {
    const { source = 'anchor', onComplete = null } = options;
    stopSmoothScroll();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const clampedTargetY = Math.max(0, Math.min(targetY, maxScroll));
    const startY = window.scrollY;
    const delta = clampedTargetY - startY;
    if (prefersReduced || Math.abs(delta) < 2) {
      onComplete?.();
      unlockAnchorJump(clampedTargetY, true);
      return;
    }

    activeScrollSource = source;
    const actualDuration = typeof duration === 'number'
      ? Math.max(0, duration)
      : getPageTurnDuration(delta);

    const onUserInterrupt = () => unlockAnchorJump(null, false);
    const onKeyInterrupt = (e) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      unlockAnchorJump(null, false);
    };
    window.addEventListener('touchstart', onUserInterrupt, { passive: true, once: true });
    window.addEventListener('keydown', onKeyInterrupt, { passive: true, once: true });
    scrollInterruptCleanup = () => {
      window.removeEventListener('touchstart', onUserInterrupt);
      window.removeEventListener('keydown', onKeyInterrupt);
    };

    const startTime = performance.now();
    const step = (now) => {
      const elapsed = now - startTime;
      const t = actualDuration > 0 ? Math.min(1, elapsed / actualDuration) : 1;
      const eased = easePageTurn(t);
      const nextY = startY + delta * eased;
      window.scrollTo({ top: nextY, behavior: 'instant' });
      if (source === 'wheel' || source === 'settle') {
        syncScaleNeedleToScrollY(nextY);
      }
      if (t < 1) {
        smoothScrollRaf = requestAnimationFrame(step);
      } else {
        smoothScrollRaf = 0;
        onComplete?.();
        unlockAnchorJump(clampedTargetY, true);
      }
    };
    smoothScrollRaf = requestAnimationFrame(step);
  }

  function hasScrollableAncestor(target, dir) {
    let el = target && target.nodeType === 1 ? target : target?.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
        if (dir > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (dir < 0 && el.scrollTop > 1) return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function isDiscreteMouseWheel(e, now) {
    if (e.deltaMode !== 0) return true;
    const absY = Math.abs(e.deltaY);
    const absX = Math.abs(e.deltaX);
    const hasWheelDeltaY = typeof e.wheelDeltaY === 'number' && e.wheelDeltaY !== 0;
    const isNotchMultiple = hasWheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0;
    const isTouchpadSignal =
      absX > 0 ||
      (absY > 0 && absY < 48) ||
      !Number.isInteger(e.deltaY) ||
      (hasWheelDeltaY && !isNotchMultiple);

    if (isTouchpadSignal) {
      touchpadGestureUntil = now + 260;
      return false;
    }
    if (now <= touchpadGestureUntil) {
      return false;
    }
    return absX === 0 && absY >= 48 && (isNotchMultiple || (absY >= 80 && Number.isInteger(e.deltaY)));
  }

  function resolveStepTarget(stops, currY, dir, maxScroll) {
    const lastIdx = stops.length - 1;
    const lastStop = stops[lastIdx];
    let currIdx = 0;
    let bestDist = Infinity;
    stops.forEach((s, i) => {
      const d = Math.abs(currY - s.y);
      if (d < bestDist) {
        bestDist = d;
        currIdx = i;
      }
    });

    if (currIdx === lastIdx && dir > 0) {
      if (currY < maxScroll - 4) {
        return { stop: { id: lastStop.id, y: maxScroll }, idx: lastIdx, duration: 360 };
      }
      return null;
    }
    if (currIdx === 0 && dir < 0 && currY <= 2) {
      return null;
    }

    let targetIdx;
    if (currY > lastStop.y + 24 && dir < 0) {
      targetIdx = currY - lastStop.y > 140 ? lastIdx : Math.max(0, lastIdx - 1);
    } else if (Math.abs(currY - stops[currIdx].y) > 40) {
      if (dir > 0) {
        const idx = stops.findIndex((s) => s.y > currY + 20);
        targetIdx = idx === -1 ? lastIdx : idx;
      } else {
        let idx = 0;
        for (let i = lastIdx; i >= 0; i -= 1) {
          if (stops[i].y < currY - 20) {
            idx = i;
            break;
          }
        }
        targetIdx = idx;
      }
    } else {
      targetIdx = Math.max(0, Math.min(lastIdx, currIdx + dir));
    }

    return { stop: stops[targetIdx], idx: targetIdx, duration: 580 };
  }

  function launchDesktopActStep(targetStop, targetIdx, dir, duration = 580) {
    if (!targetStop) return;
    wheelActiveDir = dir;
    wheelTargetIdx = targetIdx;
    wheelLastDir = dir;
    activeJumpTargetId = targetStop.id;

    const targetSec = document.getElementById(targetStop.id);
    if (targetSec && actOrderIds.includes(targetStop.id)) {
      applyNavCurrent(targetStop.id);
      applyScaleReadout(targetSec.dataset.scaleLabel, true);
    }

    clearTimeout(jumpUnlockTimer);
    document.documentElement.classList.add('is-anchor-jumping');
    jumpUnlockTimer = setTimeout(() => unlockAnchorJump(targetStop.y, true), duration + 240);
    smoothScrollToY(targetStop.y, duration, {
      source: 'wheel',
      onComplete: () => {
        wheelActiveDir = 0;
        wheelTargetIdx = -1;
        wheelCooldownUntil = performance.now() + 150;
      }
    });
  }

  window.addEventListener('wheel', (e) => {
    if (prefersReduced) return;
    if (window.innerWidth < 1024 || window.innerHeight < 760) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (Math.abs(e.deltaY) < 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    const dir = e.deltaY > 0 ? 1 : -1;
    if (hasScrollableAncestor(e.target, dir)) return;

    const stops = getDesktopActStops();
    if (!stops.length) return;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const lastIdx = stops.length - 1;
    const now = performance.now();
    const mouseWheel = isDiscreteMouseWheel(e, now);

    if (!mouseWheel) {
      const absY = Math.abs(e.deltaY);
      const dt = tpLastTime ? now - tpLastTime : Infinity;
      if (dt > 120) {
        tpAccumY = 0;
        tpTailLockDir = 0;
        tpTailMinAbsY = Infinity;
      }
      tpLastTime = now;

      if (smoothScrollRaf && activeScrollSource === 'anchor') {
        unlockAnchorJump(null, false);
      }

      if (smoothScrollRaf && activeScrollSource === 'wheel') {
        e.preventDefault();
        if (dir === wheelActiveDir) {
          tpTailMinAbsY = Math.min(tpTailMinAbsY, absY);
          tpLastAbsY = absY;
          tpAccumY = 0;
          return;
        }
        tpAccumY = (Math.sign(tpAccumY) === dir ? tpAccumY : 0) + e.deltaY;
        tpLastAbsY = absY;
        if (Math.abs(tpAccumY) >= 20) {
          tpAccumY = 0;
          tpTailLockDir = dir;
          tpTailMinAbsY = absY;
          const nextIdx = Math.max(0, Math.min(lastIdx, wheelTargetIdx + dir));
          launchDesktopActStep(stops[nextIdx], nextIdx, dir, 560);
        }
        return;
      }

      if (tpTailLockDir !== 0) {
        if (dir === tpTailLockDir) {
          e.preventDefault();
          const isReaccel =
            now >= wheelCooldownUntil &&
            absY >= 16 &&
            absY >= tpTailMinAbsY * 2.2 &&
            absY >= tpLastAbsY + 8;
          if (!isReaccel) {
            tpTailMinAbsY = Math.min(tpTailMinAbsY, absY);
            tpLastAbsY = absY;
            return;
          }
        }
        tpTailLockDir = 0;
        tpTailMinAbsY = Infinity;
        tpAccumY = 0;
      }

      const step = resolveStepTarget(stops, window.scrollY, dir, maxScroll);
      if (!step) {
        tpAccumY = 0;
        tpLastAbsY = absY;
        return;
      }

      e.preventDefault();
      tpAccumY = (Math.sign(tpAccumY) === dir ? tpAccumY : 0) + e.deltaY;
      tpLastAbsY = absY;
      if (Math.abs(tpAccumY) >= 24) {
        tpAccumY = 0;
        tpTailLockDir = dir;
        tpTailMinAbsY = absY;
        launchDesktopActStep(step.stop, step.idx, dir, step.duration);
      }
      return;
    }

    if (smoothScrollRaf && activeScrollSource === 'wheel') {
      e.preventDefault();
      if (dir === wheelActiveDir) return;
      const nextIdx = Math.max(0, Math.min(lastIdx, wheelTargetIdx + dir));
      launchDesktopActStep(stops[nextIdx], nextIdx, dir, 560);
      return;
    }

    if (now < wheelCooldownUntil && dir === wheelLastDir) {
      e.preventDefault();
      return;
    }

    const step = resolveStepTarget(stops, window.scrollY, dir, maxScroll);
    if (!step) return;

    e.preventDefault();
    launchDesktopActStep(step.stop, step.idx, dir, step.duration);
  }, { passive: false });

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const targetId = hash.slice(1);
    const resolvedId = (targetId === 'top' || targetId === 'main-content') ? 'hero' : targetId;
    const targetSec = document.getElementById(resolvedId);

    if (targetSec && actOrderIds.includes(resolvedId)) {
      applyNavCurrent(resolvedId);
      applyScaleReadout(targetSec.dataset.scaleLabel, true);
    }

    if (window.innerWidth < 1024) return;
    const rawTargetY = getDesktopSectionScrollTop(targetId);
    if (rawTargetY === null) return;

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = Math.max(0, Math.min(rawTargetY, maxScroll));
    const duration = getPageTurnDuration(targetY - window.scrollY);

    e.preventDefault();
    clearTimeout(jumpUnlockTimer);
    activeJumpTargetId = resolvedId;
    syncScaleNeedleToScrollY(targetY);
    document.documentElement.classList.add('is-anchor-jumping');
    jumpUnlockTimer = setTimeout(() => unlockAnchorJump(targetY, true), prefersReduced ? 80 : duration + 240);
    smoothScrollToY(targetY, duration);

    const targetEl = document.getElementById(targetId);
    if (targetEl && typeof targetEl.focus === 'function') {
      targetEl.focus({ preventScroll: true });
    }
    if (history.replaceState) {
      history.replaceState(null, '', hash);
    }
  });

  function syncChromeWithScroll() {
    const headerH = siteHeader ? siteHeader.offsetHeight : 56;
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 48;
    const headerProbeY = Math.round(headerH * 0.5);
    const headerSection = atBottom ? (aboutSec || scaleSections[scaleSections.length - 1]) : findSectionAtViewportY(headerProbeY);
    const headerId = headerSection ? headerSection.id : 'hero';

    if (siteHeader) {
      siteHeader.classList.toggle('is-dark', headerId === 'hall-02' || headerId === 'hall-04');
      siteHeader.classList.toggle('is-burgundy', headerId === 'hall-04');
      siteHeader.classList.toggle('is-celadon', headerId === 'hall-01');
      siteHeader.classList.toggle('is-cream', headerId === 'hall-03');
    }

    const scaleSection = atBottom ? (aboutSec || scaleSections[scaleSections.length - 1]) : findSectionAtViewportY(window.innerHeight * 0.5);
    const scaleId = scaleSection ? scaleSection.id : 'hero';

    if (curatorialScale) {
      curatorialScale.classList.toggle('is-dark', scaleId === 'hall-02' || scaleId === 'hall-04');
      curatorialScale.classList.toggle('is-burgundy', scaleId === 'hall-04');
    }

    const activeSection = atBottom ? scaleSections[scaleSections.length - 1] : findSectionAtViewportY(window.innerHeight * 0.36);
    const activeSectionId = activeSection ? activeSection.id : 'hero';
    const activeLabel = activeSection ? activeSection.dataset.scaleLabel : '';

    if (!activeJumpTargetId) {
      syncScaleNeedleToScrollY(window.scrollY);
      applyScaleReadout(activeLabel, false);
      applyNavCurrent(activeSectionId);
    }

    scaleSections.forEach((sec) => {
      sec.classList.toggle('is-act-active', sec.id === scaleId);
    });
  }

  let chromeRaf = 0;
  function scheduleChromeSync() {
    if (chromeRaf) return;
    chromeRaf = requestAnimationFrame(() => {
      chromeRaf = 0;
      syncChromeWithScroll();
    });
  }

  window.addEventListener('scroll', scheduleChromeSync, { passive: true });
  window.addEventListener('resize', scheduleChromeSync, { passive: true });
  if ('onscrollsnapchange' in HTMLElement.prototype) {
    document.addEventListener('scrollsnapchange', scheduleChromeSync);
  }
  syncChromeWithScroll();

  /* ---------- 2. Curated Index Hover / Focus Preview & Sliding Rail ---------- */
  const indexLinks = Array.from(document.querySelectorAll('.index-link'));
  const indexSlidingRail = document.getElementById('indexSlidingRail');
  const previewFrame = document.getElementById('previewFrame');
  const previewImgs = Array.from(document.querySelectorAll('.preview-img'));
  const previewCaption = document.querySelector('.preview-caption');
  const previewHall = document.getElementById('previewHall');
  const previewRole = document.getElementById('previewRole');
  const previewNote = document.getElementById('previewNote');
  let activeIndexLink = indexLinks.find((el) => el.classList.contains('is-active')) || indexLinks[0];

  if (indexSlidingRail && activeIndexLink) {
    moveSlidingRail(indexSlidingRail, activeIndexLink, 'offsetTop', 'offsetHeight', true);
  }

  function setPreview(link) {
    if (!link || link === activeIndexLink) return;
    activeIndexLink = link;
    indexLinks.forEach((el) => el.classList.toggle('is-active', el === link));
    moveSlidingRail(indexSlidingRail, link, 'offsetTop', 'offsetHeight', false);

    const { previewId, previewHall: hall, previewRole: role, previewNote: note } = link.dataset;
    if (previewFrame && previewId) {
      previewFrame.dataset.orientation = (previewId === '01' || previewId === '02') ? 'portrait' : 'landscape';
    }
    if (previewId && previewImgs.length) {
      previewImgs.forEach((img) => img.classList.toggle('is-shown', img.dataset.previewId === previewId));
    }

    if (previewHall) previewHall.textContent = hall || '';
    if (previewRole) previewRole.textContent = role || '';
    if (previewNote) previewNote.textContent = note || '';
    runMicroAnim(previewCaption, [
      { opacity: 0.72, transform: 'translateY(3px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 180 });
  }

  indexLinks.forEach((link) => {
    link.addEventListener('mouseenter', () => setPreview(link));
    link.addEventListener('focus', () => setPreview(link));
  });

  /* ---------- 3. Hall 01 4-Plate Step Switcher & Sliding Pill ---------- */
  const plateMeta = [
    { tag: 'PLATE 01 / 04', desc: '封面主视觉 · 月枕山，心归处' },
    { tag: 'PLATE 02 / 04', desc: '品牌印记与新月哲学 · 轻嵌式生活者' },
    { tag: 'PLATE 03 / 04', desc: '观星穹屋 25–30㎡ 空间产品设计' },
    { tag: 'PLATE 04 / 04', desc: '第 76 页尾页 · 见山·见己' }
  ];
  const plateImgs = Array.from(document.querySelectorAll('.yujian-plate-img'));
  const plateStepBtns = Array.from(document.querySelectorAll('.plate-step-btn'));
  const plateStepPill = document.getElementById('plateStepPill');
  const plateMetaBar = document.querySelector('.plate-meta-bar');
  const yujianPlateTag = document.getElementById('yujianPlateTag');
  const yujianPlateDesc = document.getElementById('yujianPlateDesc');
  let activePlateIdx = 0;

  if (plateStepPill && plateStepBtns[0]) {
    moveSlidingRail(plateStepPill, plateStepBtns[0], 'offsetLeft', 'offsetWidth', true);
  }

  function setYujianPlate(idx) {
    const safeIdx = Math.max(0, Math.min(plateImgs.length - 1, idx));
    if (safeIdx === activePlateIdx) return;
    activePlateIdx = safeIdx;
    plateImgs.forEach((img, i) => img.classList.toggle('is-active', i === safeIdx));
    plateStepBtns.forEach((btn, i) => btn.classList.toggle('is-active', i === safeIdx));
    moveSlidingRail(plateStepPill, plateStepBtns[safeIdx], 'offsetLeft', 'offsetWidth', false);

    if (yujianPlateTag) yujianPlateTag.textContent = plateMeta[safeIdx].tag;
    if (yujianPlateDesc) yujianPlateDesc.textContent = plateMeta[safeIdx].desc;
    runMicroAnim(plateMetaBar, [
      { opacity: 0.72, transform: 'translateY(2px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 180 });
  }

  plateStepBtns.forEach((btn) => {
    btn.addEventListener('click', () => setYujianPlate(Number(btn.dataset.plateGoto || 0)));
  });

  /* ---------- 4. Hall 02 Darkroom Index ↔ Giant Champagne-Gold Telemetry & Plates ---------- */
  const darkroomCaseOrder = ['wyndham', 'niccolo', 'luckin', 'ifs'];
  const darkroomCases = {
    wyndham: {
      tag: '02-A · 一线运营 · 温德姆宴会重构',
      award: '全国高校商业经营挑战赛 · 全国总决赛一等奖',
      num: '68%',
      compactNum: false,
      caption: '非房收入占比 · 宴会双链耦合',
      detail: '560㎡ 无柱尊雅厅（容 700 人）· 宴会贡献 42% · 旺季冻结与提前 6h 布景保护',
      reticleShift: '-6px',
      reticleRot: '-10deg'
    },
    niccolo: {
      tag: '02-B · 组织管理 · 尼依格罗 HR 模型',
      award: '扎根理论个案研究 · 2 万字访谈三级编码',
      num: '340人 / 1.5亿',
      compactNum: true,
      caption: '人效支撑基准 · 价值理性 ⇄ 工具理性',
      detail: 'SCO 战略一致性三角 · L4–L5 价值观考核 · 90 分位薪酬 · 14 天预测排班',
      reticleShift: '-2px',
      reticleRot: '-3deg'
    },
    luckin: {
      tag: '02-C · 企业战略 · 瑞幸咖啡重塑',
      award: '经济学辅修战略研究 · RBV 与财务实证',
      num: '249.03亿',
      compactNum: false,
      caption: '营收拐点超越星巴克中国 · 29,214 家门店',
      detail: '原料占比 27% 降至 20% · 9.9 元单杯微利 ¥1.2 · 经营利润率 13.8%',
      reticleShift: '2px',
      reticleRot: '3deg'
    },
    ifs: {
      tag: '02-D · 消费洞察 · 长沙 IFS 田野观察',
      award: '口红效应下的品牌锚点 · 问卷实证分析',
      num: '55%',
      compactNum: false,
      caption: '未来优先购包袋转化 · 茶颜 ¥15 × Dior ¥380',
      detail: 'Chanel 防御 · Prada 进攻 · Dior 冷热分区 · AMN 撬动品牌期权（警惕 24% 稀释）',
      reticleShift: '6px',
      reticleRot: '10deg'
    }
  };

  const darkroomItems = Array.from(document.querySelectorAll('.darkroom-item'));
  const darkroomSlidingRail = document.getElementById('darkroomSlidingRail');
  const darkroomTelemetry = document.getElementById('darkroomTelemetry');
  const darkroomReticleSvg = document.querySelector('.darkroom-reticle-svg');
  const darkroomCorners = Array.from(document.querySelectorAll(
    '#darkroomTelemetry .corner-tl-mark, #darkroomTelemetry .corner-tr-mark, #darkroomTelemetry .corner-bl-mark, #darkroomTelemetry .corner-br-mark'
  ));
  const darkroomPlates = Array.from(document.querySelectorAll('.darkroom-plate'));
  const telemetryTag = document.getElementById('telemetryTag');
  const telemetryAward = document.getElementById('telemetryAward');
  const telemetryNum = document.getElementById('telemetryNum');
  const telemetryCaption = document.getElementById('telemetryCaption');
  const telemetryDetail = document.getElementById('telemetryDetail');
  const openDarkroomBtn = document.getElementById('openDarkroomBtn');

  let activeDarkroomKey = 'wyndham';

  if (darkroomSlidingRail && darkroomItems[0]) {
    moveSlidingRail(darkroomSlidingRail, darkroomItems[0], 'offsetTop', 'offsetHeight', true);
  }

  function renderDarkroomTelemetry(caseKey) {
    const data = darkroomCases[caseKey];
    if (!data || caseKey === activeDarkroomKey) return;
    const prevIdx = darkroomCaseOrder.indexOf(activeDarkroomKey);
    const nextIdx = darkroomCaseOrder.indexOf(caseKey);
    const goingDown = nextIdx >= prevIdx;
    activeDarkroomKey = caseKey;

    const targetItem = darkroomItems.find((item) => item.dataset.case === caseKey);
    darkroomItems.forEach((item) => item.classList.toggle('is-active', item === targetItem));
    moveSlidingRail(darkroomSlidingRail, targetItem, 'offsetTop', 'offsetHeight', false);
    darkroomPlates.forEach((plate) => plate.classList.toggle('is-active', plate.dataset.case === caseKey));

    if (darkroomReticleSvg) {
      darkroomReticleSvg.style.transform = `translateX(${data.reticleShift || '0px'}) rotate(${data.reticleRot || '0deg'})`;
    }

    if (telemetryTag) telemetryTag.textContent = data.tag;
    if (telemetryAward) telemetryAward.textContent = data.award;
    if (telemetryNum) {
      telemetryNum.textContent = data.num;
      telemetryNum.classList.toggle('is-compact', Boolean(data.compactNum));
    }
    if (telemetryCaption) telemetryCaption.textContent = data.caption;
    if (telemetryDetail) telemetryDetail.textContent = data.detail;

    runMicroAnim(telemetryNum, [
      { opacity: 0.48, transform: `translateY(${goingDown ? '16px' : '-16px'})`, filter: 'blur(2px)' },
      { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' }
    ], { duration: 210 });
    runMicroAnim(telemetryCaption, [
      { opacity: 0.72, transform: `translateY(${goingDown ? '4px' : '-4px'})` },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 185 });
    runMicroAnim(telemetryDetail, [
      { opacity: 0.72, transform: `translateY(${goingDown ? '4px' : '-4px'})` },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 185 });
    runMicroAnim(telemetryTag, [{ opacity: 0.72 }, { opacity: 1 }], { duration: 170 });
    runMicroAnim(telemetryAward, [{ opacity: 0.72 }, { opacity: 1 }], { duration: 170 });

    darkroomCorners.forEach((corner) => {
      const dx = corner.classList.contains('corner-tl-mark') || corner.classList.contains('corner-bl-mark') ? '3px' : '-3px';
      const dy = corner.classList.contains('corner-tl-mark') || corner.classList.contains('corner-tr-mark') ? '3px' : '-3px';
      runMicroAnim(corner, [
        { transform: `translate(${dx}, ${dy})` },
        { transform: 'translate(0, 0)' }
      ], { duration: 220 });
    });
  }

  /* ---------- 5. Top-Layer <dialog> Exit & Light-Dismiss Helpers ---------- */
  let suspendedRoomDialog = null;
  let albumReturnFocusEl = null;

  function restoreSuspendedRoom() {
    if (!suspendedRoomDialog) return;
    const roomEl = suspendedRoomDialog;
    const returnFocus = albumReturnFocusEl;
    suspendedRoomDialog = null;
    albumReturnFocusEl = null;

    roomEl.classList.remove('is-receded-by-album');
    roomEl.inert = false;
    if (roomEl.open && returnFocus && roomEl.contains(returnFocus) && typeof returnFocus.focus === 'function') {
      requestAnimationFrame(() => returnFocus.focus({ preventScroll: true }));
    }
  }

  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
  }

  async function closeTopLayer(dialogEl) {
    if (!dialogEl || !dialogEl.open) return;
    if (dialogEl.id === 'albumDialog') {
      restoreSuspendedRoom();
    }
    if (!supportsTopLayerExit()) {
      dialogEl.setAttribute('data-closing', '');
      const animations = dialogEl.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 2000))
        ]);
      }
      if (!dialogEl.hasAttribute('data-closing')) return;
      dialogEl.removeAttribute('data-closing');
    }
    dialogEl.close();
  }

  function setupDialogLifecycle(dialogEl, isBackdropTarget) {
    if (!dialogEl) return;

    dialogEl.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeTopLayer(dialogEl);
    });

    dialogEl.addEventListener('close', () => {
      dialogEl.removeAttribute('data-closing');
      dialogEl.returnValue = '';
      if (dialogEl.id === 'albumDialog') {
        restoreSuspendedRoom();
      }
    });

    const isAlbum = dialogEl.id === 'albumDialog';
    if (isAlbum || !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      dialogEl.addEventListener('pointerdown', (e) => {
        pressedOutside = isBackdropTarget(e);
      });
      dialogEl.addEventListener('pointerup', (e) => {
        if (pressedOutside && isBackdropTarget(e)) closeTopLayer(dialogEl);
      });
    }
  }

  document.querySelectorAll('dialog').forEach((dlg) => {
    const isAlbum = dlg.id === 'albumDialog';
    setupDialogLifecycle(dlg, (e) => {
      if (isAlbum) {
        return (
          e.target === dlg ||
          e.target === dlg.querySelector('.album-shell') ||
          e.target === dlg.querySelector('.album-stage') ||
          e.target === dlg.querySelector('.album-figure')
        );
      }
      return e.target === dlg;
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg) closeTopLayer(dlg);
    });
  });

  /* ---------- 6. Level-2 Rooms Opening & Tab / Highlight Sync ---------- */
  const roomHall02 = document.getElementById('roomHall02');
  const roomMiffy = document.getElementById('roomMiffy');
  const roomConf = document.getElementById('roomConf');
  const confGuideFrame = document.getElementById('confGuideFrame');

  const tablist = document.querySelector('#hall02Tabs [role="tablist"]');
  const hall02TabBar = document.getElementById('hall02TabBar');
  let activateTabFn = null;

  if (tablist) {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = tabs.map((tab) => document.getElementById(tab.id.replace(/^tab-/, 'panel-')));

    activateTabFn = function activateTab(nextTab, { focusTab = false, scrollTab = true, instantBar = false } = {}) {
      const idx = tabs.indexOf(nextTab);
      if (idx === -1) return;

      tabs.forEach((tab, i) => {
        const selected = i === idx;
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.tabIndex = selected ? 0 : -1;
        const panel = panels[i];
        if (panel) {
          if (selected) {
            panel.removeAttribute('hidden');
            panel.tabIndex = 0;
          } else {
            panel.setAttribute('hidden', 'until-found');
            panel.removeAttribute('tabindex');
          }
        }
      });

      moveSlidingRail(hall02TabBar, nextTab, 'offsetLeft', 'offsetWidth', instantBar || !roomHall02?.open);

      if (scrollTab) {
        nextTab.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' });
      }
      if (focusTab) nextTab.focus();
    };

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activateTabFn(tab));
      tab.addEventListener('keydown', (e) => {
        let targetIdx = null;
        if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') targetIdx = 0;
        else if (e.key === 'End') targetIdx = tabs.length - 1;

        if (targetIdx !== null) {
          e.preventDefault();
          activateTabFn(tabs[targetIdx], { focusTab: true });
        }
      });
    });

    panels.forEach((panel, idx) => {
      if (!panel) return;
      panel.addEventListener('beforematch', () => activateTabFn(tabs[idx], { scrollTab: true }));
    });
  }

  function openRoomDialog(roomEl) {
    if (!roomEl) return;
    if (roomEl === roomConf && confGuideFrame && !confGuideFrame.getAttribute('src')) {
      const lazySrc = confGuideFrame.getAttribute('data-src');
      if (lazySrc) confGuideFrame.setAttribute('src', lazySrc);
    }
    if (!roomEl.open) roomEl.showModal();
    if (roomEl === roomHall02 && hall02TabBar && tablist) {
      const selectedTab = tablist.querySelector('[role="tab"][aria-selected="true"]');
      requestAnimationFrame(() => moveSlidingRail(hall02TabBar, selectedTab, 'offsetLeft', 'offsetWidth', true));
    }
  }

  function openHall02Case(caseKey) {
    if (!roomHall02) return;
    const targetTab = document.getElementById(`tab-${caseKey}`);
    if (targetTab && activateTabFn) activateTabFn(targetTab, { scrollTab: false, instantBar: true });
    openRoomDialog(roomHall02);
  }

  darkroomItems.forEach((item) => {
    const key = item.dataset.case;
    item.addEventListener('mouseenter', () => renderDarkroomTelemetry(key));
    item.addEventListener('focus', () => renderDarkroomTelemetry(key));
    item.addEventListener('click', () => {
      renderDarkroomTelemetry(key);
      openHall02Case(key);
    });
  });

  if (openDarkroomBtn) {
    openDarkroomBtn.addEventListener('click', () => openHall02Case(activeDarkroomKey));
  }

  document.querySelectorAll('[data-open-room]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const roomId = trigger.getAttribute('data-open-room');
      const roomEl = document.getElementById(roomId);
      if (!roomEl) return;

      if (roomEl === roomMiffy) {
        const focusNo = trigger.getAttribute('data-miffy-focus') || '';
        const rows = Array.from(roomMiffy.querySelectorAll('tr[data-miffy-row]'));
        rows.forEach((tr) => tr.classList.toggle('is-highlighted', Boolean(focusNo) && tr.dataset.miffyRow === focusNo));
        openRoomDialog(roomMiffy);
        if (focusNo) {
          const hit = roomMiffy.querySelector(`tr[data-miffy-row="${focusNo}"]`);
          if (hit) hit.scrollIntoView({ block: 'nearest', behavior: prefersReduced ? 'auto' : 'smooth' });
        }
        return;
      }

      openRoomDialog(roomEl);
    });
  });

  /* Wyndham Interactive Season Switcher */
  const seasonData = {
    peak: {
      wk: '60%–75%', wkScale: 0.68,
      we: '85%–95%', weScale: 0.9,
      insight: '周六夜场等核心档期设“排期冻结区”，优先锁定高溢价婚宴与大型政企会议。'
    },
    shoulder: {
      wk: '50%–65%', wkScale: 0.58,
      we: '70%–85%', weScale: 0.78,
      insight: '商务年会与周末婚宴错峰衔接，靠“流程管家”与提前 6 小时缓冲压缩翻台损耗。'
    },
    low: {
      wk: '30%–50%', wkScale: 0.4,
      we: '50%–70%', weScale: 0.6,
      insight: '通过婚礼沙龙共创、主厨试菜品鉴与政企培训激活工作日空档产能。'
    }
  };

  const seasonPills = Array.from(document.querySelectorAll('.season-pill'));
  const seasonWeekdayVal = document.getElementById('seasonWeekdayVal');
  const seasonWeekdayBar = document.getElementById('seasonWeekdayBar');
  const seasonWeekendVal = document.getElementById('seasonWeekendVal');
  const seasonWeekendBar = document.getElementById('seasonWeekendBar');
  const seasonInsight = document.getElementById('seasonInsight');

  seasonPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const d = seasonData[pill.dataset.season];
      if (!d) return;
      seasonPills.forEach((p) => {
        const active = p === pill;
        p.classList.toggle('is-active', active);
        p.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (seasonWeekdayVal) seasonWeekdayVal.textContent = d.wk;
      if (seasonWeekdayBar) seasonWeekdayBar.style.transform = `scaleX(${d.wkScale})`;
      if (seasonWeekendVal) seasonWeekendVal.textContent = d.we;
      if (seasonWeekendBar) seasonWeekendBar.style.transform = `scaleX(${d.weScale})`;
      if (seasonInsight) seasonInsight.textContent = d.insight;
    });
  });

  /* ---------- 7. Multi-Gallery Native <dialog> Lightbox (Yujian 12p / Miffy 10p / Copilot 8p) ---------- */
  const albums = {
    yujian: {
      kicker: 'HALL 01 · CURATED ALBUM',
      title: '《隅见·月枕山》精选画册',
      slides: [
        { src: 'assets/images/yujian/yujian-01.webp', caption: '01 · 封面主视觉《隅见·月枕山》— Solitude Moonhill' },
        { src: 'assets/images/yujian/yujian-02.webp', caption: '02 · 序幕：一个将回响、共鸣与交响安放于真实时空的故事' },
        { src: 'assets/images/yujian/yujian-03.webp', caption: '03 · 三幕式策展目录：心潮的回响 → 山谷的共鸣 → 森林的交响' },
        { src: 'assets/images/yujian/yujian-04.webp', caption: '04 · 第一幕 · 心潮的回响：都市秩序外的旷野呼唤' },
        { src: 'assets/images/yujian/yujian-05.webp', caption: '05 · 目标客群画像：轻嵌式生活者（22–35 岁一二线都市女性）' },
        { src: 'assets/images/yujian/yujian-06.webp', caption: '06 · 最终定位：“我们不提供逃离的出口，只提供回归的入口”' },
        { src: 'assets/images/yujian/yujian-07.webp', caption: '07 · 第二幕 · 山谷的共鸣：未被喧嚣定义的坐标' },
        { src: 'assets/images/yujian/yujian-08.webp', caption: '08 · 桂东·禾坪选址数据卡：90%+ 森林覆盖与 <40 dB 低噪环境' },
        { src: 'assets/images/yujian/yujian-09.webp', caption: '09 · 品牌印记与 Logo 演绎：新月依偎山脊的温柔怀抱' },
        { src: 'assets/images/yujian/yujian-10.webp', caption: '10 · 总体平面手绘布局与五大空间产品矩阵' },
        { src: 'assets/images/yujian/yujian-11.webp', caption: '11 · 房屋设计详述：观星穹屋（25–30㎡ 复式空间与露台）' },
        { src: 'assets/images/yujian/yujian-12.webp', caption: '12 · 第 76 页尾页：见山·见己 — See the mountain. See yourself.' }
      ]
    },
    miffy: {
      kicker: 'HALL 03 · BEICHENHUI VENUE DECK',
      title: '《米菲展 · 北辰荟》五套场地方案全 10 页汇报',
      slides: [
        { src: 'assets/images/miffy/miffy-01.webp', caption: '01 · 封面：北辰荟商场五套备选场地汇编（5 套主展 + 1 处共用快闪）' },
        { src: 'assets/images/miffy/miffy-02.webp', caption: '02 · 共同基线：北馆 1 层扶梯旁挑空方正中庭快闪选址' },
        { src: 'assets/images/miffy/miffy-03.webp', caption: '03 · 方案总览：五套主展位置与核心差异总览' },
        { src: 'assets/images/miffy/miffy-04.webp', caption: '04 · 方案 1：飞艇空间（联动楼顶游乐场）优势与净高局限' },
        { src: 'assets/images/miffy/miffy-05.webp', caption: '05 · 方案 2：北馆 1 层门面（扶梯对面 · 同层呼应）' },
        { src: 'assets/images/miffy/miffy-06.webp', caption: '06 · 方案 3：南馆 G 层门面（鲨鱼嘴对面 · 跨馆上行扶梯）' },
        { src: 'assets/images/miffy/miffy-07.webp', caption: '07 · 方案 4：北馆 G 层门面（鲨鱼嘴主入口旁 · 玻璃立面可贴画）' },
        { src: 'assets/images/miffy/miffy-08.webp', caption: '08 · 方案 5：南馆 1 层户外广场门面（紧邻酒店内部连廊）' },
        { src: 'assets/images/miffy/miffy-09.webp', caption: '09 · 横向对照：五套场地方案同维客观信息总表' },
        { src: 'assets/images/miffy/miffy-10.webp', caption: '10 · 推进前核实清单：五套方案及共用中庭待确认事项' }
      ]
    },
    copilot: {
      kicker: 'HALL 04-B · MARCO POLO IT TRAINING',
      title: '香港 Marco Polo 酒店 M365 Copilot 实战指南',
      slides: [
        { src: 'assets/images/copilot/copilot-01.webp', caption: '01 · 封面：Marco Polo Hotels · M365 Copilot Practical Guide (Simon Xia)' },
        { src: 'assets/images/copilot/copilot-02.webp', caption: '02 · 培训目录：基础认知、跨应用协同与酒店业务场景应用' },
        { src: 'assets/images/copilot/copilot-03.webp', caption: '03 · 企业数据保护底座（Enterprise Data Protection）与商业红线' },
        { src: 'assets/images/copilot/copilot-04.webp', caption: '04 · 核心对话上下文管理：连贯追问、重置对话与临时会话边界' },
        { src: 'assets/images/copilot/copilot-05.webp', caption: '05 · 深度思考模式（Deep Thinking）：复杂酒店运营推演' },
        { src: 'assets/images/copilot/copilot-06.webp', caption: '06 · 本地多模态文件解析：PDF 手册、Excel 排班库存、Word SOP 与平面图' },
        { src: 'assets/images/copilot/copilot-07.webp', caption: '07 · 酒店宣传图与短视频生成：餐厅设施与员工培训材料' },
        { src: 'assets/images/copilot/copilot-08.webp', caption: '08 · Office 侧边栏助手实战：专业友好英文宾客反馈回函' }
      ]
    },
    ifs: {
      kicker: 'HALL 02-D · IFS FIELD STUDY DECK',
      title: '《口红效应下的品牌锚点》原版报告精选（7 页）',
      slides: [
        { src: 'assets/images/ifs/ifs-01.webp', caption: 'P01 · 封面：口红效应下的品牌锚点——奢侈品美妆如何作为“第一张入场券”撬动品牌资产' },
        { src: 'assets/images/ifs/ifs-02.webp', caption: 'P02 · 研究场域：基于长沙 IFS 奢侈品美妆与成衣线线下门店的对比实证研究' },
        { src: 'assets/images/ifs/ifs-04.webp', caption: 'P04 · Part 1 现象缘起：华中消费高地的客群折叠与消费心理切面' },
        { src: 'assets/images/ifs/ifs-10.webp', caption: 'P10 · Part 2 田野解码：微观体验组 × 宏观观察组双维实证（218 份有效问卷 + SA 深度访谈）' },
        { src: 'assets/images/ifs/ifs-13.webp', caption: 'P13 · Part 3 硬件实录：视觉与五感的“体验平权”及 300 元入场券感官构建' },
        { src: 'assets/images/ifs/ifs-17.webp', caption: 'P17 · 听觉节奏实录：快节奏冲动转化 vs 舒缓轻柔慢节奏留驻与深度转化' },
        { src: 'assets/images/ifs/ifs-30.webp', caption: 'P30 · 危机反思：繁荣背后的“稀释悖论”（可获得性 vs 稀缺性 & 24% 普及度警示）' }
      ]
    }
  };

  const albumDialog = document.getElementById('albumDialog');
  const albumKicker = document.getElementById('albumKicker');
  const albumTitle = document.getElementById('albumTitle');
  const albumImg = document.getElementById('albumImg');
  const albumCounter = document.getElementById('albumCounter');
  const albumCaption = document.getElementById('albumCaption');
  const albumPrevBtn = document.getElementById('albumPrevBtn');
  const albumNextBtn = document.getElementById('albumNextBtn');
  const albumStage = document.getElementById('albumStage');

  let currentSlides = albums.yujian.slides;
  let currentIdx = 0;

  function renderSlide(idx, direction = 0, { instant = false } = {}) {
    if (!currentSlides.length) return;
    currentIdx = (idx + currentSlides.length) % currentSlides.length;
    const item = currentSlides[currentIdx];

    if (albumImg) {
      albumImg.src = item.src;
      albumImg.alt = item.caption;
    }
    if (albumCounter) {
      albumCounter.textContent = `${String(currentIdx + 1).padStart(2, '0')} / ${String(currentSlides.length).padStart(2, '0')}`;
    }
    if (albumCaption) {
      albumCaption.textContent = item.caption;
    }

    if (!instant && direction !== 0) {
      runMicroAnim(albumImg, [
        { opacity: 0.62, transform: `translateX(${direction > 0 ? '14px' : '-14px'})`, filter: 'blur(1.5px)' },
        { opacity: 1, transform: 'translateX(0)', filter: 'blur(0px)' }
      ], { duration: 190 });
      runMicroAnim(albumCaption, [
        { opacity: 0.68, transform: `translateX(${direction > 0 ? '8px' : '-8px'})` },
        { opacity: 1, transform: 'translateX(0)' }
      ], { duration: 180 });
    }
  }

  function openAlbum(albumKey, startIdx = 0, triggerEl = null) {
    const album = albums[albumKey];
    if (!albumDialog || !album) return;
    const parentRoom =
      (triggerEl && triggerEl.closest('dialog.room-dialog')) ||
      document.querySelector('dialog.room-dialog[open]');
    if (parentRoom && parentRoom.open) {
      suspendedRoomDialog = parentRoom;
      albumReturnFocusEl = triggerEl || document.activeElement;
      parentRoom.classList.add('is-receded-by-album');
      parentRoom.inert = true;
    } else {
      suspendedRoomDialog = null;
      albumReturnFocusEl = triggerEl || document.activeElement;
    }
    if (albumKicker) albumKicker.textContent = album.kicker;
    if (albumTitle) albumTitle.textContent = album.title;
    currentSlides = album.slides;
    renderSlide(startIdx, 0);
    if (!albumDialog.open) albumDialog.showModal();
  }

  document.querySelectorAll('[data-open-album]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.openAlbum;
      const start = Number(btn.dataset.startIdx || 0);
      openAlbum(key, start, btn);
    });
  });

  if (albumPrevBtn) albumPrevBtn.addEventListener('click', () => renderSlide(currentIdx - 1, -1));
  if (albumNextBtn) albumNextBtn.addEventListener('click', () => renderSlide(currentIdx + 1, 1));

  if (albumDialog) {
    albumDialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        renderSlide(currentIdx + 1, 1, { instant: true });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        renderSlide(currentIdx - 1, -1, { instant: true });
      }
    });
  }

  if (albumStage) {
    let touchStartX = 0;
    let touchStartY = 0;
    albumStage.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    albumStage.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        renderSlide(dx < 0 ? currentIdx + 1 : currentIdx - 1, dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  let railResizeRaf = 0;
  window.addEventListener('resize', () => {
    if (railResizeRaf) return;
    railResizeRaf = requestAnimationFrame(() => {
      railResizeRaf = 0;
      if (indexSlidingRail && activeIndexLink) {
        moveSlidingRail(indexSlidingRail, activeIndexLink, 'offsetTop', 'offsetHeight', true);
      }
      if (plateStepPill && plateStepBtns[activePlateIdx]) {
        moveSlidingRail(plateStepPill, plateStepBtns[activePlateIdx], 'offsetLeft', 'offsetWidth', true);
      }
      if (darkroomSlidingRail) {
        const activeDark = darkroomItems.find((el) => el.classList.contains('is-active'));
        if (activeDark) moveSlidingRail(darkroomSlidingRail, activeDark, 'offsetTop', 'offsetHeight', true);
      }
      if (hall02TabBar && tablist && roomHall02?.open) {
        const activeTab = tablist.querySelector('[role="tab"][aria-selected="true"]');
        if (activeTab) moveSlidingRail(hall02TabBar, activeTab, 'offsetLeft', 'offsetWidth', true);
      }
    });
  }, { passive: true });

  /* ---------- 8. Quick Clipboard Copy + Toast ---------- */
  const toastEl = document.getElementById('copyToast');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
  }

  function legacyCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast(`请手动复制：${text}`);
    }
    ta.remove();
  }

  document.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.getAttribute('data-copy-text');
      const label = btn.getAttribute('data-copy-label') || `已复制：${text}`;
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => legacyCopy(text, label));
      } else {
        legacyCopy(text, label);
      }
    });
  });

  /* ---------- 9. Round 3 Per-Act Material Choreography & Anti-Premature #about Guard ---------- */
  const actSections = actOrderIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  function enterSection(sec) {
    if (sec && !sec.classList.contains('is-entered')) {
      sec.classList.add('is-entered');
    }
  }

  if (prefersReduced || !actSections.length) {
    actSections.forEach(enterSection);
  } else {
    document.documentElement.classList.add('anim-ready');

    // Hero enters cleanly on first paint frame (plus safety fallback)
    requestAnimationFrame(() => requestAnimationFrame(() => enterSection(heroSec)));
    setTimeout(() => enterSection(heroSec), 250);

    function syncSectionEntrances() {
      const vh = Math.max(1, window.innerHeight);
      const isDesktop = window.innerWidth >= 1024;
      const atBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 48;

      if (isDesktop) {
        actSections.forEach((sec) => {
          if (sec.classList.contains('is-entered')) return;
          if (sec === heroSec) {
            enterSection(sec);
            return;
          }
          if (sec === aboutSec) {
            // Prevent #about choreography from firing while #about sits behind #hall-04 in .finale-wrap
            const hall04Bottom = hall04 ? hall04.getBoundingClientRect().bottom : 0;
            if (atBottom || !hall04 || hall04Bottom <= vh * 0.68) {
              enterSection(sec);
            }
            return;
          }
          if (sec.classList.contains('is-act-active') || sec.getBoundingClientRect().top <= vh * 0.88) {
            enterSection(sec);
          }
        });
      } else {
        const mobileLimit = vh * 0.92;
        actSections.forEach((sec) => {
          if (!sec.classList.contains('is-entered') && sec.getBoundingClientRect().top <= mobileLimit) {
            enterSection(sec);
          }
        });
      }
    }

    if ('IntersectionObserver' in window) {
      const mobileIo = new IntersectionObserver((entries) => {
        if (window.innerWidth >= 1024) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            enterSection(entry.target);
            mobileIo.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -4% 0px' });

      actSections.forEach((sec) => {
        if (sec !== heroSec) mobileIo.observe(sec);
      });
    }

    let entranceRaf = 0;
    function scheduleSectionEntrances() {
      if (entranceRaf) return;
      entranceRaf = requestAnimationFrame(() => {
        entranceRaf = 0;
        syncSectionEntrances();
      });
    }

    window.addEventListener('scroll', scheduleSectionEntrances, { passive: true });
    window.addEventListener('resize', scheduleSectionEntrances, { passive: true });
    if ('onscrollsnapchange' in HTMLElement.prototype) {
      document.addEventListener('scrollsnapchange', scheduleSectionEntrances);
    }
    if ('onscrollend' in window) {
      window.addEventListener('scrollend', scheduleSectionEntrances, { passive: true });
    }
    syncSectionEntrances();
  }
})();
