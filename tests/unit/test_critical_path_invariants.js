/**
 * test_critical_path_invariants.js
 * Systemic site-wide invariants for:
 * 1. Critical Path Latency <= 300ms (0 render-blocking CSS/JS hops + brotli budget across all HTML pages)
 * 2. WCAG AA Contrast (>= 4.5:1) on interactive chips, buttons, and dark-surface accent labels
 * 3. Hero KPI counter animation enabled globally (no .hero exclusion in IntersectionObserver)
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const assert = require('assert');
const { getContrastRatio } = require('../helpers/contrast');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const IGNORED_DIRS = new Set(['node_modules', '.git', 'tmp', 'scripts', 'tests', 'data', 'bot', 'cloudflare-worker', 'api']);

function getAllSiteHtml(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) getAllSiteHtml(full, out);
    } else if (entry.name.endsWith('.html') && !entry.name.startsWith('yandex_')) {
      out.push(full);
    }
  }
  return out;
}

function runCriticalPathInvariantsSuite() {
  console.log('--- RUNNING CRITICAL PATH, CONTRAST & ANIMATION INVARIANTS ---');
  let total = 0;
  let passed = 0;
  let failed = 0;

  function check(desc, fn) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✔ ${desc}`);
    } catch (err) {
      failed++;
      console.error(`  ✖ ${desc}: ${err.message}`);
    }
  }

  const htmlFiles = getAllSiteHtml(ROOT_DIR);

  check(`Site HTML inventory scanned (${htmlFiles.length} pages >= 50)`, () => {
    assert.ok(htmlFiles.length >= 50, `Expected >= 50 HTML pages, got ${htmlFiles.length}`);
  });

  check('Zero render-blocking external stylesheets across all HTML pages (1-hop critical path)', () => {
    const offending = [];
    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf-8').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '');
      const links = html.match(/<link\b[^>]+rel=["']stylesheet["'][^>]*>/gi) || [];
      for (const tag of links) {
        if (!(/\bmedia=["']print["']/i.test(tag) && /\bonload=/i.test(tag))) {
          offending.push(path.relative(ROOT_DIR, f));
          break;
        }
      }
    }
    assert.strictEqual(offending.length, 0, `Render-blocking <link rel="stylesheet"> in: ${offending.join(', ')}`);
  });

  check('Zero render-blocking external scripts across all HTML pages (defer/async enforced)', () => {
    const offending = [];
    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf-8');
      const scripts = html.match(/<script[^>]+src=["'][^"']+["'][^>]*>/gi) || [];
      for (const s of scripts) {
        if (!/\b(defer|async)\b/i.test(s)) {
          offending.push(`${path.relative(ROOT_DIR, f)}: ${s}`);
        }
      }
    }
    assert.strictEqual(offending.length, 0, `Blocking <script src>: ${offending.join('; ')}`);
  });

  check('All HTML pages fit <= 300ms Slow 4G critical-path brotli payload budget (<= 38 KiB br)', () => {
    const maxAllowedBr = 38 * 1024;
    const oversized = [];
    for (const f of htmlFiles) {
      const brLen = zlib.brotliCompressSync(fs.readFileSync(f)).length;
      if (brLen > maxAllowedBr) {
        oversized.push(`${path.relative(ROOT_DIR, f)} (${brLen} B br)`);
      }
    }
    assert.strictEqual(oversized.length, 0, `Pages exceeding 38 KiB brotli budget: ${oversized.join(', ')}`);
  });

  function extractRuleColors(source, selectorRegex) {
    const flags = selectorRegex.flags.includes('g') ? selectorRegex.flags : `${selectorRegex.flags}g`;
    const matches = [...source.matchAll(new RegExp(selectorRegex.source, flags))];
    assert.ok(matches.length > 0, `Missing CSS rule matching ${selectorRegex}`);
    const bgMatches = matches
      .map((m) => (m[1] || m[0]).match(/background(?:-color)?:\s*([^;]+)/i))
      .filter(Boolean);
    assert.ok(bgMatches.length > 0, `Missing background property in rule ${selectorRegex}`);
    const lastBg = bgMatches[bgMatches.length - 1][1];
    return lastBg.match(/#[0-9a-f]{3,6}/gi) || [];
  }

  check('VAT-22 & Self-Employed active chips/toggles achieve WCAG AA >= 4.5:1 contrast', () => {
    const vatHtml = fs.readFileSync(path.join(ROOT_DIR, 'calculator', 'vat-22', 'index.html'), 'utf-8');
    const vatHexes = extractRuleColors(vatHtml, /\.vat-chip\.active[^{]*\{([^}]+)\}/i);
    assert.ok(vatHexes.length > 0, 'VAT-22 active chip must define explicit hex background');
    vatHexes.forEach((hex) => {
      assert.ok(getContrastRatio('#ffffff', hex) >= 4.5, `VAT-22 active chip bg ${hex} contrast < 4.5:1`);
    });

    const seHtml = fs.readFileSync(path.join(ROOT_DIR, 'calculator', 'self-employed', 'index.html'), 'utf-8');
    const seHexes = extractRuleColors(seHtml, /\.se-toggle-btn\.active\s*\{([^}]+)\}/i);
    assert.ok(seHexes.length > 0, 'Self-Employed active toggle must define explicit hex background');
    seHexes.forEach((hex) => {
      assert.ok(getContrastRatio('#ffffff', hex) >= 4.5, `Self-Employed active toggle bg ${hex} contrast < 4.5:1`);
    });
  });

  check('Canonical CSS button & badge fills satisfy WCAG AA >= 4.5:1 against #ffffff', () => {
    const css =
      fs.readFileSync(path.join(ROOT_DIR, 'assets', 'css', 'critical.min.css'), 'utf-8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'assets', 'css', 'below.min.css'), 'utf-8');
    const selectors = [
      /\.btn--primary\{([^}]+)\}/,
      /\.btn--nav\{([^}]+)\}/,
      /\.pricing__badge\{([^}]+)\}/,
      /\.footer__dual-icon--email\{([^}]+)\}/,
      /\.footer__dual-icon--tg\{([^}]+)\}/
    ];
    for (const sel of selectors) {
      const hexes = extractRuleColors(css, sel);
      assert.ok(hexes.length > 0, `Rule ${sel} must use explicit hex colors (not low-contrast CSS vars)`);
      for (const hex of hexes) {
        const ratio = getContrastRatio('#ffffff', hex);
        assert.ok(ratio >= 4.5, `${sel} color ${hex} vs #ffffff = ${ratio.toFixed(2)}:1 < 4.5:1`);
      }
    }
  });

  check('Hero KPI stats count-up animation enabled globally (no .hero exclusion in JS)', () => {
    const js = fs.readFileSync(path.join(ROOT_DIR, 'assets', 'index-Bx30wa4i.js'), 'utf-8');
    assert.ok(js.includes('document.querySelectorAll("[data-count], .kpi-card__num")'), 'Counter observer selector missing');
    assert.ok(!js.includes('!parsed||target.closest(".hero")'), 'Hero KPI counter animation must not be disabled via target.closest(".hero")');
  });

  check('Critical path excludes Outfit, JetBrains Mono, and Inter-400-5 across CSS and HTML', () => {
    const badFontPattern = /\b(Outfit|JetBrains\s*Mono|JetBrainsMono|Inter-400-5)\b/i;
    for (const rel of ['critical.min.css', 'below.min.css']) {
      const css = fs.readFileSync(path.join(ROOT_DIR, 'assets', 'css', rel), 'utf-8');
      assert.ok(!badFontPattern.test(css), `Non-critical font found in assets/css/${rel}`);
    }
    const offendingHtml = htmlFiles
      .filter((f) => badFontPattern.test(fs.readFileSync(f, 'utf-8')))
      .map((f) => path.relative(ROOT_DIR, f));
    assert.strictEqual(offendingHtml.length, 0, `Non-critical font found in HTML: ${offendingHtml.join(', ')}`);
  });

  check('All typewriter data-phrases <= 19 chars and 320px responsive hero rule present', () => {
    for (const rel of ['critical.min.css']) {
      const css = fs.readFileSync(path.join(ROOT_DIR, 'assets', 'css', rel), 'utf-8');
      assert.ok(css.includes('@media(max-width:380px){.hero__title{font-size:clamp(1.45rem,6.8vw,1.65rem) !important;}}'), `${rel} missing @media(max-width:380px) hero rule`);
    }
    const offenders = [];
    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf-8');
      const m = html.match(/class="hero__title-accent"[^>]*data-phrases=(?:'([^']+)'|"([^"]+)")/);
      if (!m) continue;
      const raw = (m[1] || m[2]).replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      const phrases = JSON.parse(raw);
      for (const ph of phrases) {
        if (ph.length > 19) offenders.push(`${path.relative(ROOT_DIR, f)}: "${ph}" (${ph.length}c)`);
      }
    }
    assert.strictEqual(offenders.length, 0, `Typewriter phrases > 19c found:\n${offenders.join('\n')}`);
  });

  return { total, passed, failed };
}

if (require.main === module) {
  const res = runCriticalPathInvariantsSuite();
  process.exit(res.failed === 0 ? 0 : 1);
}

module.exports = { runCriticalPathInvariantsSuite };
