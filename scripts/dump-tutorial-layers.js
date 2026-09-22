/**
 * Paste into the ConnectCarolina page console WHILE "Tutorial • Step 1 of 9" is visible.
 *
 * If CC uses iframes: run once in the top frame, then switch the console context
 * dropdown to each iframe and run again (or use the auto multi-frame probe below).
 *
 * Copy the full printed JSON back into chat.
 */
(() => {
  const SELECTORS = [
    '#thr-dashboard-welcome',
    '#thr-dashboard-tour-guide',
    '#thr-dashboard-tour-panel',
    '#thr-tracker-guide',
    '#thr-tracker-sync-panel',
    '#thr-class-search-tour-guide',
    '#thr-class-search-tour-panel',
    '#thr-dashboard-launcher',
    '#thr-toast-global',
    '.thr-tracker-guide__spotlight',
    '.thr-tracker-guide__pulse',
    '.thr-tracker-guide__arrow',
    '.thr-dashboard-welcome__backdrop',
    '.thr-dashboard-welcome__dialog',
  ];

  const describeEl = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const text = (el.innerText || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);

    const centerX = r.left + r.width / 2;
    const centerY = r.top + r.height / 2;
    let under = null;
    try {
      // Temporarily hide this el so elementFromPoint sees what's beneath the overlay chrome
      const prev = el.style.pointerEvents;
      el.style.pointerEvents = 'none';
      const hit = document.elementFromPoint(centerX, centerY);
      el.style.pointerEvents = prev;
      if (hit) {
        under = {
          tag: hit.tagName,
          id: hit.id || '',
          className: String(hit.className || '').slice(0, 120),
          text: (hit.innerText || hit.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        };
      }
    } catch (_) {}

    return {
      tag: el.tagName,
      id: el.id || '',
      className: String(el.className || '').slice(0, 160),
      display: cs.display,
      visibility: cs.visibility,
      opacity: cs.opacity,
      position: cs.position,
      zIndex: cs.zIndex,
      pointerEvents: cs.pointerEvents,
      boxShadow: cs.boxShadow === 'none' ? 'none' : cs.boxShadow.slice(0, 120),
      background: cs.backgroundColor,
      border: cs.border,
      rect: {
        top: Math.round(r.top),
        left: Math.round(r.left),
        width: Math.round(r.width),
        height: Math.round(r.height),
        bottom: Math.round(r.bottom),
        right: Math.round(r.right),
      },
      inViewport:
        r.bottom > 0 &&
        r.right > 0 &&
        r.top < innerHeight &&
        r.left < innerWidth,
      text,
      childCount: el.children.length,
      parentId: el.parentElement?.id || '',
      parentTag: el.parentElement?.tagName || '',
      elementUnderCenter: under,
    };
  };

  const roots = [];
  const seen = new Set();
  for (const sel of SELECTORS) {
    document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      roots.push({ selectorMatched: sel, ...describeEl(el) });
    });
  }

  // Any other thr-* fixed overlays we might have missed
  document.querySelectorAll('[id^="thr-"], [class*="thr-tracker-guide"], [class*="thr-dashboard-tour"]').forEach((el) => {
    if (seen.has(el)) return;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    seen.add(el);
    roots.push({ selectorMatched: 'scan:fixed-thr', ...describeEl(el) });
  });

  // Academics candidates (what step 1 tries to spotlight)
  const academicsHits = [];
  document.querySelectorAll('a, button, [role="button"], span, div').forEach((el) => {
    const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/^Academics$/i.test(t) && !/\bAcademics\b/i.test(t)) return;
    if (t.length > 40) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    academicsHits.push({
      tag: el.tagName,
      id: el.id || '',
      className: String(el.className || '').slice(0, 100),
      text: t.slice(0, 60),
      rect: {
        top: Math.round(r.top),
        left: Math.round(r.left),
        width: Math.round(r.width),
        height: Math.round(r.height),
      },
      inSidebarRail: r.left <= Math.min(innerWidth * 0.35, 380),
    });
  });

  const report = {
    href: location.href,
    frame: window === top ? 'top' : 'iframe',
    frameName: window.name || '',
    viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
    bodyClasses: document.body.className,
    htmlClasses: document.documentElement.className,
    thrOverlayCount: roots.length,
    overlays: roots.sort((a, b) => {
      const az = Number(a.zIndex) || 0;
      const bz = Number(b.zIndex) || 0;
      return bz - az;
    }),
    academicsCandidates: academicsHits
      .sort((a, b) => a.rect.left - b.rect.left || a.rect.top - b.rect.top)
      .slice(0, 25),
  };

  // Storage (may fail in page context without extension bridge — try anyway)
  const finish = (storage) => {
    report.storage = storage;
    console.clear();
    console.log('%cTHR tutorial layer dump', 'font-weight:bold;font-size:14px');
    console.log(report);
    console.log('%cCopy this object:', 'font-weight:bold');
    console.log(JSON.stringify(report, null, 2));
    try {
      copy(JSON.stringify(report, null, 2));
      console.log('%cCopied JSON to clipboard', 'color:green');
    } catch (_) {
      console.log('Clipboard copy unavailable — select the JSON above and copy manually.');
    }
    return report;
  };

  if (typeof chrome !== 'undefined' && chrome.storage?.local?.get) {
    chrome.storage.local.get(
      [
        'thr_feature_tutorial_step',
        'thr_feature_tutorial_closed',
        'thr_missing_requirements',
        'thr_tracker_status',
      ],
      (data) => finish({ chromeStorageLocal: data || null })
    );
  } else {
    // Fallback: localStorage keys the extension sometimes mirrors
    const keys = [
      'thr_feature_tutorial_step',
      'thr_feature_tutorial_closed',
    ];
    const local = {};
    keys.forEach((k) => {
      try {
        local[k] = localStorage.getItem(k);
      } catch (_) {
        local[k] = null;
      }
    });
    finish({ note: 'chrome.storage unavailable in this console context', localStorage: local });
  }
})();
