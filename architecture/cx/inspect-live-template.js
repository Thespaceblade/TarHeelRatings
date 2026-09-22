() => {
  const LIVE_META = { slug: 'SHOPPING_CART_PLACEHOLDER', dumpKind: 'live-dom' };

  const PII_KEYS = new Set([
    'student_id', 'student_name', 'student_avatar_initials', 'emplid',
    'email', 'phone', 'pin', 'ssn', 'national_id'
  ]);

  function scrub(value, depth = 0) {
    if (value == null) return value;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'function') return '[Function]';
    if (depth > 4) return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
    if (Array.isArray(value)) return value.slice(0, 25).map((v) => scrub(v, depth + 1));
    if (typeof value === 'object') {
      if (value.$$typeof) return '[ReactElement]';
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (PII_KEYS.has(k.toLowerCase()) || /student_?id|emplid|ssn|national_id/i.test(k)) {
          out[k] = '[REDACTED]';
          continue;
        }
        out[k] = scrub(v, depth + 1);
      }
      return out;
    }
    return String(value);
  }

  function findFiber(node) {
    if (!node) return null;
    for (const k of Object.keys(node)) {
      if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) return node[k];
    }
    return null;
  }

  function fiberName(fiber) {
    if (!fiber?.type) return null;
    const t = fiber.type;
    if (typeof t === 'string') return t;
    return t.displayName || t.name || t.render?.displayName || t.render?.name || null;
  }

  function collectReactNames(limit = 80) {
    const names = new Set();
    let fiber = null;
    const all = document.body?.querySelectorAll('*') || [];
    for (let i = 0; i < Math.min(all.length, 3000); i++) {
      fiber = findFiber(all[i]);
      if (fiber) break;
    }
    let root = fiber;
    while (root?.return) root = root.return;

    function walk(f, depth) {
      if (!f || depth > 14 || names.size >= limit) return;
      const n = fiberName(f);
      if (n && n !== 'Anonymous') names.add(n);
      walk(f.child, depth + 1);
      walk(f.sibling, depth);
    }
    if (root) walk(root, 0);
    return [...names];
  }

  function classPrefixHist(limit = 30) {
    const counts = {};
    document.querySelectorAll('[class]').forEach((el) => {
      String(el.className).split(/\s+/).forEach((c) => {
        if (!c || c.includes('SVG') || c === '[object') return;
        const p = c.includes('Mui') ? c.split('-').slice(0, 2).join('-') : c.split('-').slice(0, 2).join('-');
        counts[p] = (counts[p] || 0) + 1;
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit);
  }

  const frames = [...document.querySelectorAll('iframe')].map((f, i) => ({
    i,
    id: f.id || null,
    name: f.name || null,
    title: f.title || null,
    src: f.src || null,
    w: f.offsetWidth,
    h: f.offsetHeight,
  }));

  const scripts = [...document.scripts].map((s) => s.src).filter(Boolean);
  const css = [...document.querySelectorAll('link[rel~="stylesheet"]')].map((l) => l.href);

  const grids = [...document.querySelectorAll('[role="grid"], [role="treegrid"], [role="table"], [aria-label]')].slice(0, 40).map((el) => ({
    tag: el.tagName,
    role: el.getAttribute('role'),
    ariaLabel: el.getAttribute('aria-label'),
    id: el.id || null,
    classes: String(el.className).slice(0, 160),
    rows: el.querySelectorAll('[role="row"], tr').length,
    cells: el.querySelectorAll('[role="gridcell"], [role="cell"], td').length,
  }));

  const headings = [...document.querySelectorAll('h1,h2,h3,[role="heading"]')]
    .map((el) => (el.innerText || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 30);

  const landmarks = [...document.querySelectorAll('main, nav, banner, [role="main"], [role="navigation"], [role="banner"], region')]
    .slice(0, 30)
    .map((el) => ({
      tag: el.tagName,
      role: el.getAttribute('role'),
      aria: el.getAttribute('aria-label'),
      id: el.id || null,
    }));

  const buttons = [...document.querySelectorAll('button, [role="button"]')]
    .map((el) => (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 40);

  const inputs = [...document.querySelectorAll('input, select, textarea, [role="combobox"], [role="searchbox"]')]
    .slice(0, 40)
    .map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type'),
      role: el.getAttribute('role'),
      id: el.id || null,
      name: el.getAttribute('name'),
      aria: el.getAttribute('aria-label') || el.getAttribute('placeholder'),
      disabled: !!el.disabled,
    }));

  // HighPoint bootstrap (scrubbed)
  let highpoint = null;
  try {
    if (window.highpoint) {
      highpoint = scrub({
        keys: Object.keys(window.highpoint),
        appTitle: window.highpoint.appTitle,
        term: window.highpoint.term,
        term_descr: window.highpoint.term_descr,
        institution: window.highpoint.institution,
        acad_career: window.highpoint.acad_career,
        urls: window.highpoint.urls,
        branding: window.highpoint.branding
          ? {
              primaryColor: window.highpoint.branding.primaryColor,
              primaryAlt: window.highpoint.branding.primaryAlt,
              sansSerifFont: window.highpoint.branding.sansSerifFont,
              serifFont: window.highpoint.branding.serifFont,
            }
          : null,
        shopping_cart_keys: window.highpoint.shopping_cart
          ? Object.keys(window.highpoint.shopping_cart)
          : null,
        featureFlags: {
          isGuest: window.highpoint.isGuest,
          isStaff: window.highpoint.isStaff,
          wish_list_enabled: window.highpoint.wish_list_enabled,
          showViewDeadlines: window.highpoint.showViewDeadlines,
        },
      });
    }
  } catch (e) {
    highpoint = { error: String(e) };
  }

  // Enrollment_Classes fiber sample if present
  let enrollmentFiber = null;
  const enrollGrid = document.querySelector('[aria-label="Enrollment_Classes"]');
  if (enrollGrid) {
    let f = findFiber(enrollGrid);
    for (let i = 0; i < 30 && f; i++) {
      const p = f.memoizedProps;
      if (p?.title === 'Enrollment_Classes' && Array.isArray(p.data)) {
        enrollmentFiber = {
          dataLen: p.data.length,
          sort: p.sort || null,
          rowKeys: p.data[0] ? Object.keys(p.data[0]) : [],
          classInfoKeys: p.data[0]?.classInfoData ? Object.keys(p.data[0].classInfoData) : [],
          sampleClassInfo: p.data[0]?.classInfoData ? scrub(p.data[0].classInfoData) : null,
          columns: (p.columns || []).map((c) => ({
            header: typeof c.header === 'string' ? c.header : '[ReactElement]',
            xs: c.xs,
            sortIndex: c.sortIndex || null,
            sortable: c.sortable,
          })),
        };
        break;
      }
      f = f.return;
    }
  }

  const hcxBundle = scripts.find((s) => /H_CX_[A-Z0-9_]+_JS/.test(s)) || null;
  const vendorBundle = scripts.find((s) => /H_CX_VENDOR/.test(s)) || null;

  const dump = {
    capturedAt: new Date().toISOString(),
    href: location.href,
    origin: location.origin,
    title: document.title,
    readyState: document.readyState,
    htmlId: document.documentElement.id || null,
    htmlClasses: document.documentElement.className || null,
    bodyClasses: document.body?.className || null,
    pageKind: {
      isIScript: /WEBLIB_|IScript_/.test(location.href),
      isClassicGBL: /\.GBL/.test(location.href),
      isPspShell: /\/psp\//.test(location.pathname),
      isPscContent: /\/psc\//.test(location.pathname),
      hasMainIframe: !!document.getElementById('main_iframe'),
      hasHighpoint: !!window.highpoint,
      hasReactFiber: collectReactNames(1).length > 0 || !!findFiber(document.body),
    },
    frames,
    scripts,
    css,
    hcxBundle,
    vendorBundle,
    reactComponentNames: collectReactNames(100),
    topClassPrefixes: classPrefixHist(35),
    headings,
    landmarks,
    grids,
    buttons,
    inputs,
    highpoint,
    enrollmentFiber,
    textSample: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 800),
  };
  dump.meta = LIVE_META;
  dump.loadedScripts = performance.getEntriesByType('resource')
    .filter(e => /\.js(\?|$)/.test(e.name))
    .map(e => e.name);
  dump.hcxBundle = dump.loadedScripts.find(s => /H_CX_[A-Z0-9_]+_JS/.test(s)) || dump.hcxBundle;
  dump.vendorBundle = dump.loadedScripts.find(s => /VENDOR/.test(s)) || dump.vendorBundle;
  return dump;
}