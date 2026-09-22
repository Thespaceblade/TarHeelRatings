// Paste on Class Search *with results visible*.
// Answers: where are instructors, and is TarHeelRatings injecting badges?
(() => {
  const classic = [...document.querySelectorAll('td[id$="_INSTRUCTOR"] span[title]')].map((s) => ({
    title: s.getAttribute('title'),
    text: (s.textContent || '').trim().slice(0, 80),
  }));

  const cartCells = [...document.querySelectorAll(
    'div[aria-label="Enrollment_Classes"] div[role="row"] div[role="gridcell"]:nth-child(6) span'
  )].map((s) => (s.getAttribute('title') || s.textContent || '').trim().slice(0, 80));

  // Heuristic: labels / text that look like instructor rows in CX cards
  const labelHits = [];
  document.querySelectorAll('div, span, p, dt, th, td').forEach((el) => {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 40) return;
    if (/^instructors?$/i.test(t) || /^instructor\(s\)$/i.test(t)) {
      const parent = el.closest('.cx-MuiCard, [class*="MuiCard"], [class*="class"]') || el.parentElement;
      const nearby = (parent?.innerText || el.parentElement?.innerText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200);
      labelHits.push({ label: t, nearby });
    }
  });

  // Unique-ish person-name-looking strings near "Instructor"
  const nameLike = [];
  const re = /Instructor[s]?:\s*([A-Za-z][A-Za-z.'\-]+(?:\s+[A-Za-z][A-Za-z.'\-]+){1,3})/gi;
  const body = (document.body?.innerText || '').slice(0, 50000);
  let m;
  while ((m = re.exec(body)) && nameLike.length < 20) {
    nameLike.push(m[1]);
  }

  const thr = {
    badges: document.querySelectorAll('.thr-professor').length,
    links: document.querySelectorAll('a.thr-link').length,
    multi: document.querySelectorAll('.thr-multi-wrapper').length,
    sample: [...document.querySelectorAll('.thr-professor')].slice(0, 5).map((el) =>
      (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100)
    ),
  };

  const cards = [...document.querySelectorAll('.cx-MuiCard-root, [class*="MuiCard-root"]')].slice(0, 3).map((card) => {
    const text = (card.innerText || '').replace(/\s+/g, ' ').trim();
    return {
      heading: (card.querySelector('h1,h2,h3,h4,[class*="MuiCardHeader"]')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      hasInstructorWord: /instructor/i.test(text),
      textSlice: text.slice(0, 400),
    };
  });

  return {
    capturedAt: new Date().toISOString(),
    href: location.href,
    title: document.title,
    thrReskin: document.body.classList.contains('thr-reskin'),
    classicInstructorCount: classic.length,
    classicSample: classic.slice(0, 5),
    cartSelectorCount: cartCells.length,
    cartSample: cartCells.slice(0, 5),
    instructorLabelHits: labelHits.slice(0, 10),
    instructorNameRegexHits: [...new Set(nameLike)].slice(0, 15),
    thr,
    sampleCards: cards,
    iframeCount: document.querySelectorAll('iframe').length,
  };
})();
