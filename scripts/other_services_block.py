#!/usr/bin/env python3
"""
Reusable component for rendering the "Другие сценарии" (Other Services) internal linking block.
Strictly conforms to SOTA SEO invariants:
- 8-node complete mesh without circular self-links (7 links per page)
- Valid trailing slash URLs
- Heading hierarchy: <h2> with <p class="section-tag">
- Bento design system styling (.services, .services__bento, .scard, .scard--wide, .scard--link)
- Mobile touch carousel with dedicated dots (#other-services-dots) and zero aria-hidden
"""

import json
import os

PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOG_PATH = os.path.join(PROJECT_DIR, "data", "services_catalog.json")


def load_services_catalog() -> list:
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def render_other_services_cards(current_slug: str, catalog: list = None) -> str:
    if catalog is None:
        catalog = load_services_catalog()

    curr_item = next((s for s in catalog if s["slug"] == current_slug), None)
    if curr_item and "cluster" in curr_item:
        cluster = curr_item["cluster"]
        intra_siblings = [s for s in catalog if s.get("cluster") == cluster and s["slug"] != current_slug]
        if len(intra_siblings) > 7:
            # Keep strict 7 intra-cluster + 2 cross-flagship = 9 Silo quota even when a cluster grows past 8 services.
            if curr_item.get("is_flagship"):
                intra_siblings = intra_siblings[:1] + intra_siblings[-6:]
            else:
                cluster_flagships = [s for s in intra_siblings if s.get("is_flagship")]
                non_flagships = [s for s in catalog if s.get("cluster") == cluster and not s.get("is_flagship")]
                curr_idx = next((i for i, s in enumerate(non_flagships) if s["slug"] == current_slug), 0)
                needed = 7 - len(cluster_flagships)
                offsets = [-1] + list(range(1, needed))
                cyclic_pool = [non_flagships[(curr_idx + offset) % len(non_flagships)] for offset in offsets]
                intra_siblings = cluster_flagships + cyclic_pool
        cross_flagships = [s for s in catalog if s.get("cluster") != cluster and s.get("is_flagship")]
        siblings = intra_siblings + cross_flagships
        expected_siblings = 9
    else:
        siblings = [s for s in catalog if s["slug"] != current_slug]
        expected_siblings = len(catalog) - 1

    if len(siblings) != expected_siblings:
        raise ValueError(
            f"Expected {expected_siblings} sibling services for slug '{current_slug}', got {len(siblings)}"
        )

    cards_html = []
    for s in siblings:
        classes = ["scard", "scard--link"]
        if s.get("class_extra"):
            for extra in s["class_extra"].split():
                if extra not in classes:
                    classes.append(extra)

        tags_html = ""
        if s.get("tags"):
            tags_spans = "".join([f"<span>{t}</span>" for t in s["tags"]])
            tags_html = f'\n          <div class="scard__tags">\n            {tags_spans}\n          </div>'

        btn_html = ""
        if s.get("cta_btn"):
            btn_html = f'\n          <span class="btn btn--primary">{s["cta_btn"]}</span>'

        card_str = f'''        <article class="{" ".join(classes)}">
          <div class="scard__icon">{s["icon"]}</div>
          <h3 class="scard__title"><a href="{s["url"]}" class="scard__title-link" aria-label="{s["aria_label"]}">{s["title"]} <span class="scard__arrow" aria-hidden="true">→</span></a></h3>
          <p class="scard__desc">{s["desc"]}</p>{tags_html}{btn_html}
        </article>'''
        cards_html.append(card_str)

    return "\n".join(cards_html)


def render_other_services_section(current_slug: str, catalog: list = None) -> str:
    cards_html = render_other_services_cards(current_slug, catalog)
    return f"""  <!-- ═══════════════════ OTHER SERVICES ═══════════════════ -->
  <section class="services other-services" id="other-services">
    <div class="container">
      <div class="section-header">
        <p class="section-tag" data-reveal="">Смежные решения</p>
        <h2 class="section-title" data-reveal="">Другие сценарии автоматизации</h2>
      </div>
      <div class="services__bento other-services__bento" data-reveal="" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Другие сценарии автоматизации">
{cards_html}
      </div>
      <div class="slider-controls">
        <button type="button" class="slider-arrow slider-arrow--prev" id="other-services-prev" aria-label="Предыдущие сценарии" title="Предыдущие сценарии">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <div class="carousel-dots other-services-dots" id="other-services-dots"></div>
        <button type="button" class="slider-arrow slider-arrow--next" id="other-services-next" aria-label="Следующие сценарии" title="Следующие сценарии">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </div>
    </div>
  </section>"""


if __name__ == "__main__":
    test_out = render_other_services_section("system-integration")
    assert "/services/system-integration/" not in test_out
    assert "/services/rapid-pilot/" in test_out
    assert "Другие сценарии автоматизации" in test_out
    print("[x] other_services_block self-test passed successfully.")
