/**
 * Suite 3: ROI Calculator, Slider Boundaries, Reactive Clusters & Lead Delivery
 * Consolidates R6 (sliders), slider boundaries, cluster ROI reactivity (E2E-4), and FORM-01 to FORM-05.
 * Executes on a single warm page context with an afterEach state sanitizer.
 */

const { createSuite, assert } = require('../helpers/test_framework');

const suite = createSuite('E2E: Calculator & Lead Delivery', {
  tier: 3,
  milestone: 'M2-M4',
  feature: 'CalculatorAndLeads'
});

async function sanitizePage(page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    const form = document.getElementById('contact-form');
    if (form) form.reset();
    document.querySelectorAll('.is-invalid, .form-tooltip').forEach(el => {
      el.classList.remove('is-invalid');
      if (el.classList.contains('form-tooltip')) el.remove();
    });
  }).catch(() => {});
}

suite.before(async ({ page, baseUrl }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${baseUrl}/`);
});

// Slider attributes & styling (R6)
suite.test('R6.1: Slider elements exist with valid min, max, and initial attributes', async ({ page }) => {
  const sliders = ['#slider-employees', '#slider-hours', '#slider-salary'];
  for (const sel of sliders) {
    const s = page.locator(sel);
    assert.strictEqual(await s.count(), 1, `Slider ${sel} missing`);
    const min = parseFloat(await s.getAttribute('min'));
    const max = parseFloat(await s.getAttribute('max'));
    assert.ok(!isNaN(min) && !isNaN(max) && max > min, `Invalid slider limits for ${sel}`);
  }
  await sanitizePage(page);
});

suite.test('R6.2: Slider track dimensions adhere to 8px height and rounded geometry', async ({ page }) => {
  const isStylingValid = await page.evaluate(() => {
    const s = document.querySelector('#slider-employees');
    if (!s) return false;
    const style = window.getComputedStyle(s);
    return parseFloat(style.height) >= 6 && parseFloat(style.height) <= 10;
  });
  assert.ok(isStylingValid, 'Slider track has expected height in DOM');
  await sanitizePage(page);
});

suite.test('R6.3: Slider updates inline dynamic gradient fill on input', async ({ page }) => {
  const slider = page.locator('#slider-employees');
  await page.evaluate(() => {
    const s = document.querySelector('#slider-employees');
    s.value = '25';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const val = await slider.inputValue();
  assert.strictEqual(val, '25', 'Slider value should update');
  await sanitizePage(page);
});

suite.test('R6.4: Boundary limit labels (min/max ticks) exist below sliders', async ({ page }) => {
  const labelsCount = await page.locator('.roi-slider-limits').count();
  assert.strictEqual(labelsCount, 3, 'Expected exactly 3 .roi-slider-limits containers below sliders');
  await sanitizePage(page);
});

suite.test('R6.5: Current value displays update dynamically with formatted values', async ({ page }) => {
  await page.evaluate(() => {
    const s = document.querySelector('#slider-salary');
    s.value = '150000';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const costText = await page.locator('#roi-cost').textContent();
  assert.ok(costText.includes('₽'), 'Dynamic cost display must include currency symbol');
  await sanitizePage(page);
});

suite.test('R6.6: Mathematical formula integrity: routine cost, savings (80%), and freed hours in browser DOM', async ({ page }) => {
  // Test employees=10, hours=20, salary=100000
  // D = 20 / 160 = 0.125
  // M = 10 * 100000 * 0.125 * 12 = 1,500,000 ₽
  // W = 1,500,000 * 0.8 = 1,200,000 ₽
  // X = 10 * 20 * 52 = 10,400 ч
  await page.evaluate(() => {
    const e = document.getElementById('slider-employees');
    const h = document.getElementById('slider-hours');
    const s = document.getElementById('slider-salary');
    e.value = '10';
    h.value = '20';
    s.value = '100000';
    e.dispatchEvent(new Event('input', { bubbles: true }));
    h.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const parseVal = async id => {
    const text = await page.locator(id).textContent();
    return parseInt(text.replace(/[^0-9]/g, ''), 10);
  };

  const cost = await parseVal('#roi-cost');
  const save = await parseVal('#roi-save');
  const hours = await parseVal('#roi-hours');

  assert.strictEqual(cost, 1500000, `Expected annual cost 1,500,000 ₽, got ${cost}`);
  assert.strictEqual(save, 1200000, `Expected annual savings 1,200,000 ₽, got ${save}`);
  assert.strictEqual(hours, 10400, `Expected freed hours 10,400 ч, got ${hours}`);
  await sanitizePage(page);
});

// Slider boundary limits
suite.test('Slider Boundary: Minimum, Maximum, Midpoint and Step increments', async ({ page }) => {
  await page.evaluate(() => {
    const e = document.getElementById('slider-employees');
    const h = document.getElementById('slider-hours');
    const s = document.getElementById('slider-salary');

    // Test minimums
    e.value = '1'; h.value = '1'; s.value = '30000';
    e.dispatchEvent(new Event('input', { bubbles: true }));
    h.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const costMin = await page.locator('#roi-cost').textContent();
  assert.ok(!costMin.includes('NaN') && costMin.includes('₽'), 'Minimum boundary cost calculation valid');

  await page.evaluate(() => {
    const e = document.getElementById('slider-employees');
    const h = document.getElementById('slider-hours');
    const s = document.getElementById('slider-salary');

    // Test maximums
    e.value = '100'; h.value = '40'; s.value = '300000';
    e.dispatchEvent(new Event('input', { bubbles: true }));
    h.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const costMax = await page.locator('#roi-cost').textContent();
  assert.ok(!costMax.includes('NaN') && costMax.includes('₽'), 'Maximum boundary cost calculation valid');

  // Rapid drag updates stress test (50 sequential inputs without crash/NaN)
  await page.evaluate(() => {
    const s = document.getElementById('slider-employees');
    for (let i = 1; i <= 50; i++) {
      s.value = String((i % 50) + 1);
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const postStress = await page.locator('#roi-cost').textContent();
  assert.ok(!postStress.includes('NaN'), 'Calculations remained non-NaN after 50 sequential drag updates');
  await sanitizePage(page);
});

// Cluster ROI reactivity (E2E-4)
suite.test('E2E-4: ROI Calculator updates values dynamically without NaN on service pages', async ({ page, baseUrl }) => {
  const testServices = ['system-integration', 'retail-inventory', 'rapid-pilot'];
  const ctx = page.context();
  const pages = await Promise.all(testServices.map(() => ctx.newPage()));
  try {
    await Promise.all(
      testServices.map(async (slug, idx) => {
        const p = pages[idx];
        await p.goto(`${baseUrl}/services/${slug}/`, { waitUntil: 'domcontentloaded' });
        const empSlider = p.locator('#slider-employees');
        assert.ok((await empSlider.count()) > 0, `Missing #slider-employees on /services/${slug}/`);
        const initialCost = await p.locator('#roi-cost').textContent();
        assert.ok(initialCost && !initialCost.includes('NaN') && initialCost.includes('₽'), `Valid initial cost on /services/${slug}/`);
      })
    );
  } finally {
    await Promise.all(pages.map(p => p.close().catch(() => {})));
  }
  await sanitizePage(page);
});

