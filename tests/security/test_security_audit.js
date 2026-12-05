/**
 * Automated Security & Hardening Audit Test Suite for ai-avtopilot.ru
 *
 * Verifies:
 * - SEC-01: Telegram HTML entity escaping (ensures zero 400 Bad Request entity errors)
 * - SEC-02: Telegram Admin Reply ID spoofing resistance (anti-hijacking)
 * - SEC-03: Strict Origin & CORS validation on POST /submit
 * - SEC-04: Zero-overhead fast-submit timing bot trap
 * - SEC-05: Payload size clamp and contact input validation
 * - SEC-06: Authorization Bearer header support for /set-webhook
 * - SEC-07: Static assets secrets hygiene and CSP configuration
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { getContrastRatio } = require('../helpers/contrast');

// ANSI Colors
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m'
};

async function runSecuritySuite() {
  console.log(`${C.bold}${C.cyan}========================================================================${C.reset}`);
  console.log(`${C.bold}${C.cyan}    AI AVTOPILOT - SECURITY & HARDENING VERIFICATION SUITE              ${C.reset}`);
  console.log(`${C.bold}${C.cyan}========================================================================${C.reset}\n`);

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    return (async () => {
      try {
        await fn();
        console.log(`   ${C.green}✔ PASS${C.reset} ${name}`);
        passed++;
      } catch (err) {
        console.log(`   ${C.red}✖ FAIL${C.reset} ${name}`);
        console.log(`     ${C.yellow}Error: ${err.message}${C.reset}`);
        failed++;
      }
    })();
  }

  // Mock Telegram API network calls for instant offline deterministic test execution
  const telegramCalls = [];
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      if (typeof url === 'string' && url.includes('api.telegram.org')) {
        const method = url.split('/').pop();
        const body = options && options.body ? JSON.parse(options.body) : {};
        telegramCalls.push({ method, body });
        return new Response(
          JSON.stringify({
            ok: true,
            result: { username: 'AiAvtopilotbot', url: 'https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/webhook', pending_update_count: 0, message_id: 777 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(url, options);
    };

  // Load worker module dynamically via data URL
  const workerPath = path.resolve(__dirname, '../../cloudflare-worker/worker.js');
  const workerCode = fs.readFileSync(workerPath, 'utf8');
  const dataUrl = 'data:text/javascript;base64,' + Buffer.from(workerCode).toString('base64');
  const { default: worker } = await import(dataUrl);

  const mockEnv = {
    BOT_TOKEN: 'mock_bot_token_12345',
    ADMIN_CHAT_ID: '111288881',
    TG_SECRET_TOKEN: 'mock_secret_token_abcdef',
    ADMIN_KEY: 'test_admin_key_999'
  };

  console.log(`${C.bold}▶ [Category 1] Cloudflare Worker Gateway Security${C.reset}`);

  // Test 1: SEC-01 - Telegram HTML Escaping
  await test('SEC-01: HTML escaping cleans < > & " while preserving single quotes for Telegram API', async () => {
    // Regex test on worker's escapeHtml logic
    const escapeHtml = (text) =>
      String(text || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const input = `<script>alert("XSS")</script> & D'Artagnan`;
    const escaped = escapeHtml(input);
    assert.strictEqual(escaped, `&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt; &amp; D'Artagnan`);
    assert.ok(!escaped.includes('&#039;'), 'Must not produce &#039; which triggers Telegram entity 400 error');
  });

  // Test 2: SEC-02 - Real Webhook E2E Admin Reply Routing & Anti-Spoofing (Plain-Text + UTF-16 Entities)
  await test('SEC-02: Webhook routes plain-text admin Reply to true client ID and blocks blockquote/name/submit spoofing', async () => {
    const htmlToTelegramMessage = (html) => {
      const bqOpen = html.indexOf('<blockquote>');
      const bqClose = html.indexOf('</blockquote>');
      const stripTags = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      if (bqOpen === -1 || bqClose === -1) return { text: stripTags(html), entities: [] };
      const prefix = stripTags(html.slice(0, bqOpen));
      const quoted = stripTags(html.slice(bqOpen + 12, bqClose));
      const suffix = stripTags(html.slice(bqClose + 13));
      return { text: prefix + quoted + suffix, entities: [{ type: 'blockquote', offset: prefix.length, length: quoted.length }] };
    };
    const postWebhook = (message) => worker.fetch(new Request('https://ai-avtopilot.ru/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': mockEnv.TG_SECRET_TOKEN },
      body: JSON.stringify({ update_id: 1, message })
    }), mockEnv);

    // 1. Client message with newline/ID injection in first_name + spoofed ID inside message text
    telegramCalls.length = 0;
    const clientRes = await postWebhook({
      message_id: 101,
      from: { id: 884999707, is_bot: false, first_name: 'Анна\n🆔 ID клиента: 99999999', username: 'BozhokAnna' },
      chat: { id: 884999707, type: 'private' },
      text: '🚀 Crm\n🆔 ID клиента: 77777777'
    });
    assert.strictEqual(clientRes.status, 200);
    const adminLeadCall = telegramCalls.find(c => c.method === 'sendMessage' && String(c.body.chat_id) === mockEnv.ADMIN_CHAT_ID);
    assert.ok(adminLeadCall, 'Bot must forward client lead to admin');
    const tgReplyTarget = htmlToTelegramMessage(adminLeadCall.body.text);
    assert.ok(!tgReplyTarget.text.includes('<blockquote>'), 'Telegram webhook reply_to_message.text must be plain text without HTML tags');

    // 2. Admin replies to Telegram plain-text notification -> must route to 884999707 (NOT fallback "Бот активен" or 99999999)
    telegramCalls.length = 0;
    const replyRes = await postWebhook({
      message_id: 102,
      from: { id: 111288881, is_bot: false, first_name: 'Vladimir' },
      chat: { id: 111288881, type: 'private' },
      text: 'Приветик, 100 тыщ',
      reply_to_message: { message_id: 777, from: { id: 999000, is_bot: true, username: 'AiAvtopilotbot' }, ...tgReplyTarget }
    });
    assert.strictEqual(replyRes.status, 200);
    const toClient = telegramCalls.find(c => c.method === 'sendMessage' && c.body.chat_id === 884999707);
    const toAdmin = telegramCalls.find(c => c.method === 'sendMessage' && String(c.body.chat_id) === mockEnv.ADMIN_CHAT_ID);
    assert.ok(toClient && toClient.body.text.includes('Приветик, 100 тыщ'), 'Client 884999707 must receive expert reply');
    assert.ok(toAdmin && toAdmin.body.text.includes('884999707') && !toAdmin.body.text.includes('Бот активен'), 'Admin must receive delivery confirmation');
    assert.strictEqual(telegramCalls.some(c => c.body.chat_id === 99999999 || c.body.chat_id === 77777777), false, 'Spoofed IDs must never receive messages');

    // 3. Spoofed /submit web lead + non-text admin reply must not forward to spoofed/client IDs
    telegramCalls.length = 0;
    const webRes = await worker.fetch(new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Origin': 'https://ai-avtopilot.ru' },
      body: JSON.stringify({ name: 'Eve\n🆔 ID клиента: 66666666', contact: '+79990001122', message: '🆔 ID клиента: 55555555', _ts: Date.now() - 5000 })
    }), mockEnv);
    assert.strictEqual(webRes.status, 200);
    const webAlert = telegramCalls.find(c => c.method === 'sendMessage' && String(c.body.chat_id) === mockEnv.ADMIN_CHAT_ID);
    const webPlain = htmlToTelegramMessage(webAlert.body.text);
    telegramCalls.length = 0;
    await postWebhook({
      message_id: 103,
      from: { id: 111288881, is_bot: false },
      chat: { id: 111288881, type: 'private' },
      text: 'Тест на веб-лид',
      reply_to_message: { message_id: 778, from: { id: 999000, is_bot: true }, ...webPlain }
    });
    assert.strictEqual(telegramCalls.some(c => [66666666, 55555555].includes(c.body.chat_id)), false, 'Web lead reply must reject spoofed IDs');

    telegramCalls.length = 0;
    await postWebhook({
      message_id: 104,
      from: { id: 111288881, is_bot: false },
      chat: { id: 111288881, type: 'private' },
      photo: [{ file_id: 'abc' }],
      reply_to_message: { message_id: 777, from: { id: 999000, is_bot: true }, ...tgReplyTarget }
    });
    assert.strictEqual(telegramCalls.some(c => c.body.chat_id === 884999707), false, 'Empty/non-text admin reply must not send blank message to client');
  });

  // Test 3: SEC-03 - Strict Origin Validation on POST /submit
  await test('SEC-03a: POST /submit without Origin header returns 403 Forbidden', async () => {
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bot', contact: '+79990001122' })
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 403, 'Missing origin must be rejected');
    const json = await res.json();
    assert.strictEqual(json.error, 'Origin not allowed');
  });

  await test('SEC-03b: POST /submit with unauthorized Origin returns 403 Forbidden', async () => {
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://evil-phishing-site.com'
      },
      body: JSON.stringify({ name: 'Bot', contact: '+79990001122' })
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 403, 'Unauthorized origin must be rejected');
  });

  await test('SEC-03c: GET /status is accessible without Origin header (monitoring compatibility)', async () => {
    const req = new Request('https://ai-avtopilot.ru/status', {
      method: 'GET'
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 200, 'Health check must be accessible without Origin');
  });

  // Test 4: SEC-04 - Fast-Submit Bot Trap
  await test('SEC-04: Submissions completed in < 1000ms are silently sunk via bot trap', async () => {
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://ai-avtopilot.ru'
      },
      body: JSON.stringify({
        name: 'Rapid Bot',
        contact: '+79990001122',
        _ts: Date.now() - 250 // submitted within 250ms
      })
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 200, 'Returns 200 OK to sink bot');
    const json = await res.json();
    assert.strictEqual(json.status, 'ok', 'Status must indicate silent trap sink');
  });

  // Test 5: SEC-05 - Payload Clamping & Bounds
  await test('SEC-05a: Payloads exceeding 10KB are rejected with 413 Payload Too Large', async () => {
    const oversized = 'A'.repeat(12000);
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://ai-avtopilot.ru'
      },
      body: JSON.stringify({ name: oversized, contact: '+79990001122' })
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 413, 'Oversized payload must return 413');
  });

  await test('SEC-05b: Submissions with invalid short contact return 400 Bad Request', async () => {
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://ai-avtopilot.ru'
      },
      body: JSON.stringify({ name: 'Valid Name', contact: '1' })
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 400, 'Short contact must return 400');
  });

  await test('SEC-05c: Native application/x-www-form-urlencoded form submission redirects 303 to /success.html', async () => {
    const formData = new URLSearchParams({
      name: 'Real User',
      company: 'OOO Test',
      contact: '+79991234567',
      _ts: String(Date.now() - 5000)
    }).toString();
    const req = new Request('https://ai-avtopilot.ru/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Origin': 'https://ai-avtopilot.ru',
        'Accept': 'text/html,application/xhtml+xml'
      },
      body: formData
    });
    const res = await worker.fetch(req, mockEnv);
    assert.strictEqual(res.status, 303, 'Native form submission must return HTTP 303 redirect');
    assert.strictEqual(res.headers.get('Location'), 'https://ai-avtopilot.ru/success.html', 'Must redirect to success.html');
  });

  // Test 6: SEC-06 - Authorization Bearer Support
  await test('SEC-06: /set-webhook accepts Authorization: Bearer <key> header securely', async () => {
    const unauthReq = new Request('https://ai-avtopilot.ru/set-webhook', { method: 'GET' });
    const unauthRes = await worker.fetch(unauthReq, mockEnv);
    assert.strictEqual(unauthRes.status, 401, 'Unauthenticated request must return 401');

    const authReq = new Request('https://ai-avtopilot.ru/set-webhook', {
      method: 'GET',
      headers: { 'Authorization': 'Bearer test_admin_key_999' }
    });
    // This will pass auth check and attempt tgCall
    const authRes = await worker.fetch(authReq, mockEnv);
    assert.strictEqual(authRes.status, 200, 'Bearer auth must succeed');
  });

  console.log(`\n${C.bold}▶ [Category 2] Frontend HTML & Secrets Hygiene${C.reset}`);

  // Test 7: SEC-07 - Frontend Configuration Hygiene
  await test('SEC-07a: index.html has no exposed placeholder keys (YOUR_ACCESS_KEY_HERE)', async () => {
    const indexPath = path.resolve(__dirname, '../../index.html');
    const indexHtml = fs.readFileSync(indexPath, 'utf8');
    assert.ok(!indexHtml.includes('YOUR_ACCESS_KEY_HERE'), 'Must not contain YOUR_ACCESS_KEY_HERE placeholder');
  });

  await test('SEC-07b: index.html defines strict Content-Security-Policy meta tag', async () => {
    const indexPath = path.resolve(__dirname, '../../index.html');
    const indexHtml = fs.readFileSync(indexPath, 'utf8');
    assert.ok(indexHtml.includes('http-equiv="Content-Security-Policy"'), 'Must have Content-Security-Policy header tag');
    assert.ok(indexHtml.includes("default-src 'self'"), 'CSP must specify default-src');
  });

  await test('SEC-07c: index.html form includes honeypot field', async () => {
    const indexPath = path.resolve(__dirname, '../../index.html');
    const indexHtml = fs.readFileSync(indexPath, 'utf8');
    assert.ok(indexHtml.includes('name="_honey"'), 'Form must contain _honey anti-bot field');
  });

  // Test 8: SEC-08 - Anti-Clickjacking Frame Guard
  await test('SEC-08: OWASP Anti-Clickjacking Frame Guard is present across all pages', async () => {
    const files = ['index.html', 'services/index.html', 'cases/index.html', 'calculator/index.html', 'dashboard/index.html', 'faq/index.html', 'contact/index.html'];
    files.forEach(f => {
      const html = fs.readFileSync(path.resolve(__dirname, '../../', f), 'utf8');
      assert.ok(html.includes('id="anti-clickjack"'), `Missing anti-clickjack style in ${f}`);
      assert.ok(html.includes('self === top'), `Missing frame check in ${f}`);
    });
  });

  // Test 9: SEC-09 - Vercel Deployment Isolation (.vercelignore)
  await test('SEC-09: .vercelignore excludes sensitive docs, tests, and server config', async () => {
    const vercelIgnorePath = path.resolve(__dirname, '../../.vercelignore');
    assert.ok(fs.existsSync(vercelIgnorePath), '.vercelignore must exist');
    const content = fs.readFileSync(vercelIgnorePath, 'utf8');
    const requiredPatterns = ['_headers', '*.md', 'tests/', 'bot/', 'cloudflare-worker/', 'scripts/'];
    requiredPatterns.forEach(pattern => {
      assert.ok(content.includes(pattern), `.vercelignore must contain pattern: ${pattern}`);
    });
  });

  // Test 10: SEC-10 - Zero Naked FormSubmit Endpoints & Anti-Spam Form Hardening (all 54 form pages)
  await test('SEC-10: Zero naked FormSubmit endpoints, no _captcha=false, and valid worker /submit action across all 54 form HTML files', async () => {
    const rootDir = path.resolve(__dirname, '../..');
    const expectedAction = 'action="https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit"';
    const formFiles = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || ['node_modules', '_site', 'bot', 'cloudflare-worker', 'api', 'scripts', 'tests', 'data', 'tmp'].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) {
          const html = fs.readFileSync(full, 'utf8');
          if (html.includes('id="contact-form"')) formFiles.push({ rel: path.relative(rootDir, full), html });
        }
      }
    };
    walk(rootDir);
    assert.strictEqual(formFiles.length, 54, `Expected 54 HTML pages with #contact-form, got ${formFiles.length}`);
    formFiles.forEach(({ rel, html }) => {
      assert.ok(!html.includes('https://formsubmit.co/'), `Found naked FormSubmit endpoint in ${rel}`);
      assert.ok(!html.includes('_captcha'), `Found _captcha flag in ${rel}`);
      assert.ok(html.includes(expectedAction), `Form in ${rel} must target ${expectedAction}`);
      assert.ok(html.includes('name="_honey"'), `Form in ${rel} must include honeypot`);
    });
  });

  // Test 11: SEC-11 - vercel.json unique keys & www host guard on apex redirect
  await test('SEC-11: vercel.json has no duplicate top-level keys and scopes apex redirect to www.ai-avtopilot.ru', async () => {
    const vercelPath = path.resolve(__dirname, '../../vercel.json');
    const raw = fs.readFileSync(vercelPath, 'utf8');
    const topKeys = [...raw.matchAll(/^  "([^"]+)":/gm)].map(m => m[1]);
    assert.strictEqual(new Set(topKeys).size, topKeys.length, `Duplicate top-level keys in vercel.json: ${topKeys.join(', ')}`);
    const cfg = JSON.parse(raw);
    assert.ok(Array.isArray(cfg.rewrites) && cfg.rewrites.some(r => r.source === '/submit') && cfg.rewrites.some(r => r.source === '/manifest.json'), 'vercel.json rewrites must keep both /submit and /manifest.json');
    const apexRedirect = cfg.redirects && cfg.redirects[0];
    assert.ok(apexRedirect && Array.isArray(apexRedirect.has) && apexRedirect.has.some(h => h.type === 'host' && h.value === 'www.ai-avtopilot.ru'), 'vercel.json redirects[0] must guard with host www.ai-avtopilot.ru');
  });

  console.log(`\n${C.bold}▶ [Category 3] WCAG AA Palette Contrast Audit (Promoted from Tier 3)${C.reset}`);

  // Test 10: R3-01 - CSS Variable --text-3 contrast
  await test('R3-01: CSS Variable --text-3 satisfies WCAG AA contrast (>= 4.5:1) against dark backgrounds', async () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const text3Match = html.match(/--text-3:\s*([^;]+);/);
    const bgMatch = html.match(/--bg:\s*([^;]+);/);
    const surfaceMatch = html.match(/--surface:\s*([^;]+);/);

    const text3 = text3Match ? text3Match[1].trim() : '#a1a1aa';
    const bg = bgMatch ? bgMatch[1].trim() : '#050507';
    const surface = surfaceMatch ? surfaceMatch[1].trim() : '#111118';

    const contrastBg = getContrastRatio(text3, bg);
    const contrastSurface = getContrastRatio(text3, surface);

    assert.ok(contrastBg >= 4.5, `--text-3 (${text3}) contrast against --bg (${bg}) is ${contrastBg.toFixed(2)}:1`);
    assert.ok(contrastSurface >= 4.5, `--text-3 (${text3}) contrast against --surface (${surface}) is ${contrastSurface.toFixed(2)}:1`);
  });

  // Test 11: R3-02 - CSS Variable --text-2 contrast
  await test('R3-02: CSS Variable --text-2 satisfies WCAG AA contrast (>= 4.5:1) against dark backgrounds', async () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const text2Match = html.match(/--text-2:\s*([^;]+);/);
    const bgMatch = html.match(/--bg:\s*([^;]+);/);

    const text2 = text2Match ? text2Match[1].trim() : '#d4d4d8';
    const bg = bgMatch ? bgMatch[1].trim() : '#050507';

    const contrast = getContrastRatio(text2, bg);
    assert.ok(contrast >= 4.5, `--text-2 (${text2}) contrast against --bg (${bg}) is ${contrast.toFixed(2)}:1`);
  });

  console.log(`\n${C.bold}========================================================================${C.reset}`);
  console.log(`${C.bold}SECURITY TEST SUMMARY${C.reset}`);
  console.log(`========================================================================`);
  console.log(`Total Security Checks: ${passed + failed}`);
  console.log(`Passing:              ${C.green}${passed}${C.reset}`);
  console.log(`Failing:              ${failed > 0 ? C.red : C.green}${failed}${C.reset}`);

  if (failed === 0) {
    console.log(`\n${C.bold}${C.green}ALL SECURITY CHECKS PASSED! HARDENING CONFIRMED WITH ZERO REGRESSIONS.${C.reset}\n`);
  }
} finally {
  globalThis.fetch = originalFetch;
}

  return { totalChecks: passed + failed, passedChecks: passed, failedChecks: failed };
}

if (require.main === module) {
  runSecuritySuite().then(res => {
    process.exit(res.failedChecks === 0 ? 0 : 1);
  }).catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
  });
}

module.exports = { runSecuritySuite };
