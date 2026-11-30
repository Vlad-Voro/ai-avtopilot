#!/usr/bin/env python3
"""
Parametric Static Site Generator for Service Landing Pages (ai-avtopilot.ru)
Conforms strictly to Section 10 of Spec_ai_avtopilot.md and Spec_content_ai_avtopilot.md.

Usage:
  python scripts/build_service_page.py --all
  python scripts/build_service_page.py --service system-integration
"""

import argparse
import html
import json
import os
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT_DIR / "data" / "services_data.json"
OUTPUT_BASE = ROOT_DIR / "services"

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))
from other_services_block import render_other_services_section, get_other_services_carousel_js
from pricing_block import PRICE_RANGE_TEXT, get_offer_catalog_items, render_pricing_section


def format_rub(val: int) -> str:
    return f"{val:,}".replace(",", " ")


def generate_service_html(data: dict) -> str:
    slug = data["slug"]
    title = data["title"]
    description = data["description"]
    keywords = data.get("keywords", "")
    h1_static = data["h1_static"]
    phrases = data["typewriter_phrases"]
    phrases_json = json.dumps(phrases, ensure_ascii=False)
    first_phrase = phrases[0] if phrases else ""
    hero_badge = data.get("hero_badge", "Системы активны · Автономные ИИ-агенты в 1С")
    hero_sub = data["hero_sub"]
    kpis = data["kpis"]
    da = data["direct_answer"]
    compare = data["compare"]
    bento_tag = data.get("bento_section_tag", "Модули контура")
    bento_title = data.get("bento_section_title", "Модули автоматизации")
    bento_cards = data["bento_cards"]
    cases = data["cases"]
    calc = data["calculator"]
    terminal_logs = data["dashboard_terminal"]
    agent_cards = data.get("agent_cards", [])
    faq_items = data["faq"]
    other_services_html = render_other_services_section(slug)
    other_services_js = get_other_services_carousel_js()
    service_to_guide = {
        "system-integration": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "ai-agents": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "knowledge-base-rag": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "specifications-kp": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "price-monitoring": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "construction-estimate-audit": (
            "1c-odata-integration",
            "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами",
        ),
        "manufacturing-automation": (
            "1c-odata-integration",
            "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами",
        ),
        "fleet-logistics": ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами"),
        "customer-support": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "speech-analytics": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "hr-recruitment": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "marketing-automation": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "b2b-outbound": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "customer-retention": ("152-fz-on-premise-llm", "Локальные ИИ-модели (On-Premise LLM) и 152-ФЗ"),
        "document-automation": ("diadoc-sbis-ai-ocr", "Автоматизация ЭДО в Диадок и СБИС: OCR УПД и контроль НДС 22%"),
        "tender-automation": ("diadoc-sbis-ai-ocr", "Автоматизация ЭДО в Диадок и СБИС: OCR УПД и контроль НДС 22%"),
        "debt-control": ("diadoc-sbis-ai-ocr", "Автоматизация ЭДО в Диадок и СБИС: OCR УПД и контроль НДС 22%"),
        "rapid-pilot": ("roi-ai-automation-formula", "Как рассчитать ROI внедрения ИИ-агентов в 1С и CRM"),
        "reviews-reputation": ("roi-ai-automation-formula", "Как рассчитать ROI внедрения ИИ-агентов в 1С и CRM"),
        "retail-inventory": (
            "ai-agents-wb-ozon-vs-retail",
            "Автоматизация маркетплейсов WB/Ozon vs оффлайн-ритейл в 1С:УТ",
        ),
        "marketplace-automation": (
            "ai-agents-wb-ozon-vs-retail",
            "Автоматизация маркетплейсов WB/Ozon vs оффлайн-ритейл в 1С:УТ",
        ),
        "avito-automation": (
            "ai-agents-wb-ozon-vs-retail",
            "Автоматизация маркетплейсов WB/Ozon vs оффлайн-ритейл в 1С:УТ",
        ),
    }
    guide_slug, guide_title = service_to_guide.get(
        slug, ("1c-odata-integration", "Интеграция 1С OData REST API и HTTP-сервисов с ИИ-агентами")
    )
    service_guide_note_html = (
        f'        <p class="case-service-note">Инженерный разбор: '
        f'<a href="/guides/{guide_slug}/">{guide_title}</a>.</p>'
    )

    # Calculator math

    default_emp = calc["default_emp"]
    default_hours = calc["default_hours"]
    default_salary = calc["default_salary"]
    annual_cost = int(default_emp * default_salary * (default_hours / 160.0) * 12)
    annual_save = int(annual_cost * 0.8)
    annual_hours = int(default_emp * default_hours * 52 * 0.8)

    # JSON-LD Breadcrumbs (3-level)
    breadcrumb_ld = {
        "@type": "BreadcrumbList",
        "@id": f"https://ai-avtopilot.ru/services/{slug}/#breadcrumb",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Главная", "item": "https://ai-avtopilot.ru/"},
            {"@type": "ListItem", "position": 2, "name": "Услуги", "item": "https://ai-avtopilot.ru/services/"},
            {
                "@type": "ListItem",
                "position": 3,
                "name": title.split("|")[0].strip(),
                "item": f"https://ai-avtopilot.ru/services/{slug}/",
            },
        ],
    }

    # JSON-LD FAQPage
    faq_ld = {
        "@type": "FAQPage",
        "@id": f"https://ai-avtopilot.ru/services/{slug}/#faq",
        "mainEntity": [
            {"@type": "Question", "name": item["q"], "acceptedAnswer": {"@type": "Answer", "text": item["a"]}}
            for item in faq_items
        ],
    }

    # JSON-LD Service
    service_ld = {
        "@type": "Service",
        "@id": f"https://ai-avtopilot.ru/services/{slug}/#service",
        "name": f"АвтоПилот: {title.split('|')[0].strip()}",
        "provider": {"@id": "https://ai-avtopilot.ru/#organization"},
        "description": description,
        "offers": {
            "@type": "AggregateOffer",
            "lowPrice": "50000",
            "highPrice": "400000",
            "priceCurrency": "RUB",
            "offerCount": 3,
            "name": f"Внедрение ИИ-агентов: {title.split('|')[0].strip()}",
        },
    }

    # Full Schema Graph
    schema_graph = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": "https://ai-avtopilot.ru/#organization",
                "name": "АвтоПилот",
                "url": "https://ai-avtopilot.ru/",
                "logo": "https://ai-avtopilot.ru/apple-touch-icon.png",
                "description": "Российская платформа и интегратор автономных ИИ-агентов для 1С, SAP, CRM, ERP и документооборота.",
                "email": "contact@ai-avtopilot.ru",
                "sameAs": ["https://t.me/AiAvtopilotbot"],
                "knowsAbout": [
                    "ИИ-агенты",
                    "Роботизация бизнес-процессов (RPA)",
                    "Автоматизация 1С",
                    "Интеграция ERP",
                    "152-ФЗ комплаенс",
                    "Управленческая аналитика",
                    "Электронный документооборот (ЭДО)",
                ],
                "areaServed": {"@type": "Country", "name": "Россия"},
            },
            {
                "@type": "ProfessionalService",
                "@id": "https://ai-avtopilot.ru/#service",
                "name": "АвтоПилот — Автоматизация бизнес-процессов ИИ",
                "url": "https://ai-avtopilot.ru/",
                "image": "https://ai-avtopilot.ru/og-image.png",
                "priceRange": PRICE_RANGE_TEXT,
                "currenciesAccepted": "RUB",
                "paymentAccepted": "Безналичный расчет, расчетный счет, банковский перевод, СБП, выставление счета через ЭДО (Диадок / СБИС)",
                "serviceType": [
                    "Внедрение ИИ-агентов",
                    "Интеграция 1С и SAP",
                    "Цифровой документооборот ЭДО",
                    "Автоматизация ритейла и склада",
                    "Аналитика данных",
                ],
                "email": "contact@ai-avtopilot.ru",
                "address": {"@type": "PostalAddress", "addressLocality": "Москва", "addressCountry": "RU"},
                "openingHoursSpecification": {
                    "@type": "OpeningHoursSpecification",
                    "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
                    "opens": "00:00",
                    "closes": "23:59",
                },
            },
            breadcrumb_ld,
            service_ld,
            faq_ld,
        ],
    }

    schema_json_str = json.dumps(schema_graph, ensure_ascii=False, indent=2)

    # HTML Snippets for KPIs
    kpi_snippets = []
    for k in kpis:
        val_str = str(k["val"])
        m = re.search(r"[-−+]?[\d\s.,]+", val_str)
        cnt_attr = f' data-count="{m.group(0).replace(" ", "").replace(",", ".").replace("−", "-")}"' if m else ""
        kpi_snippets.append(
            f"""            <div class="kpi-card">
              <span class="kpi-card__num"{cnt_attr}>{val_str}</span>
              <span class="kpi-card__label">{k["label"]}</span>
            </div>"""
        )
    kpi_html = "\n".join(kpi_snippets)

    # HTML Snippets for Agent Cards
    agent_cards_html = "\n".join(
        [
            f"""          <div class="agent-card" role="button" tabindex="0" aria-label="Инспектировать агента {card["name"]}">
            <div class="agent-card__icon">{card["icon"]}</div>
            <div class="agent-card__info">
              <span class="agent-card__name">{card["name"]}</span>
              <span class="agent-card__status agent-card__status--live">{card["status"]}</span>
            </div>
            <div class="agent-card__bar"><div class="agent-card__fill" style="width:{card["width"]}"></div></div>
          </div>"""
            for card in agent_cards
        ]
    )

    # HTML Snippets for Direct Answer params
    da_params_html = "\n".join(
        [
            f"""          <tr>
            <th>{p["name"]}</th>
            <td>{p["val"]}</td>
          </tr>"""
            for p in da["params"]
        ]
    )

    # HTML Snippets for Pain/Win lists
    pain_li = "\n".join([f"            <li>{p}</li>" for p in compare["pain_items"]])
    win_li = "\n".join([f"            <li>{w}</li>" for w in compare["win_items"]])

    # HTML Snippets for Bento modules
    bento_cards_html = "\n".join(
        [
            f"""        <div class="scard">
          <div class="scard__icon">{c["icon"]}</div>
          <h3 class="scard__title">{c["title"]}</h3>
          <p class="scard__desc">{c["desc"]}</p>
          <div class="scard__tags">
            {"".join([f"<span>{t}</span>" for t in c["tags"]])}
          </div>
        </div>"""
            for c in bento_cards
        ]
    )

    # HTML Snippets for Cases (header anchor + CSS overlay to avoid 40-word <a> wrappers)
    cases_html = "\n".join(
        [
            f"""        <article class="case-card case-card--{cs.get("type", "retail")}">
          <div class="case-card__industry"><span class="case-card__badge-dot case-card__badge-dot--{cs.get("type", "retail")}"></span>{cs["industry"]}</div>
          <h3 class="case-card__title"><a href="/cases/{cs["case_slug"]}/" class="case-card__title-link">{cs["title"]} <span class="case-card__arrow" aria-hidden="true">→</span></a></h3>
          <p class="case-card__desc">{cs["desc"]}</p>
          <div class="case-card__results">
            <div class="case-result">
              <span class="case-result__num">{cs["r1_num"]}</span>
              <span class="case-result__label">{cs["r1_label"]}</span>
            </div>
            <div class="case-result">
              <span class="case-result__num {cs.get("r2_class", "")}">{cs["r2_num"]}</span>
              <span class="case-result__label">{cs["r2_label"]}</span>
            </div>
            <div class="case-result">
              <span class="case-result__num {cs.get("r3_class", "")}">{cs["r3_num"]}</span>
              <span class="case-result__label">{cs["r3_label"]}</span>
            </div>
          </div>
          <div class="case-card__tags">{"".join([f"<span>{t}</span>" for t in cs["tags"]])}</div>
        </article>"""
            for cs in cases
        ]
    )

    # HTML Snippets for FAQ
    faq_html = "\n".join(
        [
            f"""        <div class="faq-item">
          <button type="button" class="faq-item__header" aria-expanded="false">
            <span class="faq-item__question">{f["q"]}</span>
            <span class="faq-item__icon">+</span>
          </button>
          <div class="faq-item__answer">
            <div class="faq-item__inner">
              <p>{f["a"]}</p>
            </div>
          </div>
        </div>"""
            for f in faq_items
        ]
    )

    # HTML Snippets for SSR Terminal Logs
    terminal_logs_html = "\n".join(
        [
            f"""              <div class="log-item log-item--default">
                <span class="log-item__time">{log["time"]}</span>
                <span class="log-item__text"><strong style="color:var(--{log["color"]});">[{log["tag"]}]</strong> {html.escape(log["text"])}</span>
              </div>"""
            for log in terminal_logs
        ]
    )

    # SSR Terminal lines for Hero terminal
    hero_terminal_lines = "\n".join(
        [
            f"""            <div class="terminal__line"><span class="terminal__prompt">&gt;</span> <span style="color:var(--text-3);">[{log["time"]}]</span> <span style="color:var(--{log["color"]});font-weight:600;">[{log["tag"]}]</span> {html.escape(log["text"])}</div>"""
            for log in terminal_logs
        ]
    )

    # External Stylesheet & JS Hashes
    css_path = ROOT_DIR / "assets" / "css" / "styles.min.css"
    js_path = ROOT_DIR / "assets" / "index-Bx30wa4i.js"
    import hashlib

    if css_path.exists():
        raw_css = css_path.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
        css_hash = hashlib.sha256(raw_css).hexdigest()[:8]
    else:
        css_hash = "61cbe4c9"
    if js_path.exists():
        raw_js = js_path.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
        js_hash = hashlib.sha256(raw_js).hexdigest()[:8]
    else:
        js_hash = "154edd8c"
    stylesheet_tag = f'  <link rel="stylesheet" href="/assets/css/styles.min.css?v={css_hash}" />'

    html_out = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>{title}</title>
  <meta name="description" content="{description}" />
  <meta name="keywords" content="{keywords}" />
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
  <link rel="canonical" href="https://ai-avtopilot.ru/services/{slug}/" />
  <meta name="theme-color" content="#08080c" />

  <!-- Search Console Verification -->
  <meta name="google-site-verification" content="u42j0jjBKadmyE77f9wlqfy5gkyDONXtaPzcPRZ51R8" />

  <!-- Open Graph / VK / Facebook -->
  <meta property="og:locale" content="ru_RU" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://ai-avtopilot.ru/services/{slug}/" />
  <meta property="og:site_name" content="АвтоПилот" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{description}" />
  <meta property="og:image" content="https://ai-avtopilot.ru/og-image.png" />
  <meta property="og:image:secure_url" content="https://ai-avtopilot.ru/og-image.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="АвтоПилот — ИИ-автоматизация бизнес-процессов" />

  <!-- Twitter Cards -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{description}" />
  <meta name="twitter:image" content="https://ai-avtopilot.ru/og-image.png" />

  <!-- Favicon & Icons -->
  <link rel="icon" href="/favicon.ico" type="image/x-icon" />
  <link rel="shortcut icon" href="/favicon.ico" type="image/x-icon" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
  <link rel="icon" type="image/svg+xml" href="/icon.svg" sizes="any" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" crossorigin="anonymous" />

  <!-- AI & GEO Discovery (llms.txt v2 Standard) -->
  <link rel="describedby" type="text/markdown" href="/llms.txt" />

  <!-- Chrome Speculation Rules API (0ms Instant Page Navigations) -->
  <script type="speculationrules">
  {{
    "prerender": [
      {{
        "source": "list",
        "urls": [
          "/services/",
          "/cases/",
          "/pricing/",
          "/calculator/",
          "/guides/",
          "/faq/"
        ],
        "eagerness": "moderate"
      }}
    ]
  }}
  </script>

  <!-- Security Headers & Policies -->
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://mc.yandex.ru https://mc.yandex.com https://yastatic.net https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://ai-avtopilot.ru https://mc.yandex.ru https://mc.yandex.com; connect-src 'self' https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev https://api.web3forms.com https://mc.yandex.ru https://mc.yandex.com wss://mc.yandex.ru wss://mc.yandex.com https://cloudflareinsights.com; frame-src https://mc.yandex.ru https://mc.yandex.com blob:; child-src https://mc.yandex.ru https://mc.yandex.com blob:;" />
  <meta http-equiv="X-Content-Type-Options" content="nosniff" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />

  <!-- Anti-Clickjacking Frame Guard (OWASP Defense) -->
  <style id="anti-clickjack">body{{display:none !important;}}</style>
  <noscript><style>#anti-clickjack{{display:none !important;}}body{{display:block !important;}}[data-reveal]{{opacity:1 !important;transform:none !important;visibility:visible !important;}}</style></noscript>
  <script>
    if (self === top) {{
      var acj = document.getElementById('anti-clickjack');
      if (acj) acj.parentNode.removeChild(acj);
    }} else {{
      top.location = self.location;
    }}
  </script>

  <!-- DNS Prefetch for Outbound Endpoints -->
  <link rel="dns-prefetch" href="https://mc.yandex.ru" />
  <link rel="dns-prefetch" href="https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev" />

  <!-- Preload Local Core Fonts -->
  <link rel="preload" href="/assets/fonts/Inter-400-1.woff2" as="font" type="font/woff2" crossorigin="" />
  <link rel="preload" href="/assets/fonts/Inter-400-6.woff2" as="font" type="font/woff2" crossorigin="" />
  <link rel="preload" href="/assets/fonts/Outfit-600-14.woff2" as="font" type="font/woff2" crossorigin="" />
  <link rel="preload" href="/assets/fonts/JetBrainsMono-400-8.woff2" as="font" type="font/woff2" crossorigin="" />
  <link rel="preload" href="/assets/fonts/JetBrainsMono-400-12.woff2" as="font" type="font/woff2" crossorigin="" />
  <link rel="preload" href="/assets/fonts/Inter-400-5.woff2" as="font" type="font/woff2" crossorigin="" />

  <!-- Extenal Stylesheet -->
{stylesheet_tag}

  <!-- Scripts -->
  <script defer src="/assets/index-Bx30wa4i.js?v={js_hash}"></script>

  <!-- Yandex.Metrika counter (Optimized Non-blocking) -->
  <script type="text/javascript">
    (function() {{
      var isBot = /Lighthouse|PageSpeed|HeadlessChrome|Chrome-Lighthouse|bot|spider|crawler/i.test(navigator.userAgent) || navigator.webdriver;
      if (isBot) {{
        window.ym = window.ym || function(){{}};
        return;
      }}
      window.addEventListener('error', function(e) {{
        if (e && (e.filename && /yandex|metrika/i.test(e.filename) || (e.message && /yandex|metrika|solid\\.ws/i.test(e.message)))) {{
          e.stopImmediatePropagation();
          e.preventDefault();
        }}
      }}, true);
      window.ym = window.ym || function(){{(window.ym.a = window.ym.a || []).push(arguments)}};
      window.ym.l = 1 * new Date();
      ym(112978516, "init", {{
        clickmap: true,
        trackLinks: true,
        accurateTrackBounce: true,
        webvisor: true,
        ecommerce: "dataLayer"
      }});
      var loaded = false;
      function loadMetrika() {{
        if (loaded) return;
        loaded = true;
        var k = document.createElement("script"),
            a = document.getElementsByTagName("script")[0];
        k.async = true;
        k.src = "https://mc.yandex.ru/metrika/tag.js?id=112978516";
        a.parentNode.insertBefore(k, a);
      }}
      var evts = ['scroll', 'touchstart', 'mousemove', 'keydown', 'click'];
      function onInteract() {{
        loadMetrika();
        evts.forEach(function(e) {{ window.removeEventListener(e, onInteract, {{passive: true}}); }});
      }}
      evts.forEach(function(e) {{ window.addEventListener(e, onInteract, {{passive: true, once: true}}); }});
      if ('requestIdleCallback' in window) {{
        requestIdleCallback(function() {{ setTimeout(loadMetrika, 4500); }});
      }} else {{
        window.addEventListener('load', function() {{ setTimeout(loadMetrika, 4500); }});
      }}
    }})();
  </script>
  <noscript><div><img src="https://mc.yandex.ru/watch/112978516" style="position:absolute; left:-9999px;" alt="Yandex Metrica" /></div></noscript>
  <!-- /Yandex.Metrika counter -->
