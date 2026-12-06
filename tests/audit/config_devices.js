/**
 * Device Matrix Configuration for AI Avtopilot Layout & Typography Audit.
 * 18 Canonical Profiles covering 99%+ real-world incident surface.
 */

const DEVICES = [
  {
    id: 'D01-fold-cover',
    name: 'Galaxy Z Fold (Cover)',
    width: 280,
    height: 653,
    dpr: 3.0,
    isMobile: true,
    hasTouch: true,
    category: 'mobile-extreme',
    tag: '280px Fold Cover (P0 boundary)'
  },
  {
    id: 'D02-mobile-320',
    name: 'iPhone SE (1st gen)',
    width: 320,
    height: 568,
    dpr: 2.0,
    isMobile: true,
    hasTouch: true,
    category: 'mobile-compact',
    tag: '320px Web Standard Baseline'
  },
  {
    id: 'D03-mobile-360',
    name: 'Samsung Galaxy A-series',
    width: 360,
    height: 800,
    dpr: 3.0,
    isMobile: true,
    hasTouch: true,
    category: 'mobile-standard',
    tag: '360px Top-1 Android RU (~22%)'
  },
  {
    id: 'D04-mobile-390',
    name: 'iPhone 13 / 14 / 15',
    width: 390,
    height: 844,
    dpr: 3.0,
    isMobile: true,
    hasTouch: true,
    category: 'mobile-standard',
    tag: '390px Top-1 iOS RU (~25%)'
  },
  {
    id: 'D05-mobile-412',
    name: 'Android Flagship Plus (S24+ / Pixel)',
    width: 412,
    height: 915,
    dpr: 2.625,
    isMobile: true,
    hasTouch: true,
    category: 'mobile-large',
    tag: '412px Android Plus'
  },
  {
    id: 'D06-bp-480',
    name: 'CSS Breakpoint 480px',
    width: 480,
    height: 854,
    dpr: 2.0,
    isMobile: true,
    hasTouch: true,
    category: 'breakpoint',
    tag: '480px Media Query Max-Width'
  },
  {
    id: 'D07-land-375',
    name: 'Mobile Landscape (Short Viewport)',
    width: 667,
    height: 375,
    dpr: 2.0,
    isMobile: true,
    hasTouch: true,
    category: 'landscape',
    tag: '375px Height Stress Test'
  },
  {
    id: 'D08-bp-768',
    name: 'Tablet Portrait / Burger Activation',
    width: 768,
    height: 1024,
    dpr: 2.0,
    isMobile: true,
    hasTouch: true,
    category: 'breakpoint',
    tag: '768px Burger Menu Breakpoint'
  },
  {
    id: 'D09-bp-769',
    name: 'Desktop Nav Activation (+1px)',
    width: 769,
    height: 1024,
    dpr: 2.0,
    isMobile: false,
    hasTouch: false,
    category: 'breakpoint',
    tag: '769px Desktop Nav Boundary'
  },
  {
    id: 'D10-bp-900',
    name: 'Tablet Intermediate Max',
    width: 900,
    height: 1200,
    dpr: 1.5,
    isMobile: false,
    hasTouch: true,
    category: 'breakpoint',
    tag: '900px Tablet Intermediate Boundary'
  },
  {
    id: 'D11-bp-901',
    name: 'Desktop Intermediate (+1px)',
    width: 901,
    height: 1200,
    dpr: 1.5,
    isMobile: false,
    hasTouch: false,
    category: 'breakpoint',
    tag: '901px Desktop Intermediate Boundary'
  },
  {
    id: 'D12-bp-1024',
    name: 'Tablet Landscape / Small Laptop',
    width: 1024,
    height: 768,
    dpr: 2.0,
    isMobile: false,
    hasTouch: false,
    category: 'breakpoint',
    tag: '1024px Laptop/Tablet Boundary'
  },
  {
    id: 'D13-bp-1025',
    name: 'Desktop Standard Bento (+1px)',
    width: 1025,
    height: 768,
    dpr: 2.0,
    isMobile: false,
    hasTouch: false,
    category: 'breakpoint',
    tag: '1025px Desktop Bento Grid Boundary'
  },
  {
    id: 'D14-desk-1280',
    name: 'Desktop Standard (1280px)',
    width: 1280,
    height: 800,
    dpr: 1.0,
    isMobile: false,
    hasTouch: false,
    category: 'desktop',
    tag: '1280px Container Max-Width'
  },
  {
    id: 'D15-win-1366',
    name: 'Budget Windows Laptop',
    width: 1366,
    height: 768,
    dpr: 1.0,
    isMobile: false,
    hasTouch: false,
    category: 'desktop',
    tag: '1366x768 Top-1 Corporate Laptop RU (~18%)'
  },
  {
    id: 'D16-dpi-125',
    name: 'Windows Full HD @ 125% DPI',
    width: 1536,
    height: 864,
    dpr: 1.25,
    isMobile: false,
    hasTouch: false,
    category: 'subpixel',
    tag: '1536px (DPR 1.25 Subpixel Stress)'
  },
  {
    id: 'D17-dpi-150',
    name: 'Windows Full HD @ 150% DPI',
    width: 1280,
    height: 720,
    dpr: 1.5,
    isMobile: false,
    hasTouch: false,
    category: 'subpixel',
    tag: '1280x720 (DPR 1.5 Subpixel Stress)'
  },
  {
    id: 'D18-desk-1920',
    name: 'Corporate Full HD Monitor',
    width: 1920,
    height: 1080,
    dpr: 1.0,
    isMobile: false,
    hasTouch: false,
    category: 'desktop',
    tag: '1920x1080 Standard Desktop'
  }
];

