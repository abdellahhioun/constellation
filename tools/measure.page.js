(() => {
  const round = (n) => Math.round(n);
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: round(r.x), y: round(r.y), w: round(r.width), h: round(r.height), bottom: round(r.bottom) };
  };
  const style = (el, props) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
  };
  const overlap = (a, b) => {
    if (!a || !b) return false;
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.left < rb.right && ra.right > rb.left && ra.top < rb.bottom && ra.bottom > rb.top;
  };

  const header = document.querySelector('header');
  const hero = document.querySelector('h2');
  const panel = document.querySelector('[role="region"]');
  const stats = document.querySelector('dl');
  const headings = [...document.querySelectorAll('h1,h2,h3')].map((h) => h.textContent?.trim());
  const rows = document.querySelectorAll('[role="region"] button[aria-pressed]').length;
  const smallTargets = [...document.querySelectorAll('button, a')]
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24), w: round(r.width), h: round(r.height) };
    })
    .filter((t) => t.h > 0 && t.h < 40);

  const overflowers = [...document.querySelectorAll('*')]
    .filter((el) => el.scrollWidth - el.clientWidth > 2 && el.clientWidth > 0)
    .slice(0, 6)
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ${el.scrollWidth}>${el.clientWidth}`);

  return {
    viewport: { w: innerWidth, h: innerHeight },
    doc: {
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    },
    headingTexts: headings,
    rects: {
      header: box(header),
      hero: box(hero),
      stats: box(stats),
      panel: box(panel),
    },
    overlapHeroPanel: overlap(hero, panel),
    panelBelowFold: panel ? panel.getBoundingClientRect().bottom > innerHeight + 1 : null,
    rows,
    smallTargets: smallTargets.slice(0, 8),
    overflowers,
    styles: {
      hero: style(hero, ['font-family', 'font-size', 'line-height', 'letter-spacing', 'color']),
      label: style(document.querySelector('.label'), ['font-family', 'font-size', 'letter-spacing', 'color']),
      body: style(document.body, ['background-color', 'color', 'font-family']),
      panelBg: style(panel, ['background-image', 'border-color', 'backdrop-filter']),
    },
    panelText: panel?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 320) ?? null,
    route: location.hash,
  };
})();
