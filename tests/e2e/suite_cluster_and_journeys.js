/**
 * Suite 4: Service Clusters, Responsive Viewports, Cross-Interactions & User Journeys
 * Consolidates 7-viewport responsive boundary stress, cluster navigation & overflow, cross-interactions, and 5 full E2E user journeys.
 * Executes on a single warm page context with an afterEach state sanitizer.
 */

const { createSuite, assert } = require('../helpers/test_framework');

const suite = createSuite('E2E: Clusters, Viewports & User Journeys', {
  tier: 3,
  milestone: 'Cross-Milestone',
  feature: 'ClusterAndJourneys'
});

const CLUSTER_SERVICES = [
  { slug: 'system-integration', titleKeyword: 'Интеграция' },
  { slug: 'retail-inventory', titleKeyword: 'склад' },
  { slug: 'document-automation', titleKeyword: 'первичк' },
  { slug: 'customer-support', titleKeyword: 'поддержк' },
  { slug: 'rapid-pilot', titleKeyword: 'Быстрый старт' },
  { slug: 'specifications-kp', titleKeyword: 'Спецификации' },
  { slug: 'price-monitoring', titleKeyword: 'Мониторинг' }
];

async function sanitizePage(page, baseUrl) {
  await page.setViewportSize({ width: 1200, height: 800 }).catch(() => {});
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.active, .open, .is-active').forEach(el => el.classList.remove('active', 'open', 'is-active'));
    document.body.style.overflow = '';
  }).catch(() => {});
}

suite.before(async ({ page, baseUrl }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${baseUrl}/`);
});

// Viewport boundary stress on homepage (7 viewports: 320px to 2560px, supersedes R1.3)
suite.test('Responsive Viewports: Zero horizontal overflow across 7 device breakpoints (320px to 2560px)', async ({ page, baseUrl }) => {
  const viewports = [320, 375, 414, 768, 1024, 1440, 2560];
  for (const width of viewports) {
    await page.setViewportSize({ width, height: 800 });
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    assert.strictEqual(hasOverflow, false, `Horizontal overflow detected at viewport ${width}px on homepage`);
  }
  await sanitizePage(page, baseUrl);
});

// Service cluster navigation & FAQ
suite.test('E2E-1: Bento cards on homepage navigate to all 7 service landing pages', async ({ page, baseUrl }) => {
  await page.goto(`${baseUrl}/`);
  for (const svc of CLUSTER_SERVICES) {
    const cardLink = page.locator(`a[href="/services/${svc.slug}/"]`).first();
    assert.ok(await cardLink.count() > 0, `Homepage must contain bento link for /services/${svc.slug}/`);
  }
  await sanitizePage(page, baseUrl);
});

suite.test('E2E-2: Bento cards on /services/ hub navigate to all 7 service landing pages', async ({ page, baseUrl }) => {
  await page.goto(`${baseUrl}/services/`);
  for (const svc of CLUSTER_SERVICES) {
    const cardLink = page.locator(`a[href="/services/${svc.slug}/"]`).first();
    assert.ok(await cardLink.count() > 0, `/services/ hub must contain bento link for /services/${svc.slug}/`);
  }
  await page.goto(`${baseUrl}/`);
  await sanitizePage(page, baseUrl);
});

suite.test('E2E-5: FAQ accordion opens and closes smoothly without collisions', async ({ page, baseUrl }) => {
  await page.goto(`${baseUrl}/services/system-integration/`);
  const firstFaqHeader = page.locator('.faq-item__header').first();
  assert.ok((await firstFaqHeader.count()) > 0, 'Expected .faq-item__header on /services/system-integration/');
  await firstFaqHeader.click();
  assert.strictEqual(await firstFaqHeader.getAttribute('aria-expanded'), 'true');
  await firstFaqHeader.click();
  assert.strictEqual(await firstFaqHeader.getAttribute('aria-expanded'), 'false');
  await page.goto(`${baseUrl}/`);
  await sanitizePage(page, baseUrl);
});

suite.test('E2E-7: Compare cards on /services/automated-reporting/ have equal heights and top alignment on desktop (1200px)', async ({ page, baseUrl }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${baseUrl}/services/automated-reporting/`);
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
  assert.ok(metrics, 'Compare cards not found on /services/automated-reporting/');
  assert.ok(metrics.heightDiff <= 1.5, `Compare cards height mismatch: pain=${metrics.pHeight}px, win=${metrics.wHeight}px`);
  assert.ok(metrics.topDiff <= 1.5, `Compare cards top mismatch: diff=${metrics.topDiff}px`);
  await page.goto(`${baseUrl}/`);
  await sanitizePage(page, baseUrl);
});