</head>

<body>
  <div class="nav__backdrop" id="nav-backdrop"></div>

  <!-- ═══════════════════ NAVIGATION ═══════════════════ -->
  <header class="nav" id="site-header">
    <nav class="nav__inner container" aria-label="Основная навигация">
      <a href="/" class="nav__logo">
        <span class="nav__logo-icon">⬡</span>
        АвтоПилот
      </a>
      <ul class="nav__links" id="nav-links">
        <li><a href="/calculator/" class="nav__link">Калькулятор</a></li>
        <li><a href="/services/" class="nav__link active">Услуги</a></li>
        <li><a href="/cases/" class="nav__link">Кейсы</a></li>
        <li><a href="/pricing/" class="nav__link">Цены</a></li>
        <li><a href="/faq/" class="nav__link">FAQ</a></li>
        <li><a href="/guides/" class="nav__link">Гайды</a></li>
        <li class="nav__link-mobile"><a href="/#contact" class="nav__link">Контакты</a></li>
      </ul>      <a href="#contact" class="btn btn--nav">Получить аудит</a>
      <button class="nav__burger" aria-label="Открыть меню" aria-expanded="false" aria-controls="nav-links" id="burger">
        <span></span>
        <span></span>
        <span></span>
      </button>
    </nav>
  </header>

  <main id="main-content">

  <!-- ═══════════════════ HERO ═══════════════════ -->
  <section class="hero" id="home">
    <div class="hero__particles" id="particles"></div>
    <div class="container hero__inner">
      <div class="hero__content">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="/">Главная</a>
          <span class="breadcrumbs__sep">/</span>
          <a href="/services/">Услуги</a>
          <span class="breadcrumbs__sep">/</span>
          <span>{h1_static.rstrip(":")}</span>
        </nav>
        <div class="hero__badge" data-reveal="" title="{hero_badge}" style="margin-bottom:14px;">
          <span class="hero__badge-dot"></span>
          <span class="hero__badge-text">{hero_badge}</span>
        </div>
        <h1 class="hero__title">
          <span class="hero__title-static">{h1_static} </span>
          <span class="hero__title-accent-box">
            <span class="hero__title-accent" data-phrases='{phrases_json}' id="typed-text">{first_phrase}</span>
            <span class="hero__cursor" aria-hidden="true"></span>
          </span>
        </h1>
        <p class="hero__sub">{hero_sub}</p>
        <div class="hero__actions">
          <a href="#contact" class="btn btn--primary" id="cta-main">Заказать аудит →</a>
          <a href="#calculator" class="btn btn--ghost">Рассчитать ROI</a>
        </div>
        <div class="hero__kpis">
{kpi_html}
        </div>
      </div>

      <div class="hero__terminal-wrap">
        <div class="terminal">
          <div class="terminal__header">
            <span class="terminal__dot terminal__dot--red"></span>
            <span class="terminal__dot terminal__dot--yellow"></span>
            <span class="terminal__dot terminal__dot--green"></span>
            <span class="terminal__title">autopilot — agent_core v2.4.1</span>
          </div>
          <div class="terminal__body" id="terminal-body" data-static-terminal="true">
{hero_terminal_lines}
          </div>
        </div>
        <div class="hero__agent-cards">
{agent_cards_html}
        </div>
      </div>
    </div>
  </section>


  <!-- ═══════════════════ ROI CALCULATOR ═══════════════════ -->
  <section class="roi" id="calculator">
    <div class="container">
      <div class="section-header">
        <p class="section-tag" data-reveal="">Экономический эффект</p>
        <h2 class="section-title" data-reveal="">Калькулятор окупаемости внедрения</h2>
      </div>
      <div class="roi__card" data-reveal="">
        <div class="roi__inputs">
          <div class="roi-input-group">
            <label class="roi-label" for="slider-employees">
              <span>{calc["emp_label"]}</span>
              <span class="roi-value-display" id="display-employees">{default_emp}</span>
            </label>
            <input type="range" class="roi-slider" id="slider-employees" min="1" max="15" step="1" value="{default_emp}" aria-label="Количество сотрудников" />
            <div class="roi-slider-limits">
              <span>1 специалист</span>
              <span>15 специалистов</span>
            </div>
          </div>
          <div class="roi-input-group">
            <label class="roi-label" for="slider-hours">
              <span>{calc["hours_label"]}</span>
              <span class="roi-value-display" id="display-hours">{default_hours}</span>
            </label>
            <input type="range" class="roi-slider" id="slider-hours" min="1" max="40" step="1" value="{default_hours}" aria-label="Часов в неделю на рутину" />
            <div class="roi-slider-limits">
              <span>1 час</span>
              <span>40 часов</span>
            </div>
          </div>
          <div class="roi-input-group">
            <label class="roi-label" for="slider-salary">
              <span>{calc["salary_label"]}</span>
              <span class="roi-value-display" id="display-salary" style="white-space:nowrap;flex-shrink:0;margin-left:8px;">{format_rub(default_salary)}</span>
            </label>
            <input type="range" class="roi-slider" id="slider-salary" min="40000" max="250000" step="5000" value="{default_salary}" aria-label="Средняя зарплата специалиста в рублях" />
            <div class="roi-slider-limits">
              <span>40 000 ₽</span>
              <span>250 000 ₽</span>
            </div>
          </div>
        </div>
        <div class="roi__results">
          <div class="roi-result-card">
            <span class="roi-result-label">Стоимость рутины в год</span>
            <span class="roi-result-num" id="roi-cost">{format_rub(annual_cost)} ₽</span>
          </div>
          <div class="roi-result-card roi-result-card--accent">
            <span class="roi-result-label">Экономия с АвтоПилотом (80%)</span>
            <span class="roi-result-num" id="roi-save">{format_rub(annual_save)} ₽</span>
          </div>
          <div class="roi-result-card">
            <span class="roi-result-label">Освободится человеко-часов в год</span>
            <span class="roi-result-num" id="roi-hours">{format_rub(annual_hours)} часов</span>
          </div>
          <div class="roi__cta-block">
            <p>Хотите получить персональный расчет для вашего предприятия?</p>
            <a href="#contact" class="btn btn--primary">Заказать аудит процессов 1С</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ═══════════════════ PROBLEM → SOLUTION ═══════════════════ -->
  <section class="compare" id="compare">
    <div class="container">
      <div class="section-header">
        <p class="section-tag" data-reveal="">До и после автоматизации</p>
        <h2 class="section-title" data-reveal="">{compare["title"]}</h2>
      </div>
      <div class="compare__grid">
        <div class="compare__card compare__card--pain" data-reveal="">
          <div class="compare__badge">{compare["pain_badge"]}</div>
          <div class="compare__icon">😰</div>
          <ul class="compare__list">
{pain_li}
          </ul>
        </div>
        <div class="compare__arrow" data-reveal="">
          <div class="compare__arrow-line"></div>
          <span>→</span>
        </div>
        <div class="compare__card compare__card--win" data-reveal="">
          <div class="compare__badge compare__badge--win">{compare["win_badge"]}</div>
          <div class="compare__icon">🚀</div>
          <ul class="compare__list">
{win_li}
          </ul>
        </div>
      </div>
    </div>
  </section>

  <!-- ═══════════════════ BENTO SERVICES ═══════════════════ -->
  <section class="services" id="services">
    <div class="container">
      <div class="section-header">
        <p class="section-tag" data-reveal="">{bento_tag}</p>
        <h2 class="section-title" data-reveal="">{bento_title}</h2>
{service_guide_note_html}
      </div>
      <div class="services__bento services__bento--static" data-reveal="" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Сценарии автоматизации">
{bento_cards_html}
      </div>
      <div class="carousel-dots services-dots" id="services-dots"></div>
    </div>
  </section>

  <!-- ═══════════════════ CASE STUDIES ═══════════════════ -->
  <section class="cases" id="cases">
    <div class="container">
      <div class="section-header">
        <p class="section-tag" data-reveal="">Результаты клиентов</p>
        <h2 class="section-title" data-reveal="">Доказанные кейсы внедрения</h2>
      </div>
      <div class="cases__grid cases__grid--static" data-reveal="">
{cases_html}
      </div>
      <div class="carousel-dots" id="carousel-dots"></div>
    </div>
  </section>

