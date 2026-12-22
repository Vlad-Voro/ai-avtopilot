# Architectural Specification & Production Blueprint: ai-avtopilot.ru (Spec_ai_avtopilot.md)

> **Standard**: ASD-STE100 (Simplified Technical English)  
> **Status**: Production Hardened | **Updated**: 2026-12-23  
> **Live URL**: [https://ai-avtopilot.ru/](https://ai-avtopilot.ru/) | **Repo**: `Vlad-Voro/ai-avtopilot` (`main` - Private)  
> **Local Root**: `d:\AI\data\ai-avtopilot` | **Inventory**: 57 Production URLs (1 Root, 8 Hubs incl. `/guides/`, 2 Calculators `/calculator/self-employed/` & `/calculator/vat-22/`, 25 Services, 13 Cases, 5 Guides, 3 Utility) + 1 Canonical Stub (`/automated-reporting/`)  
> **Verification Matrix**: **95 / 95 `--fast` PASS** + **240/240 E2E (`15/15 --cwv`)** + **20 / 20 `audit_runner --quick` PASS** + **990 Layout Matrix**

---

## 1. Edge Infrastructure & Network Topology

```mermaid
flowchart TD
    Client["Client Browser"] -->|HTTPS / TLS 1.3 / Fastly Edge| GHP["GitHub Pages (_site/ whitelist pipeline)"]

    subgraph EdgeLayer ["1. Edge & DNS Layer (GitHub Pages + Cloudflare Grey Cloud + Vercel Mirror)"]
        GHP -->|Static HTML/Assets, max-age=600| Client
        GHP -->|Client Frame Guard| FGuard["#anti-clickjack + noscript restore"]
        Vercel["Vercel Mirror (vercel.json)"] -.->|Fallback & 308 Trailing-Slash Config| VEdge["Vercel Edge Mirror"]
        Client -->|POST /submit (Direct Worker Ingestion)| CFW["Cloudflare Worker (ai-avtopilot-bot)"]
        VEdge -->|Deployment Isolation| VIgn[".vercelignore (blocks _headers, *.md, tests, bot)"]
    end

    subgraph AppLayer ["2. Multi-Entry Hybrid SSG (57 URLs)"]
        GHP --> P1["/ (Main Landing)"]
        GHP --> P2["8 Hub Pages (/services/, /cases/, /pricing/, /calculator/, /guides/, /faq/, + noindex /dashboard/, /contact/)"]
        GHP --> P6["2 Sub-Calculators (/calculator/self-employed/, /calculator/vat-22/)"]
        GHP --> P3["25 Dedicated Service Pages (/services/<slug>/)"]
        GHP --> P4["13 Dedicated Case Pages (/cases/<slug>/)"]
        GHP --> P5["5 MoFu/ToFu Guide Pages (/guides/<slug>/) + 3 Utility Pages (/privacy.html, /404.html, /success.html)"]
    end

    subgraph Ingestion ["3. Multi-Cloud Ingestion & Notifications"]
        CFW["Cloudflare Worker /submit"] -->|Tier 1 Primary: HTML Telegram API| TGB["Telegram Bot @AiAvtopilotbot"]
        TGB --> Admin["Duty Administrator"]
        CFW -.->|Tier 2 Failover: Vercel Edge| VFE["/api/fallback-lead (Vercel Serverless)"]
        VFE -.-> Admin
        CFW -.->|Tier 3 Failover: Client Guard| CLI["1-Click Clipboard + @AiAvtopilotbot"]
    end

    subgraph Monitoring ["4. Synthetic Monitoring"]
        GHA["GitHub Actions (healthcheck.yml)"] -->|Daily Cron + Push Verification| GHP
    end
```

### 1.1. DNS, Routing & Anti-Throttling (TSPU DPI Resilience)

| Parameter | Configuration | Technical Rationale |
| :--- | :--- | :--- |
| **Apex Domain** | `ai-avtopilot.ru` $\to$ `185.199.108-111.153` (A) | Live GitHub Pages origin via Fastly (`_site/` whitelist deploy from `.github/workflows/pages.yml`). |
| **Mirror / Fallback** | `vercel.json` + Beget DR (`185.50.25.55`) | Mirror/fallback edge configuration (`trailingSlash: true`, security headers) and cold DR host. |
| **Proxy Mode** | Cloudflare DNS only (**Grey Cloud**) + DNSSEC (DS 2371) | Prevents Russian TSPU DPI throttling applied to Cloudflare IP ranges. |
| **Webmasters** | Google Search Console DNS TXT + Yandex HTML file | `/yandex_cd29b4304b5e16c6.html` returns HTTP 200 (served directly from `_site/`). |
| **Edge Cache** | GitHub Pages Fastly `cache-control: max-age=600` | Automated deployments via `pages.yml`; versioned asset hashes `?v=<sha8>` prevent stale CSS/JS. |
| **URL Normalize** | Trailing slash canonical HTML directories | Prevents multi-hop redirect penalties across all 53 indexable URLs. |
| **Security Headers** | Client `#anti-clickjack` guard (live GHP lacks HTTP CSP/XFO) | `vercel.json` defines HSTS/CSP/XFO for mirror; `#anti-clickjack` enforces live frame protection (`SEC-08`). |
| **Mail Auth** | SPF: `v=spf1 include:_spf.mx.cloudflare.net ~all` | DMARC: `v=DMARC1; p=none; sp=none; aspf=r;`. |

---

## 2. Frontend Architecture & Design System

### 2.1. Web Vitals & Zero-Blocking Core

| Metric | Target | Implementation Specification |
| :--- | :--- | :--- |
| **Inlined CSS** | ~27.1 KB + async ~54.8 KB | Critical CSS (`assets/css/critical.min.css`, incl. above-the-fold `.roi*` rules; excluded from `_site/assets/`) inlined via `<style id="app-styles">` across all 55 pages; non-critical `below.min.css?v=d1fd1811` loaded asynchronously via `media="print"` swap. |
| **Font Subsetting** | Local WOFF2 | Zero external Google Fonts CDN. Critical subsetting uses local WOFF2 (*Inter* 400–600 Cyrillic/Latin; excluded `Inter-400-5`, `Outfit`, `JetBrains Mono` from critical path via `font-display: optional`). |
| **FCP / LCP** | 0.3s–0.6s | Critical CSS inlined, zero external font roundtrips, hero SVG inlined. |
| **TBT** | 0 ms | Zero heavy client-side JavaScript frameworks. Pure vanilla JS modules. |
| **CLS** | 0.000 | Fixed dimensions on terminals, sliders, and bento cards. Pre-sized layout containers. |

### 2.2. Strict Palette & Contrast (WCAG AA Compliant)

| Token | Hex Value | Contrast Ratio | Usage Constraint |
| :--- | :--- | :--- | :--- |
| **Background** | `#050507` | Baseline | Deep Cosmic Black page background. |
| `--text-1` | `#ffffff` | 21:1 | Primary headings and critical metric values. |
| `--text-2` | `#cbd5e1` | 13.7:1 | Body copy and secondary UI labels. |
| `--text-3` | `#94a3b8` | 7.9:1 | Captions and tertiary metadata (exceeds WCAG AA 4.5:1). |
| `--accent` | `#6366f1` | 4.8:1 | Primary interactive elements, active borders, and focus rings. |
| `--accent-2` | `#a855f7` | 5.2:1 | Secondary gradient accents and telemetry badges. |

### 2.3. Breakpoints & Accessibility
- **Viewports**: `320px`, `375px`, `414px`, `768px`, `1024px`, `1200px`, `1440px`. Zero horizontal overflow (`overflow-x: clip / hidden`).
- **Touch Target**: All interactive controls $\ge 48\text{px}$ minimum hit dimensions.
- **Mobile Nav**: Synchronous `aria-expanded` toggle, body scroll lock (`overflow: hidden`), auto-close on `Escape` or link click.
- **Motion Reduction**: `@media (prefers-reduced-motion: reduce)` disables particles, transforms, and pulsating glows.

### 2.4. Pricing Block Architecture (`#pricing`), `/pricing/` Hub, and AI Tech Stack

#### A. 3-Tier Enterprise Commercial Model
1. **Tier 1: 7-Day Rapid Pilot (`from 50,000 RUB`)**:
   - Scope: Deploy 1 operational automation workflow in 1C, CRM, or EDI on a sanitized database replica.
   - Financial Invariant: **100% of pilot fee credits toward total project cost** when transitioned within 30 calendar days.
   - Delivery Timeline: Exactly 7 business days.
2. **Tier 2: Turnkey Enterprise Implementation (`from 125,000 RUB`, budget bracket `125,000–275,000 RUB`)**:
   - Scope: 1 to 3 autonomous AI agents integrated into 1C (via OData / REST HTTP services), CRM (Bitrix24, amoCRM), and Corporate RAG Knowledge Base.
   - Execution Window: 1.5 to 3 weeks. Includes operator training and mandatory 30-day warranty SLA.
3. **Tier 3: Air-Gapped On-Premise Cluster (`from 400,000 RUB`)**:
   - Scope: Deployment on customer-managed GPU servers with zero external network egress (152-FZ compliance).
   - Integration: Deep integration with 1C:ERP, SAP, corporate access controls, and 24/7 mission-critical SLA.
   - Lead Time: $\ge 3$ weeks including cybersecurity audit.
4. **Commercial Terms (Russian Federation Jurisdiction)**:
   - Contract Entity: Registered legal contract (OSNO with 22% VAT or USN).
   - Document Flow: Legally binding electronic document exchange via Diadoc or SBIS.
   - Bilateral NDA: Executed prior to sensitive credential disclosure.
   - Payment Schedule: 50% prepayment, 50% upon verified acceptance testing.
   - Infrastructure Costs: Direct BYOK (Bring Your Own Key) billing for cloud LLM and GPU compute with 0% agency markup.

#### B. Architectural Execution Environments (Cloud vs On-Premise)

| Parameter | Cloud / API (Rapid Deployment) | On-Premise (Air-Gapped Infrastructure) |
| :--- | :--- | :--- |
| **Execution Environment** | Isolated Russian sovereign cloud or external API via customer token | Dedicated customer-owned bare metal or VM without external WAN egress |
| **Model Runtime (LLM)** | YandexGPT, GigaChat, or OpenAI via direct customer API key (BYOK) | Local open-weights LLMs (vLLM, Qwen 2.5, Llama 3) on NVIDIA GPUs |
| **Deployment SLA** | Pilot in 7 days, full integration in 1.5–3 weeks | $\ge 3$ weeks including corporate security clearance |
| **Token Ingestion Cost** | Pay-as-you-go billed directly by cloud LLM provider | 0 RUB API token fee; powered by internal server hardware |
| **Warranty & Support** | 30-day warranty included; optional support from 25,000 RUB/month | Dedicated support engineer, 24/7 monitoring, formal SLA in contract |

---

## 3. Multi-Entry Hybrid SSG & Navigation Engine

```text
index.html (Master Template) & Data Catalogs
   ├── [Deduplicated Hubs] ──────> 7 Standalone Hub Pages (/services/, /cases/, /pricing/, /calculator/, etc.)
   ├── [build_service_page.py] ──> 25 Dedicated Service Pages (/services/<slug>/)
   ├── [build_case_page.py] ─────> 13 Dedicated Case Pages (/cases/<slug>/)
   └── [Redirect Stubs] ─────────> Canonical Stubs (/automated-reporting/ -> /services/automated-reporting/)
```

### 3.1. SSG Routing & Navigation Contracts
- **Deduplicated Standalone Hub Architecture**:
  - Hub pages (`/services/`, `/cases/`, `/pricing/`, `/calculator/`, `/dashboard/`, `/faq/`, `/contact/`) do not duplicate the full homepage markup (`222.6 KiB`). Each page renders a dedicated semantic `<h1>` in `#home` alongside an interactive SSR `.hero__terminal-wrap` telemetry widget, relevant category components, and lead capture form. Page transfer size is bounded within 45–110 KiB.
  - Each hub page scopes Schema.org JSON-LD `@graph` (`Organization`, `ProfessionalService`, `BreadcrumbList`, plus `FAQPage` only where `#faq` DOM exists), omitting homepage-only `WebSite` and ungrounded `hasOfferCatalog`.
- **404 Fallback & Canonical Redirect Stubs**:
  - The root `/404.html` intercepts invalid routes; client-side `history.replaceState` restores target route state.
  - Legacy URLs (e.g. `/automated-reporting/`) render dedicated HTML stubs with `<link rel="canonical">`, `<meta http-equiv="refresh">`, and synchronous JavaScript redirect, whitelisted in the `_site` packaging loop.
- **Deterministic ScrollSpy & Standalone Subpage Guard**:
  - Section state computes via DOM coordinates (`getActiveSection()`) using scroll offset (`window.scrollY + offset`).
  - Active indicator on `#home` clears automatically when scrolling out of hero bounds.
  - **Full Landing Guard (`isFullLanding()`)**: Checks `link[rel="canonical"] === "https://ai-avtopilot.ru/"`. On all standalone hubs, tools, services, cases, and guides (`!isFullLanding()`), ScrollSpy and SPA `pushState` interception are disabled so header, footer, and logo links perform genuine browser navigation and keep server-rendered `.active` highlights.

---

## 4. Interactive Engines & Mathematical Contracts

### 4.1. ROI Calculator Specifications

| Parameter | Boundary | Step | Default |
| :--- | :--- | :--- | :--- |
| **Employees ($E$)** | $[1, 100]$ | 1 | 10 |
| **Routine Hours/Week ($H$)** | $[1, 40]$ | 1 | 15 |
| **Monthly Salary ($S$)** | $[30\,000, 300\,000]$ RUB | $5\,000$ RUB | $80\,000$ RUB |

- **Exact Mathematical Formulas**:
  $$\text{Routine Fraction: } D = \frac{H}{160}$$
  $$\text{Annual Routine Cost: } M = E \times S \times D \times 12$$
  $$\text{Annual Savings (80% Efficiency): } W = M \times 0.80$$
  $$\text{Freed Hours Per Year: } X = E \times H \times 52$$
- **UI Elements**: Track height 7px, border-radius 999px. Dynamic gradient fill via `--fill`.
- **Output IDs**: `#roi-cost`, `#roi-save`, `#roi-hours` formatted with Russian locale (`ru-RU`).

### 4.2. Hero Particle Canvas
- **Particle Count**: Desktop ($\ge 768\text{px}$) 40 particles; Mobile ($< 768\text{px}$) 18–20 particles (-75% CPU load).
- **Lifecycle**: `IntersectionObserver` pauses `requestAnimationFrame` loop when Hero leaves viewport; resumes instantly on re-entry.

### 4.3. Live Dashboard Telemetry Simulator
- **Intervals**: Primary telemetry stream 3500ms; secondary log stream 2100ms.
- **Lifecycle**: Pauses execution during inactive browser tabs via `visibilitychange` (`document.hidden === true`).

### 4.4. KPI Counter Animation Engine
- **Interpolation**: Numbers interpolate over `1350ms` (Hero) / `1650ms` (below fold) using `easeOutQuart` (`1 - (1 - p)^4`) in a unified shared `requestAnimationFrame` loop on `IntersectionObserver` trigger (`rootMargin: 0px 0px -5% 0px`), with `tabular-nums`, `contain: layout style`, diff-guarded DOM writes, and `prefers-reduced-motion: reduce` opt-out.
- **Metric Unit Preservation Contract**: Strictly isolates numeric stems while preserving signs (`+`, `−`), decimal separators (`,`), and suffixes (`%`, `₽`, `ч`, `сек`, `млн ₽`, `★`). Never render naked integers where units are defined.

---

## 5. Ingestion Gateway, Edge Security & Anti-Bot Defense

### 5.1. Cloudflare Worker Gateway (`cloudflare-worker/worker.js`)
- **Endpoint**: `POST https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit`.
- **Origin Whitelist**: `https://ai-avtopilot.ru`, `https://www.ai-avtopilot.ru`, `https://vlad-voro.github.io`.
- **Rate Limit**: Max 5 requests per 10 minutes per IP (sliding window with auto-pruning >2000 records).
- **Anti-Bot Defenses**:
  1. *Time-to-Submit*: Submissions completed in $< 1.0\text{s}$ are dropped silently (bot trap).
  2. *User Interaction*: Requires client interaction flags (`input`, `focus`, `touchstart`).
  3. *Honeypot*: Non-empty `_honey` field returns HTTP 200 silently without dispatch.
- **Telegram HTML Sanitization**:
  - Allowed entities: strictly `&lt;`, `&gt;`, `&amp;`, `&quot;`.
  - **Prohibited `&#039;`**: Triggers Telegram 400 Bad Request error.
- **Anti-Hijacking Parser**: Regex `^🆔 ID клиента: <code>(\d+)</code>` isolates client ID, preventing prompt injection in user quotes.

### 5.2. Multi-Cloud Lead Failover Cascade
1. **Tier 1 (Primary Gateway)**: Cloudflare Worker direct `/submit` (`https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit`) with dual parser (JSON + `urlencoded`), bot timing verification, sliding-window rate limit (5 req/10m), and HTML 303 Redirect to `/success.html`.
2. **Tier 2 (Multi-Cloud Failover)**: Vercel Serverless Function `/api/fallback-lead` running independently on Vercel Edge infrastructure, guaranteeing zero-loss if Cloudflare suffers an edge outage.
3. **Tier 3 (Offline / Network Stall Guard)**: Resilient fallback card with 1-click clipboard payload copy and direct Telegram contact link (`@AiAvtopilotbot`) (`RES-02`, `RES-03`).
4. **Tier 4 (NoScript Accessibility)**: In-page `<noscript>` container with instant Telegram and mailto direct contact buttons.
5. **Zero Naked Form Endpoints**: Complete elimination of public third-party endpoints and hardcoded emails across all 54 form HTML pages and client bundles.

---

## 6. SEO, GEO & AEO (Generative Search Optimization)

### 6.1. Search Directives & Machine Protocols
- **AI Crawlers (`robots.txt`)**: Permits `GPTBot`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`, `Applebot-Extended`, `Amazonbot`, `Cohere-ai`, `Meta-ExternalAgent`, `Google-Extended`, `Yandex`.
- **Ad Parameter Deduplication**:
  ```txt
  Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&_openstat&from&vk_source&gclid&fbclid /
  ```
- **Machine Discovery**: `/llms.txt` and `/llms-full.txt` indexed via `<link rel="describedby" href="/llms.txt">` (100% route coverage across all 53 indexed endpoints in `sitemap.xml`).
- **No-JS Accessibility & Clickjack Defense**: `<noscript>` block neutralizes `#anti-clickjack` hidden state (`body { display: block !important; }`) and forces `[data-reveal]` visibility (`opacity: 1 !important; transform: none !important;`) without invalid `</meta>` closing elements.
- **Princeton KDD 2024 GEO Levers**: Content adherence to Aggarwal et al. (KDD 2024) models: verifiable citations (GOST R ISO 9001, 1C:Enterprise exchange standards, 152-FZ, +40.2%), expert architect quotations (`<blockquote cite="...">`, +37.8%), and empirical time-reduction statistics (+34.1%).
- **Instant Navigation**: Chrome Speculation Rules API prerenders subpages with moderate threshold.
- **Security Standards**: RFC 9116 security policy at `/.well-known/security.txt`.
- **IndexNow Protocol**: Real-time push via `scripts/seo/push_indexnow.py` keyed by `d8a24f0c9b7e416a9e3d81b7e651c4a0.txt`.

### 6.2. Schema.org JSON-LD (@graph)
- `Organization` & `ProfessionalService`: RUB currency, areaServed "Russian Federation, Moscow", 152-FZ taxonomies.
- `FAQPage`: DOM accordion items match JSON-LD 1:1.
- `BreadcrumbList`: Structural 3-tier hierarchy across all subpages.
- `TechArticle`: Deep case study metadata (headline, datePublished, author).

### 6.3. Tri-Cluster Silo Architecture & Internal Link Equity
- **Partitioning (8/9/8)**: 25 services partitioned into Finance & ERP (8), Marketing & Sales (9), Operations & Logistics (8).
- **Deterministic 9-Link Budget**: Each service renders exactly 9 links in `#other-services` (7 intra-cluster siblings + 2 cross-cluster flagships, using deterministic cyclic slice with cluster flagship preserved when cluster $>8$).
- **PageRank Sculpting**: Flagships (`automated-reporting`, `ai-agents`, `system-integration`) receive PageRank boost via universal in-links.
- **Zero Orphan URLs**: `calculator/self-employed/` linked in footer (click depth = 1).

### 6.4. Cannibalization Prevention & Case Study Specialization
- Deep domain differentiation across all 13 cases in `compare`, `services`, and `faq`.
- High-overlap pairs ($\ge 0.45$) cut from 54 to 29; max cosine similarity slashed from 0.609 to 0.508.

### 6.5. High-CTR SERP Snippet Optimization & ru_text_humanizer Standard
- 100% of meta descriptions adhere to the `ru_text_humanizer` standard (0 hard bans, 100/100 purity score).
- Formulated with imperative action verbs («Рассчитайте», «Внедрите», «Узнайте», «Подключите») within 80–165 characters.

---

## 7. Security Threat Matrix

| Threat Vector | Mitigation Strategy | Security Effect |
| :--- | :--- | :--- |
| **Clickjacking** | Frame guard in `<head>`: `if (self !== top) top.location = self.location;` | Blocks unauthorized iframe embedding. |
| **XSS & Injection** | Strict CSP: `default-src 'self'`; whitelisted analytics and fonts | Mitigates unauthorized script execution. |
| **MIME Sniffing** | `X-Content-Type-Options: nosniff` header | Prevents browser MIME confusion attacks. |
| **Outbound Leakage** | `Referrer-Policy: strict-origin-when-cross-origin` | Protects query tokens on outbound links. |
| **Form Scraping & Spam Injection** | Direct Cloudflare Worker `action="https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit"`, zero third-party endpoints, honeypot & timing trap ($\ge 1.0$s) | Neutralizes automated direct-to-endpoint bot submissions. |
| **Non-JS Lead Drop** | Worker dual parser (`application/x-www-form-urlencoded`) + 303 Redirect to `/success.html` | 100% lead capture resilience without client-side JavaScript. |
| **Gateway Single Point of Failure** | Tier 2 Vercel Serverless Function `/api/fallback-lead` running independently | Eliminates edge dependency, ensuring failover lead capture. |
| **Payload Flooding** | 10 KB body clamp and input length validations | Neutralizes buffer overflow and DoS vectors. |
| **Secret Leaks** | Zero credentials in repo; Cloudflare environment secrets | Eliminates API credential exposure. |
| **Transit Sniffing** | TLS 1.3 / TLS 1.2 PFS, HSTS preload (1 year), zero mixed content | Guaranteed edge transit encryption. |

---

## 8. Verification Matrix: Automated Multi-Tier Checks

```powershell
# Fast In-Process Static, Security & Unit Suites (95 checks, < 1.5s)
node data/ai-avtopilot/tests/run_all.js --fast

# Responsive Layout & Viewport Matrix (55 pages x 18 devices = 990 checks)
node data/ai-avtopilot/tests/audit/audit_runner.js

# Browser E2E Suites + Web Vitals (--cwv: 231 checks, ~39s; Mobile TBT tracked)
node data/ai-avtopilot/tests/run_all.js --cwv

# Full Test Pyramid Execution (217 checks without --cwv, ~20s)
node data/ai-avtopilot/tests/run_all.js
```

### Pyramid Tier Specifications

| Tier | Scope | Checks | Latency | Key Invariants Verified |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1** | In-Memory Unit | 11 | $\le 20\text{ms}$ | ROI formula ($E \times S \times \frac{H}{160} \times 12$), boundary clamps, sanitization, Russian locale formatting. |
| **Tier 2** | Static & Integration | 84 | $< 1.6\text{s}$ | **SEO (39)**: `sitemap.xml` (53 indexable URLs), trailing slashes, title $\le 580\text{px}$ ($\le 85$c), description $\le 175$c, 1 H1, Schema.org `@graph` (`AggregateOffer`, PNG logos, scoped `WebSite`), DOM FAQ 1:1 across all pages, `<noscript>` restore (`SEO-29`), case FAQ/terminal/bidirectional links (`SEO-30`), `/guides/` & GEO citations (`SEO-31`), unique service icons (`SEO-32`), `privacy.html` in matrix.<br>**Security (19)**: TG HTML escaping, ID parser, 10 KB clamp, honeypot, frame guard, 54 form pages (`SEC-10`), WCAG AA palette contrast.<br>**SSL/TLS (1)**: Local mixed-content audit (`SSL-10`; remote checks gated behind `--live`).<br>**Resiliency (5)**: 6000ms abort, fallback card, Metrica callback, anti-slop audit.<br>**Invariants (11)**: Favicons (6), Compare Cards equal heights across 39 compare HTML pages (5), Critical Path (9). |
| **Tier 3** | Browser E2E + CWV | 122–136 | $\sim 26\text{s}$ | **Core E2E**: touch, routing, burger menu, viewports (320px–2560px), WCAG AA contrast, lead delivery, formula reactivity.<br>**Express Modal (7)**: dual pill, dialog open/close, tab switch, 1-click email copy.<br>**Slider & Drag + CWV**: desktop LMB drag-to-scroll, grab cursor, Desktop `CLS = 0`, `FCP = 292 ms`, `TBT = 0 ms` (Mobile 4x CPU TBT tracked). |
| **Tier 4** | Layout Matrix | 990 | $\sim 20\text{s}$ | DOM geometry across 55 pages $\times$ 18 canonical viewport profiles. |

---

## 9. Canonical Specification for Service Landing Pages (`/services/<slug>/`)

### 9.1. 7-Stage Canonical Funnel Structure
`Hero` $\to$ `ROI Calculator` $\to$ `Compare` $\to$ `Bento Modules` $\to$ `Cases` $\to$ `FAQ` $\to$ `Dashboard` $\to$ `Contact Form (#contact)` $\to$ `Other Scenarios (#other-services)` $\to$ `Footer`.

| Section | Target Selector | Mandatory Architecture & Styling Rules |
| :--- | :--- | :--- |
| **1. Nav** | `header.nav#site-header` | Logo link to `/`, subpage navigation links, burger ($\ge 48\text{px}$). |
| **2. Hero** | `section.hero#home` | **Exactly ONE `<h1>`**: static text + dynamic `#typed-text` box. Primary CTA (`#contact`), Secondary CTA (`#dashboard`). |
| **3. ROI Calc** | `section.roi#calculator` | Reactive JS sliders updating `--fill` gradient. Formatted labels, 80% savings math. |
| **4. Bento Grid** | `section.services#services` | 6 unlinked modules rendered via `.services__bento--static` (3-column desktop grid, mobile touch swipe). |
| **5. Cases** | `section.cases#cases` | **Strict 3-Case Invariant**: exactly 3 applied case cards (`.cases__grid--static`). 3 columns desktop, 3 dots mobile. |
| **6. FAQ** | `section.faq#faq` | Semantic accordion buttons (`aria-expanded`), B2B answers (1C, 152-FZ, SLA, NDA). |
| **7. Dashboard** | `section.dashboard#dashboard` | Live terminal and agent telemetry. Zero duplicate CTA buttons inside widget. |
| **8. Contact** | `section.contact#contact` | Canonical 3 fields (`#contact-name`, `#contact-company`, `#contact-email`), 152-FZ checkbox, honeypot `_honey`. |
| **9. Mesh** | `section.other-services` | **Tri-Cluster Silo Mesh (9 links)**: 9 sibling service cards strictly below `#contact`. |
| **10. Footer** | `footer.footer` | B2B contacts, Telegram bot, 24/7 support hours, Schema.org graph. |

### 9.2. Strict Negative Invariants (23 Rules)
1. ❌ **Zero Phantom Top Banners**: Never inject `subpage-deep` boxes above Hero; page starts with Hero immediately after Navigation.
2. ❌ **Zero ScrollSpy URL Hijacking**: On subpages (`/services/*`, `/cases/*`), `history.replaceState` must NEVER overwrite clean URL during scroll.
3. ❌ **Zero H1 Pollution**: Exactly ONE `<h1>` per page located in Hero title. Prohibited: 0 or $>1$ H1.
4. ❌ **Zero Flex Wrapper Pollution**: Prohibited to wrap `.case-card` or `.scard` content in intermediate wrappers that break flex layout.
5. ❌ **Zero Duplicate CTA Buttons**: Prohibited to duplicate audit buttons inside demo widgets or intermediate cards.
6. ❌ **Zero Extra Form Fields**: Prohibited to introduce non-standard `<select>` or radio buttons into the canonical lead form.
7. ❌ **Zero Incomplete Sliders**: Prohibited to render static sliders without reactive JS bindings and gradient `--fill` updates.
8. ❌ **Zero Duplicate Event Listeners**: Never re-attach inline listeners for components already wired in `index-Bx30wa4i.js`.
9. ❌ **Zero Typewriter Phrase Wrapping**: All phrases in `data-phrases` MUST be $\le 19$ characters (`min-height: 1.25em`, single-line on `320px–1280px` with `@media(max-width:380px)` font-size clamp, `CLS = 0.000`). Blinking cursor renders exclusively via CSS `.hero__cursor::before{content:"|"}`. Enforced by `tests/unit/test_critical_path_invariants.js` and E2E `R1.3`.
10. ❌ **Zero Calculator Math Divergence**: Sliders must strictly follow core mathematical contract ($E \times S \times \frac{H}{160} \times 12$, 80% savings).
11. ❌ **Zero Static SSR Terminal Stubs**: Telemetry terminals, live logs, and KPI badge values must be pre-rendered in SSR HTML.
12. ❌ **Zero Navigation Link Hijacking**: Subpage navigation links MUST trigger genuine browser navigation.
13. ❌ **Zero Log Overflow**: Telemetry logs must strictly use `.log-item` (`font-size: 0.72rem`, `gap: 10px`) with `.log-item__time` and `.log-item__text`.
14. ❌ **Universal Swipe Carousel Nudge & LMB Drag-to-Scroll**: All scrollable blocks on mobile and desktop (`.services__bento`, `.cases__grid`, `.other-services__bento`, `.pricing__grid`) must include GPU nudge observer (`@keyframes sNudge`, guarded by overflow check `scrollWidth > clientWidth` and `prefers-reduced-motion`) and desktop Left Mouse Button (LMB) drag-to-scroll navigation with click capture guard (`#pricing` renders a compact 3-column desktop grid matching `.cases__grid--static` and switches to a 1:1 horizontal swipe slider on viewports $\le 1024\text{px}$).
15. ❌ **Zero Factoid Sheet Clutter**: Prohibited to inject standalone factoid sheet cards into the DOM. Embed facts in Hero, FAQ, and Schema.org.
16. ❌ **Subpage In-Page Form Routing**: Secondary CTAs (`href="#contact"`) must smoothly scroll to in-page form.
17. ❌ **Zero AI-Slop & Semantic Invariance**: All pages must pass `ru_text_humanizer` (0/64 patterns, Title 30–85c, Meta Description 70–175c).
18. ❌ **Zero KPI Unit Stripping**: Never strip metric suffixes or signs (`+18%`, `−72%`, `9 200 ч`, `30 сек`, `4.2 млн ₽`, `4,9★`).
19. ❌ **Desktop 3x3 Static Grids & Strict 3-Case Invariant**: Unlinked module blocks must render as 3-column grid (`repeat(3, minmax(0, 1fr))`). Every service page MUST feature exactly 3 applied case cards.
20. ❌ **Zero Asymmetric Mobile Cards (Equal-Height Invariant)**: In mobile/tablet horizontal swipe containers (`.services__bento`, `.other-services__bento`, `.cases__grid`, `.pricing__grid` under `@media(max-width: 1024px)`), containers must enforce `align-items: stretch !important` and card items (`.scard`, `.case-card`, `.pricing__card`) must have `align-self: stretch !important`, `height: auto !important`, `display: flex !important`, `flex-direction: column !important`. Description/list blocks must have `flex: 1 1 auto !important`, and trailing tags/results/CTAs must have `margin-top: auto !important`. Sibling card descriptions and tag counts must remain balanced to prevent height disparity.
21. ❌ **Zero Solo Telegram Footers (Canonical Dual-CTA Footer Invariant)**: Every production page (`/`, hubs, `/services/*`, `/cases/*`) must strictly render the canonical dual conversion footer (`.footer__dual-cta` containing both Telegram button and `#open-express-modal` Email express audit trigger, backed by `<dialog id="express-contact-modal">` and modal controller script). Standalone legacy `.footer__tg-cta` is strictly prohibited.
22. ❌ **Zero Asymmetric Comparison Cards (Equal-Height & Alignment Invariant)**: In the `#compare` before/after block across all 39 compare pages, `.compare__grid` MUST declare `align-items: stretch` (prohibited: `align-items: center`). Both cards (`.compare__card`) MUST specify `height: 100%` and `box-sizing: border-box` on desktop, and `height: auto` on mobile. Central arrow (`.compare__arrow`) MUST declare `align-self: center` and `justify-content: center`. Enforced by `test_compare_card_invariants.js` and E2E suites `R1.7` / `E2E-7`.
23. ❌ **Zero Negative Scroll Clipping on Touchbar Dots (Mobile Touchbar Invariant)**: On mobile/tablet carousels (`@media(max-width: 1024px)`), `.services-dots, .other-services-dots, .pricing-dots, .carousel-dots` must strictly declare `justify-content: flex-start; scroll-behavior: smooth;`. Enforced by `test_slider_and_drag.js`.
24. ❌ **Zero Non-JS Anti-Clickjacking Blackout**: Every HTML page carrying `<style id="anti-clickjack">body{display:none !important;}</style>` MUST immediately follow it with `<noscript><style>#anti-clickjack{display:none !important;}body{display:block !important;}[data-reveal]{opacity:1 !important;transform:none !important;visibility:visible !important;}</style></noscript>`. Enforced by `SEO-29`.
25. ❌ **Zero Typewriter Cursor Pipe Pollution in DOM H1**: `<span class="hero__cursor" aria-hidden="true"></span>` must contain empty DOM text; the pipe glyph (`|`) renders solely via CSS `.hero__cursor::before{content:"|"}` so crawlers never index `|` inside `<h1>`.


---

## 10. Canonical Specification for Case Study Landing Pages (`/cases/<slug>/`)

### 10.1. Key Structural Invariants
- **Routing**: `/cases/<slug>/` (e.g. `/cases/retail-inventory-automation/`).
- **Conversion Sequence**: `Hero` $\to$ `ROI Calculator` $\to$ `Compare` $\to$ `Bento Architecture` $\to$ `FAQ` $\to$ `Dashboard` $\to$ `Contact Form` $\to$ `Other Cases (#cases)` $\to$ `Footer`.
- **Bottom Placement of "Другие кейсы"**: On case pages, the `#cases` section is positioned strictly below `#contact` and displays sibling cases (excluding active case).
- **Structured Data**: `TechArticle` metadata, `BreadcrumbList` (3 levels), and `FAQPage` matching accordion 1:1.
- **Declarative Source**: `data/cases_data.json` and `data/cases_semantics.json`.

### 10.2. Internal Linking Mesh Invariant ($K_{25}$ & $K_{13}$)
- **Service Silo Mesh (8/9/8)**: 9 Silo sibling links per service page in `#other-services` (0 self-links, 0 redirect hops), plus both `/calculator/self-employed/` and `/calculator/vat-22/` in `.footer__links` across `/` and all active pages (0 footer links to `noindex` `/dashboard/` or `/contact/`).
- **Case Silo Mesh ($K_{13} \to 3$ deterministic cards)**: Every case page links to 3 deterministic sibling cases in `#cases` below `#contact` alongside bidirectional links to its parent and related services (0 self-links).

---

## 11. Generation Protocol & Build CLI Commands

```powershell
# 1. Rebuild dedicated service, case, guide, pricing & custom pages BEFORE sync_pages:
python data/ai-avtopilot/scripts/build_service_page.py --all
python data/ai-avtopilot/scripts/build_case_page.py --all
python data/ai-avtopilot/scripts/build_guide_page.py
python data/ai-avtopilot/scripts/build_pricing_page.py
python data/ai-avtopilot/scripts/build_ai_analytics_page.py
python data/ai-avtopilot/scripts/build_reporting_page.py

# 2. Synchronize all Multi-Entry Hub pages from index.html & regenerate sitemap.xml:
python data/ai-avtopilot/scripts/sync_pages.py
python data/ai-avtopilot/scripts/seo/generate_sitemap.py

# 3. Validate documentation & sitemap parity:
python data/ai-avtopilot/scripts/sync_docs.py --check
python data/ai-avtopilot/scripts/seo/generate_sitemap.py --check

# 4. Run full verification suite:
node data/ai-avtopilot/tests/run_all.js --fast       # 94 fast checks (~12s)
node data/ai-avtopilot/tests/audit/audit_runner.js # 684 layout checks (~14s)
node data/ai-avtopilot/tests/run_all.js --cwv        # Browser E2E + CWV checks (~22s)
```