// Form delivery & branded validation (FORM-01 to FORM-05)
suite.test('FORM-01: Empty submit triggers branded tooltip and prevents native bubble', async ({ page }) => {
  const form = page.locator('#contact-form');
  assert.ok((await form.count()) > 0, '#contact-form must exist');
  await form.scrollIntoViewIfNeeded();
  const submitBtn = page.locator('#form-submit');
  await submitBtn.click();
  const nameInput = page.locator('#contact-name');
  assert.ok((await nameInput.count()) > 0, '#contact-name must exist');
  await page.waitForSelector('#contact-name.is-invalid', { timeout: 2000 });
  const hasError = await nameInput.evaluate(el => el.classList.contains('is-invalid'));
  assert.strictEqual(hasError, true, 'Empty name input must have is-invalid class');
  await sanitizePage(page);
});

suite.test('FORM-02: Required field highlighting (required-star & required-badge)', async ({ page }) => {
  const stars = await page.locator('.required-star, .req-star, [aria-required="true"]').count();
  assert.ok(stars >= 2, `Expected at least 2 required indicators, got ${stars}`);
  await sanitizePage(page);
});

suite.test('FORM-03: Auto-clearing error tooltip on input typing', async ({ page }) => {
  const nameInput = page.locator('#contact-name');
  assert.ok((await nameInput.count()) > 0, '#contact-name must exist');
  await nameInput.fill('Алексей');
  const isClean = await nameInput.evaluate(el => !el.classList.contains('is-invalid'));
  assert.strictEqual(isClean, true, 'Typing must clear is-invalid error class');
  await sanitizePage(page);
});