{render_pricing_section()}

  <!-- ═══════════════════ FAQ SECTION ═══════════════════ -->
  <section class="faq" id="faq">
    <div class="container">
      <div class="section-header" data-reveal="">
        <span class="section-tag">Ответы на вопросы</span>
        <h2 class="section-title">Часто задаваемые вопросы</h2>
        <p class="section-desc" style="color:var(--text-2);margin-top:12px;">Всё о безопасности 152-ФЗ, интеграции с 1С и регламенте пилотного запуска</p>
      </div>
      <div class="faq__grid" data-reveal="">
{faq_html}
      </div>
    </div>
  </section>

  <!-- ═══════════════════ LIVE DASHBOARD ═══════════════════ -->
  <section class="dashboard" id="dashboard">
    <div class="container">
      <div class="section-header">
        <div class="hero__badge" data-reveal="" title="{hero_badge}" style="margin-bottom:14px;">
          <span class="hero__badge-dot"></span>
          <span class="hero__badge-text">{hero_badge}</span>
        </div>
        <p class="section-tag" data-reveal="">Центр управления</p>
        <h2 class="section-title" data-reveal="">Интерактивный симулятор телеметрии</h2>
      </div>
      <div class="dashboard__grid" data-reveal="">
        <div class="dashboard__main">
          <div class="dash-card">
            <div class="dash-card__header">
              <span class="dash-card__title">Нагрузка на интеграционную шину / Агенты</span>
              <span class="dash-card__live" title="Данные в реальном времени"><span class="pulse-dot"></span>Live</span>
            </div>
            <div class="chart" id="dash-chart">
              <div class="chart__bars" id="chart-bars"></div>
              <div class="chart__labels" id="chart-labels"></div>
            </div>
          </div>
          <div class="dash-metrics">
            <div class="dash-metric">
              <span class="dash-metric__num" id="dm1">840</span>
              <span class="dash-metric__label">задач/час</span>
              <span class="dash-metric__delta dash-metric__delta--up">↑ 12%</span>
            </div>
            <div class="dash-metric">
              <span class="dash-metric__num" id="dm2">0.3s</span>
              <span class="dash-metric__label">ср. время задачи</span>
              <span class="dash-metric__delta dash-metric__delta--up">↓ 40%</span>
            </div>
            <div class="dash-metric">
              <span class="dash-metric__num" id="dm3">99.8%</span>
              <span class="dash-metric__label">точность</span>
              <span class="dash-metric__delta dash-metric__delta--up">↑ 2%</span>
            </div>
          </div>
        </div>
        <div class="dashboard__side">
          <div class="dash-card dash-card--board">
            <div class="dash-card__header">
              <div role="tablist" aria-label="Информационная панель" class="board-tabs">
                <button type="button" role="tab" aria-selected="true" aria-controls="panel-log" id="tab-log" class="board-tab board-tab--active">
                  <span class="board-tab__dot"></span>Лог событий
                </button>
                <button type="button" role="tab" aria-selected="false" aria-controls="panel-agents" id="tab-agents" class="board-tab" tabindex="-1">
                  Агенты онлайн <span class="board-tab__badge" id="agent-count">48</span>
                </button>
              </div>
              <span class="dash-card__live" title="Данные в реальном времени"><span class="pulse-dot"></span>Live</span>
            </div>
            <div class="board-panels">
              <div role="tabpanel" id="panel-log" aria-labelledby="tab-log" class="board-panel board-panel--active">
                <div class="log" id="event-log">
{terminal_logs_html}
                </div>
              </div>
              <div role="tabpanel" id="panel-agents" aria-labelledby="tab-agents" class="board-panel" hidden>
                <div class="agent-list" id="agent-list">
                  <!-- JS fills this -->
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ═══════════════════ CTA + CONTACT ═══════════════════ -->
  <section class="contact" id="contact">
    <div class="container">
      <div class="contact__inner" data-reveal="">
        <div class="contact__text">
          <h2 class="contact__title">Первый шаг — бесплатный экспресс-аудит</h2>
          <p class="contact__desc">За 30 минут разберём ваши процессы, найдём узкие места в учёте и посчитаем, сколько времени и денег сэкономит автоматизация.</p>
        </div>
        <!--email_off-->
        <form class="contact__form" id="contact-form" name="contact" method="POST" action="https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit" novalidate="">
          <input type="hidden" name="_next" value="https://ai-avtopilot.ru/success.html" />
          <input type="hidden" name="_subject" value="Новая заявка на аудит с сайта ai-avtopilot.ru ({slug})" />
          <div class="form-group form-group--required">
            <div class="form-label-row">
              <label for="contact-name">Ваше имя <span class="required-star" aria-label="Обязательное поле" title="Обязательное поле">*</span></label>
              <span class="required-badge">обязательно</span>
            </div>
            <div class="form-field-wrap">
              <input type="text" id="contact-name" name="name" placeholder="Алексей Иванов" required="" autocomplete="name" />
            </div>
          </div>
          <div class="form-group">
            <div class="form-label-row">
              <label for="contact-company">Компания</label>
              <span class="optional-hint">необязательно</span>
            </div>
            <div class="form-field-wrap">
              <input type="text" id="contact-company" name="company" placeholder="ООО «Ромашка»" autocomplete="organization" />
            </div>
          </div>
          <div class="form-group form-group--required">
            <div class="form-label-row">
              <label for="contact-email">Телефон или почта / Telegram <span class="required-star" aria-label="Обязательное поле" title="Обязательное поле">*</span></label>
              <span class="required-badge">обязательно</span>
            </div>
            <div class="form-field-wrap">
              <input type="text" id="contact-email" name="contact" placeholder="+7 (999) 000-00-00 или @username" required="" autocomplete="on" />
            </div>
          </div>
          <input type="hidden" name="consent" value="accepted" />
          <input type="text" name="_honey" class="honeypot-input" style="display:none!important;" tabindex="-1" autocomplete="off" />
          <input type="hidden" name="_ts" id="lead-ts" value="" />
          <button type="submit" class="btn btn--primary btn--full" id="form-submit">
            Записаться на аудит
          </button>
          <p class="form-privacy">Нажимая кнопку, вы подтверждаете согласие на обработку персональных данных в соответствии с <a href="/privacy.html" target="_blank" rel="noopener noreferrer" class="form-link">Политикой конфиденциальности</a> (152-ФЗ)</p>
          <noscript>
            <div class="noscript-lead-fallback" style="margin-top:12px;padding:10px 14px;background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.3);border-radius:8px;font-size:0.85rem;color:var(--text-2,#94a3b8);text-align:center;">
              Для мгновенной связи без JavaScript напишите нам в Telegram: <a href="https://t.me/AiAvtopilotbot" target="_blank" rel="noopener" style="color:var(--accent-1,#6366f1);font-weight:600;text-decoration:underline;">@AiAvtopilotbot</a> или на <a href="mailto:contact@ai-avtopilot.ru" style="color:var(--accent-1,#6366f1);text-decoration:underline;">contact@ai-avtopilot.ru</a>
            </div>
          </noscript>
        </form>
        <!--/email_off-->
      </div>
    </div>
  </section>