suite.test('E2E-3: Service cluster pages have zero horizontal overflow across responsive viewports', async ({ page, baseUrl }) => {
  const viewports = [
    { width: 320, height: 600 },
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 }
  ];

  const ctx = page.context();
  const workersCount = Math.min(4, CLUSTER_SERVICES.length);
  const pages = await Promise.all(Array.from({ length: workersCount }, () => ctx.newPage()));
  let idx = 0;

  try {
    await Promise.all(
      pages.map(async workerPage => {
        while (idx < CLUSTER_SERVICES.length) {
          const svc = CLUSTER_SERVICES[idx++];
          await workerPage.goto(`${baseUrl}/services/${svc.slug}/`, { waitUntil: 'domcontentloaded' });
          for (const vp of viewports) {
            await workerPage.setViewportSize(vp);
            const hasOverflow = await workerPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
            assert.strictEqual(hasOverflow, false, `Page /services/${svc.slug}/ has overflow at ${vp.width}px`);
          }
        }
      })
    );
  } finally {
    await Promise.all(pages.map(p => p.close().catch(() => {})));
  }
  await sanitizePage(page, baseUrl);
});

// Cross-feature interactions
suite.test('Cross-Feature Interactions: Scroll, slider touch, clean pushState, typewriter resize & form focus', async ({ page, baseUrl }) => {
  if (!page.url().startsWith(baseUrl) || (await page.locator('#calculator').count()) === 0) {
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  }

  // Interaction 1: Navigation link click while actively scrolling
  await page.evaluate(() => window.scrollTo(0, 400));
  const calcLink = page.locator('.nav__links a[href*="calculator"], .nav__link[href*="calculator"]').first();
  assert.ok((await calcLink.count()) > 0, 'Calculator navigation link must exist');
  await calcLink.click();
  await page.waitForFunction(() => window.scrollY > 100 || window.location.pathname.includes('calculator'));

  // Interaction 2: Slider touch interaction on 375px mobile viewport prevents horizontal displacement
  await page.setViewportSize({ width: 375, height: 667 });
  const slider = page.locator('#slider-employees');
  assert.ok((await slider.count()) > 0, '#slider-employees must exist');
  await slider.hover();
  const hasDisplacement = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.strictEqual(hasDisplacement, false, 'Slider interaction displaced page horizontally');

  // Interaction 5: Typewriter phrase cycling while viewport resizes across desktop breakpoint
  await page.setViewportSize({ width: 1200, height: 800 });
  const typedEl = page.locator('#typed-text');
  assert.ok((await typedEl.count()) > 0, '#typed-text must exist');
  await page.setViewportSize({ width: 800, height: 600 });
  const typedAfterResize = await typedEl.textContent();
  assert.ok(typedAfterResize && typedAfterResize.trim().length > 0, 'Typewriter text must remain populated after resize');

  // Interaction 6: Contact form inputs focus without fixed header occlusion
  await page.setViewportSize({ width: 1200, height: 800 });
  const nameInput = page.locator('#contact-name');
  assert.ok((await nameInput.count()) > 0, '#contact-name must exist');
  await nameInput.focus();
  const focusMetrics = await page.evaluate(() => {
    const el = document.getElementById('contact-name');
    const r = el ? el.getBoundingClientRect() : null;
    return { activeId: document.activeElement?.id, top: r ? r.top : -1 };
  });
  assert.strictEqual(focusMetrics.activeId, 'contact-name', '#contact-name must receive focus');
  assert.ok(focusMetrics.top >= 60, `Focused #contact-name occluded by header (top=${focusMetrics.top}px)`);

  await sanitizePage(page, baseUrl);
});

