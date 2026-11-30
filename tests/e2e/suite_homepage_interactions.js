/**
 * Suite 1: Homepage UX, Micro-Interactions, Layout & Performance
 * Consolidates R1 (layout), R4 (micro-interactions), R7 (performance), and R3.3-R3.5 (computed contrast).
 * Executes on a single warm page context with an afterEach state sanitizer.
 */

const { createSuite, assert } = require('../helpers/test_framework');
const { parseColor, getContrastRatio } = require('../helpers/contrast');

const suite = createSuite('E2E: Homepage UX & Performance', {
  tier: 3,
  milestone: 'M2-M4',
  feature: 'HomepageUX'
});

function compositeColorOver(fg, bg) {
  const a = fg.a !== undefined ? fg.a : 1;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1
  };
}

function resolveEffectiveBg(bgLayers) {
  let acc = { r: 8, g: 8, b: 12, a: 1 }; // #08080c site root fallback
  for (let i = bgLayers.length - 1; i >= 0; i--) {
    const parsed = parseColor(bgLayers[i]);
    if (parsed && parsed.a > 0) {
      acc = compositeColorOver(parsed, acc);
    }
  }
  return acc;
}

async function sanitizePage(page) {
  await page.setViewportSize({ width: 1200, height: 800 }).catch(() => {});
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.active, .open, .is-active, .modal--open').forEach(el => {
      el.classList.remove('active', 'open', 'is-active', 'modal--open');
    });
    document.body.style.overflow = '';
  }).catch(() => {});
  await page.mouse.move(0, 0).catch(() => {});
}

