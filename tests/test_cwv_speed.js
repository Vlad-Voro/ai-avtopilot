const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');
const { createStaticServer } = require('./helpers/server');

const ROOT_DIR = path.resolve(__dirname, '..');

async function measureWebVitals(options = {}) {
  let server = options.server;
  let browser = options.browser;
  let baseUrl = options.baseUrl;
  let ownServer = false;
  let ownBrowser = false;

  if (!server && !baseUrl) {
    server = createStaticServer(ROOT_DIR);
    const res = await server.start();
    baseUrl = res.baseUrl;
    ownServer = true;
  }

  if (!browser) {
    browser = await chromium.launch({
      channel: process.platform === 'win32' ? 'msedge' : undefined,
      headless: true
    });
    ownBrowser = true;
  }

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  let totalChecks = 0;
  let passedChecks = 0;
  let failedChecks = 0;

  function check(name, fn) {
    totalChecks++;
    try {
      fn();
      passedChecks++;
    } catch (err) {
      failedChecks++;
      console.error(`❌ CWV FAIL [${name}]: ${err.message}`);
    }
  }

  try {
    await page.addInitScript(() => {
      window.__vitals = { cls: 0, lcp: 0, fcp: null, longTasks: [] };
      new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__vitals.cls += entry.value;
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });

      new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          window.__vitals.lcp = entry.startTime;
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });

      new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (entry.name === 'first-contentful-paint') {
            window.__vitals.fcp = entry.startTime;
          }
        }
      }).observe({ type: 'paint', buffered: true });

      new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          window.__vitals.longTasks.push({ startTime: entry.startTime, duration: entry.duration });
        }
      }).observe({ type: 'longtask', buffered: true });
    });

    await page.goto(baseUrl, { waitUntil: 'load' });
    await page.waitForFunction(
      () =>
        (performance.getEntriesByType('paint').some((p) => p.name === 'first-contentful-paint') ||
          (window.__vitals && window.__vitals.fcp !== null)) &&
        window.__vitals &&
        window.__vitals.lcp > 0,
      null,
      { timeout: 5000 }
    );
    await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

    const vitals = await page.evaluate(() => {
      const paintFcp = performance.getEntriesByType('paint').find((p) => p.name === 'first-contentful-paint');
      const fcp = window.__vitals.fcp !== null ? window.__vitals.fcp : (paintFcp ? paintFcp.startTime : null);
      let postFcpTbt = 0;
      for (const task of window.__vitals.longTasks) {
        if (fcp !== null && task.startTime >= fcp) {
          postFcpTbt += Math.max(0, task.duration - 50);
        }
      }
      const nav = performance.getEntriesByType('navigation')[0] || {};
      return {
        cls: Math.round(window.__vitals.cls * 1000) / 1000,
        lcp: Math.round(window.__vitals.lcp),
        fcp: fcp !== null ? Math.round(fcp) : null,
        tbt: Math.round(postFcpTbt),
        allTasks: window.__vitals.longTasks.length,
        domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
        loadTime: Math.round(nav.loadEventEnd || 0)
      };
    });

    console.log('\n================ CANONICAL LIGHTHOUSE WEB VITALS ================');
    console.log(`CLS (Cumulative Layout Shift):       ${vitals.cls} (Target <= 0.05)`);
    console.log(`FCP (First Contentful Paint):        ${vitals.fcp} ms (Target < 1800 ms)`);
    console.log(`LCP (Largest Contentful Paint):      ${vitals.lcp} ms (Target < 2500 ms)`);
    console.log(`TBT (Total Blocking Time, Post-FCP): ${vitals.tbt} ms (Target < 200 ms)`);
    console.log(`DOMContentLoaded:                    ${vitals.domContentLoaded} ms`);
    console.log(`Load Complete:                       ${vitals.loadTime} ms`);
    console.log('=================================================================\n');

    check('Desktop CLS <= 0.05', () => assert.ok(vitals.cls <= 0.05, `CLS ${vitals.cls} > 0.05`));
    check('Desktop FCP (0 < FCP <= 1800ms)', () => assert.ok(vitals.fcp !== null && vitals.fcp > 0 && vitals.fcp <= 1800, `FCP ${vitals.fcp}ms`));
    check('Desktop LCP (0 < LCP <= 2500ms)', () => assert.ok(vitals.lcp > 0 && vitals.lcp <= 2500, `LCP ${vitals.lcp}ms`));
    check('Desktop TBT <= 200ms', () => assert.ok(vitals.tbt <= 200, `TBT ${vitals.tbt}ms > 200ms`));

    // Mobile 4x CPU Throttling & Visual Completeness check in the same browser context
    const mobPage = await context.newPage();
    try {
      const cdp = await context.newCDPSession(mobPage);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 412,
        height: 823,
        deviceScaleFactor: 2,
        mobile: true
      });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });

      await mobPage.addInitScript(() => {
        window.__mobVitals = { cls: 0, fcp: null, longTasks: [], kpiMutations: 0 };
        document.addEventListener('DOMContentLoaded', () => {
          const box = document.querySelector('.hero__kpis');
          if (box) {
            new MutationObserver(() => {
              window.__mobVitals.kpiMutations++;
            }).observe(box, { characterData: true, childList: true, subtree: true });
          }
        });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) if (!e.hadRecentInput) window.__mobVitals.cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__mobVitals.fcp = e.startTime;
        }).observe({ type: 'paint', buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__mobVitals.longTasks.push({ startTime: e.startTime, duration: e.duration });
        }).observe({ type: 'longtask', buffered: true });
      });

      await mobPage.goto(baseUrl, { waitUntil: 'load' });
      await mobPage.waitForFunction(
        () => {
          const hasFcp =
            performance.getEntriesByType('paint').some((p) => p.name === 'first-contentful-paint') ||
            (window.__mobVitals && window.__mobVitals.fcp !== null);
          const heroKpi = document.querySelector('.hero__kpis .kpi-card__num');
          return hasFcp && Boolean(heroKpi && heroKpi.dataset.observedCount === 'true');
        },
        null,
        { timeout: 5000 }
      );
      await mobPage.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

      const mobRes = await mobPage.evaluate(() => {
        const paintFcp = performance.getEntriesByType('paint').find((p) => p.name === 'first-contentful-paint');
        const fcp = window.__mobVitals.fcp !== null ? window.__mobVitals.fcp : (paintFcp ? paintFcp.startTime : null);
        let tbt = 0;
        for (const t of window.__mobVitals.longTasks) {
          if (fcp !== null && t.startTime >= fcp) tbt += Math.max(0, t.duration - 50);
        }
        const roiCard = document.querySelector('#calculator .roi__card');
        const cookieBanner = document.getElementById('cookie-banner');
        const particlesCanvas = document.querySelector('#particles canvas');
        const heroKpi = document.querySelector('.hero__kpis .kpi-card__num');
        return {
          cls: Math.round(window.__mobVitals.cls * 1000) / 1000,
          tbt: Math.round(tbt),
          roiOpacity: roiCard ? window.getComputedStyle(roiCard).opacity : null,
          cookieVisibility: cookieBanner ? window.getComputedStyle(cookieBanner).visibility : null,
          hasMobileCanvas: Boolean(particlesCanvas),
          heroKpiObserved: Boolean(heroKpi && heroKpi.dataset.observedCount === 'true')
        };
      });

      console.log(`Mobile (412x823, 4x CPU) -> CLS: ${mobRes.cls}, TBT: ${mobRes.tbt} ms, ROI Opacity: ${mobRes.roiOpacity}, Cookie Visibility: ${mobRes.cookieVisibility}, Mobile Canvas: ${mobRes.hasMobileCanvas}, Hero KPI Animated: ${mobRes.heroKpiObserved}`);

      check('Mobile CLS <= 0.05', () => assert.ok(mobRes.cls <= 0.05, `Mobile CLS ${mobRes.cls} > 0.05`));
      check('Mobile 4x CPU TBT <= 50ms', () => assert.ok(mobRes.tbt <= 50, `Mobile TBT ${mobRes.tbt}ms > 50ms`));
      check('Mobile ROI card visible (opacity 1)', () => assert.strictEqual(mobRes.roiOpacity, '1', `ROI opacity=${mobRes.roiOpacity}`));
      check('Cookie banner hidden when aria-hidden', () => assert.strictEqual(mobRes.cookieVisibility, 'hidden', `cookie visibility=${mobRes.cookieVisibility}`));
      check('No mobile particles canvas', () => assert.strictEqual(mobRes.hasMobileCanvas, false, 'Mobile particles canvas must not be created'));
      check('Mobile Hero KPI counters observed', () => assert.strictEqual(mobRes.heroKpiObserved, true, 'Mobile Hero KPI counters must be observed and animated'));

      // Verify hero KPI counter animation actually ticks in real browser & 0 render-blocking resources across key routes
      await mobPage.waitForFunction(
        () => window.__mobVitals && window.__mobVitals.kpiMutations > 0,
        null,
        { timeout: 3000 }
      ).catch(() => {});
      const animProbe = await mobPage.evaluate(() => {
        const kpi = document.querySelector('.hero__kpis .kpi-card__num');
        const orig = kpi ? kpi.getAttribute('data-orig') : null;
        return { orig, text: kpi ? kpi.textContent.trim() : null, mutations: window.__mobVitals.kpiMutations };
      });
      check('Mobile Hero KPI animates (DOM mutations > 0)', () => {
        assert.ok(animProbe.mutations > 0, `Expected hero KPI counter animation mutations > 0, got ${animProbe.mutations}`);
      });

      for (const route of ['/services/specifications-kp/', '/calculator/vat-22/', '/cases/retail-inventory-automation/']) {
        await mobPage.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
        const cpCheck = await mobPage.evaluate(() => {
          const blocking = performance.getEntriesByType('resource').filter(
            (r) => r.renderBlockingStatus === 'blocking'
          );
          const nav = performance.getEntriesByType('navigation')[0] || {};
          return {
            blockingCount: blocking.length,
            blockingNames: blocking.map((b) => b.name),
            htmlResponseMs: Math.round((nav.responseEnd || 0) - (nav.startTime || 0))
          };
        });
        check(`Critical path 0 blocking resources on ${route}`, () => {
          assert.strictEqual(cpCheck.blockingCount, 0, `Render-blocking resources: ${cpCheck.blockingNames.join(', ')}`);
          assert.ok(cpCheck.htmlResponseMs <= 300, `HTML critical path ${cpCheck.htmlResponseMs}ms > 300ms on ${route}`);
        });
      }
    } finally {
      await mobPage.close().catch(() => {});
    }

    // Lighthouse Desktop parity (1350x940) async-CSS race check:
    // Ensures above-the-fold #calculator does not shift when below.min.css arrives after initial paint.
    const lhContext = await browser.newContext({ viewport: { width: 1350, height: 940 } });
    const lhPage = await lhContext.newPage();
    try {
      await lhPage.route('**/assets/css/below.min.css*', async (route) => {
        await new Promise((r) => setTimeout(r, 800));
        await route.continue();
      });
      await lhPage.addInitScript(() => {
        window.__lhDesktopCls = 0;
        window.__lhDesktopFcp = null;
        new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (!entry.hadRecentInput) window.__lhDesktopCls += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (entry.name === 'first-contentful-paint') window.__lhDesktopFcp = entry.startTime;
          }
        }).observe({ type: 'paint', buffered: true });
      });

      await lhPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await lhPage.waitForFunction(
        () =>
          performance.getEntriesByType('paint').some((p) => p.name === 'first-contentful-paint') ||
          (window.__lhDesktopFcp !== null),
        null,
        { timeout: 5000 }
      ).catch(() => {});
      await lhPage.waitForTimeout(250);
      await lhPage.waitForFunction(
        () => {
          const link = document.getElementById('app-styles-async');
          return !link || link.media === 'all';
        },
        null,
        { timeout: 5000 }
      );
      await lhPage.evaluate(() =>
        document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      );

      const lhCls = await lhPage.evaluate(() => Math.round(window.__lhDesktopCls * 10000) / 10000);
      console.log(`Desktop LH parity (1350x940, delayed below.min.css) -> CLS: ${lhCls} (Target <= 0.05)`);
      check('Desktop 1350x940 async-CSS CLS <= 0.05', () =>
        assert.ok(lhCls <= 0.05, `Desktop 1350x940 async-CSS CLS ${lhCls} > 0.05`)
      );
    } finally {
      await lhPage.close().catch(() => {});
      await lhContext.close().catch(() => {});
    }

    const passed = failedChecks === 0;
    return {
      vitals,
      totalChecks,
      passedChecks,
      failedChecks,
      passed
    };
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    if (ownBrowser && browser) await browser.close().catch(() => {});
    if (ownServer && server) await server.stop().catch(() => {});
  }
}

if (require.main === module) {
  measureWebVitals().then((res) => {
    if (res.passed) {
      console.log(`🎉 ALL ${res.totalChecks} CWV CHECKS PASSED (CLS ${res.vitals.cls}, TBT ${res.vitals.tbt} ms)!`);
      process.exit(0);
    } else {
      console.error(`❌ ${res.failedChecks}/${res.totalChecks} CWV checks failed.`);
      process.exit(1);
    }
  }).catch((err) => {
    console.error('CWV execution failed:', err);
    process.exit(1);
  });
}

module.exports = { measureWebVitals };