const _RAW_PAGES = [
  // Homepage (1)
  { slug: '', name: 'Главная (Homepage)', category: 'home', hasBreadcrumbs: false },

  // Hubs (7)
  { slug: 'services', name: 'Хаб: Услуги', category: 'hub', hasBreadcrumbs: true, hasFaq: false },
  { slug: 'cases', name: 'Хаб: Кейсы', category: 'hub', hasBreadcrumbs: true, hasFaq: false },
  { slug: 'pricing', name: 'Хаб: Цены', category: 'hub', hasBreadcrumbs: true, hasFaq: true },
  { slug: 'calculator', name: 'Хаб: Калькулятор ROI', category: 'hub', hasBreadcrumbs: true, hasFaq: false },
  { slug: 'dashboard', name: 'Хаб: Дашборд', category: 'hub', hasBreadcrumbs: true, hasFaq: false, noindex: true },
  { slug: 'faq', name: 'Хаб: FAQ', category: 'hub', hasBreadcrumbs: true, hasFaq: true },
  { slug: 'contact', name: 'Хаб: Контакты', category: 'hub', hasBreadcrumbs: true, hasFaq: false, noindex: true },

  // Services (25) & Calculator Tools (2)
  { slug: 'services/automated-reporting', name: 'Услуга: Автоотчетность', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/ai-analytics', name: 'Услуга: ИИ-аналитика', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/system-integration', name: 'Услуга: Интеграция 1C/SAP', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/retail-inventory', name: 'Услуга: Товарные остатки', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/document-automation', name: 'Услуга: Документооборот ЭДО', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/customer-support', name: 'Услуга: Поддержка клиентов', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/speech-analytics', name: 'Услуга: Речевая аналитика', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/rapid-pilot', name: 'Услуга: Быстрый пилот 7 дней', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/specifications-kp', name: 'Услуга: Спецификации и КП', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/price-monitoring', name: 'Услуга: Мониторинг цен', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/debt-control', name: 'Услуга: Контроль дебиторки', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/reviews-reputation', name: 'Услуга: Управление отзывами', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/marketing-automation', name: 'Услуга: Маркетинг и CRM', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/hr-recruitment', name: 'Услуга: HR-рекрутинг', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/tender-automation', name: 'Услуга: Тендеры и 44-ФЗ', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/marketplace-automation', name: 'Услуга: Маркетплейсы WB/Ozon', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/knowledge-base-rag', name: 'Услуга: База знаний RAG', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/b2b-outbound', name: 'Услуга: B2B-аутбаунд', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/customer-retention', name: 'Услуга: Удержание клиентов', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/construction-estimate-audit', name: 'Услуга: Аудит смет и КС-2', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/fleet-logistics', name: 'Услуга: Логистика и 1С:УАТ', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/ai-agents', name: 'Услуга: ИИ-агенты для бизнеса', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/manufacturing-automation', name: 'Услуга: 1С:ERP Производство', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/avito-automation', name: 'Услуга: Боты для Авито', category: 'service', hasBreadcrumbs: true },
  { slug: 'services/ai-site-optimization', name: 'Услуга: Оптимизация сайта под ИИ', category: 'service', hasBreadcrumbs: true },
  { slug: 'calculator/self-employed', name: 'Калькулятор самозанятых (НПД)', category: 'tool', hasBreadcrumbs: true, hasFaq: true },
  { slug: 'calculator/vat-22', name: 'Калькулятор НДС 22% (2026)', category: 'tool', hasBreadcrumbs: true, hasFaq: true },

  // Case Studies (13)
  { slug: 'cases/fintech-transaction-reconciliation', name: 'Кейс: Финтех сверка', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/hr-recruitment-automation', name: 'Кейс: HR-найм', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/manufacturing-edi-automation', name: 'Кейс: Производство и ЭДО', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/retail-inventory-automation', name: 'Кейс: Ритейл и остатки', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/sales-speech-analytics', name: 'Кейс: Продажи и аудио', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/service-center-ai-operator', name: 'Кейс: Сервисный центр', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/supply-chain-logistics', name: 'Кейс: Логистика и цепи', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/tender-procurement-automation', name: 'Кейс: Тендерные закупки', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/claims-dispute-automation', name: 'Кейс: Претензии и ТОРГ-2', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/reviews-reputation-automation', name: 'Кейс: Отзывы и SERM', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/auto-dealer-parts-automation', name: 'Кейс: СТО и подбор по VIN', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/ai-site-optimization-ecommerce', name: 'Кейс: GEO B2C-магазина', category: 'case', hasBreadcrumbs: true },
  { slug: 'cases/ai-site-optimization-contractor', name: 'Кейс: GEO подрядчика', category: 'case', hasBreadcrumbs: true },

  // Guides Hub & Articles (6)
  { slug: 'guides', name: 'Хаб: Гайды', category: 'guide-hub', hasBreadcrumbs: true },
  { slug: 'guides/1c-odata-integration', name: 'Гайд: 1С OData', category: 'guide', hasBreadcrumbs: true },
  { slug: 'guides/152-fz-on-premise-llm', name: 'Гайд: 152-ФЗ On-Premise', category: 'guide', hasBreadcrumbs: true },
  { slug: 'guides/diadoc-sbis-ai-ocr', name: 'Гайд: Диадок СБИС OCR', category: 'guide', hasBreadcrumbs: true },
  { slug: 'guides/roi-ai-automation-formula', name: 'Гайд: Формула ROI', category: 'guide', hasBreadcrumbs: true },
  { slug: 'guides/ai-agents-wb-ozon-vs-retail', name: 'Гайд: WB/Ozon vs ритейл', category: 'guide', hasBreadcrumbs: true },

  // Legal (1)
  { slug: 'privacy.html', path: '/privacy.html', file: 'privacy.html', name: 'Политика конфиденциальности (152-ФЗ)', category: 'legal', hasBreadcrumbs: false }
];

const ALL_PAGES = _RAW_PAGES.map(p => {
  const pagePath = p.path || (p.slug ? `/${p.slug}/` : '/');
  return {
    ...p,
    path: pagePath,
    file: p.file || (p.slug ? `${p.slug}/index.html` : 'index.html'),
    url: p.url || `https://ai-avtopilot.ru${pagePath}`
  };
});

module.exports = {
  DEVICES,
  ALL_PAGES
};