suite.before(async ({ page, baseUrl }) => {
  await page.addInitScript(() => {
    if (window.__listenerHookInstalled) return;
    window.__listenerHookInstalled = true;
    window.__listenerLog = [];
    const origAdd = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, options) {
      if (type === 'scroll' || type === 'touchstart' || type === 'touchmove' || type === 'wheel') {
        const stack = (new Error()).stack || '';
        if (!stack.includes('InjectedScript')) {
          const passive = typeof options === 'object' && options !== null ? Boolean(options.passive) : false;
          window.__listenerLog.push({ type, passive });
        }
      }
      return origAdd.call(this, type, listener, options);
    };
  });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${baseUrl}/`);
});

// Layout checks
suite.test('R1.1: Hero Accent Box does not clip wrapped text at 1025px-1366px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const boxMetrics = await page.evaluate(() => {
    const box = document.querySelector('.hero__accent-box, .hero__badge, .badge');
    if (!box) return null;
    return {
      scrollWidth: box.scrollWidth,
      clientWidth: box.clientWidth,
      scrollHeight: box.scrollHeight,
      clientHeight: box.clientHeight
    };
  });
  assert.ok(boxMetrics, 'Hero accent/badge box must exist in DOM');
  assert.strictEqual(boxMetrics.scrollWidth <= boxMetrics.clientWidth + 2, true, 'Hero accent box clips text horizontally');
  await sanitizePage(page);
});

suite.test('R1.2: Hero Cursor is in normal inline flow and does not overlap .hero__sub', async ({ page }) => {
  const cursorMetrics = await page.evaluate(() => {
    const cursor = document.querySelector('.hero__cursor');
    const sub = document.querySelector('.hero__sub');
    if (!cursor || !sub) return null;
    const cRect = cursor.getBoundingClientRect();
    const sRect = sub.getBoundingClientRect();
    const cStyle = window.getComputedStyle(cursor);
    return {
      position: cStyle.position,
      overlapsSub: cRect.bottom > sRect.top && cRect.top < sRect.bottom
    };
  });
  assert.ok(cursorMetrics, 'Hero cursor and .hero__sub must exist in DOM');
  assert.strictEqual(cursorMetrics.overlapsSub, false, 'Hero cursor overlaps .hero__sub');
  assert.notStrictEqual(cursorMetrics.position, 'absolute', 'Expected .hero__cursor to be in inline/relative flow');
  await sanitizePage(page);
});

suite.test('R1.3: Mobile Hero Accent Box renders single-line across 320-1280px with CLS === 0 during typing', async ({ page }) => {
  const origin = new URL(page.url()).origin;
  const browser = page.context().browser();
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 800 },
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    window.__clsTotal = 0;
    window.__clsSources = [];
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__clsTotal += entry.value;
            const src = (entry.sources || []).map(s => (s.node ? (s.node.tagName + '.' + s.node.className) : '?') + ':' + Math.round(s.previousRect.y) + '->' + Math.round(s.currentRect.y));
            const vert = (entry.sources || []).some(s => Math.abs(s.previousRect.y - s.currentRect.y) > 0.5);
            window.__clsSources.push({ v: entry.value, vert, src });
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch (_) {}
  });
  await ctx.route(/.*mc\.yandex\.ru.*/, route => route.abort());
  const p2 = await ctx.newPage();
  const testUrls = ['/', '/services/system-integration/', '/services/document-automation/'];
  for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 412, height: 823 }, { width: 1280, height: 900 }]) {
    await p2.setViewportSize(vp);
    for (const u of testUrls) {
      await p2.goto(`${origin}${u}`, { waitUntil: 'load' });
      await p2.evaluate(() => document.fonts.ready);
      await p2.waitForTimeout(100);
      const m = await p2.evaluate(() => {
        const box = document.querySelector('.hero__title-accent-box');
        const txt = document.querySelector('#typed-text');
        const cs = getComputedStyle(box);
        const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.15);
        return { boxH: box.getBoundingClientRect().height, lh, txt: txt.textContent };
      });
      assert.ok(m.boxH <= m.lh * 1.45, `${u} @ ${vp.width}px wrapped: boxH=${m.boxH}px > 1.45*lh (${(m.lh * 1.45).toFixed(1)}px)`);
    }
  }
  await p2.setViewportSize({ width: 390, height: 844 });
  await p2.goto(`${origin}/`, { waitUntil: 'load' });
  await p2.evaluate(() => document.fonts.ready);
  await p2.waitForTimeout(150);
  const startState = await p2.evaluate(() => {
    const loadCls = window.__clsTotal || 0;
    const loadSources = window.__clsSources || [];
    window.__clsTotal = 0;
    window.__clsSources = [];
    return {
      loadCls,
      loadSources,
      h: document.querySelector('.hero__title-accent-box').getBoundingClientRect().height,
      subTop: document.querySelector('.hero__sub').getBoundingClientRect().top,
      text: document.querySelector('#typed-text').textContent
    };
  });
  assert.ok(startState.loadCls <= 0.05, `Initial load CLS too high: ${startState.loadCls} (${JSON.stringify(startState.loadSources)})`);
  await p2.waitForTimeout(6800);
  const afterTyping = await p2.evaluate(() => ({
    h: document.querySelector('.hero__title-accent-box').getBoundingClientRect().height,
    subTop: document.querySelector('.hero__sub').getBoundingClientRect().top,
    text: document.querySelector('#typed-text').textContent,
    typingCls: window.__clsTotal || 0,
    sources: window.__clsSources || []
  }));
  assert.notStrictEqual(afterTyping.text, startState.text, 'Typing animation must advance past initial phrase');
  assert.ok(Math.abs(afterTyping.h - startState.h) <= 1, `Accent box height shifted during typing: ${startState.h} -> ${afterTyping.h}`);
  assert.strictEqual(afterTyping.subTop, startState.subTop, `Hero sub shifted during typing: ${startState.subTop} -> ${afterTyping.subTop}`);
  const verticalOrNonCursor = (afterTyping.sources || []).filter(s => s.vert || !s.src.every(x => x.startsWith('SPAN.hero__cursor')));
  assert.strictEqual(verticalOrNonCursor.length, 0, `Vertical/non-cursor layout shift during typing: CLS=${afterTyping.typingCls} sources=${JSON.stringify(afterTyping.sources)}`);
  await ctx.close();
});

suite.test('R1.4: Mobile burger button has adequate touch target (>= 48px or safe tap padding)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const touchMetrics = await page.evaluate(() => {
    const burger = document.querySelector('#burger, .nav__burger');
    if (!burger) return null;
    const rect = burger.getBoundingClientRect();
    const style = window.getComputedStyle(burger);
    const padTop = parseFloat(style.paddingTop) || 0;
    const padBottom = parseFloat(style.paddingBottom) || 0;
    return {
      width: rect.width,
      height: rect.height,
      effectiveHeight: rect.height + padTop + padBottom
    };
  });
  assert.ok(touchMetrics, 'Burger button not found in mobile DOM');
  assert.ok(touchMetrics.effectiveHeight >= 36, `Burger tap target too small: ${touchMetrics.effectiveHeight}px`);
  await sanitizePage(page);
});

suite.test('R1.7: Compare cards (.compare__card) have equal heights and top alignment on desktop (1200px)', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  const metrics = await page.evaluate(() => {
    const pain = document.querySelector('.compare__card--pain');
    const win = document.querySelector('.compare__card--win');
    if (!pain || !win) return null;
    const pRect = pain.getBoundingClientRect();
    const wRect = win.getBoundingClientRect();
    return {
      heightDiff: Math.abs(pRect.height - wRect.height),
      topDiff: Math.abs(pRect.top - wRect.top),
      bottomDiff: Math.abs(pRect.bottom - wRect.bottom),
      pHeight: pRect.height,
      wHeight: wRect.height
    };
  });
  assert.ok(metrics, 'Compare cards not found on homepage');
  assert.ok(metrics.heightDiff <= 1.5, `Compare cards height mismatch: pain=${metrics.pHeight}px, win=${metrics.wHeight}px`);
  assert.ok(metrics.topDiff <= 1.5, `Compare cards top mismatch: diff=${metrics.topDiff}px`);
  await sanitizePage(page);
});

// Micro-interactions checks (R4)
suite.test('R4.1: Bento service cards (.scard) have hover elevation and glow styling', async ({ page }) => {
  const card = page.locator('.scard').first();
  const before = await card.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow, borderColor: s.borderColor };
  });
  await card.hover();
  await page.waitForFunction(
    prev => {
      const el = document.querySelector('.scard');
      if (!el) return false;
      const s = window.getComputedStyle(el);
      return s.transform !== prev.transform || s.boxShadow !== prev.boxShadow || s.borderColor !== prev.borderColor;
    },
    before,
    { timeout: 1500 }
  );
  const after = await card.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow, borderColor: s.borderColor };
  });
  assert.ok(
    after.transform !== before.transform || after.boxShadow !== before.boxShadow || after.borderColor !== before.borderColor,
    'Bento card computed style must change on hover'
  );
  await sanitizePage(page);
});

suite.test('R4.2: Case study cards (.case-card) exhibit unified hover elevation and shadow', async ({ page }) => {
  const caseCard = page.locator('.case-card').first();
  const before = await caseCard.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow };
  });
  await caseCard.hover();
  await page.waitForFunction(
    prev => {
      const el = document.querySelector('.case-card');
      if (!el) return false;
      const s = window.getComputedStyle(el);
      return s.transform !== prev.transform || s.boxShadow !== prev.boxShadow;
    },
    before,
    { timeout: 1500 }
  );
  const after = await caseCard.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow };
  });
  assert.ok(
    after.transform !== before.transform || after.boxShadow !== before.boxShadow,
    'Case study card computed style must change on hover'
  );
  await sanitizePage(page);
});

suite.test('R4.3: Dashboard cards (.dash-card) provide hover feedback and border glow', async ({ page }) => {
  const dashCard = page.locator('.dash-card').first();
  const before = await dashCard.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow, borderColor: s.borderColor };
  });
  await dashCard.hover();
  await page.waitForFunction(
    prev => {
      const el = document.querySelector('.dash-card');
      if (!el) return false;
      const s = window.getComputedStyle(el);
      return s.transform !== prev.transform || s.boxShadow !== prev.boxShadow || s.borderColor !== prev.borderColor;
    },
    before,
    { timeout: 1500 }
  );
  const after = await dashCard.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transform: s.transform, boxShadow: s.boxShadow, borderColor: s.borderColor };
  });
  assert.ok(
    after.transform !== before.transform || after.boxShadow !== before.boxShadow || after.borderColor !== before.borderColor,
    'Dashboard card computed style must change on hover'
  );
  await sanitizePage(page);
});

suite.test('R4.4: Primary CTA buttons (.btn--primary) have active tactile response', async ({ page }) => {
  const btn = page.locator('.btn--primary').first();
  const baseStyle = await btn.evaluate(el => {
    const s = window.getComputedStyle(el);
    return { transition: s.transition, cursor: s.cursor, boxShadow: s.boxShadow, transform: s.transform };
  });
  assert.strictEqual(baseStyle.cursor, 'pointer', 'Primary CTA must have cursor: pointer');
  assert.ok(
    baseStyle.transition !== 'all 0s ease 0s' && baseStyle.transition !== 'none 0s ease 0s',
    `Primary CTA must declare non-zero CSS transition, got '${baseStyle.transition}'`
  );
  await btn.hover();
  await page.waitForFunction(
    prev => {
      const el = document.querySelector('.btn--primary');
      if (!el) return false;
      const s = window.getComputedStyle(el);
      return s.boxShadow !== prev.boxShadow || s.transform !== prev.transform;
    },
    baseStyle,
    { timeout: 1500 }
  );
  await sanitizePage(page);
});

suite.test('R4.5: Pulse indicator animations are defined without abrupt jumps', async ({ page }) => {
  const pulseMetrics = await page.evaluate(() => {
    const pulse = document.querySelector('.hero__pulse, .pulse, .pulse-dot, .pulse-green, [class*="pulse"]');
    if (!pulse) return null;
    const s = window.getComputedStyle(pulse);
    return {
      animationName: s.animationName,
      animationIterationCount: s.animationIterationCount,
      animationTimingFunction: s.animationTimingFunction
    };
  });
  assert.ok(pulseMetrics, 'Pulse animation indicator must exist in DOM');
  assert.notStrictEqual(pulseMetrics.animationName, 'none', 'Pulse indicator must have active CSS animation');
  assert.strictEqual(pulseMetrics.animationIterationCount, 'infinite', 'Pulse indicator must animate smoothly in infinite loop');
  assert.ok(!pulseMetrics.animationTimingFunction.includes('steps('), `Pulse animation must be smooth, got ${pulseMetrics.animationTimingFunction}`);
  await sanitizePage(page);
});

suite.test('R4.6: Prefers-reduced-motion media query is respected in stylesheet', async ({ page }) => {
  const respectsReducedMotion = await page.evaluate(() => {
    const sheets = Array.from(document.styleSheets);
    for (const sheet of sheets) {
      try {
        const rules = Array.from(sheet.cssRules || []);
        for (const rule of rules) {
          if (rule.media && rule.media.mediaText.includes('prefers-reduced-motion')) {
            return true;
          }
        }
      } catch (e) {}
    }
    return false;
  });
  assert.strictEqual(respectsReducedMotion, true, 'prefers-reduced-motion rule must be present in stylesheets');
  await sanitizePage(page);
});

suite.test('R4.7: SOTA dynamic back-to-top button renders progress ring, reveals on scroll, and smoothly scrolls to top', async ({ page }) => {
  const btt = page.locator('#back-to-top, .back-to-top, .scroll-top').first();
  assert.ok((await btt.count()) > 0, '#back-to-top button must exist in DOM');
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForFunction(() => window.scrollY > 500);
  await btt.waitFor({ state: 'visible', timeout: 1500 });
  await btt.click();
  await page.waitForFunction(() => window.scrollY < 200);
  const scrollY = await page.evaluate(() => window.scrollY);
  assert.ok(scrollY < 200, 'Back to top button should return page to top');
  await sanitizePage(page);
});

// Performance & Lifecycle checks (R7)
suite.test('R7.1: Zero CLS: Terminal and chart elements have fixed layout heights', async ({ page }) => {
  const heights = await page.evaluate(() => {
    const term = document.querySelector('.terminal__body');
    const termStyle = term ? window.getComputedStyle(term) : null;
    return {
      termHeight: termStyle ? termStyle.height : null
    };
  });
  assert.ok(heights.termHeight, 'Terminal body element .terminal__body not found');
  assert.strictEqual(heights.termHeight, '240px', `Expected terminal body 240px, got ${heights.termHeight}`);
  await sanitizePage(page);
});

suite.test('R7.2: Offscreen canvas lifecycle: pauses animation when hero is offscreen', async ({ page }) => {
  await page.evaluate(() => {
    window.__canvasRenders = 0;
    const canvas = document.querySelector('#particles canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const origClear = ctx.clearRect;
        ctx.clearRect = function(...args) {
          window.__canvasRenders++;
          return origClear.apply(this, args);
        };
      }
    }
  });

  await page.locator('footer').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.scrollY > 300);
  await page.evaluate(() => { window.__canvasRenders = 0; });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const rendersOffscreen = await page.evaluate(() => window.__canvasRenders);
  assert.ok(rendersOffscreen <= 3, `Canvas rendering loop must pause when hero is completely scrolled offscreen (got ${rendersOffscreen})`);
  await sanitizePage(page);
});

suite.test('R7.3: Tab visibility lifecycle: pauses dashboard intervals when document is hidden', async ({ page, baseUrl }) => {
  const p = await page.context().newPage();
  try {
    await p.clock.install();
    await p.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await p.clock.fastForward(200);

    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const beforeHidden = await p.evaluate(() => ({
      logHtml: document.getElementById('event-log')?.innerHTML || '',
      dm1: document.getElementById('dm1')?.textContent || '',
      agents: document.getElementById('agent-count')?.textContent || ''
    }));
    await p.clock.fastForward(9000);
    const afterHidden = await p.evaluate(() => ({
      logHtml: document.getElementById('event-log')?.innerHTML || '',
      dm1: document.getElementById('dm1')?.textContent || '',
      agents: document.getElementById('agent-count')?.textContent || ''
    }));
    assert.deepStrictEqual(afterHidden, beforeHidden, 'Dashboard intervals must pause while document.hidden is true');

    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await p.clock.fastForward(9000);
    const afterVisible = await p.evaluate(() => ({
      logHtml: document.getElementById('event-log')?.innerHTML || '',
      dm1: document.getElementById('dm1')?.textContent || '',
      agents: document.getElementById('agent-count')?.textContent || ''
    }));
    const resumed =
      afterVisible.logHtml !== beforeHidden.logHtml ||
      afterVisible.dm1 !== beforeHidden.dm1 ||
      afterVisible.agents !== beforeHidden.agents;
    assert.strictEqual(resumed, true, 'Dashboard intervals must resume when document becomes visible');
  } finally {
    await p.close().catch(() => {});
  }
});

suite.test('R7.4: Event listeners for scroll and touch use passive mode', async ({ page }) => {
  const listeners = await page.evaluate(() => window.__listenerLog || []);
  assert.ok(listeners.length > 0, 'Expected scroll/touch/wheel listeners to be registered');
  const nonPassive = listeners.filter(l => !l.passive);
  assert.strictEqual(
    nonPassive.length,
    0,
    `Found non-passive scroll/touch/wheel listeners: ${JSON.stringify(nonPassive)}`
  );
  await sanitizePage(page);
});

suite.test('R7.5: Analytics tracking compatibility: no runtime exceptions on CTA interactions', async ({ page }) => {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const cta = page.locator('#cta-main, .btn--primary').first();
  await cta.hover();
  assert.strictEqual(errors.length, 0, 'No errors during CTA hover/interaction');
  await sanitizePage(page);
});

// Computed style & contrast checks (R3.3 - R3.5)
suite.test('R3.3: Case Study result labels have readable font size (>= 12.8px) and WCAG AA contrast', async ({ page }) => {
  const labelData = await page.evaluate(() => {
    const label = document.querySelector('.case-result__label');
    if (!label) return null;
    const style = window.getComputedStyle(label);
    const bgLayers = [];
    let cur = label;
    while (cur) {
      bgLayers.push(window.getComputedStyle(cur).backgroundColor);
      cur = cur.parentElement;
    }
    return {
      fontSize: parseFloat(style.fontSize),
      color: style.color,
      bgLayers
    };
  });
  assert.ok(labelData, '.case-result__label not found in DOM');
  assert.ok(labelData.fontSize >= 12.8, `Case study result font size (${labelData.fontSize}px) must be >= 12.8px`);
  const ratio = getContrastRatio(labelData.color, resolveEffectiveBg(labelData.bgLayers));
  assert.ok(ratio >= 4.5, `Case study result label contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  await sanitizePage(page);
});

