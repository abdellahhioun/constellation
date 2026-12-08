(() => {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };

  const intersects = (a, b) => {
    if (!a || !b) return false;
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.left < rb.right && ra.right > rb.left && ra.top < rb.bottom && ra.bottom > rb.top;
  };

  const overflowing = [...document.querySelectorAll('body *')]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
    })
    .slice(0, 8)
    .map((el) => `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').slice(0, 2).join('.')} right=${Math.round(el.getBoundingClientRect().right)}`);

  const clipped = [...document.querySelectorAll('h1,h2,h3,p,span,dd,dt,button,li,a')]
    .filter((el) => el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0)
    .slice(0, 8)
    .map((el) => `${(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)} (${el.scrollWidth}>${el.clientWidth})`);

  const panel = document.querySelector('section[aria-labelledby="today-heading"]');
  const editorial = document.querySelector('main section.rise-in') || document.querySelector('main section');
  const canvas = document.querySelector('canvas[data-testid="sky-canvas"]');

  return JSON.stringify(
    {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      document: {
        scrollW: document.documentElement.scrollWidth,
        scrollH: document.documentElement.scrollHeight,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      },
      fonts: {
        fraunces: document.fonts.check('16px "Fraunces Variable"'),
        inter: document.fonts.check('16px "Inter Variable"'),
      },
      headings: [...document.querySelectorAll('h1,h2')].map((h) => h.textContent.trim()),
      panel: rect(panel),
      editorial: rect(editorial),
      nav: rect(document.querySelector('nav')),
      canvas: canvas ? { w: canvas.width, h: canvas.height, cssW: canvas.clientWidth, cssH: canvas.clientHeight } : null,
      editorialOverlapsPanel: intersects(editorial, panel),
      overflowing,
      clipped,
      counts: {
        heatmapCells: document.querySelectorAll('[role="gridcell"]').length,
        trendCharts: document.querySelectorAll('[role="img"]').length,
        habitRows: document.querySelectorAll('ul[aria-label="Today\'s habits"] > li').length,
        buttons: document.querySelectorAll('button').length,
      },
    },
    null,
    1,
  );
})()
