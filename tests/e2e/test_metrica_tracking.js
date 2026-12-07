const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { createStaticServer } = require('../helpers/server');

const ROOT_DIR = path.resolve(__dirname, '../..');
const C = { reset: '\x1b[0m', bold: '\x1b[1m', green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m' };

async function createSpyContext(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'ru-RU',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
  });
  await context.addInitScript(() => {
    try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch (_e) {}
    window.__ymCalls = [];
    var spy = function() {
      var args = Array.prototype.slice.call(arguments);
      window.__ymCalls.push(args.map(function(a) { return typeof a === 'function' ? '[fn]' : a; }));
      if (args[1] === 'reachGoal' && typeof args[4] === 'function') {
        var cb = args[4];
        setTimeout(function() { try { cb(); } catch (_e) {} }, 60);
      }
    };
    spy.a = [];
    window.ym = spy;
  });
  return context;
}

async function runMetrikaTrackingSuite(options = {}) {
  let server = null;
  let browser = options.browser;
  let baseUrl = options.baseUrl;
  let ownBrowser = false;

  if (!baseUrl) {
    server = createStaticServer(ROOT_DIR);
    baseUrl = (await server.start()).baseUrl;
  }
  if (!browser) {
    browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, headless: true });
    ownBrowser = true;
  }

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`   ${C.green}✔ PASS${C.reset} ${name}`);
    } catch (err) {
      failed++;
      console.log(`   ${C.red}✖ FAIL${C.reset} ${name}`);
      console.log(`     ${C.yellow}→ ${err.message}${C.reset}`);
    }
  }

  try {
    await test('MET-01: Invalid #contact-form submit fires zero lead goals', async () => {
      const ctx = await createSpyContext(browser);
      await ctx.route(/.*mc\.yandex\.ru.*/, r => r.abort());
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await page.locator('#form-submit').click();
      await page.waitForSelector('#contact-name.is-invalid', { timeout: 2000 });
      const goals = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal').map(c => c[2]));
      assert.strictEqual(goals.includes('lead_form_submitted'), false);
      assert.strictEqual(goals.includes('lead_form_success'), false);
      await ctx.close();
    });

    await test('MET-02: Valid #contact-form submit deduplicates redirect to /success.html (1 reach)', async () => {
      const ctx = await createSpyContext(browser);
      let successTagHits = 0;
      await ctx.route(/.*mc\.yandex\.ru.*/, r => {
        if (r.request().url().includes('tag.js') && (r.request().frame()?.url() || '').includes('success.html')) successTagHits++;
        r.abort();
      });
      await ctx.route(/.*(submit|api\/lead|api\/fallback-lead).*/, r => r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true })
      }));
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { window.__ymCalls = []; });
      await page.locator('#contact-name').fill('Тест Лидов');
      await page.locator('#contact-email').fill('test@company.ru');
      await page.locator('#form-submit').click();
      await page.waitForURL('**/success.html', { timeout: 3000 });
      await page.waitForLoadState('domcontentloaded');
      const successGoals = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal').map(c => c[2]));
      assert.strictEqual(successGoals.filter(g => g === 'lead_form_submitted').length, 0, 'success.html must skip duplicate lead_form_submitted');
      assert.ok(successTagHits >= 1, 'success.html must request tag.js immediately without user interaction');
      await ctx.close();
    });

    await test('MET-03: Direct /success.html & /404.html load tag.js immediately without interaction', async () => {
      const ctx = await createSpyContext(browser);
      const tagUrls = [];
      await ctx.route(/.*mc\.yandex\.ru.*/, r => {
        if (r.request().url().includes('tag.js')) tagUrls.push(r.request().frame()?.url() || '');
        r.abort();
      });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/success.html`, { waitUntil: 'domcontentloaded' });
      const goals = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal').map(c => c[2]));
      assert.strictEqual(goals.filter(g => g === 'lead_form_submitted').length, 1, 'Direct success.html must fire fallback lead_form_submitted once');
      await page.goto(`${baseUrl}/404.html`, { waitUntil: 'domcontentloaded' });
      const hits404 = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'hit'));
      assert.ok(hits404.length >= 1, '404.html must send hit');
      assert.ok(tagUrls.some(u => u.includes('/success.html')) && tagUrls.some(u => u.includes('/404.html')), `tag.js must load immediately on both (refs: ${tagUrls.join(', ')})`);
      await ctx.close();
    });

    await test('MET-04: Network failure fires lead_form_error and copy fallback fires click_contact', async () => {
      const ctx = await createSpyContext(browser);
      await ctx.route(/.*mc\.yandex\.ru.*/, r => r.abort());
      await ctx.route(/.*(submit|api\/lead|api\/fallback-lead).*/, r => r.abort('failed'));
      const page = await ctx.newPage();
      page.on('dialog', d => d.dismiss().catch(() => {}));
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await page.locator('#contact-name').fill('Сбой Сети');
      await page.locator('#contact-email').fill('+7 999 000 11 22');
      await page.locator('#form-submit').click();
      await page.waitForSelector('#copy-lead-btn', { timeout: 3000 });
      await page.locator('#copy-lead-btn').click();
      const calls = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal'));
      assert.ok(calls.some(c => c[2] === 'lead_form_error' && c[3]?.form === 'contact_form'), 'Expected lead_form_error');
      assert.ok(calls.some(c => c[2] === 'click_contact' && c[3]?.channel === 'fallback_copy'), 'Expected click_contact fallback_copy');
      await ctx.close();
    });

    await test('MET-05: Express modal on service page fires both lead goals + error + copy_email', async () => {
      const ctx = await createSpyContext(browser);
      await ctx.route(/.*mc\.yandex\.ru.*/, r => r.abort());
      let failMode = false;
      await ctx.route(/.*(submit|api\/lead|api\/fallback-lead).*/, r => failMode ? r.abort('failed') : r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true })
      }));
      const page = await ctx.newPage();
      page.on('dialog', d => d.dismiss().catch(() => {}));
      await page.goto(`${baseUrl}/services/system-integration/`, { waitUntil: 'domcontentloaded' });
      await page.locator('#open-express-modal').click();
      await page.locator('#express-contact').fill('lead@corp.ru');
      await page.locator('#express-message').fill('Интеграция 1С');
      await page.locator('#express-submit-btn').click();
      await page.waitForSelector('#express-success-card', { state: 'visible', timeout: 3000 });
      await page.locator('#express-reset-btn').click();
      await page.locator('#modal-copy-email-btn').click();
      failMode = true;
      await page.locator('#express-contact').fill('lead2@corp.ru');
      await page.locator('#express-message').fill('Повтор сбой');
      await page.locator('#express-submit-btn').click().catch(() => {});
      await page.waitForTimeout(150);
      const calls = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal'));
      assert.ok(calls.some(c => c[2] === 'lead_form_submitted' && c[3]?.form === 'express_modal'), 'Service modal must fire lead_form_submitted');
      assert.ok(calls.some(c => c[2] === 'express_modal_submitted'), 'Service modal must fire express_modal_submitted');
      assert.ok(calls.some(c => c[2] === 'click_contact' && c[3]?.channel === 'copy_email'), 'Modal copy must fire click_contact copy_email');
      assert.ok(calls.some(c => c[2] === 'lead_form_error' && c[3]?.form === 'express_modal'), 'Modal failure must fire lead_form_error');
      await ctx.close();
    });

    await test('MET-06: Self-Employed init + VAT-22 & SE calculators fire parameterized calc_interacted', async () => {
      const ctx = await createSpyContext(browser);
      await ctx.route(/.*mc\.yandex\.ru.*/, r => r.abort());
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/calculator/self-employed/`, { waitUntil: 'domcontentloaded' });
      const seInit = await page.evaluate(() => window.__ymCalls.some(c => c[0] === 112978516 && c[1] === 'init'));
      assert.ok(seInit, 'Self-employed page must call ym(112978516, "init", ...)');
      await page.locator('#se-amount').fill('75000');
      await page.locator('#se-amount').dispatchEvent('change');
      const seCalc = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal' && c[2] === 'calc_interacted'));
      assert.strictEqual(seCalc.length, 1);
      assert.strictEqual(seCalc[0][3]?.calc_type, 'se');

      await page.goto(`${baseUrl}/calculator/vat-22/`, { waitUntil: 'domcontentloaded' });
      await page.locator('#vat-rate-group [data-rate="22"]').click();
      const vatCalc = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal' && c[2] === 'calc_interacted'));
      assert.strictEqual(vatCalc.length, 1);
      assert.strictEqual(vatCalc[0][3]?.calc_type, 'vat22');
      await ctx.close();
    });

    await test('MET-07: .pricing__cta on /pricing/ fires click_cta_audit once with tariff param', async () => {
      const ctx = await createSpyContext(browser);
      await ctx.route(/.*mc\.yandex\.ru.*/, r => r.abort());
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/pricing/`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { window.__ymCalls = []; });
      await page.locator('.pricing__cta').first().click();
      const ctaCalls = await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'reachGoal' && c[2] === 'click_cta_audit'));
      assert.strictEqual(ctaCalls.length, 1, `Expected 1 click_cta_audit, got ${ctaCalls.length}`);
      assert.strictEqual(ctaCalls[0][3]?.cta_source, 'pricing');
      assert.strictEqual(ctaCalls[0][3]?.tariff, 'pilot');
      await ctx.close();
    });

    await test('MET-08: Legacy duplicated inline scripts & obsolete event names absent in HTML', async () => {
      const legacyMatches = [];
      function walk(dir) {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'tests') continue;
          const full = path.join(dir, ent.name);
          if (ent.isDirectory()) walk(full);
          else if (ent.name.endsWith('.html')) {
            const txt = fs.readFileSync(full, 'utf-8');
            if (/express_modal_opened|copy_direct_email|Yandex\.Metrika Custom Goals Tracking/.test(txt)) {
              legacyMatches.push(path.relative(ROOT_DIR, full));
            }
          }
        }
      }
      walk(ROOT_DIR);
      assert.strictEqual(legacyMatches.length, 0, `Legacy inline tracking found in: ${legacyMatches.join(', ')}`);
    });
  } finally {
    if (ownBrowser && browser) await browser.close().catch(() => {});
    if (server) await server.stop().catch(() => {});
  }

  return { totalChecks: passed + failed, passedChecks: passed, failedChecks: failed };
}

if (require.main === module) {
  runMetrikaTrackingSuite().then(res => process.exit(res.failedChecks === 0 ? 0 : 1));
}

module.exports = { runMetrikaTrackingSuite };