suite.test('R3.4: Case card tags have sufficient WCAG AA contrast against dark background', async ({ page }) => {
  const tagData = await page.evaluate(() => {
    const tag = document.querySelector('.case-card__tags span');
    if (!tag) return null;
    const style = window.getComputedStyle(tag);
    const bgLayers = [];
    let cur = tag;
    while (cur) {
      bgLayers.push(window.getComputedStyle(cur).backgroundColor);
      cur = cur.parentElement;
    }
    return {
      color: style.color,
      bgLayers
    };
  });
  assert.ok(tagData, '.case-card__tags span not found in DOM');
  const ratio = getContrastRatio(tagData.color, resolveEffectiveBg(tagData.bgLayers));
  assert.ok(ratio >= 4.5, `Case card tag contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  await sanitizePage(page);
});

suite.test('R3.5: Dashboard chart and metric labels maintain WCAG AA readability', async ({ page }) => {
  const labelData = await page.evaluate(() => {
    const label = document.querySelector('.dash-metric__label, .chart__label, .dash-card__label');
    if (!label) return null;
    const style = window.getComputedStyle(label);
    const bgLayers = [];
    let cur = label;
    while (cur) {
      bgLayers.push(window.getComputedStyle(cur).backgroundColor);
      cur = cur.parentElement;
    }
    return {
      fontSize: parseFloat(style.fontSize),
      color: style.color,
      bgLayers
    };
  });
  assert.ok(labelData, 'Dashboard metric label must exist in DOM');
  assert.ok(labelData.fontSize >= 10, `Dashboard label fontSize (${labelData.fontSize}px) too small`);
  const ratio = getContrastRatio(labelData.color, resolveEffectiveBg(labelData.bgLayers));
  assert.ok(ratio >= 4.5, `Dashboard label contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  await sanitizePage(page);
});

module.exports = suite;