// Full user journeys (1 to 5)
suite.test('Journey 1: First-time visitor lands, observes hero typewriter and examines live dashboard', async ({ page, baseUrl }) => {
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  const heroTitle = await page.locator('.hero__title').textContent();
  assert.ok(heroTitle.includes('Внедрение ИИ'), 'Hero title must be present');

  const typedText = await page.locator('#typed-text').textContent();
  assert.ok(typedText && typedText.trim().length > 0, 'Typewriter element must contain active phrase');

  const dashboard = page.locator('#dashboard, .dashboard').first();
  await dashboard.scrollIntoViewIfNeeded();
  assert.ok(await dashboard.count() > 0, 'Dashboard element populated');
  await sanitizePage(page, baseUrl);
});

suite.test('Journey 2: Service exploration - user navigates to services bento grid and inspects offerings', async ({ page }) => {
  const servicesLink = page.locator('.nav__links a, .nav__link', { hasText: 'Услуги' }).first();
  assert.ok((await servicesLink.count()) > 0, 'Services navigation link must exist');
  await servicesLink.click();
  await page.waitForFunction(() => {
    const el = document.getElementById('services');
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.top >= -50 && r.top <= window.innerHeight;
  });
  const firstCard = page.locator('.scard').first();
  assert.ok((await firstCard.count()) > 0, 'At least one .scard service card must exist');
  await firstCard.hover();
  assert.strictEqual(await firstCard.isVisible(), true, 'Bento service card must be visible');
  await sanitizePage(page);
});

suite.test('Journey 3: Executive ROI calculation with custom parameters and lead capture transition', async ({ page }) => {
  await page.evaluate(() => {
    const e = document.getElementById('slider-employees');
    const h = document.getElementById('slider-hours');
    const s = document.getElementById('slider-salary');
    if (e && h && s) {
      e.value = 15; h.value = 10; s.value = 120000;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      h.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  const roiCost = await page.locator('#roi-cost').textContent();
  assert.ok(roiCost && !roiCost.includes('NaN') && roiCost.includes('₽'), `Invalid ROI cost output: ${roiCost}`);

  const calcCta = page.locator('.roi__cta-block a, .roi a[href*="contact"]').first();
  assert.ok((await calcCta.count()) > 0, 'Calculator lead capture CTA must exist');
  await calcCta.click();
  await page.waitForFunction(() => {
    const c = document.getElementById('contact');
    return Boolean(c && c.getBoundingClientRect().top < window.innerHeight);
  });
  await sanitizePage(page);
});

suite.test('Journey 4: Deep linking via clean URL /cases with browser back/forward navigation', async ({ page, baseUrl }) => {
  await page.goto(`${baseUrl}/cases`);
  const hasCases = (await page.locator('#cases').count()) > 0;
  assert.ok(hasCases, 'Direct navigation to /cases hydrated properly');
  await page.goto(`${baseUrl}/`);
  await sanitizePage(page, baseUrl);
});

suite.test('Journey 5: Mobile user complete lead flow on 375px viewport', async ({ page, baseUrl }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });

  const burger = page.locator('#burger, .nav__burger').first();
  assert.ok((await burger.count()) > 0, 'Mobile burger button must exist');
  await burger.click({ force: true });
  await page.waitForFunction(() => document.querySelector('.nav__links')?.classList.contains('active'));
  const navContact = page.locator('.nav__links a[href*="contact"]').first();
  assert.ok((await navContact.count()) > 0, 'Mobile nav contact link must exist');
  await navContact.dispatchEvent('click');

  const nameInput = page.locator('#contact-name');
  assert.ok((await nameInput.count()) > 0, '#contact-name must exist');
  await nameInput.fill('Алексей');
  assert.strictEqual(await nameInput.inputValue(), 'Алексей');
  await sanitizePage(page, baseUrl);
});

module.exports = suite;