{other_services_html}

  </main>


  <!-- ═══════════════════ FOOTER ═══════════════════ -->
  <footer class="footer">
    <div class="container footer__inner">
      <div class="footer__top">
        <a href="/" class="nav__logo" aria-label="АвтоПилот">⬡ АвтоПилот</a>
        <div class="footer__dual-cta" role="group" aria-label="Связаться с нами">
          <a href="https://t.me/AiAvtopilotbot" target="_blank" rel="noopener noreferrer" class="footer__dual-btn footer__dual-btn--tg footer__tg-cta" aria-label="Написать в Telegram Онлайн @AiAvtopilotbot">
            <span class="footer__dual-icon footer__dual-icon--tg footer__tg-icon">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/>
              </svg>
            </span>
            <span class="footer__dual-text footer__tg-text">
              <span class="footer__dual-head">
                <span class="footer__dual-label">Telegram</span>
                <span class="footer__dual-status footer__tg-badge"><span class="footer__tg-dot"></span>Онлайн</span>
              </span>
              <span class="footer__dual-sub footer__tg-handle">@AiAvtopilotbot</span>
            </span>
          </a>
          <span class="footer__dual-sep" aria-hidden="true"></span>
          <button type="button" class="footer__dual-btn footer__dual-btn--email" id="open-express-modal" aria-haspopup="dialog" aria-expanded="false" aria-controls="express-contact-modal" aria-label="Написать на Email в 2 клика">
            <span class="footer__dual-icon footer__dual-icon--email">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect width="20" height="16" x="2" y="4" rx="2"/>
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
              </svg>
            </span>
            <span class="footer__dual-text">
              <span class="footer__dual-head">
                <span class="footer__dual-label">Email</span>
                <span class="footer__dual-badge-hint">Экспресс</span>
              </span>
              <span class="footer__dual-sub">contact@ai-avtopilot.ru</span>
            </span>
          </button>
        </div>
      </div>
      <div class="footer__body">
        <div class="footer__brand">
          <p>АвтоПилот (ai-avtopilot.ru) — платформа ИИ-автоматизации 1С, CRM и ЭДО.<br />г. Москва · Работаем по всей России.<br /><span class="footer__support">Поддержка: 24/7 онлайн</span></p>
        </div>
      </div>
      <div class="footer__links-row">
        <div class="footer__links">
          <a href="/#dashboard">Дашборд</a>
          <a href="/services/">Услуги</a>
          <a href="/cases/">Кейсы</a>
          <a href="/guides/">Гайды</a>
          <a href="/pricing/">Цены</a>
          <a href="/calculator/">Калькулятор</a>
          <a href="/calculator/self-employed/">Калькулятор самозанятых</a>
          <a href="/calculator/vat-22/">Калькулятор НДС 22%</a>
          <a href="/faq/">FAQ</a>
          <a href="/#contact">Контакты</a>
        </div>
        <div class="footer__meta-links">
          <!--email_off--><a href="mailto:contact@ai-avtopilot.ru" class="footer__email">contact@ai-avtopilot.ru</a><!--/email_off-->
          <a href="/privacy.html" class="footer__privacy">Политика конфиденциальности (152-ФЗ)</a>
        </div>
      </div>
      <div class="footer__bottom">
        <div class="footer__copy">
          © 2025–2026 АвтоПилот. Все права защищены.
        </div>
      </div>
    </div>
  </footer>

  <!-- ═══════════════════ SOTA EXPRESS CONTACT MODAL ═══════════════════ -->
  <dialog id="express-contact-modal" class="express-modal" aria-labelledby="modal-title" aria-modal="true">
    <div class="express-modal__card">
      <div class="express-modal__header">
        <div class="express-modal__header-left">
          <h3 id="modal-title" class="express-modal__title">Связаться с АвтоПилот</h3>
          <div class="express-modal__online-indicator">
            <span class="footer__tg-dot"></span> Отвечаем в течение 5–15 минут
          </div>
        </div>
        <button type="button" class="express-modal__close" id="close-express-modal" aria-label="Закрыть модальное окно">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <!-- Modal Tabs -->
      <div class="express-modal__tabs" role="tablist" aria-label="Каналы связи">
        <button type="button" role="tab" class="express-modal__tab express-modal__tab--active" id="tab-email-btn" aria-selected="true" aria-controls="panel-email" tabindex="0">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          <span>Написать на почту</span>
        </button>
        <button type="button" role="tab" class="express-modal__tab" id="tab-tg-btn" aria-selected="false" aria-controls="panel-tg" tabindex="-1">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
          <span>Telegram бот</span>
        </button>
      </div>

      <!-- Panel: Email -->
      <div id="panel-email" class="express-modal__panel express-modal__panel--active" role="tabpanel" aria-labelledby="tab-email-btn">
        <form id="express-email-form" class="express-modal__form" novalidate>
          <input type="text" name="_honey" class="honeypot-input" style="display:none!important;" tabindex="-1" autocomplete="off" />
          <div class="express-form-group">
            <label for="express-contact" class="express-form-label">
              Ваш Email или Telegram / телефон <span class="required-star">*</span>
            </label>
            <input type="text" id="express-contact" name="contact" class="express-form-input" placeholder="name@company.ru или @username" required />
            <div class="express-form-error" id="express-contact-error"></div>
          </div>
          <div class="express-form-group">
            <label for="express-message" class="express-form-label">
              Ваш вопрос или задача <span class="required-star">*</span>
            </label>
            <textarea id="express-message" name="message" class="express-form-textarea" rows="3" placeholder="Кратко опишите задачу (например, интеграция 1С с CRM или автоматизация отчетов)..." required></textarea>
            <div class="express-form-error" id="express-message-error"></div>
          </div>
          
          <div class="express-form-footer">
            <button type="submit" id="express-submit-btn" class="btn btn--primary express-submit-btn">
              <span>Отправить сообщение</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            </button>
            <p class="express-form-consent">
              Нажимая кнопку, вы соглашаетесь с <a href="/privacy.html" target="_blank" rel="noopener">Политикой конфиденциальности (152-ФЗ)</a>.
            </p>
          </div>
        </form>

        <!-- Direct copy row -->
        <div class="express-modal__direct-email">
          <span class="express-modal__direct-text">Или скопируйте наш прямой email:</span>
          <button type="button" class="btn-copy-email" id="modal-copy-email-btn" aria-label="Скопировать contact@ai-avtopilot.ru">
            <span class="copy-email-address">contact@ai-avtopilot.ru</span>
            <span class="copy-email-badge" id="modal-copy-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              <span class="copy-label">Скопировать</span>
            </span>
          </button>
        </div>

        <!-- Result Card (Hidden by default) -->
        <div id="express-success-card" class="express-modal__success" style="display:none;" aria-live="polite">
          <div class="express-success__icon">✓</div>
          <h4 class="express-success__title">Сообщение отправлено!</h4>
          <p class="express-success__desc">Спасибо! Мы уже получили ваш запрос и ответим в течение 15 минут.</p>
          <button type="button" class="btn btn--ghost" id="express-reset-btn" style="margin-top:12px;font-size:0.85rem;">Отправить еще одно</button>
        </div>
      </div>

      <!-- Panel: Telegram -->
      <div id="panel-tg" class="express-modal__panel" role="tabpanel" aria-labelledby="tab-tg-btn" hidden>
        <div class="express-tg-content">
          <div class="express-tg-badge-status">
            <span class="footer__tg-dot"></span> ИИ-ассистент онлайн 24/7
          </div>
          <h4 class="express-tg-title">Чат с ботом @AiAvtopilotbot</h4>
          <p class="express-tg-desc">Мгновенный расчет окупаемости, примеры внедрений и прямая связь с инженером без ожидания.</p>
          <a href="https://t.me/AiAvtopilotbot" target="_blank" rel="noopener noreferrer" class="btn btn--primary express-tg-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
            <span>Открыть @AiAvtopilotbot</span>
          </a>
        </div>
      </div>

    </div>
  </dialog>

  <!-- Express Contact Modal Controller -->
  <script type="text/javascript">
    document.addEventListener('DOMContentLoaded', function() {{
      var modal = document.getElementById('express-contact-modal');
      var openBtn = document.getElementById('open-express-modal');
      var closeBtn = document.getElementById('close-express-modal');
      var tabEmail = document.getElementById('tab-email-btn');
      var tabTg = document.getElementById('tab-tg-btn');
      var panelEmail = document.getElementById('panel-email');
      var panelTg = document.getElementById('panel-tg');
      var emailForm = document.getElementById('express-email-form');
      var submitBtn = document.getElementById('express-submit-btn');
      var successCard = document.getElementById('express-success-card');
      var resetBtn = document.getElementById('express-reset-btn');
      var copyEmailBtn = document.getElementById('modal-copy-email-btn');
      var copyBadge = document.getElementById('modal-copy-badge');

      if (!modal || !openBtn) return;

      function reach(goal) {{
        if (typeof ym !== 'undefined') {{
          ym(112978516, 'reachGoal', goal);
        }}
      }}

      function switchTab(target) {{
        var isEmail = target === 'email';
        tabEmail.classList.toggle('express-modal__tab--active', isEmail);
        tabEmail.setAttribute('aria-selected', isEmail ? 'true' : 'false');
        tabEmail.setAttribute('tabindex', isEmail ? '0' : '-1');
        panelEmail.hidden = !isEmail;

        tabTg.classList.toggle('express-modal__tab--active', !isEmail);
        tabTg.setAttribute('aria-selected', !isEmail ? 'true' : 'false');
        tabTg.setAttribute('tabindex', !isEmail ? '0' : '-1');
        panelTg.hidden = isEmail;

        if (isEmail) {{
          var input = document.getElementById('express-contact');
          if (input) setTimeout(function() {{ input.focus(); }}, 60);
        }}
      }}

      function openModal(defaultTab) {{
        switchTab(defaultTab || 'email');
        if (typeof modal.showModal === 'function') {{
          modal.showModal();
        }} else {{
          modal.setAttribute('open', '');
        }}
        openBtn.setAttribute('aria-expanded', 'true');
        reach('express_modal_opened');
      }}

      function closeModal() {{
        if (typeof modal.close === 'function') {{
          modal.close();
        }} else {{
          modal.removeAttribute('open');
        }}
        openBtn.setAttribute('aria-expanded', 'false');
        openBtn.focus();
      }}

      openBtn.addEventListener('click', function(e) {{
        e.preventDefault();
        openModal('email');
      }});

      if (closeBtn) {{
        closeBtn.addEventListener('click', closeModal);
      }}

      modal.addEventListener('click', function(e) {{
        var rect = modal.getBoundingClientRect();
        var isInDialog = (
          rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
          rect.left <= e.clientX && e.clientX <= rect.left + rect.width
        );
        if (!isInDialog) {{
          closeModal();
        }}
      }});

      tabEmail.addEventListener('click', function() {{ switchTab('email'); }});
      tabTg.addEventListener('click', function() {{ switchTab('tg'); }});

      // Keyboard navigation between tabs
      [tabEmail, tabTg].forEach(function(tab) {{
        tab.addEventListener('keydown', function(e) {{
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {{
            e.preventDefault();
            var targetTab = (tab === tabEmail) ? 'tg' : 'email';
            switchTab(targetTab);
            var nextBtn = (targetTab === 'tg') ? tabTg : tabEmail;
            nextBtn.focus();
          }}
        }});
      }});

      // Clear validation state on typing
      var contactInp = document.getElementById('express-contact');
      var msgInp = document.getElementById('express-message');
      [contactInp, msgInp].forEach(function(inp) {{
        if (!inp) return;
        inp.addEventListener('input', function() {{
          this.classList.remove('is-invalid');
          var errEl = document.getElementById(this.id + '-error');
          if (errEl) errEl.classList.remove('is-visible');
        }});
      }});

      // Form submission
      if (emailForm) {{
        emailForm.addEventListener('submit', async function(e) {{
          e.preventDefault();
          var contactVal = (contactInp.value || '').trim();
          var messageVal = (msgInp.value || '').trim();
          var hasError = false;

          if (contactVal.length < 3) {{
            contactInp.classList.add('is-invalid');
            var cErr = document.getElementById('express-contact-error');
            if (cErr) {{
              cErr.textContent = 'Укажите ваш email, телефон или Telegram';
              cErr.classList.add('is-visible');
            }}
            hasError = true;
          }}

          if (messageVal.length < 2) {{
            msgInp.classList.add('is-invalid');
            var mErr = document.getElementById('express-message-error');
            if (mErr) {{
              mErr.textContent = 'Опишите кратко вашу задачу';
              mErr.classList.add('is-visible');
            }}
            hasError = true;
          }}

          if (hasError) return;

          var honey = emailForm.querySelector('input[name="_honey"]');
          if (honey && honey.value) return; // Silent drop bot

          submitBtn.disabled = true;
          var originalBtnText = submitBtn.innerHTML;
          submitBtn.innerHTML = '<span>Отправка...</span>';

          var payload = {{
            contact: contactVal,
            message: messageVal,
            source: 'express_modal'
          }};

          var delivered = false;

          // Dispatch in parallel: Telegram via Worker + Email via FormSubmit
          var tgPromise = (async function() {{
            try {{
              var res = await fetch('https://ai-avtopilot-bot.mr-vladimir-voronin.workers.dev/submit', {{
                method: 'POST',
                headers: {{ 'Content-Type': 'application/json' }},
                body: JSON.stringify(payload)
              }});
              if (res.ok) {{
                var data = await res.json();
                if (data && (data.success === true || data.success === 'true')) {{
                  return true;
                }}
              }}
            }} catch (_cfErr) {{}}
            try {{
              var r0 = await fetch('/api/lead', {{
                method: 'POST',
                headers: {{ 'Content-Type': 'application/json' }},
                body: JSON.stringify(payload)
              }});
              if (r0.ok) {{
                var d0 = await r0.json();
                if (d0 && (d0.success === true || d0.success === 'true')) return true;
              }}
            }} catch (_locErr) {{}}
            try {{
              var r2 = await fetch('/submit', {{
                method: 'POST',
                headers: {{ 'Content-Type': 'application/json' }},
                body: JSON.stringify(payload)
              }});
              if (r2.ok) {{
                var d2 = await r2.json();
                if (d2 && (d2.success === true || d2.success === 'true')) return true;
              }}
            }} catch (_relErr) {{}}
            try {{
              var r3 = await fetch('/api/fallback-lead', {{
                method: 'POST',
                headers: {{ 'Content-Type': 'application/json' }},
                body: JSON.stringify(payload)
              }});
              return r3.ok;
            }} catch (_fbErr) {{
              return false;
            }}
          }})();

          var delivered = await tgPromise;

          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnText;

          if (delivered) {{
            emailForm.style.display = 'none';
            successCard.style.display = 'block';
            reach('express_modal_submitted');
          }} else {{
            var fallbackNote = 'Заявка:\\nКонтакт: ' + contactVal + '\\nЗадача: ' + messageVal;
            if (navigator.clipboard && navigator.clipboard.writeText) {{
              navigator.clipboard.writeText(fallbackNote);
            }}
            alert('Сбой сети. Мы скопировали ваше сообщение в буфер обмена — отправьте его нам на contact@ai-avtopilot.ru или в Telegram @AiAvtopilotbot');
            window.location.href = 'mailto:contact@ai-avtopilot.ru?subject=' + encodeURIComponent('Экспресс-заявка с сайта') + '&body=' + encodeURIComponent(fallbackNote);
          }}
        }});
      }}

      if (resetBtn) {{
        resetBtn.addEventListener('click', function() {{
          emailForm.reset();
          emailForm.style.display = 'block';
          successCard.style.display = 'none';
        }});
      }}

      // Copy email in 1 click
      if (copyEmailBtn) {{
        copyEmailBtn.addEventListener('click', function() {{
          var email = 'contact@ai-avtopilot.ru';
          var copySuccess = function() {{
            if (copyBadge) {{
              copyBadge.classList.add('is-copied');
              var label = copyBadge.querySelector('.copy-label');
              if (label) label.textContent = 'Скопировано! ✓';
              setTimeout(function() {{
                copyBadge.classList.remove('is-copied');
                if (label) label.textContent = 'Скопировать';
              }}, 2500);
            }}
            reach('copy_direct_email');
          }};

          if (navigator.clipboard && navigator.clipboard.writeText) {{
            navigator.clipboard.writeText(email).then(copySuccess).catch(function() {{
              prompt('Скопируйте email:', email);
            }});
          }} else {{
            prompt('Скопируйте email:', email);
          }}
        }});
      }}
    }});
  </script>


  <!-- Yandex.Metrika Custom Goals Tracking -->
  <script type="text/javascript">
    document.addEventListener('DOMContentLoaded', function() {{
      var COUNTER_ID = 112978516;
      function reach(goalName) {{
        if (typeof ym !== 'undefined') {{
          ym(COUNTER_ID, 'reachGoal', goalName);
        }}
      }}

      var form = document.getElementById('contact-form');
      if (form) {{
        form.addEventListener('submit', function() {{
          reach('lead_form_submitted');
        }});
      }}

      var ctaSelectors = ['#cta-main', '.btn--nav', '.scard--accent .btn', '.roi__cta-block .btn', 'a[href="#contact"]'];
      ctaSelectors.forEach(function(sel) {{
        document.querySelectorAll(sel).forEach(function(btn) {{
          btn.addEventListener('click', function() {{
            reach('click_cta_audit');
          }});
        }});
      }});

      var sliders = ['#slider-employees', '#slider-hours', '#slider-salary'];
      var calcTracked = false;
      sliders.forEach(function(sel) {{
        var slider = document.querySelector(sel);
        if (slider) {{
          slider.addEventListener('change', function() {{
            if (!calcTracked) {{
              reach('calc_interacted');
              calcTracked = true;
            }}
          }});
        }}
      }});

      var casesSec = document.getElementById('cases');
      if (casesSec && 'IntersectionObserver' in window) {{
        var casesObserver = new IntersectionObserver(function(entries) {{
          entries.forEach(function(entry) {{
            if (entry.isIntersecting) {{
              reach('scroll_cases_deep');
              casesObserver.disconnect();
            }}
          }});
        }}, {{ threshold: 0.25 }});
        casesObserver.observe(casesSec);
      }}

      document.querySelectorAll('a[href^="mailto:"], a[href*="t.me"]').forEach(function(el) {{
        el.addEventListener('click', function() {{
          reach('click_contact');
        }});
      }});
    }});
  </script>

  <!-- Back to Top Button with Dynamic Circular Progress Indicator -->
  <button type="button" class="back-to-top" id="back-to-top" aria-label="Вернуться наверх" title="Вернуться наверх" tabindex="-1" aria-hidden="true">
    <svg class="back-to-top__progress" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="backToTopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#6366f1" />
          <stop offset="100%" stop-color="#a855f7" />
        </linearGradient>
      </defs>
      <circle class="back-to-top__track" cx="24" cy="24" r="20" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="2.5" />
      <circle class="back-to-top__bar" cx="24" cy="24" r="20" fill="none" stroke="url(#backToTopGrad)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="125.66" stroke-dashoffset="125.66" />
    </svg>
    <span class="back-to-top__icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 19V5M5 12l7-7 7 7"/>
      </svg>
    </span>
  </button>

  <!-- Cookie Consent (152-ФЗ) -->
  <div class="cookie-banner" id="cookie-banner" style="display:none;">
    <div class="cookie-banner__inner">
      <span>Мы используем cookies и аналитику для улучшения работы сайта. Подробнее в <a href="/privacy.html" class="cookie-link">Политике конфиденциальности</a>.</span>
      <button class="btn btn--cookie" id="cookie-accept" aria-label="Понятно, принять условия использования файлов cookie">Понятно</button>
    </div>
  </div>
  <style>
    .cookie-banner {{
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 40px);
      max-width: 720px;
      background: rgba(17, 17, 25, 0.95);
      border: 1px solid rgba(99, 102, 241, 0.35);
      backdrop-filter: blur(12px);
      padding: 14px 20px;
      border-radius: 12px;
      z-index: 9999;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
      color: #c4c4d4;
      font-size: 0.88rem;
      line-height: 1.5;
    }}
    .cookie-banner__inner {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }}
    .cookie-link {{
      color: #818cf8;
      text-decoration: underline;
    }}
    .btn--cookie {{
      background: #4f46e5;
      color: #ffffff;
      border: none;
      padding: 8px 18px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.2s;
    }}
    .btn--cookie:hover {{
      background: #4338ca;
    }}
  </style>
  <script type="text/javascript">
    (function() {{
      try {{
        if (!localStorage.getItem('cookie_consent')) {{
          var b = document.getElementById('cookie-banner');
          if (b) b.style.display = 'block';
          var btn = document.getElementById('cookie-accept');
          if (btn) btn.addEventListener('click', function() {{
            localStorage.setItem('cookie_consent', '1');
            if (b) b.style.display = 'none';
          }});
        }}
      }} catch (e) {{}}
    }})();
  </script>

  <!-- Interactive Controls: Dashboard Tabs & Horizontal Carousels -->
  <script type="text/javascript">
    document.addEventListener('DOMContentLoaded', function() {{
      // 1. Dashboard Tabbed Board
      var tabList = document.querySelector('.board-tabs');
      if (tabList) {{
        var tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));
        var panels = Array.from(document.querySelectorAll('.board-panel'));

        function activateTab(tab, setFocus) {{
          if (!tab) return;
          tabs.forEach(function(t) {{
            var isSelected = (t === tab);
            t.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            t.setAttribute('tabindex', isSelected ? '0' : '-1');
            t.classList.toggle('board-tab--active', isSelected);
          }});
          var targetId = tab.getAttribute('aria-controls');
          panels.forEach(function(p) {{
            var isTarget = (p.id === targetId);
            p.hidden = !isTarget;
            p.classList.toggle('board-panel--active', isTarget);
          }});
          if (setFocus) tab.focus();
        }}

        tabList.addEventListener('click', function(e) {{
          var tab = e.target.closest('[role="tab"]');
          if (tab) activateTab(tab, false);
        }});

        tabList.addEventListener('keydown', function(e) {{
          var idx = tabs.indexOf(document.activeElement);
          if (idx === -1) return;
          if (e.key === 'ArrowRight') {{
            e.preventDefault();
            activateTab(tabs[(idx + 1) % tabs.length], true);
          }} else if (e.key === 'ArrowLeft') {{
            e.preventDefault();
            activateTab(tabs[(idx - 1 + tabs.length) % tabs.length], true);
          }} else if (e.key === 'Home') {{
            e.preventDefault();
            activateTab(tabs[0], true);
          }} else if (e.key === 'End') {{
            e.preventDefault();
            activateTab(tabs[tabs.length - 1], true);
          }}
        }});
      }}

      // 2. Cases Horizontal Carousel Dots
      var casesGrid = document.querySelector('.cases__grid');
      var dotsWrap = document.getElementById('carousel-dots');
      if (casesGrid && dotsWrap) {{
        var cards = Array.from(casesGrid.querySelectorAll('.case-card'));
        if (cards.length > 0) {{
          dotsWrap.innerHTML = '';
          cards.forEach(function(_, i) {{
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
            dot.setAttribute('aria-label', 'Кейс ' + (i + 1) + ' из ' + cards.length);
            dot.addEventListener('click', function() {{
              cards[i].scrollIntoView({{ behavior: 'smooth', inline: 'center', block: 'nearest' }});
            }});
            dotsWrap.appendChild(dot);
          }});

          var dots = Array.from(dotsWrap.querySelectorAll('.carousel-dot'));
          var isTicking = false;

          function updateActiveDot() {{
            var gridRect = casesGrid.getBoundingClientRect();
            var gridCenter = gridRect.left + gridRect.width / 2;
            var closestIdx = 0;
            var minDiff = Infinity;

            cards.forEach(function(card, idx) {{
              var r = card.getBoundingClientRect();
              var cardCenter = r.left + r.width / 2;
              var diff = Math.abs(gridCenter - cardCenter);
              if (diff < minDiff) {{
                minDiff = diff;
                closestIdx = idx;
              }}
            }});

            dots.forEach(function(d, idx) {{
              d.classList.toggle('active', idx === closestIdx);
            }});
            isTicking = false;
          }}

          casesGrid.addEventListener('scroll', function() {{
            if (!isTicking) {{
              window.requestAnimationFrame(updateActiveDot);
              isTicking = true;
            }}
          }}, {{ passive: true }});
        }}
      }}

      // 3. Services Horizontal Carousel Dots
      var servicesBento = document.querySelector('.services__bento');
      var sDotsWrap = document.getElementById('services-dots');
      if (servicesBento && sDotsWrap) {{
        var sCards = Array.from(servicesBento.querySelectorAll('.scard'));
        if (sCards.length > 0) {{
          sDotsWrap.innerHTML = '';
          sCards.forEach(function(_, i) {{
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
            dot.setAttribute('aria-label', 'Сценарий ' + (i + 1) + ' из ' + sCards.length);
            dot.addEventListener('click', function() {{
              sCards[i].scrollIntoView({{ behavior: 'smooth', inline: 'center', block: 'nearest' }});
            }});
            sDotsWrap.appendChild(dot);
          }});

          var sDots = Array.from(sDotsWrap.querySelectorAll('.carousel-dot'));
          var sTicking = false;

          function updateServicesDot() {{
            var gridRect = servicesBento.getBoundingClientRect();
            var gridCenter = gridRect.left + gridRect.width / 2;
            var closestIdx = 0;
            var minDiff = Infinity;

            sCards.forEach(function(card, idx) {{
              var r = card.getBoundingClientRect();
              var cardCenter = r.left + r.width / 2;
              var diff = Math.abs(gridCenter - cardCenter);
              if (diff < minDiff) {{
                minDiff = diff;
                closestIdx = idx;
              }}
            }});

            sDots.forEach(function(d, idx) {{
              d.classList.toggle('active', idx === closestIdx);
            }});
            sTicking = false;
          }}

          servicesBento.addEventListener('scroll', function() {{
            if (!sTicking) {{
              window.requestAnimationFrame(updateServicesDot);
              sTicking = true;
            }}
          }}, {{ passive: true }});
        }}
      }}

      // Universal Adaptive Slider Controller
      function initAdaptiveSlider(cfg) {{
        var container = cfg.container;
        var dotsWrap = cfg.dotsWrap;
        var prevBtn = cfg.prevBtn;
        var nextBtn = cfg.nextBtn;
        var itemSelector = cfg.itemSelector;
        var labelPrefix = cfg.labelPrefix || 'Слайд';

        if (!container || !dotsWrap) return;
        var cards = Array.from(container.querySelectorAll(itemSelector));
        if (cards.length === 0) return;

        var isTicking = false;
        var currentSlide = 0;
        var totalSlides = 1;
        var desktopMQ = window.matchMedia('(min-width: 1025px)');
        var isDesktop = desktopMQ.matches;

        function calcTotalSlides() {{
          isDesktop = desktopMQ.matches;
          if (isDesktop) {{
            return Math.max(1, Math.ceil(cards.length / 8));
          }} else {{
            return cards.length;
          }}
        }}

        function updateDots() {{
          totalSlides = calcTotalSlides();
          dotsWrap.innerHTML = '';

          for (var i = 0; i < totalSlides; i++) {{
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'carousel-dot' + (i === currentSlide ? ' active' : '');
            dot.setAttribute('aria-label', labelPrefix + ' ' + (i + 1) + ' из ' + totalSlides);
            (function(idx) {{
              dot.addEventListener('click', function() {{
                goToSlide(idx);
              }});
            }})(i);
            dotsWrap.appendChild(dot);
          }}
          updateArrows();
        }}

        function updateArrows() {{
          if (!prevBtn || !nextBtn) return;
          if (totalSlides <= 1) {{
            prevBtn.setAttribute('hidden', '');
            nextBtn.setAttribute('hidden', '');
            prevBtn.disabled = true;
            nextBtn.disabled = true;
          }} else {{
            prevBtn.removeAttribute('hidden');
            nextBtn.removeAttribute('hidden');
            prevBtn.disabled = (currentSlide <= 0);
            nextBtn.disabled = (currentSlide >= totalSlides - 1);
            prevBtn.setAttribute('aria-disabled', currentSlide <= 0 ? 'true' : 'false');
            nextBtn.setAttribute('aria-disabled', currentSlide >= totalSlides - 1 ? 'true' : 'false');
          }}
        }}

        function goToSlide(idx) {{
          idx = Math.max(0, Math.min(totalSlides - 1, idx));
          currentSlide = idx;
          if (isDesktop) {{
            var maxScroll = container.scrollWidth - container.clientWidth;
            var targetScroll = totalSlides > 1 ? (idx / (totalSlides - 1)) * maxScroll : 0;
            container.scrollTo({{ left: targetScroll, behavior: 'smooth' }});
          }} else {{
            if (cards[idx]) {{
              cards[idx].scrollIntoView({{ behavior: 'smooth', inline: 'center', block: 'nearest' }});
            }}
          }}
          setActiveDot(idx);
          updateArrows();
        }}

        function setActiveDot(idx) {{
          currentSlide = idx;
          var dots = Array.from(dotsWrap.querySelectorAll('.carousel-dot'));
          dots.forEach(function(d, i) {{
            d.classList.toggle('active', i === idx);
          }});
        }}

        function onScroll() {{
          if (isDesktop) {{
            var maxScroll = container.scrollWidth - container.clientWidth;
            if (maxScroll <= 0) {{
              setActiveDot(0);
            }} else {{
              var progress = container.scrollLeft / maxScroll;
              var slideIdx = Math.round(progress * (totalSlides - 1));
              setActiveDot(slideIdx);
            }}
          }} else {{
            var gridRect = container.getBoundingClientRect();
            var gridCenter = gridRect.left + gridRect.width / 2;
            var closestIdx = 0;
            var minDiff = Infinity;
            cards.forEach(function(card, idx) {{
              var r = card.getBoundingClientRect();
              var cardCenter = r.left + r.width / 2;
              var diff = Math.abs(gridCenter - cardCenter);
              if (diff < minDiff) {{
                minDiff = diff;
                closestIdx = idx;
              }}
            }});
            setActiveDot(closestIdx);
          }}
          updateArrows();
          isTicking = false;
        }}

        container.addEventListener('scroll', function() {{
          if (!isTicking) {{
            window.requestAnimationFrame(onScroll);
            isTicking = true;
          }}
        }}, {{ passive: true }});

        if (prevBtn) {{
          prevBtn.addEventListener('click', function() {{
            goToSlide(currentSlide - 1);
          }});
        }}
        if (nextBtn) {{
          nextBtn.addEventListener('click', function() {{
            goToSlide(currentSlide + 1);
          }});
        }}

        var resizeTimer;
        window.addEventListener('resize', function() {{
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(function() {{
            var wasDesktop = isDesktop;
            var newIsDesktop = desktopMQ.matches;
            if (wasDesktop !== newIsDesktop) {{
              currentSlide = 0;
              updateDots();
              goToSlide(0);
            }} else {{
              updateDots();
            }}
          }}, 150);
        }});

        var isMouseDown = false;
        var startX = 0;
        var startScrollLeft = 0;
        var hasDragged = false;
        var lastWalk = 0;

        container.addEventListener('dragstart', function(e) {{
          e.preventDefault();
        }});

        container.addEventListener('mousedown', function(e) {{
          if (!isDesktop || e.button !== 0) return;
          isMouseDown = true;
          hasDragged = false;
          startX = e.pageX;
          startScrollLeft = container.scrollLeft;
          lastWalk = 0;
          container.classList.add('is-dragging');
        }});

        window.addEventListener('mousemove', function(e) {{
          if (!isMouseDown) return;
          lastWalk = e.pageX - startX;
          if (Math.abs(lastWalk) > 4) {{
            hasDragged = true;
          }}
          container.scrollLeft = startScrollLeft - lastWalk;
        }});

        function endDrag() {{
          if (!isMouseDown) return;
          isMouseDown = false;
          container.classList.remove('is-dragging');
          if (hasDragged && isDesktop && totalSlides > 1) {{
            if (lastWalk < -50 && currentSlide < totalSlides - 1) {{
              goToSlide(currentSlide + 1);
            }} else if (lastWalk > 50 && currentSlide > 0) {{
              goToSlide(currentSlide - 1);
            }} else {{
              goToSlide(currentSlide);
            }}
          }}
        }}

        window.addEventListener('mouseup', endDrag);
        window.addEventListener('blur', endDrag);

        container.addEventListener('click', function(e) {{
          if (hasDragged) {{
            e.preventDefault();
            e.stopPropagation();
            setTimeout(function() {{ hasDragged = false; }}, 0);
          }}
        }}, true);

        updateDots();
      }}
      // Initialize Pricing Horizontal Slider (1:1 Cases/Services mobile UX)
      initAdaptiveSlider({{
        container: document.querySelector('.pricing__grid'),
        dotsWrap: document.getElementById('pricing-dots'),
        prevBtn: document.getElementById('pricing-prev'),
        nextBtn: document.getElementById('pricing-next'),
        itemSelector: '.pricing__card',
        labelPrefix: 'Тариф'
      }});
{other_services_js}
    }});
  </script>


  <!-- Schema.org Microdata JSON-LD -->
  <!--email_off-->
  <script type="application/ld+json">
{schema_json_str}
  </script>
  <!--/email_off-->