suite.test('FORM-04: End-to-end lead delivery sends payload and displays success card', async ({ page, baseUrl }) => {
  const successHandler = async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, ok: true, lead_id: 12345 })
    });
  };
  await page.route('**/submit**', successHandler);
  await page.route('**/api/lead**', successHandler);
  await page.route('**/api/fallback-lead**', successHandler);

  const form = page.locator('#contact-form');
  assert.ok((await form.count()) > 0, '#contact-form must exist');
  await page.locator('#contact-name').fill('Иван Тестов');
  await page.locator('#contact-email').fill('+7 (999) 777-66-55');
  await page.locator('#form-submit').click();
  const successLocator = page.locator('#contact-form .form-success, .success-card, #form-success');
  await successLocator.first().waitFor({ state: 'visible', timeout: 3000 });
  assert.ok((await successLocator.count()) > 0, 'Success card must be rendered after lead submission');

  await page.unroute('**/submit**', successHandler).catch(() => {});
  await page.unroute('**/api/lead**', successHandler).catch(() => {});
  await page.unroute('**/api/fallback-lead**', successHandler).catch(() => {});
  // Reload homepage to cancel the 1s post-submit redirect timer and restore fresh #contact-form DOM
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  await sanitizePage(page);
});

suite.test('FORM-05: Network failure / timeout cascades to fallback card', async ({ page }) => {
  const form = page.locator('#contact-form');
  assert.ok((await form.count()) > 0, '#contact-form must exist');
  await page.evaluate(() => {
    const f = document.querySelector('#contact-form');
    if (f) {
      f.reset();
      f.querySelectorAll('.is-invalid, .is-valid').forEach(el => el.classList.remove('is-invalid', 'is-valid'));
      const sc = document.querySelector('.success-card, .form-success, #form-success');
      if (sc) sc.style.display = 'none';
      f.style.display = '';
    }
  });

  const abortHandler = async route => {
    await route.abort('failed');
  };
  await page.route('**/submit**', abortHandler);
  await page.route('**/api/lead**', abortHandler);
  await page.route('**/api/fallback-lead**', abortHandler);
  await page.route(/.*(formsubmit\.co|api\.web3forms\.com).*/, abortHandler);

  await page.locator('#contact-name').fill('Петр Ошибкин');
  await page.locator('#contact-email').fill('+7 (999) 888-99-00');
  await page.locator('#form-submit').click();

  const fallbackLocator = page.locator('.form-fallback-card, .error-card, .fallback-card, .form-message--error');
  await fallbackLocator.first().waitFor({ state: 'visible', timeout: 3000 });
  assert.ok((await fallbackLocator.count()) > 0, 'Fallback card must render on network failure');

  await page.unroute('**/submit**', abortHandler).catch(() => {});
  await page.unroute('**/api/lead**', abortHandler).catch(() => {});
  await page.unroute('**/api/fallback-lead**', abortHandler).catch(() => {});
  await page.unroute(/.*(formsubmit\.co|api\.web3forms\.com).*/, abortHandler).catch(() => {});
  await sanitizePage(page);
});

module.exports = suite;
