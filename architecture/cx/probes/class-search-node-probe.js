// Paste on Class Search *with results visible* (main-world console).
// Goal: reveal the exact DOM path around an instructor name so we can confirm
// the label-anchored selector strategy used by the extension fix.
//
// It looks for the literal "Instructor" label inside result cards and reports
// the label element, its value element, and a short ancestor chain.
(() => {
  const directTextOf = (el) => {
    let s = '';
    el.childNodes.forEach((n) => { if (n.nodeType === 3) s += n.textContent; });
    return s.replace(/\s+/g, ' ').trim();
  };
  const visibleTextOf = (el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll('.sr-only, [aria-hidden="true"]').forEach((x) => x.remove());
    return (c.textContent || '').replace(/\s+/g, ' ').trim();
  };
  const describe = (el) => el ? {
    tag: el.tagName,
    id: el.id || null,
    className: (typeof el.className === 'string' ? el.className : '') || null,
    role: el.getAttribute && el.getAttribute('role'),
    directText: directTextOf(el).slice(0, 80),
    visibleText: visibleTextOf(el).slice(0, 80),
    childCount: el.children ? el.children.length : 0,
  } : null;
  const ancestry = (el, n = 5) => {
    const out = [];
    let cur = el;
    for (let i = 0; i < n && cur; i++) { out.push(describe(cur)); cur = cur.parentElement; }
    return out;
  };

  const cards = [...document.querySelectorAll('[class*="MuiCard-root"]')];
  const samples = [];
  for (const card of cards) {
    if (samples.length >= 4) break;
    const els = card.querySelectorAll('span, p, div, dt, strong, small, li');
    for (const el of els) {
      const direct = directTextOf(el);
      if (!/^instructors?\b/i.test(direct)) continue;
      const afterColon = direct.replace(/^instructors?\s*:?\s*/i, '').trim();
      const nextSib = (() => {
        let s = el.nextElementSibling;
        while (s) { if (visibleTextOf(s)) return s; s = s.nextElementSibling; }
        return null;
      })();
      samples.push({
        cardClass: (typeof card.className === 'string' ? card.className : '').slice(0, 60),
        label: describe(el),
        inlineValueAfterColon: afterColon || null,
        nextValueSibling: describe(nextSib),
        labelAncestry: ancestry(el, 5),
      });
      break;
    }
  }

  return {
    capturedAt: new Date().toISOString(),
    href: location.href,
    cardCount: cards.length,
    sampleCount: samples.length,
    samples,
  };
})();