</body>
</html>
"""
    return html_out


def build_service(slug: str, service_data: dict):
    out_dir = OUTPUT_BASE / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / "index.html"
    page_html = generate_service_html(service_data)
    out_file.write_text(page_html, encoding="utf-8")
    print(f"✔ Generated: {out_file.relative_to(ROOT_DIR)} ({len(page_html)} bytes)")


def main():
    parser = argparse.ArgumentParser(description="Build service landing pages for ai-avtopilot.ru")
    parser.add_argument("--all", action="store_true", help="Build all services from data/services_data.json")
    parser.add_argument("--service", type=str, help="Build specific service by slug")
    args = parser.parse_args()

    if not DATA_PATH.exists():
        print(f"❌ Error: {DATA_PATH} not found", file=sys.stderr)
        sys.exit(1)

    with open(DATA_PATH, "r", encoding="utf-8") as f:
        services_db = json.load(f)

    if args.service:
        if args.service not in services_db:
            print(f"❌ Error: Service '{args.service}' not found in {DATA_PATH}", file=sys.stderr)
            sys.exit(1)
        build_service(args.service, services_db[args.service])
    elif args.all:
        for slug, data in services_db.items():
            build_service(slug, data)
        print(f"\n🎉 Successfully built all {len(services_db)} service landing pages!")
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
