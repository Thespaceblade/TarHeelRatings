/* ── TarHeelRatings – reskin.js ── */
/* Reskins the Shopping Cart content area with a card/list toggle. */

(function () {
    'use strict';

    const VIEW_STORAGE_KEY = 'thrShoppingCartView';
    const FEATURE_TUTORIAL_STORAGE_KEY = 'thr_feature_tutorial_step';
    const FEATURE_TUTORIAL_CLOSED_STORAGE_KEY = 'thr_feature_tutorial_closed';
    const CLASS_SEARCH_TUTORIAL_TOGGLE_STEP = 'class_search_tracker_toggle';
    const CLASS_SEARCH_TUTORIAL_ACTION_STEP = 'class_search_requirement_action';
    const CLASS_SEARCH_TUTORIAL_PLAN_STEP = 'class_search_plan_section';
    const CLASS_SEARCH_TUTORIAL_CALENDAR_STEP = 'class_search_open_calendar';
    const CLASS_SEARCH_TUTORIAL_COMPLETE_STEP = 'class_search_tutorial_complete';
    const CLASS_SEARCH_TRACKER_CONTAINER_ID = 'thr-tracker-container';
    const CLASS_SEARCH_TRACKER_SIDEBAR_ID = 'thr-tracker-sidebar';
    const CLASS_SEARCH_TRACKER_LAUNCHER_ID = 'thr-class-search-launcher';
    const CLASS_SEARCH_CALENDAR_LAUNCHER_ID = 'thr-class-search-calendar-launcher';
    const CALENDAR_MODAL_ID = 'thr-calendar-modal';
    const SHOPPING_CART_URL = 'https://cs.cc.unc.edu/psc/campus/EMPLOYEE/SA/s/WEBLIB_HCX_EN.H_SHOPPING_CART.FieldFormula.IScript_Main';
    const TRACKER_TABS = ['tracker', 'sections', 'cart'];

    function loadViewPreference() {
        try { return localStorage.getItem(VIEW_STORAGE_KEY) || 'list'; }
        catch (_) { return 'list'; }
    }

    function saveViewPreference(view) {
        try { localStorage.setItem(VIEW_STORAGE_KEY, view); }
        catch (_) { /* storage unavailable */ }
    }

    let currentView = loadViewPreference();
    let featureTutorialStep = '';
    let featureTutorialStepLoaded = false;
    let featureTutorialClosed = false;
    let classSearchTutorialRefreshFrame = 0;
    let classSearchTutorialCompletedAt = 0;
    let classSearchTrackerOpen = false;
    let classSearchTrackerPeek = false;
    let classSearchTrackerBusy = false;
    let classSearchTrackerMeta = {
        status: '',
        count: 0,
    };
    let classSearchTrackerContext = {};
    let classSearchMissingRequirements = [];
    let requirementRecordsByKey = new Map();
    let classSearchTrackerPeekTimer = 0;
    let classSearchTrackerBindingsReady = false;

    /* ── SVG icon strings ── */
    const S = 'stroke-linecap="round" stroke-linejoin="round"';
    const ICON = {
        calendar: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
        person: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
        warning: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
        info: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
        kebab: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`,
        chevronDown: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><polyline points="6 9 12 15 18 9"/></svg>`,
        search: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${S}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
        stop: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`,
    };

    const SUBJECT_AUTOCOMPLETE_LABEL_ALIASES = {
        AAAD: ["African, African-American, Diaspora Studies", "African, African American, and Diaspora Studies", "African African American and Diaspora Studies"],
        AERO: ["Aerospace Studies"],
        AMST: ["American Studies"],
        ANTH: ["Anthropology"],
        APPL: ["Applied Sciences"],
        ARAB: ["Arabic"],
        ARCH: ["Archaeology"],
        ARMY: ["Army"],
        ARTH: ["Art History"],
        ARTS: ["Studio Art"],
        ASIA: ["Asian Studies"],
        ASTR: ["Astronomy"],
        BBSP: ["Biological and Biomedical Sciences"],
        BCB: ["Bioinformatics and Computational Biology"],
        BCS: ["Bosnian-Croatian-Serbian"],
        BIOC: ["Biochemistry"],
        BIOL: ["Biology"],
        BIOS: ["Biostatistics"],
        BMME: ["Biomedical Engineering"],
        BUSI: ["Business Administration"],
        CATA: ["Catalan"],
        CBMC: ["Chemical Biology and Medicinal Chemistry"],
        CBPH: ["Cell Biology and Physiology"],
        CHEM: ["Chemistry"],
        CHIN: ["Chinese"],
        CHIP: ["Carolina Health Informatics Program"],
        CHWA: ["Chichewa"],
        CLAR: ["Classical Archaeology"],
        CLAS: ["Classics"],
        CLSC: ["Clinical Laboratory Science"],
        CMPL: ["Comparative Literature"],
        COMM: ["Communication Studies"],
        COMP: ["Computer Science"],
        CRMH: ["Clinical Rehabilitation and Mental Health Counseling", "Clinical Rehabilitation and Mental Health Counsel"],
        CZCH: ["Czech"],
        DATA: ["Data Science and Society"],
        DENG: ["Dental Graduate Course"],
        DHED: ["Dental Hygiene Education"],
        DHYG: ["Dental Hygiene"],
        DPET: ["Experimental Therapeutics"],
        DPMP: ["Pharmacoengineering and Molecular Pharmaceutics"],
        DPOP: ["Pharmacy Outcomes and Policy"],
        DRAM: ["Dramatic Art"],
        DTCH: ["Dutch"],
        ECON: ["Economics"],
        EDMX: ["Experienced Teacher Education"],
        EDUC: ["Education"],
        EMES: ["Earth, Marine, and Environmental Sciences"],
        ENDO: ["Endodontics"],
        ENEC: ["Environment and Ecology"],
        ENGL: ["English"],
        ENVR: ["Environmental Sciences and Engineering"],
        EPID: ["Epidemiology"],
        EURO: ["Contemporary European Studies"],
        EXPR: ["Experiential Pharmacy"],
        EXSS: ["Exercise and Sport Science"],
        FOLK: ["Folklore"],
        FREN: ["French"],
        GEOG: ["Geography"],
        GEOL: ["Geological Sciences"],
        GERM: ["German"],
        GLBL: ["Global Studies"],
        GNET: ["Genetics and Molecular Biology"],
        GOVT: ["Government"],
        GRAD: ["Graduate Studies"],
        GREK: ["Greek"],
        GSLL: ["Germanic and Slavic Languages and Literatures"],
        HBEH: ["Health Behavior"],
        HEBR: ["Hebrew"],
        HIST: ["History"],
        HMSC: ["Human Movement Science"],
        HNUR: ["Hindi-Urdu"],
        HPM: ["Health Policy and Management"],
        HUNG: ["Hungarian"],
        ICMU: ["Introduction to Clinical Medicine Undergraduate"],
        IDST: ["Interdisciplinary Studies"],
        INLS: ["Information and Library Science"],
        ITAL: ["Italian"],
        JAPN: ["Japanese"],
        JWST: ["Jewish Studies"],
        KOR: ["Korean"],
        LATN: ["Latin"],
        LAW: ["Law"],
        LFIT: ["Lifetime Fitness"],
        LGLA: ["Lingala Language"],
        LING: ["Linguistics"],
        LTAM: ["Latin American Studies"],
        MACD: ["Macedonian"],
        MASC: ["Marine Science"],
        MATH: ["Mathematics"],
        MCRO: ["Microbiology"],
        MEJO: ["Media and Journalism"],
        MHCH: ["Maternal and Child Health"],
        MNGT: ["Management and Society"],
        MPHR: ["Masters in Pharmaceutical Science"],
        MTSC: ["Material Science"],
        MUSC: ["Music"],
        NAVS: ["Naval Science"],
        NBIO: ["Neuroscience", "Neurobiology"],
        NDSS: ["Neurodiagnostics and Sleep Science"],
        NSCI: ["Neuroscience"],
        NURS: ["Nursing"],
        NUTR: ["Nutrition"],
        OCBM: ["Oral and Craniofacial Biomedicine"],
        OCCT: ["Occupational Therapy"],
        OCSC: ["Occupational Science"],
        OPER: ["Operative Dentistry"],
        ORAD: ["Oral Radiology"],
        ORPA: ["Oral Pathology"],
        ORTH: ["Orthodontics"],
        PACE: ["Practice Advancement and Clinical Education"],
        PASC: ["Physician Assistant Studies"],
        PATH: ["Pathology"],
        PDF: ["Download Page"],
        PEDO: ["Pediatric Dentistry"],
        PERI: ["Periodontology"],
        PHCO: ["Pharmacology"],
        PHCY: ["Pharmacy (non-Departmental)"],
        PHIL: ["Philosophy"],
        PHRS: ["Pharmaceutical Sciences"],
        PHYA: ["Physical Activities"],
        PHYS: ["Physics"],
        PLAN: ["City and Regional Planning"],
        PLCY: ["Public Policy"],
        PLSH: ["Polish"],
        POLI: ["Political Science"],
        PORT: ["Portuguese"],
        PROS: ["Prosthodontics"],
        PRSN: ["Persian"],
        PSYC: ["Psychology"],
        PUBA: ["Public Administration"],
        PUBH: ["Public Health"],
        PWAD: ["Peace, War, and Defense"],
        RADI: ["Radiologic Science"],
        RECR: ["Recreation and Leisure Studies"],
        RELI: ["Religious Studies"],
        ROML: ["Romance Languages"],
        RUSS: ["Russian"],
        SCLL: ["School of Civic Life and Leadership"],
        SLAV: ["Slavic Languages"],
        SOCI: ["Sociology"],
        SOWO: ["Social Work"],
        SPAN: ["Spanish"],
        SPCL: ["Experiential and Special Studies"],
        SPHG: ["School of Public Health General"],
        SPHS: ["Speech and Hearing Sciences"],
        STOR: ["Statistics and Operations Research", "Stats and Operations Research"],
        SWAH: ["Kiswahili", "Swahili"],
        TOXC: ["Toxicology"],
        TURK: ["Turkish"],
        UKRN: ["Ukrainian"],
        URES: ["Undergraduate Research"],
        VIET: ["Vietnamese"],
        WGST: ["Women's and Gender Studies", "Women and Gender Studies"],
        WOLO: ["Wolof Language"],
        YDSH: ["Yiddish"],
        YORU: ["Yoruba Language"],
    };


    /* ── Helpers ── */

    /*
     * Students normally see ConnectCarolina as an outer page (left menu) around a
     * TargetContent frame. The outer page repeats the frame's title but has none of its
     * content, so everything below belongs to the frame alone.
     */
    function isPortalShell() {
        if (window !== window.top) return false;
        return /\/psp\//.test(location.pathname) || !!document.querySelector('iframe[name="TargetContent"]');
    }

    function isShoppingCartPage() {
        return !isPortalShell() && !!(
            document.querySelector('[aria-label="Enrollment_Classes"]') ||
            document.title.includes('Shopping Cart')
        );
    }

    function isDashboardShellFrame() {
        return window === window.top && /H_DASHBOARD\.FieldFormula\.IScript_Main/i.test(location.href);
    }

    function hasClassSearchFormMarkers() {
        const markerCount = [
            findClassSearchFieldInputByToken('TERM'),
            findClassSearchFieldInputByToken('ACAD_CAREER'),
            findClassSearchFieldInputByToken('SUBJECT'),
            findClassSearchFieldInputByToken('CATALOG_NBR'),
            findClassSearchFieldInputByToken('SSR_CLSRCH_WRK_COURSE_ATTR'),
            findClassSearchFieldInputByToken('SSR_CLSRCH_WRK_COURSE_ATTR_VALUE'),
            findClassSearchSearchButton(),
        ].filter(Boolean).length;

        if (markerCount >= 2) return true;

        const labelHits = ['Term', 'Acad Career', 'Subject', 'Catalog Nbr', 'Course Attribute']
            .filter((label) => !!findInputByLabel(label))
            .length;

        return labelHits >= 2;
    }

    function isClassSearchPage() {
        if (isPortalShell()) return false;
        if (hasClassSearchFormMarkers()) return true;
        if (isDashboardShellFrame()) return false;

        if (document.title.includes('Class Search')) return true;
        const heading = document.querySelector('h1, h2, h3, .cx-MuiTypography-h1, .cx-MuiTypography-h2');
        if (heading && (heading.innerText || heading.textContent || '').includes('Class Search')) return true;

        return !!findClassSearchFieldInputByToken('INSTRUCTOR_NAME');
    }

    /**
     * Format days: "MoWeFr" → "MWF", "TuTh" → "TTh", "MoWeFrTuesday Friday" → "MWF"
     * ConnectCarolina uses codes like Mo, Tu, We, Th, Fr (sometimes with full names appended)
     */
    function formatDays(raw) {
        if (!raw) return 'TBA';
        // First strip any full day names that PeopleSoft appends
        let s = raw
            .replace(/Monday/gi, '')
            .replace(/Tuesday/gi, '')
            .replace(/Wednesday/gi, '')
            .replace(/Thursday/gi, '')
            .replace(/Friday/gi, '')
            .replace(/Saturday/gi, '')
            .replace(/Sunday/gi, '')
            .trim();

        if (!s) s = raw.trim();

        // Map two-letter codes to abbreviations
        const map = { Mo: 'M', Tu: 'T', We: 'W', Th: 'Th', Fr: 'F', Sa: 'Sa', Su: 'Su' };
        let result = '';
        let i = 0;
        while (i < s.length) {
            const two = s.substring(i, i + 2);
            if (map[two]) {
                result += map[two];
                i += 2;
            } else {
                i++;
            }
        }

        return result || raw.trim() || 'TBA';
    }

    /**
     * Derive capacity badge info: display text, hover title, and color class.
     * Returns { text, title, capClass }.
     */
    function getCapacityInfo(raw) {
        if (!raw) return { text: '', title: '', capClass: 'thr-cap-open' };
        const isClosed = /closed/i.test(raw);
        const m = raw.match(/(\d+)\s*[\/of]+\s*(\d+)/i);
        if (m) {
            // Show ConnectCarolina's own numbers without guessing what they count.
            const word = isClosed ? 'Closed' : (/wait\s*list/i.test(raw) ? 'Waitlist' : 'Open');
            const text = `${word} ${m[1]}/${m[2]}`;
            return { text, title: text, capClass: word === 'Open' ? 'thr-cap-open' : 'thr-cap-full' };
        }
        if (isClosed)
            return { text: 'Closed', title: 'Class is closed', capClass: 'thr-cap-full' };
        if (/open/i.test(raw))
            return { text: 'Open', title: 'Class is open', capClass: 'thr-cap-open' };
        return { text: raw.substring(0, 12), title: '', capClass: 'thr-cap-open' };
    }

    /**
     * Parse class info text into class code and section.
     * "BIOS 635\n001-LEC (11743)" → { code: "BIOS 635", section: "001-LEC (11743)" }
     * "COMP 211001-LEC (4987)" → { code: "COMP 211", section: "001-LEC (4987)" }
     */
    function parseClassInfo(raw) {
        const lines = raw.split('\n').map(s => s.trim()).filter(Boolean);
        if (lines.length >= 2) {
            return { code: lines[0], section: lines.slice(1).join(' ') };
        }
        // Single line — try to split at the section number pattern
        const m = raw.match(/^([A-Z]{2,5}\s+\d{2,3}[A-Z]?)\s*(\d{2}[0-9A-Z][A-Z]?-[A-Z]{2,4}.*)/)
            || raw.match(/^([A-Z]{2,5}\s+\d{3}[A-Z]?)\s*(.*)/);
        if (m) {
            return { code: m[1].trim(), section: m[2].trim() };
        }
        return { code: raw.trim(), section: '' };
    }

    /* ── View Toggle ── */

    function injectToggle() {
        if (document.querySelector('.thr-view-toggle')) return;

        const grid = document.querySelector('[aria-label="Enrollment_Classes"]');
        if (!grid) return;

        const searchInput = document.querySelector('input#search') ||
            document.querySelector('input[placeholder*="earch"]');
        const toolbar = searchInput
            ? searchInput.closest('[class*="Grid"], [class*="Toolbar"], [class*="toolbar"]')
            : null;

        const container = document.createElement('div');
        container.className = 'thr-view-toggle';
        container.setAttribute('role', 'group');
        container.setAttribute('aria-label', 'View mode');

        const isCard = currentView === 'card';
        container.innerHTML = `
            <button class="thr-toggle-btn${isCard ? ' thr-toggle-active' : ''}"
                    data-view="card" title="Card View" aria-label="Card View"
                    aria-pressed="${isCard}">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect x="0" y="0" width="7" height="7" rx="1.5"/><rect x="9" y="0" width="7" height="7" rx="1.5"/><rect x="0" y="9" width="7" height="7" rx="1.5"/><rect x="9" y="9" width="7" height="7" rx="1.5"/></svg>
            </button>
            <button class="thr-toggle-btn${isCard ? '' : ' thr-toggle-active'}"
                    data-view="list" title="List View" aria-label="List View"
                    aria-pressed="${!isCard}">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect x="0" y="1" width="16" height="3" rx="1"/><rect x="0" y="6.5" width="16" height="3" rx="1"/><rect x="0" y="12" width="16" height="3" rx="1"/></svg>
            </button>
        `;

        container.querySelectorAll('.thr-toggle-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const view = btn.dataset.view;
                if (view === currentView) return;
                currentView = view;
                saveViewPreference(view);
                container.querySelectorAll('.thr-toggle-btn').forEach(b => {
                    const active = b.dataset.view === view;
                    b.classList.toggle('thr-toggle-active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                switchView(view);
            });
        });

        if (toolbar) {
            toolbar.insertBefore(container, toolbar.firstChild);
        } else {
            grid.parentNode.insertBefore(container, grid);
        }
    }

    function switchView(view) {
        const grid = document.querySelector('[aria-label="Enrollment_Classes"]');
        const cardGrid = document.querySelector('.thr-card-grid');

        if (view === 'list') {
            document.querySelectorAll('[data-stolen-id]').forEach(el => {
                const id = el.dataset.stolenId;
                const proxy = document.getElementById(id);
                if (proxy) proxy.removeAttribute('id');
                el.id = id;
            });
            if (grid) {
                grid.style.display = '';
                grid.querySelectorAll('[role="row"]').forEach(r => r.style.display = '');
            }
            if (cardGrid) cardGrid.style.display = 'none';
        } else {
            if (grid) grid.style.display = 'none';
            if (cardGrid) {
                cardGrid.style.display = '';
            } else {
                waitForGridRows(buildCards);
            }
        }
    }

    /* ── Wait for data rows ── */

    function waitForGridRows(callback, maxAttempts) {
        let attempts = 0;
        const max = maxAttempts || 60;

        function check() {
            attempts++;
            const grid = document.querySelector('[aria-label="Enrollment_Classes"]');
            if (!grid) { if (attempts < max) setTimeout(check, 500); return; }

            const rows = grid.querySelectorAll('[role="row"]');
            const dataRows = Array.from(rows).filter((row, i) => {
                if (i === 0) return false;
                return row.querySelectorAll('[role="gridcell"], [role="rowheader"]').length >= 3;
            });

            if (dataRows.length > 0) callback(grid, rows, dataRows);
            else if (attempts < max) setTimeout(check, 500);
        }
        check();
    }

    /* ── Build Cards ── */

    /**
     * Build the instructor row for a card. Handles three cases:
     * 1. content.js already injected .thr-professor → clone it
     * 2. content.js hasn't finished yet → request RMP data ourselves
     * 3. No instructor data → show "Staff"
     */
    function buildInstructorRow(instructorCell) {
        const instrRow = document.createElement('div');
        instrRow.className = 'thr-card-instructor';
        instrRow.innerHTML = `<span class="thr-card-icon">${ICON.person}</span>`;

        if (!instructorCell) {
            instrRow.innerHTML += '<span>Staff</span>';
            return instrRow;
        }

        // Feature 1: The multi-instructor wrapper is present
        const thrMulti = instructorCell.querySelector('.thr-multi-wrapper');
        if (thrMulti) {
            const clone = thrMulti.cloneNode(true);
            instrRow.appendChild(clone);
            clone.querySelectorAll('.thr-professor').forEach(p => {
                p.addEventListener('mouseenter', () => {
                    const tip = p.querySelector('.thr-tooltip');
                    if (!tip) return;
                    const r = p.getBoundingClientRect();
                    tip.style.top = (r.bottom + 6) + 'px';
                    tip.style.left = r.left + 'px';
                    if (r.left + 260 > window.innerWidth)
                        tip.style.left = (window.innerWidth - 270) + 'px';
                    if (r.bottom + 200 > window.innerHeight)
                        tip.style.top = (r.top - 200) + 'px';
                });
            });
            return instrRow;
        }

        // Fallback for single legacy injection (if needed over edge cases)
        const thrProf = instructorCell.querySelector('.thr-professor');
        if (thrProf) {
            const clone = thrProf.cloneNode(true);
            instrRow.appendChild(clone);
            clone.addEventListener('mouseenter', () => {
                const tip = clone.querySelector('.thr-tooltip');
                if (!tip) return;
                const r = clone.getBoundingClientRect();
                tip.style.top = (r.bottom + 6) + 'px';
                tip.style.left = r.left + 'px';
                if (r.left + 260 > window.innerWidth)
                    tip.style.left = (window.innerWidth - 270) + 'px';
                if (r.bottom + 200 > window.innerHeight)
                    tip.style.top = (r.top - 200) + 'px';
            });
            return instrRow;
        }

        const origSpan = instructorCell.querySelector('span[title]')
            || instructorCell.querySelector('span');
        const rawName = origSpan
            ? (origSpan.getAttribute('title') || origSpan.textContent).trim()
            : '';

        if (!rawName || rawName.toLowerCase() === 'staff' || rawName.toLowerCase() === 'tba') {
            instrRow.innerHTML += `<span>${escapeHtml(rawName || 'Staff')}</span>`;
            return instrRow;
        }

        if (typeof parseInstructors === 'function') {
            const parsedList = parseInstructors(rawName);
            if (parsedList && parsedList.length > 0) {
                const multiWrap = document.createElement('div');
                multiWrap.className = 'thr-multi-wrapper';

                parsedList.forEach((parsed, i) => {
                    const wrapper = document.createElement('div');
                    wrapper.textContent = parsed.display;
                    wrapper.style.fontSize = 'inherit';
                    multiWrap.appendChild(wrapper);

                    try {
                        safeRuntimeSendMessage({ professorName: parsed.search }, (resp, error) => {
                            if (error) return;
                            if (resp && resp.success) {
                                injectOverview(wrapper, resp.data, parsed.display);
                            } else {
                                injectNotFound(wrapper, parsed.display, resp?.unavailable ? RMP_UNAVAILABLE_MESSAGE : undefined);
                            }
                        });
                    } catch (_) { }
                });

                instrRow.appendChild(multiWrap);
                return instrRow;
            }
        }

        instrRow.innerHTML += `<span>${escapeHtml(rawName)}</span>`;
        return instrRow;
    }

    /**
     * Scan a row for warning/error/info messages beyond the core data cells.
     * Returns an array of { text, level, icon } objects.
     */
    function collectRowMessages(row, cells) {
        const messages = [];
        const seen = new Set();

        function addMsg(text, level) {
            const t = text.trim();
            if (!t || t.length < 3 || seen.has(t)) return;
            seen.add(t);
            messages.push({
                text: t.length > 100 ? t.substring(0, 97) + '…' : t,
                level,
                icon: level === 'error' || level === 'warning' ? ICON.warning : ICON.info,
            });
        }

        for (let i = 8; i < cells.length; i++) {
            const cell = cells[i];
            if (!cell) continue;
            const text = cell.textContent.trim();
            if (!text || cell.querySelector('input[type="checkbox"]')) continue;

            let level = '';
            const html = cell.innerHTML.toLowerCase();
            if (/error|closed|denied|conflict|prerequisite|restriction/i.test(text) ||
                /color\s*:\s*(red|#[ef]00|#dc|#f44)/i.test(html)) {
                level = 'error';
            } else if (/warning|wait\s*list|permission|consent|reserve/i.test(text) ||
                /color\s*:\s*(orange|#f[a-f]9|#d97|yellow)/i.test(html)) {
                level = 'warning';
            }
            addMsg(text, level);
        }

        row.querySelectorAll('[class*="error"], [class*="warning"], [class*="message"], [class*="alert"], [class*="info-msg"]').forEach(el => {
            const isErr = /error|denied/i.test(el.className) || /error|denied/i.test(el.textContent);
            addMsg(el.textContent, isErr ? 'error' : 'warning');
        });

        return messages;
    }

    /**
     * Scan a row for action links/buttons outside the core data cells (0–7).
     * Returns an array of cloned DOM nodes wired to trigger the original action.
     */
    function collectRowActions(row, cells) {
        const actions = [];
        const handled = new Set();
        const knownCells = new Set();
        for (let i = 0; i <= 7 && i < cells.length; i++) {
            if (cells[i]) knownCells.add(cells[i]);
        }

        function isInKnownCell(el) {
            for (const c of knownCells) { if (c.contains(el)) return true; }
            return false;
        }

        row.querySelectorAll('a[href]').forEach(link => {
            if (link.closest('.thr-professor') || isInKnownCell(link)) return;
            let text = link.textContent.trim();
            if (/^additional actions for/i.test(text)) {
                text = 'Additional Actions';
            }
            if (!text || handled.has(text.toLowerCase())) return;
            const a = document.createElement('a');
            a.textContent = text;
            a.href = link.href;
            a.target = link.target || '_self';
            a.title = link.title || text;
            if (link.id) {
                a.id = link.id;
                link.removeAttribute('id');
                link.dataset.stolenId = a.id;
            }
            handled.add(text.toLowerCase());
            actions.push(a);
        });

        row.querySelectorAll('button').forEach(btn => {
            if (isInKnownCell(btn)) return;
            let text = btn.textContent.trim();
            if (/^additional actions for/i.test(text)) {
                text = 'Additional Actions';
            }
            if (!text || handled.has(text.toLowerCase())) return;
            const b = document.createElement('button');
            b.textContent = text;
            b.title = btn.title || text;
            if (btn.id) {
                b.id = btn.id;
                btn.removeAttribute('id');
                btn.dataset.stolenId = b.id;
            }
            b.addEventListener('click', (e) => { e.stopPropagation(); btn.click(); });
            handled.add(text.toLowerCase());
            actions.push(b);
        });

        // Surface the class detail link from cell 0 if present
        if (cells[0]) {
            const detailLink = cells[0].querySelector('a[href]');
            if (detailLink && !handled.has('details')) {
                const a = document.createElement('a');
                a.textContent = 'Details';
                a.href = detailLink.href;
                a.target = detailLink.target || '_self';
                a.title = 'View class details';
                actions.push(a);
            }
        }

        return actions;
    }

    /**
     * Scrape detail content from the native expanded row.
     * Looks for the two-column INFORMATION / DETAILS layout.
     * Returns { info: [{label, value}], details: [{label, value}] }
     */
    function scrapeDetailContent(row) {
        const result = { info: [], details: [] };
        // The expanded detail sits in a sibling row or a child container
        // Look for grid containers with INFORMATION / DETAILS headers
        const grid = document.querySelector('[aria-label="Enrollment_Classes"]') ||
            document.querySelector('.cx-MuiTable-root, [role="grid"]');
        // We do not strict return here because detailRow is relative to `row`

        // Find the detail row — it's usually the next sibling row after the data row
        let detailRow = row.nextElementSibling;
        let attempts = 0;
        while (detailRow && attempts < 5) {
            const text = detailRow.textContent || '';
            if (/INFORMATION|DETAILS|Class Number|Career|Session/i.test(text)) break;
            detailRow = detailRow.nextElementSibling;
            attempts++;
        }

        if (!detailRow) return result;

        // Find all label-value pairs. The native layout uses grid items.
        // Labels are typically bold/header text, values follow.
        const allText = detailRow.querySelectorAll('div, span, td, p');
        let currentSection = 'info';
        let i = 0;
        const elements = Array.from(allText);

        // 1. Try native Description List `<dt>` and `<dd>` pairs (Most accurate)
        const dts = detailRow.querySelectorAll('dt');
        if (dts.length > 0) {
            dts.forEach(dt => {
                const dd = dt.nextElementSibling;
                if (dd && dd.tagName.toLowerCase() === 'dd') {
                    const label = dt.textContent.replace(/:$/, '').trim();
                    const value = dd.innerText ? dd.innerText.trim() : dd.textContent.trim();

                    if (label && value) {
                        // Categorize into info (left) or details (right)
                        if (/Instructor|Dates|Meets|Instruction Mode|Room|Campus|Location|Components/i.test(label)) {
                            result.details.push({ label, value });
                        } else {
                            result.info.push({ label, value });
                        }
                    }
                }
            });
        }
        // 2. Fallback to generic Grid-container divs if dt/dd aren't used
        else {
            const rows = detailRow.querySelectorAll('[class*="MuiGrid-container"], [class*="Grid-container"], tr');
            if (rows.length > 0) {
                rows.forEach(r => {
                    const children = r.querySelectorAll('[class*="MuiGrid-item"], [class*="Grid-item"], td');
                    if (children.length >= 2) {
                        const label = children[0]?.textContent?.replace(/:$/, '').trim();
                        // Use innerText to preserve pre-line newlines from CC
                        const valEl = children[1];
                        const value = (valEl.innerText ? valEl.innerText : valEl.textContent)?.trim();

                        if (label && value && label !== value) {
                            if (/DETAILS/i.test(label)) { currentSection = 'details'; return; }
                            if (/INFORMATION/i.test(label)) { currentSection = 'info'; return; }

                            if (/Instructor|Dates|Meets|Instruction Mode|Room|Campus|Location|Components/i.test(label)) {
                                result.details.push({ label, value });
                            } else {
                                result.info.push({ label, value });
                            }
                        }
                    }
                });
            }
        }

        // Fallback: manual scrape looking for known field labels
        if (result.info.length === 0 && result.details.length === 0) {
            const fullText = detailRow.textContent;
            const knownInfoFields = ['Class Number', 'Career', 'Session', 'Units', 'Grading', 'Description', 'Enrollment Requirements'];
            const knownDetailFields = ['Instructor', 'Dates', 'Meets', 'Instruction Mode', 'Room', 'Campus', 'Location', 'Components'];

            function extractField(text, fieldName) {
                const re = new RegExp(fieldName + '[:\\s]+([^\\n]+)', 'i');
                const m = text.match(re);
                return m ? m[1].trim() : null;
            }

            knownInfoFields.forEach(f => {
                const v = extractField(fullText, f);
                if (v) result.info.push({ label: f, value: v });
            });
            knownDetailFields.forEach(f => {
                const v = extractField(fullText, f);
                if (v) result.details.push({ label: f, value: v });
            });
        }

        return result;
    }

    const cartSignature = (grid) => [...grid.querySelectorAll('[role="row"]')].map((row) => row.textContent).join('|');

    function buildCards(grid, allRows, dataRows) {
        const signature = cartSignature(grid);
        const existing = document.querySelector('.thr-card-grid');
        if (existing?.thrSignature === signature) return;
        existing?.remove();

        const cardContainer = document.createElement('div');
        cardContainer.className = 'thr-card-grid';
        cardContainer.thrSignature = signature;
        cardContainer.setAttribute('role', 'listbox');
        cardContainer.setAttribute('aria-label', 'Shopping cart classes');

        dataRows.forEach((row, index) => {
            const rowId = index;
            const cells = row.querySelectorAll('[role="gridcell"], [role="rowheader"]');
            const ct = idx => (cells[idx]?.textContent || '').trim();

            const { code: classCode, section } = parseClassInfo(ct(0));
            const description = ct(1) || 'Untitled Course';
            const daysRaw = ct(2);
            const startTime = ct(3);
            const endTime = ct(4);
            const instructorCell = cells[5] || null;
            const units = (cells[6]?.textContent || '').trim();
            const statusRaw = ct(7);

            const days = formatDays(daysRaw);
            const cap = getCapacityInfo(statusRaw);

            const hasTime = startTime && endTime;
            const timeStr = hasTime ? `${startTime} – ${endTime}` : 'Time TBA';
            const scheduleText = days !== 'TBA' || hasTime
                ? `${days} · ${timeStr}`
                : 'Schedule TBA';

            const card = document.createElement('div');
            card.className = 'thr-card';
            card.setAttribute('tabindex', '0');
            card.setAttribute('role', 'option');
            card.setAttribute('aria-label', `${classCode} ${description}`);

            card.innerHTML = `
                <div class="thr-card-header">
                    <div class="thr-card-code-wrap">
                        <div class="thr-card-code">${escapeHtml(classCode)}</div>
                        <div class="thr-card-section">${escapeHtml(section)}</div>
                    </div>
                    <div class="thr-card-header-center">
                        <div class="thr-card-capacity ${cap.capClass}" title="${escapeHtml(cap.title)}">${escapeHtml(cap.text)}</div>
                    </div>
                    <div class="thr-card-actions-wrap" id="actions-${rowId}"></div>
                </div>
                <div class="thr-card-body">
                    <div class="thr-card-title-row">
                        <div class="thr-card-title">${escapeHtml(description)}</div>
                    </div>
                    <div class="thr-card-schedule">
                        <span class="thr-card-icon">${ICON.calendar}</span>
                        <span>${escapeHtml(scheduleText)}</span>
                    </div>
                </div>
            `;

            card.appendChild(buildInstructorRow(instructorCell));

            const messages = collectRowMessages(row, cells);
            if (messages.length) {
                const msgRegion = document.createElement('div');
                msgRegion.className = 'thr-card-messages';
                msgRegion.setAttribute('aria-live', 'polite');
                messages.forEach(msg => {
                    const el = document.createElement('div');
                    el.className = 'thr-card-message' + (msg.level ? ` thr-card-message--${msg.level}` : '');
                    el.innerHTML = `<span class="thr-card-message-icon">${msg.icon}</span><span class="thr-card-message-text">${escapeHtml(msg.text)}</span>`;
                    msgRegion.appendChild(el);
                });
                card.appendChild(msgRegion);
            }

            const footer = document.createElement('div');
            footer.className = 'thr-card-footer';

            const unitsEl = document.createElement('div');
            unitsEl.className = 'thr-card-units';
            unitsEl.textContent = units ? units + ' units' : '';
            footer.appendChild(unitsEl);

            const actions = collectRowActions(row, cells);
            const actionsWrap = card.querySelector(`#actions-${rowId}`);
            if (actionsWrap && actions.length) {
                if (actions.length === 1) {
                    // Direct Action - no kebab needed
                    const btn = actions[0];
                    btn.classList.add('thr-card-btn-direct');
                    actionsWrap.appendChild(btn);
                } else {
                    // Multiple actions: Primary as button, others in kebab
                    const primary = actions[0];
                    primary.classList.add('thr-card-btn-direct');
                    actionsWrap.appendChild(primary);

                    const kebabWrap = document.createElement('div');
                    kebabWrap.className = 'thr-card-kebab-wrap';
                    const kebabBtn = document.createElement('button');
                    kebabBtn.className = 'thr-card-kebab-btn';
                    kebabBtn.innerHTML = ICON.kebab;

                    const menu = document.createElement('div');
                    menu.className = 'thr-card-kebab-menu';
                    actions.slice(1).forEach(a => {
                        a.setAttribute('role', 'menuitem');
                        menu.appendChild(a);
                    });

                    kebabBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const isOpen = menu.classList.toggle('thr-kebab-open');
                        if (isOpen) {
                            const close = (ev) => {
                                if (!kebabWrap.contains(ev.target)) {
                                    menu.classList.remove('thr-kebab-open');
                                    document.removeEventListener('click', close, true);
                                }
                            };
                            setTimeout(() => document.addEventListener('click', close, true), 0);
                        }
                    });
                    kebabWrap.appendChild(kebabBtn);
                    kebabWrap.appendChild(menu);
                    actionsWrap.appendChild(kebabWrap);
                }
            }

            const checkWrap = document.createElement('div');
            checkWrap.className = 'thr-card-check';
            const origCb = row.querySelector('input[type="checkbox"]');
            let cb = null;

            function updateSelection(selected) {
                card.classList.toggle('thr-card-selected', selected);
                card.setAttribute('aria-selected', String(selected));
            }

            if (origCb) {
                const label = document.createElement('label');
                label.className = 'thr-card-select-label';
                cb = origCb.cloneNode(true);

                // Force sync initial state from original DOM element
                const isInitiallyChecked = origCb.checked || origCb.hasAttribute('checked');
                cb.checked = isInitiallyChecked;

                cb.addEventListener('change', () => {
                    // One click changes the real box; then show whatever it ended up as.
                    if (origCb.checked !== cb.checked) origCb.click();
                    window.setTimeout(() => {
                        cb.checked = origCb.checked;
                        updateSelection(origCb.checked);
                    }, 60);
                });

                updateSelection(isInitiallyChecked);
                label.appendChild(cb);
                label.appendChild(document.createTextNode(' Select'));
                checkWrap.appendChild(label);
            } else {
                card.setAttribute('aria-selected', 'false');
            }

            footer.appendChild(checkWrap);

            card.appendChild(footer);

            card.addEventListener('click', (e) => {
                if (e.target.closest('a, button, input, label, .thr-professor, .thr-tooltip, .thr-card-kebab-wrap')) return;
                // Expansion disabled for now
            });

            card.addEventListener('keydown', (e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                    if (e.target.closest('a, button, input, label, .thr-professor, .thr-tooltip, .thr-card-kebab-wrap')) return;
                    // Expansion disabled for now
                }
            });

            cardContainer.appendChild(card);
        });

        grid.parentNode.insertBefore(cardContainer, grid.nextSibling);
        grid.style.display = 'none';
    }

    /* ── Tracker Auto-Search: MUI Autocomplete Interaction ── */

    // Maps tracker requirement titles → ConnectCarolina IDEA dropdown option text
    const GEN_ED_VALUE_MAP = {
        'Aesthetic and Interpretive Analysis': ['Aesthetic & Interpretive Analy', 'Aesthetic and Interpretive Analysis'],
        'Creative Expression, Practice, and Production': ['Creative Expression, Practice', 'Creative Expression, Practice and Production'],
        'Engagement with the Human Past': ['Engagement with the Human Past'],
        'Ethical and Civic Values': ['Ethical and Civic Values'],
        'Global Understanding and Engagement': ['Global Understanding & Engmt', 'Global Understanding and Engagement'],
        'Natural Scientific Investigation': ['Nat Sci Investigation', 'Natural Scientific Investigation'],
        'Power, Difference, and Inequality': ['Power, Difference, Inequality', 'Power, Difference, and Inequality'],
        'Quantitative Reasoning': ['Quantitative Reasoning'],
        'Ways of Knowing': ['Ways of Knowing'],
        'Empirical Investigation Lab': ['Empirical Investigation Lab'],
        'Empirical Investigative Lab': ['Empirical Investigation Lab'],
        'Research and Discovery': ['Research and Discovery'],
        'High Impact Option: Study Abroad': ['High-Impact: Study Abroad'],
        'High Impact Option: Internship': ['High-Impact: Internship'],
        'High Impact Option: Public Service': ['High-Impact: Service Learning'],
        'High Impact Option: Performance Creation or Production': ['High-Impact: Performance'],
        'High Impact Option: Undergraduate Learning Assistant': ['High-Impact: UG Learn Ast'],
        'High Impact Option: High Impact Experience-General': ['High-Impact: General'],
        'High Impact Option: Collaborative Online International Learning': ['High-Impact: COIL'],
        'High Impact Option: Research and Discovery (2nd course)': ['Research and Discovery'],
        'Communication Beyond Carolina': ['Communication Beyond Carolina'],
        'Lifetime Fitness': ['Lifetime Fitness'],
        'Global Language Level 3': ['Global Language', 'Global Language Level 3', 'Global Language through level 3'],
        'Global Language through level 3': ['Global Language', 'Global Language through level 3', 'Global Language Level 3'],
        'Data Literacy': ['Data Literacy'],
        'Interdisciplinary': ['Interdisciplinary'],
        'Writing at the Research University': ['Writing at the Research Univ', 'Writing at the Research University'],
        'Writing at the Research Univ': ['Writing at the Research Univ', 'Writing at the Research University'],
        'Foundations of American Democracy': ['Foundations of Amer. Democracy', 'Foundations of American Democracy'],
        'Foundations of Amer. Democracy': ['Foundations of Amer. Democracy', 'Foundations of American Democracy'],
        'First-Year Seminar': ['First Year Seminar', 'First-Year Seminar'],
        'First Year Seminar': ['First Year Seminar', 'First-Year Seminar'],
        'First-Year Launch': ['First-Year Launch - Section', 'First-Year Launch'],
        'First-Year Launch - Section': ['First-Year Launch - Section', 'First-Year Launch'],
        'First Year Thriving': ['First Year Thriving', 'College Thriving'],
        'College Thriving': ['First Year Thriving', 'College Thriving'],
        'Ideas, Information, and Inquiry': ['Ideas, Information and Inquiry', 'Ideas, Information, and Inquiry'],
        'Ideas, Information and Inquiry': ['Ideas, Information and Inquiry', 'Ideas, Information, and Inquiry'],
        'Triple-I': ['Ideas, Information and Inquiry', 'Ideas, Information, and Inquiry']
    };

    const SPECIFIC_COURSES_MAP = {
        'Optimization': ['MATH 522', 'MATH 524', 'MATH 560', 'STOR 415', 'STOR 612'],
        'Machine Learning and AI': ['COMP 422', 'COMP 562', 'STOR 531', 'STOR 565']
    };

    const REQUIREMENT_OPTION_MAP = {
        'High Impact Experience': {
            label: 'Choose a High-Impact Path',
            sourceNote: 'UNC lists Study Abroad, Internship, Public Service, Performance, Undergraduate Learning Assistant, General, COIL, or a second Research and Discovery course.',
            options: [
                { label: 'Study Abroad', searchTitle: 'High Impact Option: Study Abroad' },
                { label: 'Internship', searchTitle: 'High Impact Option: Internship' },
                { label: 'Public Service', searchTitle: 'High Impact Option: Public Service' },
                { label: 'Performance / Production', searchTitle: 'High Impact Option: Performance Creation or Production' },
                { label: 'UG Learning Assistant', searchTitle: 'High Impact Option: Undergraduate Learning Assistant' },
                { label: 'General', searchTitle: 'High Impact Option: High Impact Experience-General' },
                { label: 'COIL', searchTitle: 'High Impact Option: Collaborative Online International Learning' },
                { label: '2nd Research and Discovery', searchTitle: 'High Impact Option: Research and Discovery (2nd course)' },
            ],
        },
    };

    const REQUIREMENT_LOOKUP_DATA_URL = chrome?.runtime?.getURL
        ? chrome.runtime.getURL('extension/data/unc-requirement-lookup.json')
        : '';
    const PROGRAM_INDEX_DATA_URL = chrome?.runtime?.getURL
        ? chrome.runtime.getURL('extension/data/unc-program-index.json')
        : '';
    const PREREQUISITES_DATA_URL = chrome?.runtime?.getURL
        ? chrome.runtime.getURL('extension/data/unc-prerequisites.json')
        : '';
    const TRACKER_GENERAL_SECTION_KEY = '__thr_general_requirements__';

    const CLASS_SEARCH_PREF_KEYS = {
        term: 'thr_last_class_search_term',
        acadCareer: 'thr_last_class_search_acad_career',
    };

    const COURSE_SECTIONS_KEY = 'thr_course_sections_by_term';
    const ENROLLED_MEETINGS_KEY = 'thr_enrolled_meetings_by_term';
    const TEMPORARY_MEETINGS_KEY = 'thr_temporary_meetings_by_term';
    let classSearchTermKey = '';
    let classSearchUnavailableCourses = new Set();
    // Derived chip classification (recomputed from cached sections + busy set).
    let classSearchCourseStates = new Map();
    // Cached parsed sections per course so busy-set changes can recolor without re-search.
    let classSearchCourseSections = new Map();
    let classSearchCheckedAt = new Map();
    let courseStatesTerm = '';
    // Busy meetings for the current term.
    let enrolledMeetingsForTerm = [];
    let scheduleReadForTerm = false;
    let temporaryMeetingsForTerm = [];
    let scheduleConflictModulePromise = null;
    const OFFICIAL_COURSES_KEY = 'thr_official_courses';
    const SECTION_CHECK_KEY = 'thr_section_check_until';
    let speedrunCancelRequested = false;
    let speedrunActive = false;
    let trackerTab = 'tracker';
    let hidOpenOnlyFilter = false;
    // The extension drives one search form, so only one thing may use it at a time.
    let searchFormInUse = false;
    // ConnectCarolina has taken 30 seconds to answer. Until it does, a result on the page
    // could belong to an earlier search.
    const SEARCH_ANSWER_MS = 40000;
    const pendingSearch = { serial: 0, at: 0, giveUpMs: 0 };
    let sectionsPanelMode = 'overview'; // 'overview' | 'category'
    let sectionsPanelFocus = null;
    let sectionsPanelCourse = '';
    let sectionsPanelLoadingCourse = '';
    const sectionsAccordionState = new Map(); // key -> boolean
    const sectionsCategoryFilters = new Map(); // catKey -> filter query

    const AUTOCOMPLETE_RETRY_CONFIG = {
        attempts: 3,
        betweenAttemptsMs: 150,
        confirmTimeoutMs: 700,
        inputTimeoutMs: 7000,
        interactiveTimeoutMs: 3000,
        optionTimeoutMs: 1200,
        settleMs: 90,
    };

    const REQUIREMENT_LOOKUP_STOP_WORDS = new Set([
        'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with',
        'course', 'courses', 'requirement', 'requirements', 'major', 'minor', 'check'
    ]);

    let requirementLookupPromise = null;
    let requirementLookupEntries = null;
    let programIndexPromise = null;
    let programIndexData = null;

    function safeLocalStorageGet(keys, callback) {
        if (!chrome?.storage?.local) {
            callback?.({});
            return;
        }

        try {
            chrome.storage.local.get(keys, (result) => {
                callback?.(result || {});
            });
        } catch (_) {
            callback?.({});
        }
    }

    function safeLocalStorageSet(values) {
        if (!chrome?.storage?.local) return false;

        try {
            chrome.storage.local.set(values);
            return true;
        } catch (_) {
            return false;
        }
    }

    function safeLocalStorageRemove(keys) {
        if (!chrome?.storage?.local) return false;

        try {
            chrome.storage.local.remove(keys);
            return true;
        } catch (_) {
            return false;
        }
    }

    function addSafeStorageChangeListener(listener) {
        if (!chrome?.storage?.onChanged?.addListener) return false;

        try {
            chrome.storage.onChanged.addListener(listener);
            return true;
        } catch (_) {
            return false;
        }
    }

    function safeRuntimeSendMessage(message, callback) {
        if (!chrome?.runtime?.sendMessage) {
            callback?.(undefined, new Error('Chrome runtime unavailable.'));
            return false;
        }

        try {
            chrome.runtime.sendMessage(message, (response) => {
                callback?.(response, chrome.runtime.lastError || null);
            });
            return true;
        } catch (error) {
            callback?.(undefined, error);
            return false;
        }
    }

    function safeRuntimeGetUrl(path) {
        if (!chrome?.runtime?.getURL) return path;

        try {
            return chrome.runtime.getURL(path);
        } catch (_) {
            return path;
        }
    }

    function getStaticSubCourses(title) {
        for (const [key, courses] of Object.entries(SPECIFIC_COURSES_MAP)) {
            if (title.includes(key) || key.includes(title)) return courses;
        }
        return null;
    }

    function extractStandaloneCourseSearch(title) {
        const cleanTitle = String(title || '').trim();
        const match = cleanTitle.match(/^([A-Z]{2,5})\s+(\d{1,4}[A-Z]?)$/);
        if (!match) return null;
        return {
            subject: match[1].toUpperCase(),
            catalog: match[2].toUpperCase(),
        };
    }

    function getRequirementChoiceConfig(title) {
        const normalizedTitle = normalizeSearchText(title);
        for (const [key, config] of Object.entries(REQUIREMENT_OPTION_MAP)) {
            const normalizedKey = normalizeSearchText(key);
            if (normalizedTitle.includes(normalizedKey) || normalizedKey.includes(normalizedTitle)) {
                return config;
            }
        }
        return null;
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ── MUI Autocomplete Helpers ──

    let trackerSearchFeedbackTimer = 0;

    function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

    function normalizeSearchText(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function tokenizeSearchText(text) {
        return normalizeSearchText(text)
            .replace(/[^a-z0-9]+/g, ' ')
            .split(' ')
            .map((token) => token.trim())
            .filter(Boolean);
    }

    function removeSearchStopwords(tokens) {
        const stopwords = new Set(['and', 'of', 'the', 'for', 'in', 'to']);
        return (Array.isArray(tokens) ? tokens : []).filter((token) => token && !stopwords.has(token));
    }

    function getLeadingConsonants(token, maxLength = 2) {
        const letters = String(token || '').toLowerCase().replace(/[^a-z]/g, '');
        if (!letters) return '';

        let consonants = '';
        for (const char of letters) {
            if (!'aeiou'.includes(char)) {
                consonants += char;
            }
            if (consonants.length >= maxLength) {
                return consonants.slice(0, maxLength);
            }
        }

        return letters.slice(0, maxLength);
    }

    function buildShortCodeCandidatesFromOption(text) {
        const normalized = normalizeSearchText(text);
        const tokens = removeSearchStopwords(tokenizeSearchText(normalized));
        if (!tokens.length) return [];

        const signatures = new Set();
        const initials = tokens.map((token) => token[0]).join('');
        if (initials) signatures.add(initials);
        if (tokens.length > 1) {
            signatures.add(tokens.slice(0, -1).map((token) => token[0]).join(''));
        }
        if (tokens[tokens.length - 1] === 'studies') {
            signatures.add(`${tokens.slice(0, -1).map((token) => token[0]).join('')}st`);
            if (tokens.length === 2) {
                signatures.add(`${tokens[0].slice(0, 1)}${getLeadingConsonants(tokens[0], 2).slice(1)}st`);
            }
        }

        if (tokens.length >= 2) {
            signatures.add(`${tokens[0].slice(0, 2)}${tokens.slice(1).map((token) => token[0]).join('')}`);
            signatures.add(`${getLeadingConsonants(tokens[0], 2)}${tokens.slice(1).map((token) => token[0]).join('')}`);
            signatures.add(tokens.map((token) => getLeadingConsonants(token, 2)).join(''));
        } else {
            signatures.add(tokens[0].slice(0, 4));
            signatures.add(getLeadingConsonants(tokens[0], 4));
        }

        return [...signatures].map((value) => normalizeSearchText(value)).filter(Boolean);
    }

    function isShortCodeSearchText(text) {
        return /^[a-z]{2,5}$/.test(normalizeSearchText(text));
    }

    function buildSubjectAutocompleteCandidates(subjectCode) {
        const normalizedCode = String(subjectCode || '').trim().toUpperCase();
        if (!normalizedCode) return [];

        const aliases = SUBJECT_AUTOCOMPLETE_LABEL_ALIASES[normalizedCode] || [];
        // Prefer the official subject label first so short codes like COMP
        // select Computer Science instead of Comparative Literature.
        return dedupeStrings([...aliases, normalizedCode]);
    }

    function subjectFieldMatchesCode(text, subjectCode) {
        const normalizedCode = normalizeSearchText(subjectCode);
        const normalizedText = normalizeSearchText(text);
        if (!normalizedCode || !normalizedText) return false;
        if (normalizedText === normalizedCode) return true;

        const aliases = SUBJECT_AUTOCOMPLETE_LABEL_ALIASES[String(subjectCode || '').trim().toUpperCase()] || [];
        if (aliases.some((alias) => fieldTextMatchesCandidate(normalizedText, alias))) {
            return true;
        }

        const textTokens = tokenizeSearchText(normalizedText);
        if (textTokens.includes(normalizedCode)) return true;

        // "Computer Science (COMP)" / "COMP - Computer Science"
        if (new RegExp(`(?:^|[^a-z0-9])${normalizedCode}(?:[^a-z0-9]|$)`).test(normalizedText)) {
            return true;
        }

        return false;
    }

    function getVisibleAutocompleteOptionTexts() {
        return Array.from(document.querySelectorAll('[role="option"]'))
            .map((option) => String(option.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean);
    }

    function fieldTextMatchesCandidate(text, candidate) {
        const normalizedText = normalizeSearchText(text);
        const normalizedCandidate = normalizeSearchText(candidate);
        if (!normalizedText || !normalizedCandidate) return false;
        if (normalizedText === normalizedCandidate) return true;

        // Short subject codes must not prefix-match longer words
        // ("COMP" must not accept "Comparative Literature").
        if (isShortCodeSearchText(normalizedCandidate)) {
            return subjectFieldMatchesCode(normalizedText, normalizedCandidate);
        }

        if (normalizedText.includes(normalizedCandidate)) return true;

        const textTokens = tokenizeSearchText(normalizedText);
        const candidateTokens = tokenizeSearchText(normalizedCandidate);
        if (candidateTokens.length === 1) {
            const candidateToken = candidateTokens[0];
            if (textTokens.some((token) => token === candidateToken || token.startsWith(candidateToken))) {
                return true;
            }
        }

        if (normalizedCandidate.includes(normalizedText) && normalizedText.length >= 6) {
            return true;
        }

        return false;
    }

    function normalizeFieldLabelText(text) {
        return normalizeSearchText(
            String(text || '')
                .replace(/\*/g, '')
                .replace(/\s*:\s*$/g, '')
        );
    }

    function tokenizeFieldLabelText(text) {
        return normalizeFieldLabelText(text)
            .replace(/[^\w\s]/g, ' ')
            .split(' ')
            .map((token) => token.trim())
            .filter(Boolean);
    }

    function isFieldLabelMatch(actualText, desiredText) {
        const actual = normalizeFieldLabelText(actualText);
        const desired = normalizeFieldLabelText(desiredText);
        if (!actual || !desired) return false;
        if (actual === desired) return true;

        const actualTokens = tokenizeFieldLabelText(actual);
        const desiredTokens = tokenizeFieldLabelText(desired);
        if (!actualTokens.length || !desiredTokens.length) return false;

        if (actualTokens.length === desiredTokens.length) {
            return actualTokens.every((token, index) => token === desiredTokens[index]);
        }

        // Allow longer rendered labels that fully contain the desired label,
        // but do not let a shorter label like "Course Attribute" match
        // "Course Attribute Value".
        if (actualTokens.length > desiredTokens.length) {
            return desiredTokens.every((token) => actualTokens.includes(token));
        }

        return false;
    }

    function escapeSelectorId(value) {
        const raw = String(value || '');
        if (window.CSS?.escape) return window.CSS.escape(raw);
        return raw.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
    }

    function escapeSelectorAttrValue(value) {
        return String(value || '')
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');
    }

    function findInputWithinElement(element) {
        if (!element) return null;
        if (element.matches?.('input:not([type="hidden"])')) return element;
        return element.querySelector?.('input:not([type="hidden"])') || null;
    }

    function expandFieldSelector(selector) {
        const trimmed = String(selector || '').trim();
        if (!trimmed) return [];

        const expanded = [trimmed];
        const inputIdMatch = trimmed.match(/^input#([A-Za-z0-9_:$.-]+)$/);
        if (!inputIdMatch) return expanded;

        const token = inputIdMatch[1];
        const escapedId = escapeSelectorId(token);
        const escapedAttr = escapeSelectorAttrValue(token);

        expanded.push(
            `#${escapedId}`,
            `[id="${escapedAttr}"]`,
            `[id^="${escapedAttr}"]`,
            `[id*="${escapedAttr}"]`,
            `[name="${escapedAttr}"]`,
            `[name^="${escapedAttr}"]`,
            `[name*="${escapedAttr}"]`
        );

        return Array.from(new Set(expanded));
    }

    function findInputBySelectors(selectors) {
        for (const selector of selectors || []) {
            for (const candidate of expandFieldSelector(selector)) {
                let elements = [];
                try {
                    elements = Array.from(document.querySelectorAll(candidate));
                } catch (_) {
                    continue;
                }

                for (const element of elements) {
                    if (!element) continue;

                    if (element.matches?.('label[for]')) {
                        const linkedInput = document.getElementById(element.getAttribute('for'));
                        if (linkedInput && linkedInput.matches?.('input:not([type="hidden"])')) {
                            return linkedInput;
                        }
                    }

                    const input = findInputWithinElement(element);
                    if (input) return input;
                }
            }
        }

        return null;
    }

    function findClassSearchFieldInputByToken(token) {
        return findInputBySelectors(token ? [`input#${token}`] : []);
    }

    function findClassSearchSearchButton() {
        const selectors = [
            'a[id*="CLASS_SRCH"][id*="PB_CLASS_SRCH"]',
            'button[id*="CLASS_SRCH"][id*="PB_CLASS_SRCH"]',
            'input[id*="CLASS_SRCH"][id*="PB_CLASS_SRCH"]',
            'a[id^="CLASS_SRCH_WRK2_SSR_PB_CLASS_SRCH"]',
            'button[type="submit"]',
            'button[aria-label="Search"]'
        ];

        for (const selector of selectors) {
            const button = document.querySelector(selector);
            if (button) return button;
        }

        return null;
    }

    function findClassSearchResetButton() {
        const buttons = Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]'));
        return buttons.find((button) => {
            const text = normalizeSearchText(
                button.innerText ||
                button.textContent ||
                button.getAttribute?.('aria-label') ||
                button.getAttribute?.('value') ||
                ''
            );
            return text === 'reset filters';
        }) || null;
    }

    function isButtonUsable(button) {
        if (!button) return false;
        if ('disabled' in button && button.disabled) return false;
        return normalizeSearchText(button.getAttribute?.('aria-disabled')) !== 'true';
    }

    async function waitForFieldInput(labelText, extraSelectors, timeoutMs) {
        const deadline = Date.now() + (timeoutMs || 4000);

        while (Date.now() < deadline) {
            const input = findFieldInput(labelText, extraSelectors);
            if (input) return input;
            await delay(100);
        }

        return findFieldInput(labelText, extraSelectors);
    }

    async function waitForClassSearchFormReady(timeoutMs) {
        const deadline = Date.now() + (timeoutMs || 4000);
        const sentinels = [
            { label: 'Term', selectors: ['input#TERM'] },
            { label: 'Acad Career', selectors: ['input#ACAD_CAREER'] },
            { label: 'Subject', selectors: ['input#SUBJECT'] },
            { label: 'Catalog Nbr', selectors: ['input#CATALOG_NBR'] },
        ];

        while (Date.now() < deadline) {
            const readyFieldCount = sentinels.filter(({ label, selectors }) => findFieldInput(label, selectors)).length;
            const hasSearchButton = isButtonUsable(findClassSearchSearchButton());

            if (hasSearchButton && readyFieldCount >= 2) return true;

            await delay(100);
        }

        const readyFieldCount = sentinels.filter(({ label, selectors }) => findFieldInput(label, selectors)).length;
        const hasSearchButton = isButtonUsable(findClassSearchSearchButton());
        return hasSearchButton && readyFieldCount >= 2;
    }

    async function waitForSearchButtonReady(timeoutMs) {
        const deadline = Date.now() + (timeoutMs || 2500);

        while (Date.now() < deadline) {
            const button = findClassSearchSearchButton();
            if (isButtonUsable(button)) return button;
            await delay(100);
        }

        const button = findClassSearchSearchButton();
        return isButtonUsable(button) ? button : null;
    }

    function normalizeLookupTitle(text) {
        return normalizeSearchText(stripRequirementPrefix(text))
            .replace(/[^\w\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function tokenizeLookupTitle(text) {
        return normalizeLookupTitle(text)
            .split(' ')
            .map((token) => token.trim())
            .filter((token) => token && token.length > 1 && !REQUIREMENT_LOOKUP_STOP_WORDS.has(token));
    }

    function extractSubjectFromCourseCode(code) {
        const match = String(code || '').trim().match(/^([A-Z]{2,5})\s+\d/i);
        return match ? match[1].toUpperCase() : '';
    }

    function extractCourseNumberValue(code) {
        const match = String(code || '').trim().match(/^[A-Z]{2,5}\s+(\d{1,4})/i);
        return match ? Number(match[1]) : NaN;
    }

    function dedupeStrings(values) {
        return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value || '').trim()).filter(Boolean))];
    }

    function normalizeProgramMatchText(text) {
        return normalizeSearchText(String(text || ''))
            .replace(/[–—-]/g, ' ')
            .replace(/[^\w\s]/g, ' ')
            .replace(/\bb\s*s\b/g, 'bs')
            .replace(/\bb\s*a\b/g, 'ba')
            .replace(/\bb\s*f\s*a\b/g, 'bfa')
            .replace(/\bb\s*s\s*p\s*h\b/g, 'bsph')
            .replace(/\bb\s*a\s*e\s*d\b/g, 'baed')
            .replace(/\bb\s*m\s*u\s*s\b/g, 'bmus')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function tokenizeProgramMatchText(text) {
        return normalizeProgramMatchText(text)
            .split(' ')
            .map((token) => token.trim())
            .filter((token) => token && token.length > 1 && !REQUIREMENT_LOOKUP_STOP_WORDS.has(token));
    }

    async function loadProgramIndexData() {
        if (programIndexData) return programIndexData;
        if (!PROGRAM_INDEX_DATA_URL) return { programs: {}, catalogYear: '' };
        if (!programIndexPromise) {
            programIndexPromise = fetch(PROGRAM_INDEX_DATA_URL)
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(`Program index request failed with ${response.status}`);
                    }
                    return response.json();
                })
                .then((payload) => {
                    programIndexData = payload || { programs: {}, catalogYear: '' };
                    return programIndexData;
                })
                .catch((error) => {
                    console.warn('[TarHeelRatings] Failed to load program index data:', error);
                    programIndexData = { programs: {}, catalogYear: '' };
                    return programIndexData;
                });
        }

        return programIndexPromise;
    }

    async function loadRequirementLookupEntries() {
        if (Array.isArray(requirementLookupEntries)) return requirementLookupEntries;
        if (!REQUIREMENT_LOOKUP_DATA_URL) return [];
        if (!requirementLookupPromise) {
            requirementLookupPromise = fetch(REQUIREMENT_LOOKUP_DATA_URL)
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(`Lookup data request failed with ${response.status}`);
                    }
                    return response.json();
                })
                .then((payload) => {
                    requirementLookupEntries = Array.isArray(payload?.entries) ? payload.entries : [];
                    return requirementLookupEntries;
                })
                .catch((error) => {
                    console.warn('[TarHeelRatings] Failed to load requirement lookup data:', error);
                    requirementLookupEntries = [];
                    return requirementLookupEntries;
                });
        }

        return requirementLookupPromise;
    }

    function buildRequirementSearchVariants(requirement) {
        const title = String(requirement?.title || '');
        const strippedTitle = stripRequirementPrefix(title) || title;
        const sectionLabel = String(requirement?.sectionLabel || '');
        return dedupeStrings([
            title,
            strippedTitle,
            sectionLabel,
            sectionLabel && strippedTitle ? `${sectionLabel}: ${strippedTitle}` : '',
        ]).filter((value) => !/^(Major Rules|Minor Courses|Minor Rules|Core Courses|Electives):?$/i.test(value));
    }

    function scoreTextVariants(searchVariants, targetVariants) {
        let bestScore = 0;

        searchVariants.forEach((searchVariant) => {
            const normalizedSearch = normalizeProgramMatchText(searchVariant);
            if (!normalizedSearch) return;

            targetVariants.forEach((targetVariant) => {
                const normalizedTarget = normalizeProgramMatchText(targetVariant);
                if (!normalizedTarget) return;

                if (normalizedSearch === normalizedTarget) {
                    bestScore = Math.max(bestScore, 100);
                    return;
                }

                if (normalizedSearch.includes(normalizedTarget) || normalizedTarget.includes(normalizedSearch)) {
                    bestScore = Math.max(bestScore, 86);
                    return;
                }

                const searchTokens = tokenizeProgramMatchText(normalizedSearch);
                const targetTokens = tokenizeProgramMatchText(normalizedTarget);
                if (!searchTokens.length || !targetTokens.length) return;

                const overlapCount = searchTokens.filter((token) => targetTokens.includes(token)).length;
                if (overlapCount === 0) return;
                if (overlapCount === 1 && Math.min(searchTokens.length, targetTokens.length) > 1) return;

                const tokenScore = Math.round((overlapCount / Math.max(searchTokens.length, targetTokens.length)) * 78);
                bestScore = Math.max(bestScore, tokenScore);
            });
        });

        return bestScore;
    }

    function getRequirementProgramContext(requirement, trackerContext) {
        const activePrograms = Array.isArray(trackerContext?.activePrograms) ? trackerContext.activePrograms : [];
        return activePrograms.find((program) =>
            program.label === requirement?.programLabel &&
            program.kind === requirement?.programKind
        ) || null;
    }

    function findProgramGroupMatches(program, requirement) {
        const groups = Array.isArray(program?.groups) ? program.groups : [];
        const searchVariants = buildRequirementSearchVariants(requirement);
        if (!groups.length || !searchVariants.length) return [];

        const scoredGroups = groups
            .map((group) => {
                const groupVariants = dedupeStrings([
                    group.title,
                    group.header,
                    group.header && group.title ? `${group.header}: ${group.title}` : '',
                ]);
                const score = scoreTextVariants(searchVariants, groupVariants);
                return { group, score };
            })
            .filter(({ group, score }) => score >= 55 && Array.isArray(group?.courses) && group.courses.length > 0)
            .sort((a, b) => b.score - a.score);

        if (!scoredGroups.length) return [];
        const bestScore = scoredGroups[0].score;
        return scoredGroups.filter(({ score }) => score >= Math.max(55, bestScore - 6));
    }

    async function resolveProgramScopedCandidateCourses(requirement, trackerContext) {
        const programMatch = getRequirementProgramContext(requirement, trackerContext);
        if (!programMatch?.matched || !programMatch.programSlug) return null;

        const programIndex = await loadProgramIndexData();
        const program = programIndex?.programs?.[programMatch.programSlug];
        if (!program) return null;

        const matches = findProgramGroupMatches(program, requirement);
        if (!matches.length) return null;

        const courses = dedupeStrings(matches.flatMap(({ group }) => group.courses));
        if (!courses.length) return null;

        const sharedPrograms = [];
        const activePrograms = Array.isArray(trackerContext?.activePrograms) ? trackerContext.activePrograms : [];
        activePrograms.forEach((otherProgramMatch) => {
            if (!otherProgramMatch?.matched || otherProgramMatch.programSlug === programMatch.programSlug) return;
            const otherProgram = programIndex?.programs?.[otherProgramMatch.programSlug];
            if (!otherProgram) return;

            const otherMatches = findProgramGroupMatches(otherProgram, requirement);
            if (!otherMatches.length) return;

            const otherCourses = dedupeStrings(otherMatches.flatMap(({ group }) => group.courses));
            const overlap = courses.filter((course) => otherCourses.includes(course));
            if (!overlap.length) return;

            sharedPrograms.push({
                title: otherProgramMatch.programTitle || otherProgram.title || otherProgramMatch.label,
                overlapCount: overlap.length,
            });
        });

        return {
            courses,
            source: 'program_catalog',
            label: 'Possible Courses',
            matchTitle: matches[0].group.title,
            matchTitles: dedupeStrings(matches.map(({ group }) => group.title)),
            programs: [{
                slug: program.slug,
                title: programMatch.programTitle || program.title,
                kind: program.kind,
            }],
            sharedPrograms,
        };
    }

    function scoreLookupEntry(title, entry) {
        const normalizedTitle = normalizeLookupTitle(title);
        const normalizedEntryTitle = normalizeLookupTitle(entry?.normalizedTitle || entry?.title || '');

        if (!normalizedTitle || !normalizedEntryTitle) return 0;
        if (normalizedTitle === normalizedEntryTitle) return 100;
        if (normalizedTitle.includes(normalizedEntryTitle) || normalizedEntryTitle.includes(normalizedTitle)) return 82;

        const titleTokens = tokenizeLookupTitle(normalizedTitle);
        const entryTokens = Array.isArray(entry?.tokens) && entry.tokens.length
            ? entry.tokens.map((token) => normalizeLookupTitle(token)).filter(Boolean)
            : tokenizeLookupTitle(normalizedEntryTitle);

        if (!titleTokens.length || !entryTokens.length) return 0;

        const overlapCount = titleTokens.filter((token) => entryTokens.includes(token)).length;
        if (overlapCount === 0) return 0;
        if (overlapCount === 1 && Math.min(titleTokens.length, entryTokens.length) > 1) return 0;

        return Math.round((overlapCount / Math.max(titleTokens.length, entryTokens.length)) * 70);
    }

    async function findRequirementLookupMatch(title) {
        const entries = await loadRequirementLookupEntries();
        if (!entries.length) return null;

        let bestMatch = null;
        let bestScore = 0;

        entries.forEach((entry) => {
            const score = scoreLookupEntry(title, entry);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = entry;
            }
        });

        if (!bestMatch || bestScore < 55) return null;
        return { entry: bestMatch, score: bestScore };
    }

    async function resolveRequirementCandidateCourses(requirement, trackerContext) {
        const title = String(requirement?.title || requirement || '');
        const staticCourses = getStaticSubCourses(title);
        if (staticCourses?.length) {
            return {
                courses: staticCourses,
                source: 'static',
                label: 'Fulfilling Courses',
            };
        }

        if (requirement?.programSlug) {
            const programScoped = await resolveProgramScopedCandidateCourses(requirement, trackerContext);
            if (programScoped?.courses?.length) {
                return programScoped;
            }
            return null;
        }

        if (requirement?.programLabel && !requirement?.programSlug) {
            return null;
        }

        const lookupMatch = await findRequirementLookupMatch(title);
        const courses = lookupMatch?.entry?.courses || [];
        if (!courses.length) return null;

        return {
            courses,
            source: 'catalog',
            label: 'Possible Courses',
            matchTitle: lookupMatch.entry.title,
            programs: Array.isArray(lookupMatch.entry.programs) ? lookupMatch.entry.programs : [],
            score: lookupMatch.score,
        };
    }

    const VISIBLE_COURSE_CHIPS = 24;

    function buildSubcourseSectionHtml(courses, metadata = {}, cardMeta = {}) {
        const parseableCourses = (Array.isArray(courses) ? courses : [])
            .filter((course) => !!extractStandaloneCourseSearch(course));
        if (!parseableCourses.length) return '';

        const reqKeyAttr = cardMeta.reqKey ? ' data-req-key="' + escapeHtml(cardMeta.reqKey) + '"' : '';
        const scopeName = stripRequirementPrefix(cardMeta.title || '') || (cardMeta.title || '').trim();
        const checkAllTitle = scopeName
            ? `Check every course listed for "${scopeName}" (this requirement only) for open seats and schedule conflicts`
            : 'Check every course listed for this requirement only for open seats and schedule conflicts';

        let html = '<div class="thr-tracker-card-actions thr-subcourses"' + reqKeyAttr + '>' +
            '<div class="thr-subcourses-toolbar">' +
            '<div class="thr-tracker-card-actions-label">' + escapeHtml(metadata?.label || 'Possible Courses') + '</div>' +
            '<div class="thr-subcourses-toolbar__actions">' +
            '<button type="button" class="thr-card-view-sections" title="Open sections for this My Tracker category">' +
            '<span>View sections</span></button>' +
            '<button type="button" class="thr-card-speedrun" title="' + escapeHtml(checkAllTitle) + '">' +
            '<span>Check sections</span></button>' +
            '</div>' +
            '</div>' +
            '<div class="thr-tracker-card-actions-grid">';

        parseableCourses.forEach((course, index) => {
            const unavailable = classSearchUnavailableCourses.has(normalizeCourseKey(course));
            const unavailableClass = unavailable ? ' thr-subcourse-btn--unavailable' : '';
            const unavailableTitle = unavailable
                ? ' title="' + escapeHtml('No sections found for ' + (classSearchTermKey || 'this term')) + '"'
                : '';
            html += '<button class="thr-subcourse-btn' + unavailableClass + '"' + (index >= VISIBLE_COURSE_CHIPS ? ' hidden' : '') + ' data-thr-action-control="1" data-course="' + escapeHtml(course) + '"' + (unavailable ? ' data-status="Not offered"' : '') + unavailableTitle + '>' + escapeHtml(course) + '</button>';
        });

        if (parseableCourses.length > VISIBLE_COURSE_CHIPS) {
            html += '<button type="button" class="thr-subcourses-more" data-thr-action-control="1">Show all ' + parseableCourses.length + '</button>';
        }
        html += '</div></div>';
        return html;
    }

    function buildRequirementChoiceSectionHtml(config) {
        if (!config?.options?.length) return '';

        let metaHtml = '';
        if (config.sourceNote) {
            metaHtml = '<div class="thr-subcourses-meta">' + escapeHtml(config.sourceNote) + '</div>';
        }

        let html = '<div class="thr-tracker-card-actions thr-subcourses">' +
            '<div class="thr-tracker-card-actions-label">' + escapeHtml(config.label || 'Choose an Option') + ':</div>' +
            metaHtml +
            '<div class="thr-tracker-card-actions-grid">';

        config.options.forEach((option) => {
            const searchTitleAttr = option.searchTitle ? ' data-search-title="' + escapeHtml(option.searchTitle) + '"' : '';
            const searchModeAttr = option.searchMode ? ' data-search-mode="' + escapeHtml(option.searchMode) + '"' : '';
            const searchSubjectAttr = option.searchSubject ? ' data-search-subject="' + escapeHtml(option.searchSubject) + '"' : '';
            const searchSummaryAttr = option.searchSummary ? ' data-search-summary="' + escapeHtml(option.searchSummary) + '"' : '';
            html += '<button class="thr-requirement-option-btn" data-thr-action-control="1"' + searchTitleAttr + searchModeAttr + searchSubjectAttr + searchSummaryAttr + '>' + escapeHtml(option.label) + '</button>';
        });

        html += '</div></div>';
        return html;
    }

    function appendSubcourseSection(card, courses, metadata) {
        if (!card || !Array.isArray(courses) || !courses.length) return null;
        const existing = card.querySelector('.thr-subcourses');
        if (existing) return existing;

        card.insertAdjacentHTML('beforeend', buildSubcourseSectionHtml(courses, metadata, {
            reqKey: card.dataset?.reqKey || '',
            title: card.dataset?.reqTitle || '',
        }));
        return card.querySelector('.thr-subcourses');
    }

    function loadClassSearchPreferences() {
        return new Promise((resolve) => {
            if (!chrome?.storage?.local) {
                resolve({ term: '', acadCareer: '' });
                return;
            }

            safeLocalStorageGet(
                [CLASS_SEARCH_PREF_KEYS.term, CLASS_SEARCH_PREF_KEYS.acadCareer],
                (result) => {
                    resolve({
                        term: result[CLASS_SEARCH_PREF_KEYS.term] || '',
                        acadCareer: result[CLASS_SEARCH_PREF_KEYS.acadCareer] || '',
                    });
                }
            );
        });
    }

    function saveClassSearchPreference(key, value) {
        const cleanValue = String(value || '').trim();
        if (!cleanValue || !chrome?.storage?.local) return;
        safeLocalStorageSet({ [key]: cleanValue });
    }

    function normalizeCourseKey(text) {
        return String(text || '')
            .toUpperCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function getCurrentClassSearchTerm() {
        const live = getFieldCurrentValue('Term', ['input#TERM']);
        return normalizeCourseKey(live);
    }

    // Seats change by the hour, so a check only counts for a while.
    const CHECK_MAX_AGE_MS = 6 * 60 * 60 * 1000;
    const isFreshCheck = (at) => !!at && Date.now() - at < CHECK_MAX_AGE_MS;

    function refreshCourseChecksForTerm(callback) {
        safeLocalStorageGet([COURSE_SECTIONS_KEY, CLASS_SEARCH_PREF_KEYS.term], (result) => {
            const term = getCurrentClassSearchTerm() || normalizeCourseKey(result[CLASS_SEARCH_PREF_KEYS.term]);
            classSearchTermKey = term || '';
            setCourseSectionsFromMap(result[COURSE_SECTIONS_KEY] || {}, term);
            callback?.();
        });
    }

    function setCourseAvailability(subject, catalog, isUnavailable) {
        const course = normalizeCourseKey(`${subject} ${catalog}`);
        if (isUnavailable) classSearchUnavailableCourses.add(course);
        else classSearchUnavailableCourses.delete(course);
        applyUnavailableCourseStyles();
    }

    // Persist parsed Class Search sections per term so chips can recolor without re-search.
    // An empty list means "checked this term, no offerings" (not the same as never checked).
    function persistCourseSectionsForTerm(course, sections) {
        const term = getCurrentClassSearchTerm() || classSearchTermKey;
        const code = normalizeCourseKey(course);
        if (!term || !code) return;
        const at = Date.now();
        classSearchCourseSections.set(code, sections);
        classSearchCheckedAt.set(code, at);

        safeLocalStorageGet([COURSE_SECTIONS_KEY], (result) => {
            const map = result[COURSE_SECTIONS_KEY] || {};
            map[term] = { ...(map[term] || {}), [code]: { at, sections } };
            // Drop old checks so storage does not keep growing.
            Object.keys(map).forEach((key) => {
                map[key] = Object.fromEntries(Object.entries(map[key] || {}).filter(([, check]) => isFreshCheck(check?.at)));
                if (!Object.keys(map[key]).length) delete map[key];
            });
            safeLocalStorageSet({ [COURSE_SECTIONS_KEY]: map });
        });
    }

    function setCourseSectionsFromMap(map, term) {
        // Results from another term must not stay on screen.
        const termKey = normalizeTermKey(term);
        const known = termKey === courseStatesTerm ? [...classSearchCourseSections] : [];
        const knownAt = classSearchCheckedAt;
        if (termKey !== courseStatesTerm) {
            courseStatesTerm = termKey;
            classSearchCourseStates.clear();
            document.querySelectorAll('.thr-course-sections').forEach((el) => el.remove());
        }
        classSearchCourseSections = new Map();
        classSearchCheckedAt = new Map();
        classSearchUnavailableCourses = new Set();
        Object.entries((map && term && map[term]) || {}).forEach(([key, check]) => {
            if (!isFreshCheck(check?.at) || !Array.isArray(check.sections)) return;
            const code = normalizeCourseKey(key);
            classSearchCourseSections.set(code, check.sections);
            classSearchCheckedAt.set(code, check.at);
            if (!check.sections.length) classSearchUnavailableCourses.add(code);
        });
        // This copy may have been read just before a check finished; keep the newer result.
        known.forEach(([code, sections]) => {
            const at = knownAt.get(code);
            if (!isFreshCheck(at) || at <= (classSearchCheckedAt.get(code) || 0)) return;
            classSearchCourseSections.set(code, sections);
            classSearchCheckedAt.set(code, at);
            if (sections.length) classSearchUnavailableCourses.delete(code);
            else classSearchUnavailableCourses.add(code);
        });
        classSearchCourseStates.forEach((state, code) => {
            if (state !== 'unknown' && !classSearchCourseSections.has(code)) classSearchCourseStates.delete(code);
        });
    }

    // Course code -> UNC's catalog wording. A course that isn't here has none listed,
    // which is not the same as having none.
    let prerequisites = null;
    let prerequisitesPromise = null;

    function loadPrerequisites() {
        if (!PREREQUISITES_DATA_URL || prerequisitesPromise) return;
        prerequisitesPromise = Promise.all([
            fetch(PREREQUISITES_DATA_URL).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`)))),
            import(safeRuntimeGetUrl('extension/prerequisites.mjs')),
        ])
            .then(([data, mod]) => {
                prerequisites = data;
                prerequisiteModule = mod;
                safeLocalStorageGet([COURSE_HISTORY_KEY], (result) => setCourseHistory(result?.[COURSE_HISTORY_KEY]));
            })
            .catch((error) => {
                prerequisitesPromise = null;
                console.warn('[TarHeelRatings] Could not load prerequisites:', error);
            });
    }

    // { done: { "STOR 155": "B+" }, now: { "COMP 210": "2026 Fall" } }, saved by a tracker sync.
    const COURSE_HISTORY_KEY = 'thr_course_history';
    let courseHistory = null;
    let prerequisiteModule = null;
    let prerequisiteChecker = null;
    let prerequisiteCheckerTerm = null;

    function setCourseHistory(history) {
        courseHistory = history?.done ? history : null;
        prerequisiteChecker = null;
        const note = document.querySelector('.thr-fit-note');
        if (note) note.textContent = prerequisiteNote();
        document.querySelectorAll('.thr-subcourse-btn[data-prereq]').forEach((btn) => {
            delete btn.dataset.prereq;
            delete btn.dataset.prereqState;
        });
        applyUnavailableCourseStyles();
        queueEnhanceClassSearchResultCards();
        if (trackerTab === 'sections') renderSectionsPanel();
    }

    function prerequisiteNote() {
        return courseHistory ? 'Prerequisites are checked against your course list. UNC has the final say.' : PREREQ_NOTE;
    }

    /* { state, brief, full }: what a student still needs, and the catalog's wording. */
    function getPrerequisite(courseCode) {
        const none = { state: 'none', brief: '', full: '' };
        if (!prerequisites || !prerequisiteModule) return none;
        if (!prerequisiteChecker || prerequisiteCheckerTerm !== classSearchTermKey) {
            prerequisiteCheckerTerm = classSearchTermKey;
            prerequisiteChecker = prerequisiteModule.createChecker(prerequisites, courseHistory || {}, classSearchTermKey);
        }
        const result = prerequisiteChecker(normalizeCourseKey(courseCode));
        const sentences = (...parts) => parts.filter(Boolean).map((part) => part.replace(/\.$/, '')).join('. ');
        const full = sentences(result.text, result.limit);
        if (!full) return none;
        if (!courseHistory || result.state === 'none' || result.state === 'unsure') return { state: courseHistory ? result.state : 'unsure', brief: full, full };
        const join = (items) => items.join(items.some((item) => / or /.test(item)) ? ', and ' : ' and ');
        const together = result.together.length ? `Take with ${join(result.together)}` : '';
        if (result.state === 'missing') {
            const needs = result.missing.length ? `Needs ${join(result.missing)}` : `Prerequisites not met: ${result.text}`;
            return { state: 'missing', brief: sentences(needs + (result.permission ? ', or permission' : ''), together, result.limit), full };
        }
        if (result.state === 'pending') return { state: 'pending', brief: sentences(result.pending.length ? `OK once you pass ${result.pending.join(' and ')}` : result.text, together, result.limit), full };
        return { state: 'met', brief: sentences('Prerequisites met', together, result.limit), full };
    }

    function applyPrerequisites() {
        if (!prerequisites) return;
        document.querySelectorAll('.thr-subcourse-btn[data-course]:not([data-prereq])').forEach((btn) => {
            const { state, brief } = getPrerequisite(btn.getAttribute('data-course'));
            if (!brief) return;
            btn.dataset.prereq = brief;
            btn.dataset.prereqState = state;
        });
    }

    function applyUnavailableCourseStyles() {
        loadPrerequisites();
        applyPrerequisites();
        document.querySelectorAll('.thr-subcourse-btn[data-course]').forEach((btn) => {
            const code = normalizeCourseKey(btn.getAttribute('data-course'));
            const unavailable = classSearchUnavailableCourses.has(code);
            const state = classSearchCourseStates.get(code);

            btn.classList.toggle('thr-subcourse-btn--unavailable', unavailable);
            // Fits (green) / conflict (yellow) only apply when the course is offered.
            btn.classList.toggle('thr-subcourse-btn--conflict', !unavailable && (state === 'conflict' || state === 'full'));
            btn.classList.toggle('thr-subcourse-btn--unknown', !unavailable && state === 'unknown');

            const missing = !unavailable && state === 'fits' && btn.dataset.prereqState === 'missing';
            btn.classList.toggle('thr-subcourse-btn--fits', !unavailable && state === 'fits' && !missing);
            btn.classList.toggle('thr-subcourse-btn--prereq', missing);
            const status = unavailable ? 'Not offered'
                : missing ? 'Needs prereq'
                : ({ fits: canJudgeFit() ? 'Fits' : 'Open', conflict: 'Conflicts', full: 'Full', notime: 'No set time', unknown: 'Not sure' })[state] || '';
            if ((btn.dataset.status || '') !== status) {
                if (status) btn.dataset.status = status;
                else delete btn.dataset.status;
            }

            if (unavailable) {
                btn.title = `No sections found for ${classSearchTermKey || 'this term'}`;
            } else if (missing) {
                btn.title = `Offered, but you are missing a prerequisite. ${getPrerequisite(code).full}`;
            } else if (state === 'fits') {
                btn.title = canJudgeFit()
                    ? `Open, non-conflicting section available for ${classSearchTermKey || 'this term'}. ${prerequisiteNote()}`
                    : `Open section available. ${OPEN_ONLY_HINT}`;
            } else if (state === 'conflict') {
                btn.title = `Offered, but every section conflicts with your schedule`;
            } else if (state === 'full') {
                btn.title = `Offered, but a section you need is full or waitlisted`;
            } else if (state === 'notime') {
                btn.title = `Offered, but an open section has no set time`;
            } else if (state === 'unknown') {
                btn.title = `Checked, but couldn't read section times — try this course again`;
            } else if ((btn.title || '').startsWith('No sections found') ||
                (btn.title || '').startsWith('Open, non-conflicting') ||
                (btn.title || '').startsWith('Offered, but') ||
                (btn.title || '').startsWith('Checked, but couldn')) {
                btn.removeAttribute('title');
            }
        });
    }

    function setCourseChipChecking(course, isChecking) {
        const code = normalizeCourseKey(course);
        document.querySelectorAll('.thr-subcourse-btn[data-course]').forEach((btn) => {
            if (normalizeCourseKey(btn.getAttribute('data-course')) === code) {
                btn.classList.toggle('thr-subcourse-btn--checking', !!isChecking);
            }
        });
    }

    function classSearchShowsEmptyResults() {
        const text = document.body?.innerText || '';
        return /no classes were found that match your search criteria/i.test(text);
    }

    // Course codes in the result headings, e.g. "Methods of Data Analysis | STOR 455".
    // The code only appears there, never in the section rows or cards.
    function getResultHeadings() {
        return [...document.querySelectorAll('h1, h2, h3, h4, h5')].map((el) => {
            if (el.closest('#thr-tracker-container, #thr-calendar-modal')) return null;
            const match = (el.textContent || '').match(/\|\s*([A-Z]{2,5})\s*(\d{2,3}[A-Z]?)\s*$/);
            return match ? { el, code: `${match[1]} ${match[2]}` } : null;
        }).filter(Boolean);
    }

    // The nearest course heading above a result row or card.
    function getOwningCourseCode(node, headings = getResultHeadings()) {
        let code = '';
        for (const heading of headings) {
            if (!(heading.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
            code = heading.code;
        }
        return code;
    }

    // Results come 50 sections at a time; ENGL 105 alone fills three pages.
    const pagerButton = (label) => [...document.querySelectorAll('button[aria-label="' + label + '"]')].find((btn) => !btn.disabled);

    async function goToResultPage(label) {
        const button = pagerButton(label);
        if (!button) return 'none';
        const pageNow = () => document.querySelector('button[aria-current="true"][aria-label^="page "], button[aria-current="page"]')?.getAttribute('aria-label') || '';
        const before = pageNow();
        const term = getCurrentClassSearchTerm();
        noteSearchStarted(100000);
        const serial = pendingSearch.serial;
        button.click();
        const deadline = Date.now() + SEARCH_ANSWER_MS;
        while (Date.now() < deadline) {
            await delay(150);
            if (pendingSearch.serial !== serial || getCurrentClassSearchTerm() !== term) return 'interrupted';
            if (speedrunCancelRequested) return 'slow';
            if (pageNow() !== before && !isPageLoading() && getResultHeadings().length) return 'found';
        }
        return 'slow';
    }

    // Adds the sections on later pages. Returns why it stopped, or '' when it has them all.
    async function readLaterResultPages(subject, catalog, sections) {
        const code = normalizeCourseKey(`${subject} ${catalog}`);
        for (let page = 2; page <= 12; page++) {
            // Courses are in order, so another course at the end means this one is complete.
            if (getResultHeadings().pop()?.code !== code) return '';
            const outcome = await goToResultPage('Go to next page');
            if (outcome === 'none') return '';
            if (outcome !== 'found') return outcome;
            if (getResultHeadings()[0]?.code !== code) return '';
            const more = await waitForParsedSections(subject, catalog);
            if (!more.length) return 'slow';
            const known = new Set(sections.map((s) => s.classNbr || s.section));
            sections.push(...more.filter((s) => !known.has(s.classNbr || s.section)));
        }
        return '';
    }

    function noteSearchStarted(giveUpMs) {
        pendingSearch.serial += 1;
        pendingSearch.at = Date.now();
        pendingSearch.giveUpMs = giveUpMs;
    }

    // Wait for the previous search to answer. Returns false if it still has not.
    async function waitForPreviousSearch() {
        const deadline = Date.now() + SEARCH_ANSWER_MS;
        const waiting = () => pendingSearch.at && Date.now() - pendingSearch.at < pendingSearch.giveUpMs &&
            (Date.now() - pendingSearch.at < 500 || !(classSearchShowsEmptyResults() || getResultHeadings().length));
        while (waiting()) {
            if (Date.now() > deadline) return false;
            await delay(200);
        }
        pendingSearch.at = 0;
        return true;
    }

    // The student's own searches, so a check never reads their results as its own.
    function watchStudentSearches() {
        const isSearchField = (el) => el instanceof HTMLInputElement && !el.closest('#thr-tracker-container') &&
            el.getAttribute('aria-expanded') !== 'true';
        document.addEventListener('click', (event) => {
            if (event.isTrusted && isClassSearchPage() && findClassSearchSearchButton()?.contains(event.target)) noteSearchStarted(15000);
        }, true);
        document.addEventListener('keydown', (event) => {
            if (event.isTrusted && event.key === 'Enter' && isClassSearchPage() && isSearchField(event.target)) noteSearchStarted(15000);
        }, true);
    }

    function isSearchFormBusy() {
        if (!speedrunActive && !searchFormInUse) return false;
        if (!speedrunActive) setTrackerSearchStatus('Still checking another course. Try again when it finishes.', 'info', true);
        return true;
    }

    // 'found' | 'empty' | 'slow' (no answer yet) | 'interrupted' (someone else searched)
    async function detectCourseSearchOutcome(subject, catalog, timeoutMs = SEARCH_ANSWER_MS) {
        const serial = pendingSearch.serial;
        const term = getCurrentClassSearchTerm();
        const code = normalizeCourseKey(`${subject} ${catalog}`);
        await delay(600);
        const deadline = Date.now() + timeoutMs;
        let otherCoursesOnly = 0;
        while (Date.now() < deadline) {
            if (pendingSearch.serial !== serial || getCurrentClassSearchTerm() !== term) return 'interrupted';
            if (speedrunCancelRequested) return 'slow';
            if (classSearchShowsEmptyResults()) return 'empty';
            const codes = getResultHeadings().map((heading) => heading.code);
            if (codes.includes(code)) return 'found';
            // Searching 455 can return only 455H: settled results without this course.
            otherCoursesOnly = codes.length ? otherCoursesOnly + 1 : 0;
            if (otherCoursesOnly >= 5) return 'empty';
            await delay(200);
        }
        return 'slow';
    }

    /* ── Schedule conflict + calendar (Phase 1–3) ── */

    function loadScheduleConflict() {
        if (scheduleConflictModulePromise) return scheduleConflictModulePromise;
        const moduleUrl = safeRuntimeGetUrl('extension/schedule-conflict.mjs');
        scheduleConflictModulePromise = import(moduleUrl).catch((error) => {
            console.warn('[TarHeelRatings] schedule-conflict module failed to load:', error);
            return null;
        });
        return scheduleConflictModulePromise;
    }

    // Pure: pull structured sections out of a single result card's text.
    // Returns [{ section, classNbr, statusRaw, isOpen, meetings:[{daysRaw,start,end}] }].
    function extractSectionsFromCardText(cardText, subject, catalog) {
        const text = String(cardText || '').replace(/\u00a0/g, ' ');
        const code = `${subject} ${catalog}`.toUpperCase();
        if (!text.toUpperCase().includes(code)) return [];

        const sectionIdRe = /(\d{2}[0-9A-Z][A-Z]?)[-\s]+([A-Z]{2,4})\s*\((\d{3,6})\)|([A-Z]{2,4})[-\s]+(\d{2}[0-9A-Z][A-Z]?)\s*\((\d{3,6})\)/g;
        const matches = [...text.matchAll(sectionIdRe)];

        const blocks = [];
        if (matches.length) {
            for (let i = 0; i < matches.length; i++) {
                const startIdx = matches[i].index;
                const endIdx = i + 1 < matches.length ? matches[i + 1].index : text.length;
                const m = matches[i];
                // 001-LEC (123)  OR  LEC-001 (123) / FLD-001 (123)
                const section = m[1] && m[2]
                    ? `${m[1]}-${m[2]}`
                    : `${m[5]}-${m[4]}`;
                const classNbr = m[3] || m[6] || '';
                blocks.push({
                    section,
                    classNbr,
                    text: text.slice(startIdx, endIdx),
                });
            }
        } else {
            blocks.push({ section: '', classNbr: '', text });
        }

        return blocks.map((block) => {
            const meetings = extractMeetingsFromText(block.text);
            const { statusRaw, isOpen } = parseSectionStatus((block.text.match(/Status:\s*(.*)$/i) || [])[1]);
            const componentMatch = String(block.section || '').match(/-([A-Za-z]{2,4})$/);
            return {
                section: block.section,
                classNbr: block.classNbr,
                component: componentMatch ? componentMatch[1].toUpperCase() : '',
                statusRaw,
                isOpen,
                meetings,
            };
        });
    }

    // "Open 63/107 …", "Closed 0/40 …", "Waitlisted 985/999 Open 0/24 …"
    function parseSectionStatus(text) {
        const match = String(text || '').trim().match(/^(Open|Closed|Wait\s*list(?:ed)?)\s*(\d+\s*\/\s*\d+)?/i);
        if (!match) return { statusRaw: '', isOpen: true };
        return { statusRaw: match[0].trim(), isOpen: /^open/i.test(match[1]) };
    }

    // One section from a wide-window results row, read by column heading.
    // Returns null when the row is not a section (loading, expanded details).
    function parseSectionTableRow(row) {
        const table = row.closest('[role="treegrid"], table');
        if (!table) return null;
        const headers = [...table.querySelectorAll('th')]
            .filter((th) => th.closest('[role="treegrid"], table') === table)
            .map((th) => (th.textContent || '').trim().toUpperCase());
        const cells = [...row.children];
        const sectionCol = headers.findIndex((h) => h.startsWith('SECTION'));
        if (sectionCol < 0 || cells.length !== headers.length) return null;

        const cellText = (name, from = cells) => {
            const index = headers.findIndex((h) => h.startsWith(name));
            if (index < 0) return '';
            // Join text nodes with spaces: "TuTh" and its spoken copy have none between them.
            const parts = [];
            const walker = document.createTreeWalker(from[index], NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) parts.push(walker.currentNode.textContent.trim());
            return parts.filter(Boolean).join(' ');
        };
        const id = cellText('SECTION').match(/(\d{2}[0-9A-Z][A-Z]?)\s*-\s*([A-Z]{2,4})\s*\((\d{3,6})\)/);
        if (!id) return null;

        // More meeting times may follow in rows of their own, without a section number.
        const rowsOfSection = [cells];
        for (let next = row.nextElementSibling; next && next.children.length === headers.length; next = next.nextElementSibling) {
            const more = [...next.children];
            if (cellText('SECTION', more)) break;
            rowsOfSection.push(more);
        }
        const everyRow = (name) => rowsOfSection.map((from) => cellText(name, from)).join(' ');

        const days = everyRow('DAYS').match(/\b(?:Mo|Tu|We|Th|Fr|Sa|Su)+\b/g) || [];
        // Each time is written twice, once for screen readers.
        const times = (name) => {
            const all = everyRow(name).match(/\d{1,2}:\d{2}\s*[AP]M/gi) || [];
            return all.length === days.length * 2 ? all.filter((_, i) => i % 2 === 0) : all;
        };
        const starts = times('START');
        const ends = times('END');
        const meetings = days
            .map((daysRaw, i) => ({ daysRaw, start: starts[i] || '', end: ends[i] || '' }))
            .filter((meeting) => meeting.start);
        return {
            section: `${id[1]}-${id[2]}`,
            classNbr: id[3],
            component: id[2],
            ...parseSectionStatus(cellText('STATUS')),
            meetings: meetings.length ? meetings : [{ daysRaw: 'TBA', start: '', end: '' }],
        };
    }

    function extractMeetingsFromText(block) {
        const text = String(block || '').replace(/\u00a0/g, ' ');
        const dayRe = /Days?:\s*([A-Za-z ]+?)(?=\s*(?:Start:|End:|Room:|Instructor:|Status:|Units:|Session:|Section:|Meeting|Dates:|$))/gi;
        const startRe = /Start:\s*(\d{1,2}:\d{2}\s*[APap][Mm])/gi;
        const endRe = /End:\s*(\d{1,2}:\d{2}\s*[APap][Mm])/gi;
        // "TuTh Tuesday Thursday": keep the code, drop the spoken copy.
        const days = [...text.matchAll(dayRe)]
            .map((m) => (m[1].match(/\b(?:Mo|Tu|We|Th|Fr|Sa|Su)+\b/) || [m[1].trim()])[0])
            .filter(Boolean);
        const starts = [...text.matchAll(startRe)].map((m) => m[1]);
        const ends = [...text.matchAll(endRe)].map((m) => m[1]);

        const count = Math.max(days.length, starts.length);
        if (count) {
            const meetings = [];
            for (let i = 0; i < count; i++) {
                const daysRaw = days[i] || days[0] || '';
                const start = starts[i] || starts[0] || '';
                const end = ends[i] || ends[0] || '';
                // Internship / independent-study rows often say Days: TBA with no clock times.
                if (/^tba$/i.test(daysRaw.trim()) && !start) {
                    meetings.push({ daysRaw: 'TBA', start: '', end: '' });
                    continue;
                }
                meetings.push({ daysRaw, start, end });
            }
            if (meetings.length) return meetings;
        }

        // Label-free list/accordion fallback: "MoWe 11:15 am 12:30 pm"
        const labelFree = extractLabelFreeMeetings(text);
        if (labelFree.length) return labelFree;

        // TBA-only sections (common for DATA 493 FLD / research / internship).
        if (/\bTBA\b/i.test(text)) {
            return [{ daysRaw: 'TBA', start: '', end: '' }];
        }
        return [];
    }

    // Bare column values from Class Search list rows (no "Days:" / "Start:" labels).
    function extractLabelFreeMeetings(raw) {
        const text = String(raw || '');
        const dayTokens = [...text.matchAll(/\b((?:Mo|Tu|We|Th|Fr|Sa|Su){2,14})\b/gi)].map((m) => m[1]);
        const fullDayChunks = [...text.matchAll(/\b((?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))*)\b/gi)]
            .map((m) => m[1]);
        const daysRawList = dayTokens.length ? dayTokens : fullDayChunks;
        const times = [...text.matchAll(/\b(\d{1,2}:\d{2}\s*[AaPp][Mm])\b/g)].map((m) => m[1]);
        if (!daysRawList.length || times.length < 1) return [];

        const meetings = [];
        // Pair each day token with the next two clock times when available.
        for (let i = 0; i < daysRawList.length; i++) {
            const start = times[i * 2] || times[0] || '';
            const end = times[i * 2 + 1] || times[1] || '';
            if (!start) continue;
            meetings.push({ daysRaw: daysRawList[i], start, end });
        }
        return meetings;
    }

    function getCardPrimaryCode(cardText) {
        const text = String(cardText || '');
        const withSection = text.match(/([A-Z]{2,5})\s+(\d{2,3}[A-Z]?)\s+\d{2}[0-9A-Z][A-Z]?[-\s]+[A-Z]{2,4}\s*\(/);
        if (withSection) return `${withSection[1]} ${withSection[2]}`.toUpperCase();
        const heading = text.match(/\|\s*([A-Z]{2,5})\s+(\d{2,3}[A-Z]?)/);
        if (heading) return `${heading[1]} ${heading[2]}`.toUpperCase();
        const bare = text.match(/\b([A-Z]{2,5})\s+(\d{3}[A-Z]?)\b/);
        if (bare) return `${bare[1]} ${bare[2]}`.toUpperCase();
        return '';
    }

    // Collect Class Search result containers (cards, accordion panels, list rows).
    // Prefers the smallest node that still owns a section id so strips attach to rows.
    function collectClassSearchResultNodes() {
        const candidates = [];
        const seen = new Set();
        const sectionHint = /\d{2}[0-9A-Z][A-Z]?[-\s]+[A-Z]{2,4}\s*\(\d{3,6}\)|[A-Z]{2,4}[-\s]+\d{2}[0-9A-Z][A-Z]?\s*\(\d{3,6}\)/;
        const skipSel = '#thr-tracker-container, #thr-calendar-modal, .thr-result-fit, .thr-class-search-launcher';

        const consider = (el) => {
            if (!el || seen.has(el) || el.closest(skipSel)) return;
            const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length > 8000) return;
            if (!sectionHint.test(text) && !/\|\s*[A-Z]{2,5}\s+\d{3}/.test(text)) return;
            seen.add(el);
            candidates.push(el);
        };

        document.querySelectorAll('[class*="MuiCard-root"], [class*="MuiAccordion"], [class*="MuiPaper"], [class*="MuiListItem"], li, tr, [role="row"]').forEach(consider);

        // Drop ancestors when a descendant is also a candidate (keep leaf-ish rows).
        return candidates.filter((node) => !candidates.some((other) => other !== node && node.contains(other)));
    }

    // Read one result row or card. Returns { code, section } or null.
    function parseResultNode(node, headings) {
        const text = (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
        const code = getOwningCourseCode(node, headings) || getCardPrimaryCode(text);
        if (!code) return null;
        const row = node.matches('tr') ? parseSectionTableRow(node) : null;
        if (row) return { code, section: row };
        const [subject, catalog] = code.split(' ');
        const section = extractSectionsFromCardText(`${code} ${text}`, subject, catalog)[0];
        return section?.section ? { code, section } : null;
    }

    // Sections currently shown for one course.
    function parseClassSearchResultSections(subject, catalog) {
        const target = normalizeCourseKey(`${subject} ${catalog}`);
        const headings = getResultHeadings();
        const sections = new Map();
        collectClassSearchResultNodes().forEach((node) => {
            const parsed = parseResultNode(node, headings);
            if (parsed?.code !== target) return;
            sections.set(parsed.section.classNbr || parsed.section.section, parsed.section);
        });
        return [...sections.values()];
    }

    function expandClassSearchResultAccordions() {
        const skipSel = '#thr-tracker-container, #thr-calendar-modal, #thr-class-search-tour-panel, #thr-class-search-tour-guide';
        const toggles = document.querySelectorAll(
            '[class*="MuiAccordionSummary"][aria-expanded="false"], button[aria-expanded="false"]'
        );
        let clicked = 0;
        toggles.forEach((btn) => {
            if (clicked >= 12) return;
            if (btn.closest(skipSel)) return;
            const text = (btn.innerText || btn.textContent || '');
            // Only expand result-ish rows, not random page chrome.
            if (!/\b[A-Z]{2,5}\s+\d{3}/.test(text) && !/\d{2}[0-9A-Z][A-Z]?[-\s]+[A-Z]{2,4}/.test(text)) return;
            try {
                btn.click();
                clicked++;
            } catch (_) { /* ignore */ }
        });
        return clicked;
    }

    // Course title can appear before section rows finish rendering (esp. FLD/IND/TBA).
    async function waitForParsedSections(subject, catalog, timeoutMs = 4500) {
        const deadline = Date.now() + timeoutMs;
        let sections = parseClassSearchResultSections(subject, catalog);
        if (sections.length) return sections;

        expandClassSearchResultAccordions();
        await delay(200);

        while (Date.now() < deadline) {
            sections = parseClassSearchResultSections(subject, catalog);
            if (sections.length) return sections;
            await delay(250);
            if (Date.now() < deadline) expandClassSearchResultAccordions();
        }
        return parseClassSearchResultSections(subject, catalog);
    }

    /* ── Class Search result-card schedule badges ── */

    let resultFitEnhanceTimer = 0;

    function queueEnhanceClassSearchResultCards() {
        if (!isClassSearchPage()) return;
        window.clearTimeout(resultFitEnhanceTimer);
        resultFitEnhanceTimer = window.setTimeout(() => {
            resultFitEnhanceTimer = 0;
            loadBusyMeetingsForTerm(() => {
                enhanceClassSearchResultCards();
            });
        }, 220);
    }

    function meetingPayloadFromParsed(parsed) {
        return {
            code: parsed.code,
            section: parsed.section.section,
            classNbr: parsed.section.classNbr,
            meetings: parsed.section.meetings,
            temporary: true,
        };
    }

    function isMeetingAlreadyPlanned(payload) {
        const id = `${payload.code || ''}|${payload.section || ''}|${payload.classNbr || ''}`;
        return temporaryMeetingsForTerm.some((m) => (m.id || `${m.code || ''}|${m.section || ''}|${m.classNbr || ''}`) === id);
    }

    async function enhanceClassSearchResultCards() {
        if (!isClassSearchPage()) return;
        const mod = await loadScheduleConflict();
        if (!mod) return;
        const busy = getBusyMeetings();
        const headings = getResultHeadings();

        collectClassSearchResultNodes().forEach((card) => {
            const parsed = parseResultNode(card, headings);
            if (!parsed?.section.meetings?.length) {
                card.querySelector('.thr-result-fit')?.remove();
                return;
            }
            const mount = card.matches('tr')
                ? (card.querySelector('td:last-child') || card)
                : card;
            let bar = mount.querySelector(':scope > .thr-result-fit, .thr-result-fit');
            // Prefer a direct child we own; if nested weirdly, reuse existing.
            if (!bar) {
                bar = document.createElement('div');
                bar.className = 'thr-result-fit';
                mount.appendChild(bar);
            }

            const annotated = mod.annotateSectionFits([parsed.section], busy, { openOnly: true, code: parsed.code })[0];
            const payload = meetingPayloadFromParsed(parsed);
            const planned = isMeetingAlreadyPlanned(payload);
            let tone = 'unknown';
            let label = 'Schedule unknown';
            if (annotated?.closed) {
                tone = 'closed';
                label = /wait\s*list/i.test(parsed.section.statusRaw || '') ? 'Waitlist' : 'Closed';
            } else if (annotated?.noTime) {
                label = 'No set time';
            } else if (annotated?.fits) {
                tone = canJudgeFit() ? 'fits' : 'unknown';
                label = canJudgeFit() ? 'Fits your week' : 'Open';
            } else if (annotated?.conflict) {
                tone = 'conflict';
                label = 'Conflicts with your week';
            }
            const prerequisite = getPrerequisite(parsed.code);
            if (annotated?.fits && prerequisite.state === 'missing') {
                tone = 'conflict';
                label = 'Needs prerequisite';
            }

            const sig = [parsed.code, parsed.section.classNbr, tone, label, planned ? '1' : '0', busy.length].join('|');
            if (bar.dataset.thrSig === sig && bar.querySelector('.thr-result-fit__add')) {
                return;
            }
            bar.dataset.thrSig = sig;
            bar.dataset.tone = tone;
            bar.dataset.planned = planned ? '1' : '0';
            bar.innerHTML =
                '<span class="thr-result-fit__badge" title="' + escapeHtml(label === 'Open' ? OPEN_ONLY_HINT : tone === 'fits' ? `${label}. ${prerequisiteNote()}` : label === 'Needs prerequisite' ? prerequisite.brief : label) + '">' +
                '<span class="thr-result-fit__label">' + escapeHtml(label) + '</span>' +
                '</span>' +
                '<button type="button" class="thr-result-fit__add"' + (planned ? ' disabled' : '') + '>' +
                '<span>' + (planned ? 'In plan' : 'Add to plan') + '</span></button>' +
                '<span class="thr-result-fit__drag" draggable="true" title="Drag onto the calendar icon">' +
                'Drag to calendar</span>';

            const addBtn = bar.querySelector('.thr-result-fit__add');
            addBtn?.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (isMeetingAlreadyPlanned(payload)) return;
                addTemporaryMeeting(payload, { announce: true });
            });

            const drag = bar.querySelector('.thr-result-fit__drag');
            drag?.addEventListener('dragstart', (e) => {
                const json = JSON.stringify(payload);
                e.dataTransfer?.setData('text/thr-meeting', json);
                e.dataTransfer?.setData('text/plain', json);
                e.dataTransfer.effectAllowed = 'copy';
                getCalendarLauncher()?.classList.add('thr-cal-drop-armed');
            });
            drag?.addEventListener('dragend', () => {
                getCalendarLauncher()?.classList.remove('thr-cal-drop-armed', 'thr-cal-drop-over');
            });
        });
    }

    function wireCalendarLauncherDropTarget(launcher) {
        if (!launcher || launcher.dataset.thrDropBound === '1') return;
        launcher.dataset.thrDropBound = '1';
        launcher.addEventListener('dragover', (e) => {
            if (![...((e.dataTransfer?.types) || [])].some((t) => t === 'text/thr-meeting' || t === 'text/plain')) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            launcher.classList.add('thr-cal-drop-over');
        });
        launcher.addEventListener('dragleave', () => launcher.classList.remove('thr-cal-drop-over'));
        launcher.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            launcher.classList.remove('thr-cal-drop-over', 'thr-cal-drop-armed');
            const raw = e.dataTransfer?.getData('text/thr-meeting') || e.dataTransfer?.getData('text/plain');
            if (!raw) return;
            try {
                const data = JSON.parse(raw);
                addTemporaryMeeting({
                    code: data.code,
                    section: data.section,
                    classNbr: data.classNbr,
                    meetings: data.meetings,
                    temporary: true,
                }, { announce: true, openCalendar: true });
            } catch (_) { /* ignore */ }
        });
    }

    /* ── Enrolled + temporary meeting storage ── */

    function isSchedulePage() {
        if (isPortalShell()) return false;
        if (document.querySelector('[aria-label="Class Schedule"]')) return true;
        if (/H_SCHEDULE\.FieldFormula/i.test(location.href)) return true;
        return document.title.trim() === 'Schedule';
    }

    function normalizeTermKey(text) {
        return String(text || '').toUpperCase().replace(/\s+/g, ' ').trim();
    }

    function readGridTerm() {
        const live = getFieldCurrentValue('Term', ['input#TERM']);
        if (live) return normalizeTermKey(live);
        // Schedule/cart pages surface the term in a heading/selector.
        const termEl = document.querySelector('[id*="TERM" i], [class*="term" i]');
        const m = (document.body?.innerText || '').match(/\b(20\d{2})\s+(Fall|Spring|Summer|Winter)\b/i);
        if (m) return normalizeTermKey(`${m[1]} ${m[2]}`);
        return normalizeTermKey(termEl?.textContent || '');
    }

    let lastScheduleScrapeSignature = '';
    let emptyScheduleTimer = 0;

    // Read the enrolled Schedule treegrid into meetings and persist per term.
    // ConnectCarolina keeps hidden loading bars on finished pages, so only visible ones count.
    function isPageLoading() {
        return [...document.querySelectorAll('[role="progressbar"]')]
            .some((el) => el.checkVisibility({ visibilityProperty: true }));
    }

    function scrapeAndStoreEnrolledSchedule() {
        const grid = document.querySelector('[aria-label="Class Schedule"]');
        // After the Term changes, the old term's classes stay up until loading ends.
        if (!grid || isPageLoading()) return;
        const term = readGridTerm();
        if (!term) return;

        // Skip redundant scrapes; the observer fires very frequently.
        const signature = term + '|' + (grid.textContent || '');
        if (signature === lastScheduleScrapeSignature) return;
        lastScheduleScrapeSignature = signature;

        const rows = grid.querySelectorAll('[role="row"]');
        const meetings = [];
        let classesListed = 0;
        const sectionOf = (text) => ({
            section: (text.match(/\d{2}[0-9A-Z][A-Z]?-[A-Z]{2,4}/) || [''])[0],
            classNbr: (text.match(/\((\d{3,6})\)/) || [])[1] || '',
        });
        rows.forEach((row) => {
            const cells = row.querySelectorAll('[role="gridcell"], [role="rowheader"]');
            if (cells.length < 6) return;
            classesListed += 1;
            const ct = (idx) => (cells[idx]?.textContent || '').trim();
            // Columns: CLASS | DESCRIPTION | INSTRUCTOR | DAYS | START | END | DATES | ROOM | WAIT LIST POSITION | ...
            const code = parseClassInfo(ct(0)).code;
            const daysRaw = ct(3);
            const start = ct(4);
            const end = ct(5);
            if (!daysRaw && !start) return;
            const waitlisted = /^\d/.test(ct(8)); // "-" when enrolled
            meetings.push({ code, ...sectionOf(ct(0)), daysRaw, start, end, source: 'enrolled', waitlisted });
        });

        // Narrow windows show labelled cards instead of rows.
        grid.querySelectorAll('[class*="MuiCard-root"]').forEach((card) => {
            const values = (label) => [...card.querySelectorAll('dt')]
                .filter((dt) => dt.textContent.replace(/[:\s]+$/, '').trim().toLowerCase() === label)
                .map((dt) => (dt.parentElement.querySelector('dd')?.textContent || '').trim());
            const code = (card.querySelector('h1, h2, h3, h4, h5, h6')?.textContent || '').trim();
            classesListed += 1;
            const section = sectionOf(values('section')[0] || '');
            const starts = values('start');
            const ends = values('end');
            const waitlisted = /^\d/.test(values('wait list position')[0] || '');
            values('days').forEach((daysRaw, i) => {
                if (!daysRaw && !starts[i]) return;
                meetings.push({ code, ...section, daysRaw, start: starts[i] || '', end: ends[i] || '', source: 'enrolled', waitlisted });
            });
        });

        // No classes at all: the page may still be loading, so look again before believing it.
        window.clearTimeout(emptyScheduleTimer);
        if (!classesListed) {
            emptyScheduleTimer = window.setTimeout(() => {
                const now = document.querySelector('[aria-label="Class Schedule"]');
                if (now && !isPageLoading() && readGridTerm() === term && term + '|' + (now.textContent || '') === signature) storeEnrolledSchedule(term, []);
            }, 8000);
            return;
        }
        storeEnrolledSchedule(term, meetings);
    }

    function storeEnrolledSchedule(term, meetings) {
        safeLocalStorageGet([ENROLLED_MEETINGS_KEY], (result) => {
            const map = result[ENROLLED_MEETINGS_KEY] || {};
            map[term] = meetings;
            safeLocalStorageSet({ [ENROLLED_MEETINGS_KEY]: map });
            if (normalizeTermKey(term) === normalizeTermKey(classSearchTermKey || getCurrentClassSearchTerm())) {
                enrolledMeetingsForTerm = meetings;
                scheduleReadForTerm = true;
                recolorAllCourseChips();
                queueEnhanceClassSearchResultCards();
                if (calendarModalOpen) renderScheduleCalendar();
            }
        });
    }

    function loadBusyMeetingsForTerm(callback) {
        return new Promise((resolve) => {
            safeLocalStorageGet([
                ENROLLED_MEETINGS_KEY,
                TEMPORARY_MEETINGS_KEY,
                COURSE_SECTIONS_KEY,
                CLASS_SEARCH_PREF_KEYS.term,
            ], (result) => {
                const term = getCurrentClassSearchTerm() || normalizeTermKey(result[CLASS_SEARCH_PREF_KEYS.term]);
                classSearchTermKey = term || classSearchTermKey;
                enrolledMeetingsForTerm = (result[ENROLLED_MEETINGS_KEY] || {})[term] || [];
                scheduleReadForTerm = !!(result[ENROLLED_MEETINGS_KEY] || {})[term];
                temporaryMeetingsForTerm = (result[TEMPORARY_MEETINGS_KEY] || {})[term] || [];
                setCourseSectionsFromMap(result[COURSE_SECTIONS_KEY] || {}, term);
                callback?.();
                resolve();
            });
        });
    }

    // Until the student has opened their schedule there is nothing to compare with.
    const PREREQ_NOTE = 'Prerequisites aren\'t checked. Sync your tracker to check them.';
    const OPEN_ONLY_HINT = 'Open your Schedule page once to check for conflicts';
    function canJudgeFit() {
        return scheduleReadForTerm;
    }

    function getBusyMeetings() {
        // A planned section keeps its times in a list.
        const planned = temporaryMeetingsForTerm.flatMap((item) => (item.meetings || [item])
            .map((meeting) => ({ ...meeting, code: item.code, section: item.section, classNbr: item.classNbr })));
        return [...enrolledMeetingsForTerm, ...planned];
    }

    function addTemporaryMeeting(meeting, opts = {}) {
        const term = getCurrentClassSearchTerm() || classSearchTermKey;
        if (!term || !meeting) return;
        advanceClassSearchTutorial(CLASS_SEARCH_TUTORIAL_PLAN_STEP, CLASS_SEARCH_TUTORIAL_CALENDAR_STEP);
        safeLocalStorageGet([TEMPORARY_MEETINGS_KEY], (result) => {
            const map = result[TEMPORARY_MEETINGS_KEY] || {};
            const list = map[term] || [];
            const id = meeting.id || `${meeting.code || ''}|${meeting.section || ''}|${meeting.classNbr || ''}`;
            if (list.some((m) => (m.id || `${m.code || ''}|${m.section || ''}|${m.classNbr || ''}`) === id)) {
                if (opts.announce !== false) {
                    setTrackerSearchStatus(`${meeting.code || 'Section'} is already in your plan.`, 'info', false);
                }
                return;
            }
            list.push({ ...meeting, id });
            map[term] = list;
            temporaryMeetingsForTerm = list;
            safeLocalStorageSet({ [TEMPORARY_MEETINGS_KEY]: map });
            recolorAllCourseChips();
            renderScheduleCalendar();
            queueEnhanceClassSearchResultCards();
            refreshCartPanel();
            updateTrackerCartBadge();
            if (opts.announce !== false) {
                setTrackerSearchStatus(
                    `Added ${meeting.code || ''} ${meeting.section || ''} to your plan.`.replace(/\s+/g, ' ').trim(),
                    'success',
                    false
                );
            }
            if (opts.openCalendar) openCalendarModal();
        });
    }

    function removeTemporaryMeeting(id) {
        const term = getCurrentClassSearchTerm() || classSearchTermKey;
        if (!term) return;
        safeLocalStorageGet([TEMPORARY_MEETINGS_KEY], (result) => {
            const map = result[TEMPORARY_MEETINGS_KEY] || {};
            const list = (map[term] || []).filter((m) => (m.id || `${m.code || ''}|${m.section || ''}|${m.classNbr || ''}`) !== id);
            if (list.length) map[term] = list; else delete map[term];
            temporaryMeetingsForTerm = list;
            safeLocalStorageSet({ [TEMPORARY_MEETINGS_KEY]: map });
            recolorAllCourseChips();
            renderScheduleCalendar();
            queueEnhanceClassSearchResultCards();
            refreshCartPanel();
            updateTrackerCartBadge();
        });
    }

    /* ── Classification + recolor ── */

    async function classifyCourseFromSections(course, sections) {
        const code = normalizeCourseKey(course);
        persistCourseSectionsForTerm(code, sections);
        const mod = await loadScheduleConflict();
        if (!mod) return 'unknown';
        const state = mod.classifySections(sections, getBusyMeetings(), { openOnly: true, code });
        if (state === 'empty') {
            classSearchCourseStates.delete(code);
            return 'empty';
        }
        classSearchCourseStates.set(code, state);
        applyUnavailableCourseStyles();
        applySectionChipFitStyles(code, sections, getBusyMeetings(), mod);
        if (trackerTab === 'sections') {
            if (normalizeCourseKey(sectionsPanelLoadingCourse) === code) {
                sectionsPanelLoadingCourse = '';
            }
            renderSectionsPanel(sectionsPanelCourse ? { courseCode: sectionsPanelCourse } : {});
        }
        return state;
    }

    async function recolorAllCourseChips() {
        const mod = await loadScheduleConflict();
        if (!mod) return;
        const busy = getBusyMeetings();
        classSearchCourseSections.forEach((sections, code) => {
            if (classSearchUnavailableCourses.has(code)) return;
            const state = mod.classifySections(sections, busy, { openOnly: true, code });
            if (state === 'empty') classSearchCourseStates.delete(code);
            else classSearchCourseStates.set(code, state);
            applySectionChipFitStyles(code, sections, busy, mod);
        });
        applyUnavailableCourseStyles();
        if (trackerTab === 'sections') renderSectionsPanel();
        if (trackerTab === 'cart') renderCartPanel();
        updateTrackerCartBadge();
    }

    // Color each section chip green (fits) / yellow (conflict) for a course.
    function applySectionChipFitStyles(courseCode, sections, busy, mod) {
        if (!mod?.annotateSectionFits) return;
        const annotated = mod.annotateSectionFits(sections, busy, { openOnly: true, code: courseCode });
        const byKey = new Map();
        annotated.forEach((section) => {
            const key = section.classNbr || section.section || '';
            if (key) byKey.set(String(key), section);
        });

        document.querySelectorAll(`.thr-section-chip[data-course="${escapeSelectorAttrValue(courseCode)}"]`).forEach((chip) => {
            const key = chip.dataset.classNbr || chip.dataset.section || '';
            const info = byKey.get(key);
            chip.classList.toggle('thr-section-chip--fits', !!(info && info.fits));
            chip.classList.toggle('thr-section-chip--conflict', !!(info && info.conflict));
            const closed = !!(info && info.closed) || chip.classList.contains('thr-section-chip--closed');
            chip.classList.toggle('thr-section-chip--closed', closed);
            const status = closed ? 'Closed' : (info?.fits ? (canJudgeFit() ? 'Fits' : 'Open') : (info?.conflict ? 'Conflict' : ''));
            if (status) chip.dataset.status = status;
            else delete chip.dataset.status;
            if (info?.fits) chip.title = canJudgeFit() ? `Fits your schedule. ${prerequisiteNote()}` : OPEN_ONLY_HINT;
            else if (info?.conflict) chip.title = 'Conflicts with your schedule';
            else if (info?.closed) chip.title = 'Section is closed';
        });
    }

    /* ── Tracker tabs: My Tracker / Sections / Cart ── */

    function listCachedCourseCodes() {
        return [...classSearchCourseSections.keys()]
            .filter((code) => {
                if (classSearchUnavailableCourses.has(code)) return false;
                const sections = classSearchCourseSections.get(code);
                return Array.isArray(sections) && sections.length > 0;
            })
            .sort();
    }

    function getCachedSectionsForCourse(courseCode) {
        const code = normalizeCourseKey(courseCode);
        const sections = classSearchCourseSections.get(code);
        return Array.isArray(sections) ? sections : [];
    }

    // True when Check sections / chip search already resolved this course for the term
    // (either found sections, or confirmed none are offered).
    function isCourseScanChecked(courseCode) {
        const code = normalizeCourseKey(courseCode);
        if (!code) return false;
        return classSearchCourseSections.has(code) && isFreshCheck(classSearchCheckedAt.get(code));
    }

    function formatCheckTime(...codes) {
        const times = codes.map((code) => classSearchCheckedAt.get(normalizeCourseKey(code))).filter(Boolean);
        return times.length ? new Date(Math.min(...times)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    }

    function getScanStatus(courseCodes) {
        const codes = [...new Set((Array.isArray(courseCodes) ? courseCodes : [])
            .map(normalizeCourseKey)
            .filter(Boolean))];
        const scanned = []; // has at least one cached section row
        const empty = []; // checked, no offerings this term
        const missing = []; // never successfully checked
        codes.forEach((code) => {
            const sections = getCachedSectionsForCourse(code);
            if (sections.length > 0) {
                scanned.push(code);
                return;
            }
            if (isCourseScanChecked(code)) {
                empty.push(code);
                return;
            }
            missing.push(code);
        });
        return {
            codes,
            scanned,
            empty,
            missing,
            checked: scanned.concat(empty),
            partial: missing.length > 0 && (scanned.length + empty.length) > 0,
            noneScanned: missing.length === codes.length && codes.length > 0,
            allScanned: missing.length === 0 && codes.length > 0,
        };
    }

    function getCourseCodesForActionDescriptor(requirement, actionDescriptor) {
        if (Array.isArray(actionDescriptor?.courses) && actionDescriptor.courses.length) {
            return [...new Set(actionDescriptor.courses
                .map(normalizeCourseKey)
                .filter((code) => !!extractStandaloneCourseSearch(code)))];
        }
        const rawTitle = String(requirement?.title || '').trim();
        const searchTitle = stripRequirementPrefix(rawTitle) || rawTitle;
        const standalone = extractStandaloneCourseSearch(searchTitle);
        if (standalone) {
            return [normalizeCourseKey(`${standalone.subject} ${standalone.catalog}`)];
        }
        return [];
    }

    function getIdeaSearchValues(requirement, actionDescriptor) {
        const fromSpec = actionDescriptor?.searchSpec?.type === 'IDEA'
            ? [actionDescriptor.searchSpec.attributeValue].filter(Boolean)
            : [];
        const fromDescriptor = Array.isArray(actionDescriptor?.genEdValues)
            ? actionDescriptor.genEdValues.filter(Boolean)
            : [];
        if (fromSpec.length || fromDescriptor.length) {
            return [...new Set([...fromSpec, ...fromDescriptor])];
        }
        const rawTitle = String(requirement?.title || '').trim();
        return findGenEdValue(rawTitle).length
            ? findGenEdValue(rawTitle)
            : findGenEdValue(stripRequirementPrefix(rawTitle) || rawTitle);
    }

    function isIdeaSearchRequirement(requirement, actionDescriptor) {
        if (actionDescriptor?.choiceConfig?.options?.length) return false;
        if ((actionDescriptor?.mode || '') === 'disabled') return false;
        if (actionDescriptor?.kind === 'gen_ed') return true;
        if (actionDescriptor?.searchSpec?.type === 'IDEA') return true;
        if (getCourseCodesForActionDescriptor(requirement, actionDescriptor).length) return false;
        return getIdeaSearchValues(requirement, actionDescriptor).length > 0;
    }

    function isSectionsDrillable(requirement, actionDescriptor) {
        if (actionDescriptor?.choiceConfig?.options?.length) return false;
        if ((actionDescriptor?.mode || 'disabled') === 'disabled') return false;
        // Only real SUBJ NNN course lists (or IDEA/gen-ed) — never subject_only level rules.
        if (getCourseCodesForActionDescriptor(requirement, actionDescriptor).length > 0) return true;
        return isIdeaSearchRequirement(requirement, actionDescriptor);
    }

    function buildSectionsFocusFromRecord(reqKey, record, programTitle = '') {
        const requirement = record?.requirement || null;
        const actionDescriptor = record?.actionDescriptor || {};
        if (!requirement) return null;
        const sectionDesc = getRequirementSectionDescriptor(requirement, classSearchTrackerContext);
        const courseCodes = getCourseCodesForActionDescriptor(requirement, actionDescriptor);
        if (courseCodes.length) {
            return {
                kind: 'courses',
                reqKey: String(reqKey || ''),
                title: String(requirement.title || '').trim() || 'Requirement',
                programTitle: programTitle || sectionDesc?.title || requirement.programLabel || '',
                sectionLabel: String(requirement.sectionLabel || '').trim(),
                courseCodes,
                truncated: courseCodes.length >= 24,
            };
        }
        if (isIdeaSearchRequirement(requirement, actionDescriptor)) {
            const genEdValues = getIdeaSearchValues(requirement, actionDescriptor);
            return {
                kind: 'idea_search',
                reqKey: String(reqKey || ''),
                title: String(requirement.title || '').trim() || 'Requirement',
                programTitle: programTitle || sectionDesc?.title || requirement.programLabel || '',
                sectionLabel: String(requirement.sectionLabel || '').trim(),
                courseCodes: [],
                genEdValues,
                searchSpec: actionDescriptor.searchSpec || { type: 'IDEA', attributeValue: genEdValues[0] || '' },
                truncated: false,
            };
        }
        return null;
    }

    function buildSectionsFocusFromCard(cardEl) {
        if (!cardEl) return null;
        const reqKey = cardEl.getAttribute('data-req-key') || '';
        const record = requirementRecordsByKey.get(reqKey);
        const fromChips = collectCardSpeedrunCourses(cardEl).map((item) => normalizeCourseKey(item.code));
        const focus = buildSectionsFocusFromRecord(
            reqKey,
            record || {
                requirement: {
                    title: cardEl.getAttribute('data-req-title') || '',
                    sectionLabel: cardEl.querySelector('.thr-tracker-card-meta')?.textContent || '',
                },
                actionDescriptor: {
                    mode: cardEl.getAttribute('data-thr-action-mode') || 'button-actions',
                    courses: fromChips,
                },
            },
            cardEl.closest('.thr-tracker-section')?.querySelector('.thr-tracker-section-title')?.textContent?.trim() || ''
        );
        if (!focus) return null;
        if (fromChips.length && focus.kind === 'courses') {
            focus.courseCodes = [...new Set(fromChips)];
        }
        return focus;
    }

    function buildSectionsOverviewModel() {
        const programs = [];
        const byKey = new Map();
        const entries = [...requirementRecordsByKey.entries()];

        entries.forEach(([reqKey, record]) => {
            const requirement = record?.requirement;
            const actionDescriptor = record?.actionDescriptor || {};
            if (!isSectionsDrillable(requirement, actionDescriptor)) return;

            const sectionDesc = getRequirementSectionDescriptor(requirement, classSearchTrackerContext);
            let program = byKey.get(sectionDesc.key);
            if (!program) {
                program = {
                    key: sectionDesc.key,
                    title: sectionDesc.title,
                    eyebrow: sectionDesc.eyebrow,
                    sortOrder: sectionDesc.sortOrder,
                    categories: [],
                };
                byKey.set(sectionDesc.key, program);
                programs.push(program);
            }

            const focus = buildSectionsFocusFromRecord(reqKey, record, sectionDesc.title);
            if (focus) program.categories.push(focus);
        });

        programs.sort((a, b) => {
            if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
            return a.title.localeCompare(b.title);
        });
        return programs;
    }

    function collectTrackerSpeedrunCourses(courseCodes, { missingOnly = true } = {}) {
        const unique = [];
        const seen = new Set();
        (Array.isArray(courseCodes) ? courseCodes : []).forEach((raw) => {
            const code = normalizeCourseKey(raw);
            const parsed = extractStandaloneCourseSearch(code);
            if (!parsed || seen.has(code)) return;
            if (missingOnly && isCourseScanChecked(code)) return;
            seen.add(code);
            unique.push({ code, parsed });
        });
        return unique;
    }

    function collectAllSectionsCourseCodes() {
        const codes = [];
        for (const record of requirementRecordsByKey.values()) {
            getCourseCodesForActionDescriptor(record?.requirement, record?.actionDescriptor || {})
                .forEach((code) => codes.push(code));
        }
        return [...new Set(codes.map(normalizeCourseKey).filter(Boolean))];
    }

    function formatSpeedrunEta(seconds) {
        const s = Math.max(0, Math.round(seconds || 0));
        if (s < 60) return `~${s}s`;
        const mins = Math.floor(s / 60);
        const rem = s % 60;
        return rem ? `~${mins}m ${rem}s` : `~${mins}m`;
    }

    const SPEEDRUN_DEFAULT_SECONDS_PER_COURSE = 5;

    // Keeps one click from sending hundreds of searches to ConnectCarolina.
    const MAX_COURSES_PER_CHECK = 40;

    function formatSectionsScanSummary(scan) {
        if (!scan?.codes?.length) return '';
        const parts = [`${scan.checked.length}/${scan.codes.length} checked`];
        if (scan.scanned.length) parts.push(`${scan.scanned.length} with sections`);
        if (scan.empty.length) parts.push(`${scan.empty.length} empty`);
        if (scan.missing.length) parts.push(`${scan.missing.length} not scanned`);
        return parts.join(' · ');
    }

    function buildSectionsCheckToolbarEl(courseCodes, { ideaCount = 0 } = {}) {
        const scan = getScanStatus(courseCodes);
        const allMissing = collectTrackerSpeedrunCourses(courseCodes, { missingOnly: true });
        const missingItems = allMissing.slice(0, MAX_COURSES_PER_CHECK);
        const checkLabel = allMissing.length > missingItems.length
            ? `Check next ${missingItems.length}`
            : 'Check unchecked';
        const eta = formatSpeedrunEta(missingItems.length * SPEEDRUN_DEFAULT_SECONDS_PER_COURSE);

        const bar = document.createElement('div');
        bar.className = 'thr-sections-toolbar';

        const status = document.createElement('div');
        status.className = 'thr-sections-toolbar__status';
        if (scan.codes.length) {
            status.textContent = formatSectionsScanSummary(scan);
        } else if (ideaCount > 0) {
            status.textContent = `${ideaCount} IDEA · Class Search only`;
        } else {
            status.textContent = 'No courses to check in this view.';
        }
        bar.appendChild(status);

        const actions = document.createElement('div');
        actions.className = 'thr-sections-toolbar__actions';

        if (missingItems.length) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'thr-sections-toolbar__check';
            btn.disabled = !!speedrunActive;
            btn.innerHTML =
                '<span class="thr-sections-toolbar__check-label">' + checkLabel + '</span>' +
                '<span class="thr-sections-toolbar__check-eta">' + escapeHtml(eta) + '</span>';
            btn.title = `Check ${missingItems.length} course${missingItems.length === 1 ? '' : 's'} not scanned yet (${eta})`;
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                startSectionsCourseCheck(courseCodes);
            });
            actions.appendChild(btn);
        } else if (scan.codes.length) {
            const again = document.createElement('button');
            again.type = 'button';
            again.className = 'thr-sections-toolbar__check';
            again.disabled = !!speedrunActive;
            again.innerHTML = '<span class="thr-sections-toolbar__check-label">Check again</span>';
            again.title = 'Look these courses up again for new sections and open seats';
            again.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                startSectionsCourseCheck(courseCodes, { missingOnly: false });
            });
            actions.appendChild(again);
            const done = document.createElement('div');
            done.className = 'thr-sections-toolbar__done';
            done.textContent = (scan.scanned.length ? 'All checked' : 'All checked, none offered') +
                ` since ${formatCheckTime(...scan.codes)}`;
            actions.appendChild(done);
        }

        if (actions.childNodes.length) bar.appendChild(actions);
        return bar;
    }

    function findSectionsFocusForCourse(courseCode, preferredReqKey = '') {
        const code = normalizeCourseKey(courseCode);
        if (!code) return null;
        if (preferredReqKey && requirementRecordsByKey.has(preferredReqKey)) {
            const focus = buildSectionsFocusFromRecord(preferredReqKey, requirementRecordsByKey.get(preferredReqKey));
            if (focus?.courseCodes.includes(code)) return focus;
        }
        for (const [reqKey, record] of requirementRecordsByKey.entries()) {
            const focus = buildSectionsFocusFromRecord(reqKey, record);
            if (focus?.courseCodes.includes(code)) return focus;
        }
        return {
            kind: 'courses',
            reqKey: '',
            title: code,
            programTitle: '',
            sectionLabel: '',
            courseCodes: [code],
            truncated: false,
        };
    }

    function clearSectionsPanelFocus() {
        sectionsPanelMode = 'overview';
        sectionsPanelFocus = null;
        sectionsPanelCourse = '';
        sectionsPanelLoadingCourse = '';
    }

    function getSectionsAccordionOpen(key, defaultOpen = false) {
        if (sectionsAccordionState.has(key)) return !!sectionsAccordionState.get(key);
        return !!defaultOpen;
    }

    function setSectionsAccordionOpen(key, open) {
        sectionsAccordionState.set(key, !!open);
    }

    function formatSectionMeetingLabel(section) {
        const meetings = Array.isArray(section?.meetings) ? section.meetings : [];
        if (!meetings.length) return 'TBA';
        return meetings.map((m) => {
            if (m.start) return `${m.daysRaw || ''} ${m.start}${m.end ? '–' + m.end : ''}`.trim();
            return m.daysRaw || 'TBA';
        }).join(' · ');
    }

    function formatTemporaryMeetingLabel(meeting) {
        const meetings = Array.isArray(meeting?.meetings) ? meeting.meetings : [];
        if (!meetings.length) return 'TBA';
        return meetings.map((m) => {
            if (m.start) return `${m.daysRaw || ''} ${m.start}${m.end ? '–' + m.end : ''}`.trim();
            return m.daysRaw || 'TBA';
        }).join(' · ');
    }

    function buildSectionMeetingPayload(courseCode, section) {
        return {
            code: normalizeCourseKey(courseCode),
            section: section.section || '',
            classNbr: section.classNbr || '',
            meetings: section.meetings || [],
            temporary: true,
        };
    }

    function createSectionCardElement(courseCode, section, opts = {}) {
        const code = normalizeCourseKey(courseCode);
        const payload = buildSectionMeetingPayload(code, section);
        const planned = isMeetingAlreadyPlanned(payload);
        const timeText = formatSectionMeetingLabel(section);
        let tone = 'unknown';
        let badge = 'Unknown';
        if (section.closed || section.isOpen === false) {
            tone = 'closed';
            badge = /wait\s*list/i.test(String(section.statusRaw || '')) ? 'Waitlist' : 'Closed';
        } else if (section.noTime) {
            badge = 'No set time';
        } else if (section.fits) {
            tone = canJudgeFit() ? 'fits' : 'unknown';
            badge = canJudgeFit() ? 'Fits' : 'Open';
        } else if (section.conflict) {
            tone = 'conflict';
            badge = 'Conflict';
        }

        const searchText = [
            code,
            section.section,
            section.classNbr,
            section.component,
            section.statusRaw,
            timeText,
            badge,
        ].filter(Boolean).join(' ').toLowerCase();

        const card = document.createElement('div');
        card.className = 'thr-sec-card thr-sec-card--' + tone +
            (planned ? ' thr-sec-card--planned' : '') +
            (opts.highlight ? ' thr-sec-card--highlight' : '');
        card.setAttribute('draggable', 'true');
        card.dataset.course = code;
        card.dataset.section = section.section || '';
        card.dataset.classNbr = section.classNbr || '';
        card.dataset.meeting = JSON.stringify(payload);
        card.dataset.thrSearch = searchText;
        card.title = [code, section.section, section.classNbr ? '#' + section.classNbr : '', timeText]
            .filter(Boolean).join(' · ');

        card.innerHTML =
            '<span class="thr-sec-card__course">' + escapeHtml(code) + '</span>' +
            '<span class="thr-sec-card__id">' + escapeHtml(section.section || 'Section') + '</span>' +
            '<span class="thr-sec-card__time">' + escapeHtml(timeText) + '</span>' +
            '<span class="thr-sec-card__badge" data-status="' + escapeHtml(badge) + '">' + escapeHtml(badge) + '</span>' +
            '<button type="button" class="thr-sec-card__search" title="Filter by this section">' +
            ICON.search + '</button>' +
            '<button type="button" class="thr-sec-card__add"' + (planned ? ' disabled' : '') +
            ' title="' + (planned ? 'In plan' : 'Add to plan') + '">' +
            ICON.calendar + '</button>';

        card.addEventListener('dragstart', (e) => {
            const json = card.dataset.meeting || '';
            e.dataTransfer?.setData('text/thr-meeting', json);
            e.dataTransfer?.setData('text/plain', json);
            e.dataTransfer.effectAllowed = 'copy';
            getCalendarLauncher()?.classList.add('thr-cal-drop-armed');
        });
        card.addEventListener('dragend', () => {
            getCalendarLauncher()?.classList.remove('thr-cal-drop-armed', 'thr-cal-drop-over');
        });
        card.querySelector('.thr-sec-card__add')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (planned) return;
            addTemporaryMeeting(payload, { announce: true });
        });
        card.querySelector('.thr-sec-card__search')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const seed = String(section.classNbr || code || section.section || '').trim();
            if (typeof opts.onSearch === 'function') opts.onSearch(seed, card);
        });
        return card;
    }

    function annotateSectionsForCourse(courseCode, mod, busy) {
        const sections = getCachedSectionsForCourse(courseCode);
        if (!sections.length) return [];
        return mod?.annotateSectionFits
            ? mod.annotateSectionFits(sections, busy, { openOnly: true, code: courseCode })
            : sections.map((s) => ({ ...s, fits: false, conflict: false, closed: s.isOpen === false }));
    }

    function collectCategorySectionRows(focus, mod, busy) {
        const rows = [];
        getScanStatus(focus.courseCodes).scanned.forEach((code) => {
            annotateSectionsForCourse(code, mod, busy).forEach((section) => {
                rows.push({ code, section });
            });
        });
        rows.sort((a, b) => {
            const byCourse = a.code.localeCompare(b.code);
            if (byCourse) return byCourse;
            return String(a.section.section || '').localeCompare(String(b.section.section || ''));
        });
        return rows;
    }

    function buildSectionsScanNoteEl(scan, { truncated = false, loadingCourse = '', allowCheckMissing = true } = {}) {
        // Keep this minimal — only surface incomplete-scan / loading states.
        // "empty" courses were checked and have no offerings; they are not missing.
        const loadingCode = normalizeCourseKey(loadingCourse);
        const stillLoading = loadingCode && scan.missing.includes(loadingCode);
        let line = '';
        if (stillLoading) {
            line = `Searching ${loadingCode}…`;
        } else if (scan.noneScanned) {
            line = `${scan.codes.length} course${scan.codes.length === 1 ? '' : 's'} not scanned yet`;
        } else if (scan.missing.length) {
            line = `${scan.missing.length} not scanned yet`;
        } else if (scan.empty?.length && !scan.scanned.length) {
            line = 'Checked — no sections offered this term';
        } else if (truncated) {
            line = 'List capped at 24 courses';
        }
        if (!line) return null;

        const note = document.createElement('div');
        note.className = 'thr-sections-scan-note';
        note.innerHTML =
            '<div class="thr-sections-scan-note__text">' + escapeHtml(line) + '</div>' +
            (scan.missing.length && allowCheckMissing
                ? '<button type="button" class="thr-sections-scan-note__action">Check unchecked</button>'
                : '');
        note.querySelector('.thr-sections-scan-note__action')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            startSectionsCourseCheck(scan.missing);
        });
        return note;
    }

    function applySectionsCategoryFilter(categoryEl, query) {
        if (!categoryEl) return;
        const q = String(query || '').trim().toLowerCase();
        const cards = [...categoryEl.querySelectorAll('.thr-sec-card')];
        let visible = 0;
        cards.forEach((card) => {
            const hay = card.dataset.thrSearch || '';
            const match = !q || hay.includes(q);
            card.hidden = !match;
            if (match) visible += 1;
        });
        const empty = categoryEl.querySelector('.thr-sections-category__filter-empty');
        if (empty) empty.hidden = !q || visible > 0;
        const countEl = categoryEl.querySelector('.thr-sections-category__filter-count');
        if (countEl) {
            countEl.textContent = q
                ? `${visible}/${cards.length}`
                : `${cards.length}`;
        }
    }

    function buildSectionsCategoryMeta(focus, scan, rows) {
        if (focus.kind === 'idea_search') {
            const value = focus.genEdValues?.[0] || focus.searchSpec?.attributeValue || 'IDEA';
            return value.length > 22 ? 'IDEA' : value;
        }
        if (rows.length) return String(rows.length);
        if (scan.missing.length) return `${scan.missing.length} left`;
        if (scan.empty.length && !scan.scanned.length) return 'empty';
        return '0';
    }

    function buildSectionsIdeaBodyEl(focus) {
        const values = (focus.genEdValues || []).filter(Boolean);
        const primary = values[0] || focus.searchSpec?.attributeValue || '';
        const body = document.createElement('div');
        body.className = 'thr-sections-idea';

        const copy = document.createElement('div');
        copy.className = 'thr-sections-idea__copy';
        copy.textContent = primary
            ? `Gen Ed / university requirement — Class Search only (IDEA → ${primary}). Section cards are not listed here.`
            : 'Gen Ed / university requirement — Class Search only. Open IDEA search; section cards are not listed here.';
        body.appendChild(copy);

        if (values.length > 1) {
            const list = document.createElement('div');
            list.className = 'thr-sections-idea__values';
            list.textContent = values.join(' · ');
            body.appendChild(list);
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'thr-sections-idea__btn';
        btn.innerHTML = ICON.search + '<span>Open IDEA search</span>';
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleRequirementClick(focus.title, {
                cardKey: focus.reqKey || '',
                searchSpec: focus.searchSpec || (primary ? { type: 'IDEA', attributeValue: primary } : null),
                genEdValues: values,
            });
        });
        body.appendChild(btn);
        return body;
    }

    function buildSectionsCategoryEl(focus, mod, busy, { overview = false, focused = false } = {}) {
        const isIdea = focus.kind === 'idea_search';
        const scan = getScanStatus(focus.courseCodes || []);
        const catKey = `cat:${focus.reqKey || focus.title}`;
        const defaultOpen = !!focused ||
            (!!sectionsPanelCourse && (focus.courseCodes || []).includes(normalizeCourseKey(sectionsPanelCourse)));
        const open = getSectionsAccordionOpen(catKey, defaultOpen);
        const rows = isIdea ? [] : collectCategorySectionRows(focus, mod, busy);
        const loadingCode = normalizeCourseKey(sectionsPanelLoadingCourse);
        const initialFilter = normalizeCourseKey(sectionsPanelCourse) || sectionsCategoryFilters.get(catKey) || '';

        const box = document.createElement('article');
        box.className = 'thr-sections-category' +
            (focused ? ' thr-sections-category--focused' : '') +
            (open ? ' thr-sections-category--open' : '') +
            (isIdea ? ' thr-sections-category--idea' : '');
        box.dataset.reqKey = focus.reqKey || '';
        box.dataset.thrCatKey = catKey;
        box.dataset.thrKind = focus.kind || 'courses';

        const header = document.createElement('div');
        header.className = 'thr-sections-category__header';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'thr-sections-category__toggle';
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.innerHTML =
            '<span class="thr-sections-chevron" aria-hidden="true">' + ICON.chevronDown + '</span>' +
            '<span class="thr-sections-category__title">' + escapeHtml(focus.title) + '</span>' +
            '<span class="thr-sections-category__meta">' + escapeHtml(buildSectionsCategoryMeta(focus, scan, rows)) + '</span>';
        toggle.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const currentlyOpen = box.classList.contains('thr-sections-category--open');
            const next = !currentlyOpen;
            setSectionsAccordionOpen(catKey, next);
            box.classList.toggle('thr-sections-category--open', next);
            toggle.setAttribute('aria-expanded', next ? 'true' : 'false');
        });
        header.appendChild(toggle);

        if (overview) {
            const drill = document.createElement('button');
            drill.type = 'button';
            drill.className = 'thr-sections-category__drill';
            drill.title = 'Open category';
            drill.textContent = 'Open';
            drill.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                setSectionsAccordionOpen(catKey, true);
                openSectionsPanelForCategory(focus);
            });
            header.appendChild(drill);
        }

        box.appendChild(header);

        const body = document.createElement('div');
        body.className = 'thr-sections-category__body';

        if (isIdea) {
            body.appendChild(buildSectionsIdeaBodyEl(focus));
            box.appendChild(body);
            return box;
        }

        const checkedCode = focused ? normalizeCourseKey(sectionsPanelCourse) : '';
        if (checkedCode && (focus.courseCodes || []).includes(checkedCode) && isCourseScanChecked(checkedCode)) {
            const recheck = document.createElement('div');
            recheck.className = 'thr-sections-recheck';
            recheck.innerHTML = '<span>' + escapeHtml(`${checkedCode} checked at ${formatCheckTime(checkedCode)}`) + '</span>' +
                '<button type="button" class="thr-sections-recheck__btn">Check again</button>';
            const again = recheck.querySelector('button');
            again.disabled = speedrunActive || searchFormInUse;
            again.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                startSectionsCourseCheck([checkedCode], { missingOnly: false });
            });
            body.appendChild(recheck);
        }

        const prerequisite = focused ? getPrerequisite(sectionsPanelCourse) : null;
        if (prerequisite?.full) {
            const line = document.createElement('div');
            line.className = 'thr-sections-prereq';
            line.innerHTML = '<strong>' + escapeHtml(normalizeCourseKey(sectionsPanelCourse)) + '</strong> ' +
                (prerequisite.brief === prerequisite.full ? '' : '<span class="thr-sections-prereq__result" data-state="' + prerequisite.state + '">' + escapeHtml(prerequisite.brief) + '</span><br>') +
                escapeHtml(prerequisite.full);
            body.appendChild(line);
        }

        const note = buildSectionsScanNoteEl(scan, {
            truncated: !!focus.truncated,
            loadingCourse: focused ? loadingCode : '',
            allowCheckMissing: !!focused,
        });
        if (note) body.appendChild(note);

        if (!rows.length && !loadingCode) {
            const empty = document.createElement('div');
            empty.className = 'thr-sections-category__empty';
            if (!scan.codes.length) {
                empty.textContent = 'No courses listed.';
            } else if (scan.missing.length) {
                empty.textContent = 'No sections yet — use Check unchecked above.';
            } else {
                empty.textContent = 'No sections offered for these courses this term.';
            }
            body.appendChild(empty);
            box.appendChild(body);
            return box;
        }

        const filterRow = document.createElement('div');
        filterRow.className = 'thr-sections-category__filter';
        filterRow.innerHTML =
            '<span class="thr-sections-category__filter-icon" aria-hidden="true">' + ICON.search + '</span>' +
            '<input type="search" class="thr-sections-category__filter-input" placeholder="Filter by course, section, class #, time…" autocomplete="off">' +
            '<span class="thr-sections-category__filter-count"></span>';
        const filterInput = filterRow.querySelector('.thr-sections-category__filter-input');
        if (filterInput && initialFilter) filterInput.value = initialFilter;
        filterInput?.addEventListener('input', () => {
            const value = filterInput.value || '';
            sectionsCategoryFilters.set(catKey, value);
            applySectionsCategoryFilter(box, value);
        });
        filterInput?.addEventListener('click', (e) => e.stopPropagation());
        body.appendChild(filterRow);

        const grid = document.createElement('div');
        grid.className = 'thr-sections-category__grid';

        const onSearch = (seed) => {
            if (!filterInput) return;
            filterInput.value = seed;
            sectionsCategoryFilters.set(catKey, seed);
            applySectionsCategoryFilter(box, seed);
            filterInput.focus();
            filterInput.select();
        };

        rows.forEach(({ code, section }) => {
            grid.appendChild(createSectionCardElement(code, section, {
                highlight: normalizeCourseKey(code) === normalizeCourseKey(sectionsPanelCourse),
                onSearch,
            }));
        });

        if (loadingCode && scan.missing.includes(loadingCode)) {
            const loadingEl = document.createElement('div');
            loadingEl.className = 'thr-sections-category__empty';
            loadingEl.textContent = `Searching ${loadingCode}…`;
            grid.appendChild(loadingEl);
        }

        body.appendChild(grid);

        const filterEmpty = document.createElement('div');
        filterEmpty.className = 'thr-sections-category__filter-empty';
        filterEmpty.hidden = true;
        filterEmpty.textContent = 'No sections match that filter.';
        body.appendChild(filterEmpty);

        box.appendChild(body);
        applySectionsCategoryFilter(box, initialFilter);
        return box;
    }

    function getTrackerTabButtons() {
        return [...(getTrackerSidebar()?.querySelectorAll('.thr-tracker-tab[data-tab]') || [])];
    }

    function getTrackerPanel(tab) {
        return document.getElementById('thr-tracker-panel-' + tab);
    }

    function updateTrackerCartBadge() {
        const badge = getTrackerSidebar()?.querySelector('.thr-tracker-tab__badge');
        if (!badge) return;
        const count = temporaryMeetingsForTerm.length;
        badge.textContent = String(count);
        badge.hidden = count < 1;
    }

    function syncTrackerTabChrome() {
        const sidebar = getTrackerSidebar();
        if (!sidebar) return;
        getTrackerTabButtons().forEach((btn) => {
            const active = btn.getAttribute('data-tab') === trackerTab;
            btn.classList.toggle('thr-tracker-tab--active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        TRACKER_TABS.forEach((tab) => {
            const panel = getTrackerPanel(tab);
            if (!panel) return;
            const active = tab === trackerTab;
            panel.classList.toggle('thr-tracker-panel--active', active);
            panel.hidden = !active;
        });
        updateTrackerCartBadge();
    }

    function setTrackerTab(tab, opts = {}) {
        const next = TRACKER_TABS.includes(tab) ? tab : 'tracker';
        trackerTab = next;
        if (next === 'tracker' && officialCoursesChanged) {
            rebuildTrackerSidebar();
            return;
        }
        setClassSearchTrackerOpen(true);
        syncTrackerTabChrome();
        if (next === 'sections') {
            renderSectionsPanel(opts);
        } else if (next === 'cart') {
            renderCartPanel();
        }
    }

    function openSectionsOverview() {
        sectionsPanelMode = 'overview';
        sectionsPanelFocus = null;
        sectionsPanelCourse = '';
        sectionsPanelLoadingCourse = '';
        setTrackerTab('sections');
    }

    function openSectionsPanelForCategory(cardOrFocus, opts = {}) {
        let focus = null;
        if (cardOrFocus && (cardOrFocus.kind === 'courses' || cardOrFocus.kind === 'idea_search')) {
            focus = cardOrFocus;
        } else if (cardOrFocus && Array.isArray(cardOrFocus.courseCodes) && typeof cardOrFocus.getAttribute !== 'function') {
            focus = { kind: 'courses', truncated: false, ...cardOrFocus };
        } else {
            focus = buildSectionsFocusFromCard(cardOrFocus);
        }
        if (!focus) {
            setTrackerSearchStatus('No Class Search / sections action for this requirement.', 'warning', false);
            return;
        }
        if (focus.kind === 'courses' && !(focus.courseCodes || []).length) {
            setTrackerSearchStatus('No browseable course list for this requirement.', 'warning', false);
            return;
        }
        sectionsPanelMode = 'category';
        sectionsPanelFocus = focus;
        sectionsPanelCourse = normalizeCourseKey(opts.courseCode || '');
        if (opts.loading === true) {
            sectionsPanelLoadingCourse = sectionsPanelCourse;
        } else if (opts.loading === false) {
            sectionsPanelLoadingCourse = '';
        }
        setTrackerTab('sections', opts);
    }

    function openSectionsPanelForCourse(courseCode, opts = {}) {
        const code = normalizeCourseKey(courseCode);
        if (!code) {
            openSectionsOverview();
            return;
        }
        const focus = findSectionsFocusForCourse(code, opts.reqKey || opts.cardKey || '');
        openSectionsPanelForCategory(focus, {
            ...opts,
            courseCode: code,
            loading: !!opts.loading,
        });
    }

    // Back-compat alias used by older call sites / chip search completion.
    function openSectionsPanel(courseCode, opts = {}) {
        if (opts.groupCodes) {
            openSectionsPanelForCategory({
                reqKey: opts.reqKey || opts.cardKey || '',
                title: opts.title || normalizeCourseKey(courseCode) || 'Sections',
                programTitle: opts.programTitle || '',
                sectionLabel: opts.sectionLabel || '',
                courseCodes: opts.groupCodes.map(normalizeCourseKey).filter(Boolean),
                truncated: false,
            }, { ...opts, courseCode });
            return;
        }
        openSectionsPanelForCourse(courseCode, opts);
    }

    function openSectionsPanelForGroup(cardEl) {
        openSectionsPanelForCategory(cardEl);
    }

    async function renderSectionsPanel(opts = {}) {
        const panel = getTrackerPanel('sections');
        if (!panel || trackerTab !== 'sections') return;

        if (opts.courseCode) sectionsPanelCourse = normalizeCourseKey(opts.courseCode);
        if (opts.loading === true) {
            sectionsPanelLoadingCourse = normalizeCourseKey(opts.courseCode || sectionsPanelCourse || sectionsPanelLoadingCourse);
        } else if (opts.loading === false || opts.clearLoading) {
            sectionsPanelLoadingCourse = '';
        }

        // Refresh focus course lists from live records when possible.
        if (sectionsPanelMode === 'category' && sectionsPanelFocus?.reqKey) {
            const refreshed = buildSectionsFocusFromRecord(
                sectionsPanelFocus.reqKey,
                requirementRecordsByKey.get(sectionsPanelFocus.reqKey),
                sectionsPanelFocus.programTitle
            );
            if (refreshed) sectionsPanelFocus = refreshed;
        }

        const backBtn = panel.querySelector('.thr-sections-panel__back');
        const titleEl = panel.querySelector('.thr-sections-panel__title');
        const subEl = panel.querySelector('.thr-sections-panel__sub');
        const toolbarEl = panel.querySelector('.thr-sections-panel__toolbar');
        const emptyEl = panel.querySelector('.thr-sections-panel__empty');
        const contentEl = panel.querySelector('.thr-sections-panel__content');
        const termLabel = classSearchTermKey || 'This term';

        if (backBtn) {
            const showBack = sectionsPanelMode === 'category';
            backBtn.hidden = !showBack;
            backBtn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                openSectionsOverview();
            };
        }

        const mod = await loadScheduleConflict();
        // Async gap: a course may have finished (incl. empty) while we awaited.
        if (sectionsPanelLoadingCourse && isCourseScanChecked(sectionsPanelLoadingCourse)) {
            sectionsPanelLoadingCourse = '';
        }
        if (opts.clearLoading || opts.loading === false) {
            sectionsPanelLoadingCourse = '';
        }
        const busy = getBusyMeetings();

        const fillToolbar = (courseCodes, ideaCount = 0) => {
            if (!toolbarEl) return;
            toolbarEl.hidden = false;
            toolbarEl.innerHTML = '';
            toolbarEl.appendChild(buildSectionsCheckToolbarEl(courseCodes, { ideaCount }));
        };

        if (sectionsPanelMode === 'category' && sectionsPanelFocus) {
            const focus = sectionsPanelFocus;
            if (titleEl) titleEl.textContent = focus.title;
            if (subEl) {
                const bits = [focus.programTitle, termLabel].filter(Boolean);
                if (focus.kind === 'idea_search') bits.push('IDEA search');
                subEl.textContent = bits.join(' · ');
            }
            if (focus.kind === 'idea_search') {
                fillToolbar([], 1);
            } else {
                fillToolbar(focus.courseCodes || [], 0);
            }
            if (emptyEl) emptyEl.hidden = true;
            if (!contentEl) return;
            contentEl.hidden = false;
            contentEl.innerHTML = '';
            contentEl.appendChild(buildSectionsCategoryEl(focus, mod, busy, { focused: true }));

            if (sectionsPanelCourse) {
                const target = contentEl.querySelector(
                    `.thr-sec-card[data-course="${CSS.escape(normalizeCourseKey(sectionsPanelCourse))}"]:not([hidden])`
                );
                target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
            return;
        }

        // Overview
        sectionsPanelMode = 'overview';
        const programs = buildSectionsOverviewModel();
        const allCodes = programs.flatMap((p) => p.categories.flatMap((c) => c.courseCodes || []));
        const ideaCount = programs.reduce(
            (n, p) => n + p.categories.filter((c) => c.kind === 'idea_search').length,
            0
        );

        if (titleEl) titleEl.textContent = 'Sections';
        if (subEl) {
            const ideaBit = ideaCount ? `${ideaCount} IDEA (search only)` : '';
            subEl.textContent = [termLabel, ideaBit].filter(Boolean).join(' · ');
        }
        fillToolbar(allCodes, ideaCount);

        if (!programs.length) {
            if (toolbarEl) toolbarEl.hidden = true;
            if (emptyEl) {
                emptyEl.hidden = false;
                emptyEl.textContent = classSearchMissingRequirements.length
                    ? 'No browseable categories yet.'
                    : 'No requirements on My Tracker.';
            }
            if (contentEl) {
                contentEl.hidden = true;
                contentEl.innerHTML = '';
            }
            return;
        }

        if (emptyEl) emptyEl.hidden = true;
        if (!contentEl) return;
        contentEl.hidden = false;
        contentEl.innerHTML = '';

        programs.forEach((program) => {
            if (!program.categories.length) return;

            const section = document.createElement('section');
            section.className = 'thr-sections-program';
            section.innerHTML =
                '<div class="thr-sections-program__header">' +
                '<div class="thr-sections-program__title">' + escapeHtml(program.title) + '</div>' +
                '</div>';
            const stack = document.createElement('div');
            stack.className = 'thr-sections-program__categories';
            program.categories.forEach((focus) => {
                stack.appendChild(buildSectionsCategoryEl(focus, mod, busy, { overview: true }));
            });
            section.appendChild(stack);
            contentEl.appendChild(section);
        });
    }

    function refreshCartPanel() {
        if (trackerTab === 'cart') renderCartPanel();
        updateTrackerCartBadge();
    }

    function renderCartPanel() {
        const panel = getTrackerPanel('cart');
        if (!panel) return;

        const emptyEl = panel.querySelector('.thr-cart-panel__empty');
        const listEl = panel.querySelector('.thr-cart-panel__list');
        const subEl = panel.querySelector('.thr-cart-panel__sub');
        const items = temporaryMeetingsForTerm.slice();

        if (subEl) {
            subEl.textContent = (classSearchTermKey || 'This term') +
                '. For planning only: add these to the ConnectCarolina Shopping Cart before you validate.';
        }

        if (!items.length) {
            if (emptyEl) {
                emptyEl.hidden = false;
                emptyEl.textContent = 'Add sections from the Sections tab. These are for your week calendar only. To register, also add them in ConnectCarolina Shopping Cart before Validate.';
            }
            if (listEl) {
                listEl.hidden = true;
                listEl.innerHTML = '';
            }
            updateTrackerCartBadge();
            return;
        }

        if (emptyEl) emptyEl.hidden = true;
        if (!listEl) return;
        listEl.hidden = false;
        listEl.innerHTML = '';

        items.forEach((meeting) => {
            const id = meeting.id || `${meeting.code || ''}|${meeting.section || ''}|${meeting.classNbr || ''}`;
            const row = document.createElement('div');
            row.className = 'thr-cart-row';
            row.dataset.id = id;
            row.innerHTML =
                '<div class="thr-cart-row__main">' +
                '<div class="thr-cart-row__code">' + escapeHtml(meeting.code || 'Section') + '</div>' +
                '<div class="thr-cart-row__meta">' +
                escapeHtml(meeting.section || '') +
                (meeting.classNbr ? ' · #' + escapeHtml(meeting.classNbr) : '') +
                '</div>' +
                '<div class="thr-cart-row__time">' + escapeHtml(formatTemporaryMeetingLabel(meeting)) + '</div>' +
                '</div>' +
                '<button type="button" class="thr-cart-row__remove" title="Remove from plan" aria-label="Remove from plan">&times;</button>';
            row.querySelector('.thr-cart-row__remove')?.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                removeTemporaryMeeting(id);
            });
            listEl.appendChild(row);
        });

        updateTrackerCartBadge();
    }

    function wireTrackerTabBar(sidebar) {
        sidebar.querySelector('.thr-tracker-tabs')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.thr-tracker-tab[data-tab]');
            if (!btn) return;
            e.stopPropagation();
            const tab = btn.getAttribute('data-tab');
            if (tab === 'sections') {
                // Preserve last category focus when returning to Sections; else overview.
                setTrackerTab('sections');
                return;
            }
            setTrackerTab(tab);
        });

        sidebar.querySelector('.thr-cart-panel__open-cc')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            try { window.open(SHOPPING_CART_URL, '_blank'); } catch (_) { /* ignore */ }
            setTrackerSearchStatus('Opened Shopping Cart. Add your planned sections there, then Validate.', 'info', false);
        });

        sidebar.querySelector('.thr-cart-panel__validate')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            runValidateBridge();
        });
    }

    function setNativeInputValue(input, text) {
        if (!input) return false;
        const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        if (nativeSetter) nativeSetter.call(input, text);
        else input.value = text;
        try {
            input.dispatchEvent(new InputEvent('input', {
                bubbles: true,
                data: String(text || ''),
                inputType: 'insertText',
            }));
        } catch (_) {
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return true;
    }

    function triggerElementClick(el) {
        if (!el) return;
        if (typeof el.click === 'function') {
            el.click();
            return;
        }
        ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach(type => {
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
        });
    }

    function pressKey(input, key) {
        if (!input) return;
        input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }

    function clickAutocompleteOption(option) {
        if (!option) return false;
        ['pointerdown', 'mousedown', 'mouseup'].forEach((type) => {
            option.dispatchEvent(new MouseEvent(type, {
                bubbles: true,
                cancelable: true,
                view: window,
            }));
        });
        if (typeof option.click === 'function') {
            option.click();
            return true;
        }
        option.dispatchEvent(new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            view: window,
        }));
        return true;
    }

    function getTrackerContainer() {
        return document.getElementById(CLASS_SEARCH_TRACKER_CONTAINER_ID);
    }

    function getTrackerSidebar() {
        return document.getElementById(CLASS_SEARCH_TRACKER_SIDEBAR_ID);
    }

    function getClassSearchTrackerLauncher() {
        return document.getElementById(CLASS_SEARCH_TRACKER_LAUNCHER_ID);
    }

    function getTrackerEdgeHandle() {
        return document.querySelector(`#${CLASS_SEARCH_TRACKER_CONTAINER_ID} .thr-tracker-edge-handle`);
    }

    function findPreferencesMenuButton() {
        return [...document.querySelectorAll('button, [role="button"]')].find((el) => {
            if (!el || !el.isConnected) return false;
            const rect = el.getBoundingClientRect();
            if (rect.width < 2 || rect.height < 2) return false;
            const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent || '').trim();
            return /^Preferences Menu$/i.test(label);
        }) || null;
    }

    function buildClassSearchTrackerLauncherLabel() {
        const status = classSearchTrackerMeta.status || '';
        const count = Number(classSearchTrackerMeta.count || 0);

        if (classSearchTrackerBusy || status === 'parsing') {
            return 'Open TarHeel Tracker sidebar. A Class Search task is running.';
        }
        if (status === 'error') {
            return 'Open TarHeel Tracker sidebar. Tracker sync needs attention.';
        }
        if (status === 'all_satisfied') {
            return 'Open TarHeel Tracker sidebar. All tracked requirements are satisfied.';
        }
        if (status === 'parsed' && count > 0) {
            return `Open TarHeel Tracker sidebar. ${count} synced requirement${count === 1 ? '' : 's'} available.`;
        }
        return 'Open TarHeel Tracker sidebar.';
    }

    function clearClassSearchTrackerPeekTimer() {
        if (!classSearchTrackerPeekTimer) return;
        window.clearTimeout(classSearchTrackerPeekTimer);
        classSearchTrackerPeekTimer = 0;
    }

    function syncClassSearchTrackerChrome() {
        const container = getTrackerContainer();
        const launcher = getClassSearchTrackerLauncher();
        const handle = getTrackerEdgeHandle();
        const status = classSearchTrackerMeta.status || '';
        const busy = classSearchTrackerBusy;

        if (container) {
            container.classList.toggle('thr-open', classSearchTrackerOpen);
            container.classList.toggle('thr-peek', !classSearchTrackerOpen && classSearchTrackerPeek);
            container.dataset.busy = busy ? 'true' : 'false';
            container.dataset.status = status;
        }

        [launcher, handle].forEach((control) => {
            if (!control) return;
            control.dataset.busy = busy ? 'true' : 'false';
            control.dataset.status = status;
            control.classList.toggle('is-open', classSearchTrackerOpen);
            control.setAttribute('aria-busy', busy ? 'true' : 'false');
            control.setAttribute('aria-expanded', classSearchTrackerOpen ? 'true' : 'false');
        });

        if (launcher) {
            const label = buildClassSearchTrackerLauncherLabel();
            launcher.setAttribute('aria-label', label);
            launcher.title = label;
        }
    }

    function setClassSearchTrackerPeek(peek) {
        clearClassSearchTrackerPeekTimer();
        const nextPeek = !classSearchTrackerOpen && !!peek;
        if (classSearchTrackerPeek === nextPeek) return;
        classSearchTrackerPeek = nextPeek;
        syncClassSearchTrackerChrome();
    }

    function queueClassSearchTrackerPeekHide(delayMs = 140) {
        clearClassSearchTrackerPeekTimer();
        classSearchTrackerPeekTimer = window.setTimeout(() => {
            classSearchTrackerPeekTimer = 0;
            if (!classSearchTrackerOpen) {
                classSearchTrackerPeek = false;
                syncClassSearchTrackerChrome();
            }
        }, delayMs);
    }

    function setClassSearchTrackerOpen(open) {
        clearClassSearchTrackerPeekTimer();
        classSearchTrackerOpen = !!open;
        if (classSearchTrackerOpen) {
            classSearchTrackerPeek = false;
        } else {
            trackerTab = 'tracker';
            syncTrackerTabChrome();
        }
        syncClassSearchTrackerChrome();
        queueClassSearchTutorialRefresh();
    }

    function toggleClassSearchTrackerOpen() {
        setClassSearchTrackerOpen(!classSearchTrackerOpen);
    }

    function removeClassSearchHeaderLauncher() {
        getClassSearchTrackerLauncher()?.remove();
        getCalendarLauncher()?.remove();
        getCalendarModal()?.remove();
        calendarModalOpen = false;
        trackerTab = 'tracker';
        clearSectionsPanelFocus();
        document.getElementById('thr-speedrun-progress')?.remove();
    }

    function getSpeedrunProgressPill() {
        return document.getElementById('thr-speedrun-progress');
    }

    function ensureSpeedrunProgressPill() {
        ensureClassSearchHeaderLauncher();
        const launcher = getClassSearchTrackerLauncher();
        if (!launcher?.parentElement) return null;

        let pill = getSpeedrunProgressPill();
        if (!pill) {
            pill = document.createElement('div');
            pill.id = 'thr-speedrun-progress';
            pill.className = 'thr-speedrun-progress';
            pill.setAttribute('role', 'status');
            pill.setAttribute('aria-live', 'polite');
            pill.innerHTML =
                '<div class="thr-speedrun-progress__copy">' +
                '<span class="thr-speedrun-progress__label">Checking</span>' +
                '<span class="thr-speedrun-progress__count">0/0</span>' +
                '</div>' +
                '<div class="thr-speedrun-progress__bar" aria-hidden="true"><span class="thr-speedrun-progress__fill"></span></div>' +
                '<button type="button" class="thr-speedrun-progress__stop" title="Stop checking" aria-label="Stop checking">' +
                ICON.stop +
                '</button>';

            pill.querySelector('.thr-speedrun-progress__stop')?.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                requestSpeedrunCancel();
            });
        }

        if (pill.parentElement !== launcher.parentElement || pill.nextElementSibling !== launcher) {
            launcher.parentElement.insertBefore(pill, launcher);
        }
        return pill;
    }

    function requestSpeedrunCancel() {
        if (!speedrunActive) return;
        speedrunCancelRequested = true;
        const pill = getSpeedrunProgressPill();
        if (pill) {
            pill.classList.add('thr-speedrun-progress--stopping');
            const label = pill.querySelector('.thr-speedrun-progress__label');
            if (label) label.textContent = 'Stopping…';
        }
        setTrackerSearchStatus('Stopping class check…', 'warning', true);
    }

    function showSpeedrunProgress(done, total, course, etaSeconds = null) {
        const pill = ensureSpeedrunProgressPill();
        if (!pill) return;
        const safeTotal = Math.max(total || 0, 1);
        const safeDone = Math.max(0, Math.min(done || 0, safeTotal));
        const pct = Math.round((safeDone / safeTotal) * 100);
        const remaining = Math.max(0, (total || 0) - safeDone);
        const etaText = etaSeconds == null ? '' : formatSpeedrunEta(etaSeconds);

        pill.classList.add('thr-speedrun-progress--visible');
        pill.classList.toggle('thr-speedrun-progress--stopping', !!speedrunCancelRequested);
        const label = pill.querySelector('.thr-speedrun-progress__label');
        const count = pill.querySelector('.thr-speedrun-progress__count');
        const fill = pill.querySelector('.thr-speedrun-progress__fill');
        if (label) {
            if (speedrunCancelRequested) label.textContent = 'Stopping…';
            else if (course && etaText) label.textContent = `Checking ${course} · ${etaText} left`;
            else if (course) label.textContent = `Checking ${course}`;
            else if (etaText) label.textContent = `Checking · ${etaText} left`;
            else label.textContent = 'Checking';
        }
        if (count) count.textContent = `${safeDone}/${total || 0}`;
        if (fill) fill.style.width = `${pct}%`;
        pill.title = course
            ? `Checking ${course} (${safeDone}/${total || 0}${etaText ? `, ${etaText} left` : ''})`
            : `Checking classes (${safeDone}/${total || 0}${remaining && etaText ? `, ${etaText} left` : ''})`;
    }

    function hideSpeedrunProgress() {
        const pill = getSpeedrunProgressPill();
        if (!pill) return;
        pill.classList.remove('thr-speedrun-progress--visible', 'thr-speedrun-progress--stopping');
        const fill = pill.querySelector('.thr-speedrun-progress__fill');
        if (fill) fill.style.width = '0%';
    }

    function ensureClassSearchHeaderLauncher() {
        if (!isClassSearchPage()) {
            removeClassSearchHeaderLauncher();
            return null;
        }

        const preferencesButton = findPreferencesMenuButton();
        const mount = preferencesButton?.parentElement || null;
        if (!preferencesButton || !mount) {
            removeClassSearchHeaderLauncher();
            return null;
        }

        mount.classList.add('thr-class-search-header-actions');

        let launcher = getClassSearchTrackerLauncher();
        const createdLauncher = !launcher;
        if (!launcher) {
            launcher = document.createElement('button');
            launcher.id = CLASS_SEARCH_TRACKER_LAUNCHER_ID;
            launcher.className = 'thr-class-search-launcher';
            launcher.type = 'button';
            launcher.innerHTML = `
                <img class="thr-class-search-launcher__icon" src="${safeRuntimeGetUrl('icons/logo128px.png')}" alt="">
            `;
            launcher.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleClassSearchTrackerOpen();
            });
        }

        if (launcher.parentElement !== mount || launcher.nextElementSibling !== preferencesButton) {
            mount.insertBefore(launcher, preferencesButton);
        }

        let calendarLauncher = getCalendarLauncher();
        if (!calendarLauncher) {
            calendarLauncher = document.createElement('button');
            calendarLauncher.id = CLASS_SEARCH_CALENDAR_LAUNCHER_ID;
            calendarLauncher.className = 'thr-class-search-launcher thr-class-search-calendar-launcher';
            calendarLauncher.type = 'button';
            calendarLauncher.setAttribute('aria-label', 'Open weekly calendar');
            calendarLauncher.title = 'Open weekly calendar';
            calendarLauncher.innerHTML = ICON.calendar;
            calendarLauncher.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleCalendarModal();
            });
        }

        if (calendarLauncher.parentElement !== mount || calendarLauncher.nextElementSibling !== launcher) {
            mount.insertBefore(calendarLauncher, launcher);
        }

        wireCalendarLauncherDropTarget(calendarLauncher);
        syncClassSearchTrackerChrome();
        // Only when the launcher first appears — never on every CX mutation.
        if (createdLauncher && featureTutorialStep === CLASS_SEARCH_TUTORIAL_TOGGLE_STEP) {
            queueClassSearchTutorialRefresh();
        }
        return launcher;
    }

    function getCalendarLauncher() {
        return document.getElementById(CLASS_SEARCH_CALENDAR_LAUNCHER_ID);
    }

    function ensureClassSearchTrackerBindings() {
        if (classSearchTrackerBindingsReady) return;
        classSearchTrackerBindingsReady = true;

        document.addEventListener('mousemove', (event) => {
            if (!isClassSearchPage() || classSearchTrackerOpen) return;
            const launcher = getClassSearchTrackerLauncher();
            const container = getTrackerContainer();
            const nearRightEdge = event.clientX >= (window.innerWidth - 18);

            if (nearRightEdge) {
                setClassSearchTrackerPeek(true);
                return;
            }

            if (launcher?.matches(':hover') || container?.matches(':hover') || getSpeedrunProgressPill()?.matches(':hover') || getCalendarLauncher()?.matches(':hover')) {
                setClassSearchTrackerPeek(true);
                return;
            }

            queueClassSearchTrackerPeekHide(80);
        });

        document.addEventListener('mouseleave', () => {
            if (!classSearchTrackerOpen) {
                setClassSearchTrackerPeek(false);
            }
        });

        document.addEventListener('click', (event) => {
            // Our own automated clicks on Reset/Search are not the user clicking away.
            if (!event.isTrusted || !isClassSearchPage() || !classSearchTrackerOpen) return;
            const container = getTrackerContainer();
            const launcher = getClassSearchTrackerLauncher();
            const progress = getSpeedrunProgressPill();
            const calLauncher = getCalendarLauncher();
            const calModal = getCalendarModal();
            // Drawer lives inside the tracker container — clicks there must not close the sidebar.
            if (container?.contains(event.target) || launcher?.contains(event.target) || progress?.contains(event.target)
                || calLauncher?.contains(event.target) || calModal?.contains(event.target)
                || event.target.closest?.('#thr-class-search-tour-panel')) return;
            setClassSearchTrackerOpen(false);
        });

        window.addEventListener('resize', () => {
            if (!classSearchTrackerOpen) {
                setClassSearchTrackerPeek(false);
            }
        });
    }

    function getTrackerSearchStatusEl() {
        return document.getElementById('thr-tracker-search-status');
    }

    function setTrackerToggleBusyState(isBusy) {
        classSearchTrackerBusy = !!isBusy;
        syncClassSearchTrackerChrome();
    }

    function setTrackerSearchStatus(message, tone, sticky) {
        const statusEl = getTrackerSearchStatusEl();
        if (!statusEl) return;
        const isBusy = !!message && tone === 'info' && !!sticky;

        clearTimeout(trackerSearchFeedbackTimer);
        statusEl.textContent = message || '';
        statusEl.dataset.tone = tone || 'info';
        statusEl.dataset.busy = isBusy ? 'true' : 'false';
        statusEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
        statusEl.classList.toggle('thr-tracker-search-status--visible', !!message);
        setTrackerToggleBusyState(isBusy);

        if (message && !sticky) {
            trackerSearchFeedbackTimer = window.setTimeout(() => {
                statusEl.textContent = '';
                statusEl.classList.remove('thr-tracker-search-status--visible');
                statusEl.dataset.tone = 'info';
                statusEl.dataset.busy = 'false';
                statusEl.setAttribute('aria-busy', 'false');
                setTrackerToggleBusyState(false);
            }, 4500);
        }
    }

    function clearTrackerSearchStatus() {
        setTrackerSearchStatus('', 'info', false);
    }

    function setTrackerCardSearching(cardKey, fallbackTitle) {
        document.querySelectorAll('.thr-tracker-card--searching').forEach(card => {
            card.classList.remove('thr-tracker-card--searching');
        });

        const card = cardKey
            ? document.querySelector(`.thr-tracker-card[data-req-key="${escapeSelectorAttrValue(cardKey)}"]`)
            : Array.from(document.querySelectorAll('.thr-tracker-card[data-req-title]'))
                .find((el) => el.getAttribute('data-req-title') === fallbackTitle);
        if (card) {
            card.classList.add('thr-tracker-card--searching');
        }
    }

    function clearTrackerCardSearching() {
        document.querySelectorAll('.thr-tracker-card--searching').forEach(card => {
            card.classList.remove('thr-tracker-card--searching');
        });
    }

    /** Find an <input> by the text of its associated <label> */
    function findInputByLabel(labelText) {
        const labels = document.querySelectorAll('label');
        for (const label of labels) {
            if (isFieldLabelMatch(label.textContent || '', labelText)) {
                // Method 1: label[for] → input[id]
                const forId = label.getAttribute('for');
                if (forId) {
                    const input = document.getElementById(forId);
                    if (input) return input;
                }
                // Method 2: input inside the same parent combobox container
                const parent = label.closest('[role="combobox"]') || label.parentElement;
                if (parent) {
                    const input = parent.querySelector('input');
                    if (input) return input;
                }

                const container = label.closest('[class*="MuiFormControl"], [class*="FormControl"], [role="presentation"], div');
                if (container) {
                    const input = container.querySelector('input');
                    if (input) return input;
                }
            }
        }

        const ariaMatch = Array.from(document.querySelectorAll('input[aria-label], input[placeholder]')).find((input) => {
            const ariaLabel = input.getAttribute('aria-label') || '';
            const placeholder = input.getAttribute('placeholder') || '';
            return (
                isFieldLabelMatch(ariaLabel, labelText) ||
                isFieldLabelMatch(placeholder, labelText)
            );
        });
        if (ariaMatch) return ariaMatch;

        return null;
    }

    function findFieldContainer(labelText, extraSelectors) {
        const labels = document.querySelectorAll('label');
        for (const label of labels) {
            if (!isFieldLabelMatch(label.textContent || '', labelText)) continue;
            const container = label.closest('[class*="MuiFormControl"], [class*="FormControl"], [role="presentation"], [role="combobox"], div');
            if (container) return container;
        }

        const input = findInputBySelectors(extraSelectors);
        if (!input) return null;
        return input.closest('[class*="MuiFormControl"], [class*="FormControl"], [role="presentation"], [role="combobox"], div') || input.parentElement || null;
    }

    /** Type into an MUI Autocomplete input using React's native value setter */
    function typeIntoMUI(input, text) {
        if (!input) return false;
        input.focus?.();
        return setNativeInputValue(input, text);
    }

    /** Wait for role="option" elements to appear, then find one matching `text` */
    async function waitAndClickOption(matchText, timeoutMs, suppressWarning) {
        const deadline = Date.now() + (timeoutMs || 3000);
        const normalMatch = normalizeSearchText(matchText);
        const matchTokens = tokenizeSearchText(normalMatch);
        const shortCodeMatch = isShortCodeSearchText(normalMatch);
        const isVisibleOption = (el) => {
            if (!el) return false;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        };

        while (Date.now() < deadline) {
            const options = Array.from(document.querySelectorAll('[role="option"]')).filter(isVisibleOption);
            let exactMatch = null;
            let startsWithMatch = null;
            let tokenMatch = null;
            let shortCodeOptionMatch = null;
            let knownLabelMatch = null;
            let partialMatch = null;

            const knownLabels = shortCodeMatch
                ? (SUBJECT_AUTOCOMPLETE_LABEL_ALIASES[String(matchText || '').trim().toUpperCase()] || [])
                    .map((label) => normalizeSearchText(label))
                : [];

            for (const opt of options) {
                const optText = normalizeSearchText(opt.textContent);
                if (optText === normalMatch) {
                    exactMatch = opt;
                    break;
                }

                if (knownLabels.length && !knownLabelMatch) {
                    if (knownLabels.some((label) => optText === label || optText.startsWith(label) || label.startsWith(optText))) {
                        knownLabelMatch = opt;
                    }
                }

                // For short subject codes, never accept prefix matches like
                // COMP → Comparative Literature. Prefer known labels / signatures.
                if (!shortCodeMatch && !startsWithMatch && optText.startsWith(normalMatch)) {
                    startsWithMatch = opt;
                }

                if (!tokenMatch && matchTokens.length === 1) {
                    const optionTokens = tokenizeSearchText(optText);
                    if (shortCodeMatch) {
                        if (optionTokens.includes(matchTokens[0])) {
                            tokenMatch = opt;
                        }
                    } else if (optionTokens.some((token) => token === matchTokens[0] || token.startsWith(matchTokens[0]))) {
                        tokenMatch = opt;
                    }
                }

                if (!shortCodeOptionMatch && shortCodeMatch) {
                    const optionCodes = buildShortCodeCandidatesFromOption(optText);
                    if (optionCodes.includes(normalMatch)) {
                        shortCodeOptionMatch = opt;
                    }
                }

                // Allow a longer desired label to match a shorter rendered option,
                // but do not let a short fallback like "research" match
                // "High-Impact: Research".
                if (!partialMatch && !shortCodeMatch && normalMatch.includes(optText)) {
                    partialMatch = opt;
                }
            }

            const match = exactMatch
                || knownLabelMatch
                || (shortCodeMatch ? (tokenMatch || shortCodeOptionMatch) : null)
                || startsWithMatch
                || tokenMatch
                || shortCodeOptionMatch
                || partialMatch;
            if (match) {
                match.scrollIntoView?.({ block: 'nearest' });
                clickAutocompleteOption(match);
                return {
                    matchedText: (match.textContent || '').replace(/\s+/g, ' ').trim(),
                };
            }
            await delay(40);
        }
        if (!suppressWarning) {
            console.warn('[TarHeelRatings] Option not found:', matchText);
        }
        return null;
    }

    function findFieldInput(labelText, extraSelectors) {
        const fromLabel = findInputByLabel(labelText);
        if (fromLabel) return fromLabel;

        return findInputBySelectors(extraSelectors);
    }

    function getLiveFieldInput(labelText, extraSelectors, fallbackInput) {
        const currentInput = findFieldInput(labelText, extraSelectors);
        if (currentInput?.isConnected) return currentInput;
        if (fallbackInput?.isConnected) return fallbackInput;
        return currentInput || fallbackInput || null;
    }

    function getFieldCurrentValue(labelText, extraSelectors) {
        const input = findFieldInput(labelText, extraSelectors);
        return String(input?.value || '').trim();
    }

    function getFieldVisibleText(labelText, extraSelectors) {
        const container = findFieldContainer(labelText, extraSelectors);
        if (!container) return '';
        return normalizeSearchText(container.textContent || '');
    }

    function fieldContainsValue(labelText, extraSelectors, candidate) {
        const normalizedCandidate = normalizeSearchText(candidate);
        if (!normalizedCandidate) return false;

        const inputValue = normalizeSearchText(getFieldCurrentValue(labelText, extraSelectors));
        if (fieldTextMatchesCandidate(inputValue, normalizedCandidate)) {
            return true;
        }

        const visibleText = getFieldVisibleText(labelText, extraSelectors);
        if (!visibleText) return false;

        return fieldTextMatchesCandidate(visibleText, normalizedCandidate);
    }

    function fieldMatchesAnyValue(labelText, extraSelectors, candidates) {
        return (Array.isArray(candidates) ? candidates : [candidates])
            .filter(Boolean)
            .some((candidate) => fieldContainsValue(labelText, extraSelectors, candidate));
    }

    function getAutocompleteRetryConfig(overrides) {
        return {
            ...AUTOCOMPLETE_RETRY_CONFIG,
            ...(overrides || {}),
        };
    }

    function shouldRequireCommittedAutocompleteSelection(labelText) {
        const normalizedLabel = normalizeSearchText(labelText);
        return [
            'term',
            'acad career',
            'subject',
            'course attribute',
            'course attribute value',
        ].includes(normalizedLabel);
    }

    function isFieldInteractive(labelText, extraSelectors) {
        const input = findFieldInput(labelText, extraSelectors);
        if (!input) return false;
        if (input.disabled) return false;
        const ariaDisabled = normalizeSearchText(input.getAttribute('aria-disabled'));
        return ariaDisabled !== 'true';
    }

    async function waitForFieldInteractive(labelText, extraSelectors, timeoutMs) {
        const deadline = Date.now() + (timeoutMs || 2500);
        while (Date.now() < deadline) {
            if (isFieldInteractive(labelText, extraSelectors)) return true;
            await delay(75);
        }
        return isFieldInteractive(labelText, extraSelectors);
    }

    async function waitForFieldValue(labelText, extraSelectors, candidates, timeoutMs) {
        const values = (Array.isArray(candidates) ? candidates : [candidates]).filter(Boolean);
        const deadline = Date.now() + (timeoutMs || 2500);

        while (Date.now() < deadline) {
            if (values.some((candidate) => fieldContainsValue(labelText, extraSelectors, candidate))) {
                return true;
            }
            await delay(75);
        }

        return values.some((candidate) => fieldContainsValue(labelText, extraSelectors, candidate));
    }

    /** Select a value in an MUI Autocomplete by label + option text */
    async function selectMUIAutocomplete(labelText, optionText, extraSelectors, config) {
        const effectiveConfig = getAutocompleteRetryConfig(config);
        const requireOptionSelection = effectiveConfig.requireOptionSelection ?? shouldRequireCommittedAutocompleteSelection(labelText);
        const initialInput = await waitForFieldInput(labelText, extraSelectors, effectiveConfig.inputTimeoutMs);
        let input = initialInput;
        if (!input) {
            console.warn('[TarHeelRatings] Input not found for label:', labelText, extraSelectors || []);
            return false;
        }
        const interactive = await waitForFieldInteractive(labelText, extraSelectors, effectiveConfig.interactiveTimeoutMs);
        if (!interactive) {
            console.warn('[TarHeelRatings] Field not interactive for label:', labelText, extraSelectors || []);
            return false;
        }

        const normalizedOptionText = normalizeSearchText(optionText);

        input = getLiveFieldInput(labelText, extraSelectors, input);
        typeIntoMUI(input, '');
        await delay(20);
        input = getLiveFieldInput(labelText, extraSelectors, input);
        typeIntoMUI(input, optionText);
        await delay(requireOptionSelection ? 95 : 60);

        if (!requireOptionSelection && fieldContainsValue(labelText, extraSelectors, optionText)) {
            await delay(effectiveConfig.settleMs);
            return true;
        }

        const clicked = await waitAndClickOption(optionText, effectiveConfig.optionTimeoutMs, true);
        if (clicked) {
            await delay(Math.max(effectiveConfig.settleMs, requireOptionSelection ? 120 : 0));
            const confirmCandidates = dedupeStrings([optionText, clicked.matchedText]);
            const confirmed = await waitForFieldValue(labelText, extraSelectors, confirmCandidates, effectiveConfig.confirmTimeoutMs);
            if (confirmed) {
                return true;
            }
            if (requireOptionSelection) {
                const refreshedInput = getLiveFieldInput(labelText, extraSelectors, input);
                if (refreshedInput) {
                    refreshedInput.focus?.();
                    pressKey(refreshedInput, 'ArrowDown');
                    await delay(100);
                    pressKey(refreshedInput, 'Enter');
                    await delay(Math.max(effectiveConfig.settleMs, 140));
                    const keyboardConfirmed = await waitForFieldValue(
                        labelText,
                        extraSelectors,
                        confirmCandidates,
                        effectiveConfig.confirmTimeoutMs
                    );
                    if (keyboardConfirmed) {
                        return true;
                    }
                }
            }
            return false;
        }

        if (requireOptionSelection) {
            return false;
        }

        pressKey(input, 'ArrowDown');
        await delay(125);
        pressKey(input, 'Enter');
        await delay(Math.max(effectiveConfig.settleMs, requireOptionSelection ? 120 : 0));

        return waitForFieldValue(labelText, extraSelectors, [optionText], effectiveConfig.confirmTimeoutMs);
    }

    async function selectAnyAutocompleteOption(labelText, optionTexts, extraSelectors, config) {
        const effectiveConfig = getAutocompleteRetryConfig(config);
        effectiveConfig.requireOptionSelection = effectiveConfig.requireOptionSelection ?? shouldRequireCommittedAutocompleteSelection(labelText);
        const candidates = (Array.isArray(optionTexts) ? optionTexts : [optionTexts]).filter(Boolean);
        const currentValue = normalizeSearchText(getFieldCurrentValue(labelText, extraSelectors));
        if (!effectiveConfig.requireOptionSelection && candidates.some((candidate) => currentValue === normalizeSearchText(candidate))) {
            return true;
        }

        for (let attempt = 0; attempt < effectiveConfig.attempts; attempt++) {
            if (!effectiveConfig.requireOptionSelection && fieldMatchesAnyValue(labelText, extraSelectors, candidates)) {
                return true;
            }

            for (const candidate of candidates) {
                const selected = await selectMUIAutocomplete(labelText, candidate, extraSelectors, effectiveConfig);
                if (selected) {
                    return true;
                }
            }

            if (attempt < effectiveConfig.attempts - 1) {
                await delay(effectiveConfig.betweenAttemptsMs);
            }
        }

        const visibleOptions = getVisibleAutocompleteOptionTexts();
        if (visibleOptions.length) {
            console.warn('[TarHeelRatings] Could not select any option for field:', labelText, candidates, 'Visible options:', visibleOptions);
        } else {
            console.warn('[TarHeelRatings] Could not select any option for field:', labelText, candidates);
        }
        return false;
    }

    /** Find and click the Search button */
    async function clickSearchButton(giveUpMs = 15000) {
        const btn = await waitForSearchButtonReady(3000);
        if (btn) {
            noteSearchStarted(giveUpMs);
            console.log('[TarHeelRatings] Clicking Search button');
            btn.focus?.();
            if (typeof btn.click === 'function') {
                btn.click();
            } else {
                triggerElementClick(btn);
            }
            return true;
        }
        console.warn('[TarHeelRatings] Search button not found');
        return false;
    }

    function buildClassSearchNavigationUrl(overrides = {}) {
        const url = new URL(window.location.href);
        const params = url.searchParams;
        const readOverride = (key, fallback = '') => {
            if (Object.prototype.hasOwnProperty.call(overrides, key)) {
                return String(overrides[key] || '').trim();
            }
            return String(fallback || '').trim();
        };
        const setOrDelete = (key, value) => {
            const cleanValue = String(value || '').trim();
            if (cleanValue) params.set(key, cleanValue);
            else params.delete(key);
        };

        setOrDelete('institution', readOverride('institution', params.get('institution') || 'UNCCH'));
        setOrDelete('term', readOverride('term', params.get('term') || ''));
        setOrDelete('x_acad_career', readOverride('acadCareer', params.get('x_acad_career') || 'UGRD'));
        setOrDelete('enrl_stat', readOverride('enrollmentStatus', params.get('enrl_stat') || 'O'));
        setOrDelete('subject', readOverride('subject', ''));
        setOrDelete('catalog_nbr', readOverride('catalog', ''));
        setOrDelete('crse_attr', readOverride('courseAttribute', ''));
        setOrDelete('crse_attr_value', readOverride('courseAttributeValue', ''));
        params.set('page', '1');
        return url.toString();
    }

    function navigateClassSearch(overrides = {}) {
        const nextUrl = buildClassSearchNavigationUrl(overrides);
        if (nextUrl === window.location.href) return false;
        window.location.assign(nextUrl);
        return true;
    }

    // "Show Open Classes Only" is ticked by default and makes full courses look like
    // they are not offered. Returns true when it had to be changed.
    function setShowOpenClassesOnly(checked) {
        const label = [...document.querySelectorAll('label')]
            .find((el) => /show open classes only/i.test(el.textContent || ''));
        const box = label?.querySelector('input[type="checkbox"]') ||
            (label?.htmlFor ? document.getElementById(label.htmlFor) : null);
        if (!box || box.checked === checked) return false;
        box.click();
        return true;
    }

    // Put the student's filter back after a check.
    function restoreOpenOnlyFilter() {
        if (hidOpenOnlyFilter) setShowOpenClassesOnly(true);
        hidOpenOnlyFilter = false;
    }

    async function resetClassSearchFilters() {
        const button = findClassSearchResetButton();
        if (!button || !isButtonUsable(button)) {
            return false;
        }

        console.log('[TarHeelRatings] Resetting Class Search filters');
        button.focus?.();
        if (typeof button.click === 'function') {
            button.click();
        } else {
            triggerElementClick(button);
        }

        await delay(500);
        return true;
    }

    function stripRequirementPrefix(title) {
        return String(title || '')
            .replace(/^(Course Check:|Subfield Check:)\s*/i, '')
            .trim();
    }

    function findGenEdValue(title) {
        const normalizedTitle = normalizeSearchText(title);
        const match = Object.entries(GEN_ED_VALUE_MAP).find(([key]) => {
            const normalizedKey = normalizeSearchText(key);
            return normalizedTitle.includes(normalizedKey) || normalizedKey.includes(normalizedTitle);
        })?.[1];

        if (!match) return [];
        return Array.isArray(match) ? match : [match];
    }

    const PICK_TERM_MESSAGE = 'Pick a Term in Class Search, then try again.';
    const PICK_CAREER_MESSAGE = 'Pick an Acad Career in Class Search, then try again.';

    // Graduate classes never show up in an Undergraduate search, so do not guess that
    // career for someone whose tracker lists a graduate or professional degree.
    function hasGraduateProgram() {
        return (classSearchTrackerContext?.activePrograms || []).some(({ kind, label }) => kind !== 'minor' &&
            /\((?:M[A-Z]{1,5}|Ph\.?D|D[A-Z]{1,3}|[A-Z][a-z]{1,4}D|JD|LLM|SJD)\)|\b(?:Master|Doctor)/.test(String(label || '').replace(/\./g, '')));
    }

    function readClassSearchDefaults() {
        return {
            term: getFieldCurrentValue('Term', ['input#TERM']),
            acadCareer: getFieldCurrentValue('Acad Career', ['input#ACAD_CAREER']),
        };
    }

    // Keep the Term and Acad Career the student is using. The remembered ones only fill
    // blanks. Returns what the student must pick first, or '' when the form is ready.
    async function ensureClassSearchDefaults(kept = readClassSearchDefaults()) {
        const prefs = await loadClassSearchPreferences();
        const same = (a, b) => normalizeSearchText(a) === normalizeSearchText(b);
        const termNow = () => getFieldCurrentValue('Term', ['input#TERM']);
        const term = kept.term || prefs.term;
        if (!term) return PICK_TERM_MESSAGE;
        if (!same(termNow(), term)) {
            const set = await selectAnyAutocompleteOption('Term', [term], ['input#TERM']);
            if (!set || !same(termNow(), term)) return PICK_TERM_MESSAGE;
        }
        saveClassSearchPreference(CLASS_SEARCH_PREF_KEYS.term, term);

        const careerNow = () => getFieldCurrentValue('Acad Career', ['input#ACAD_CAREER']);
        const career = kept.acadCareer || prefs.acadCareer || (hasGraduateProgram() ? '' : 'Undergraduate');
        if (!career) return PICK_CAREER_MESSAGE;
        if (!same(careerNow(), career)) {
            await selectAnyAutocompleteOption('Acad Career', [career], ['input#ACAD_CAREER']);
            if (!same(careerNow(), career)) return PICK_CAREER_MESSAGE;
        }
        saveClassSearchPreference(CLASS_SEARCH_PREF_KEYS.acadCareer, career);
        return '';
    }

    const isCompleteTerm = (term) => /^\d{4}\s+(FALL|SPRING|SUMMER|WINTER)/.test(term);

    function refreshForTerm() {
        refreshCourseChecksForTerm(() => {
            loadBusyMeetingsForTerm(() => {
                recolorAllCourseChips();
                applyUnavailableCourseStyles();
                queueEnhanceClassSearchResultCards();
                if (trackerTab === 'sections') renderSectionsPanel();
                if (trackerTab === 'cart') renderCartPanel();
                updateTrackerCartBadge();
            });
        });
    }

    // Picking a Term from the list does not always fire an input event.
    function refreshIfTermChanged() {
        const term = normalizeTermKey(getCurrentClassSearchTerm());
        if (!isCompleteTerm(term) || term === courseStatesTerm || searchFormInUse || speedrunActive) return;
        saveClassSearchPreference(CLASS_SEARCH_PREF_KEYS.term, getFieldCurrentValue('Term', ['input#TERM']));
        refreshForTerm();
    }

    function wireClassSearchPreferencePersistence() {
        const fields = [
            { label: 'Term', selectors: ['input#TERM'], key: CLASS_SEARCH_PREF_KEYS.term },
            { label: 'Acad Career', selectors: ['input#ACAD_CAREER'], key: CLASS_SEARCH_PREF_KEYS.acadCareer },
        ];

        fields.forEach(({ label, selectors, key }) => {
            const input = findFieldInput(label, selectors);
            if (!input || input.dataset.thrPrefBound === '1') return;

            input.dataset.thrPrefBound = '1';
            let saveTimer = 0;
            const persist = () => {
                window.clearTimeout(saveTimer);
                saveTimer = window.setTimeout(() => {
                    if (key === CLASS_SEARCH_PREF_KEYS.term && !isCompleteTerm(normalizeTermKey(input.value))) return;
                    saveClassSearchPreference(key, input.value);
                    if (key === CLASS_SEARCH_PREF_KEYS.term) {
                        refreshForTerm();
                    }
                }, 250);
            };

            input.addEventListener('input', persist);
            input.addEventListener('change', persist);
            input.addEventListener('blur', persist);
        });
    }

    function clearSectionsPanelLoadingForCourse(courseCode) {
        const code = normalizeCourseKey(courseCode);
        if (!code) return;
        if (normalizeCourseKey(sectionsPanelLoadingCourse) === code) {
            sectionsPanelLoadingCourse = '';
        }
    }

    function clearSectionsPanelLoading() {
        sectionsPanelLoadingCourse = '';
    }

    function reportClassSearchFailure(searchTitle, message) {
        const errorMessage = message || `Couldn't stabilize Class Search filters for ${searchTitle}. Please retry.`;
        console.warn('[TarHeelRatings]', errorMessage);
        clearSectionsPanelLoading();
        if (trackerTab === 'sections') renderSectionsPanel({ clearLoading: true });
        setTrackerSearchStatus(errorMessage, 'error', true);
    }

    function formatProgramKindLabel(kind) {
        const normalized = normalizeSearchText(kind);
        if (normalized === 'major') return 'Major';
        if (normalized === 'minor') return 'Minor';
        if (normalized === 'track') return 'Track';
        if (normalized === 'concentration') return 'Concentration';
        if (normalized === 'certificate') return 'Certificate';
        if (normalized === 'additional') return 'Additional';
        return 'Program';
    }

    function getRequirementSectionDescriptor(requirement, trackerContext) {
        const programMatch = getRequirementProgramContext(requirement, trackerContext);
        if (programMatch) {
            const key = programMatch.programSlug
                ? `program:${programMatch.programSlug}`
                : `program:${programMatch.kind}:${programMatch.label}`;
            return {
                key,
                title: programMatch.programTitle || programMatch.label,
                eyebrow: formatProgramKindLabel(programMatch.kind),
                matched: !!programMatch.matched,
                note: programMatch.matched ? '' : 'Catalog match unavailable for this program yet.',
                sortOrder: programMatch.order ?? 0,
            };
        }

        if (requirement?.programLabel) {
            return {
                key: `program:${requirement.programKind || 'program'}:${requirement.programLabel}`,
                title: requirement.programLabel,
                eyebrow: formatProgramKindLabel(requirement.programKind),
                matched: false,
                note: 'Catalog match unavailable for this program yet.',
                sortOrder: 999,
            };
        }

        return {
            key: TRACKER_GENERAL_SECTION_KEY,
            title: 'General / University Requirements',
            eyebrow: 'General',
            matched: true,
            note: '',
            sortOrder: 10000,
        };
    }

    function buildTrackerRequirementSections(requirements, trackerContext) {
        const sections = [];
        const byKey = new Map();

        (Array.isArray(requirements) ? requirements : []).forEach((requirement) => {
            const descriptor = getRequirementSectionDescriptor(requirement, trackerContext);
            let section = byKey.get(descriptor.key);
            if (!section) {
                section = {
                    ...descriptor,
                    requirements: [],
                };
                byKey.set(descriptor.key, section);
                sections.push(section);
            }

            section.requirements.push(requirement);
        });

        return sections.sort((a, b) => {
            if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
            return a.title.localeCompare(b.title);
        });
    }

    function extractExplicitSubjectCodesFromTitle(title) {
        const stopwords = new Set(['AND', 'OR', 'ALL', 'NOTE', 'FROM', 'WITH', 'MUST']);
        const matches = String(title || '').match(/\b[A-Z]{2,5}\b/g) || [];
        return dedupeStrings(matches.filter((token) => !stopwords.has(token)).map((token) => token.toUpperCase()));
    }

    function parseStructuredRequirementRule(title) {
        const text = String(title || '').trim();
        if (!text) return null;

        const normalized = normalizeSearchText(text);
        const hasNumber = /\d{2,4}/.test(normalized);
        const hasStructuredCue = /second digit|last two digits|numbered|above|below|higher|lower|between|through|beyond|under|over|level|&lt;|&gt;|<|>/.test(normalized);
        if (!hasStructuredCue || (!hasNumber && !/second digit|last two digits/.test(normalized))) {
            return null;
        }

        let match = normalized.match(/\bnumbered\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\s*(?:-|–|—|and|to|through)\s*(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
        if (match) {
            return { summary: `${match[1]}-${match[2]}`, label: `${match[1]}-${match[2]}` };
        }

        match = normalized.match(/\b(?:between|from)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\s*(?:-|and|to|through)\s*(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
        if (match) {
            return { summary: `${match[1]}-${match[2]}`, label: `${match[1]}-${match[2]}` };
        }

        match = normalized.match(/\b(?:numbered\s+)?(?:above|over|higher than)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
        if (match) {
            return { summary: `above ${match[1]}`, label: `${match[1]}+` };
        }

        match = normalized.match(/\b(?:numbered\s+)?(?:below|under|lower than)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
        if (match) {
            return { summary: `below ${match[1]}`, label: `<${match[1]}` };
        }

        match = normalized.match(/\b(?:numbered\s+)?(\d{2,4})\s*(?:or|and)\s*(?:above|higher)\b/);
        if (match) {
            return { summary: `${match[1]} or above`, label: `${match[1]}+` };
        }

        match = normalized.match(/\b(?:numbered\s+)?(\d{2,4})\s*(?:or|and)\s*(?:below|lower)\b/);
        if (match) {
            return { summary: `${match[1]} or below`, label: `<${match[1]}` };
        }

        match = normalized.match(/\b(?:at\s+or\s+above|above)\s+the\s+(\d{2,4})\s+level\b/);
        if (match) {
            return { summary: `${match[1]} level or above`, label: `${match[1]}+` };
        }

        match = normalized.match(/\bat the\s+(\d{2,4})\s+level\s+or\s+(?:above|higher)\b/);
        if (match) {
            return { summary: `${match[1]} level or above`, label: `${match[1]}+` };
        }

        match = normalized.match(/\b(\d{2,4})-level\s+or\s+(?:above|higher)\b/);
        if (match) {
            return { summary: `${match[1]} level or above`, label: `${match[1]}+` };
        }

        match = normalized.match(/\bbeyond\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
        if (match) {
            return { summary: `above ${match[1]}`, label: `${match[1]}+` };
        }

        match = normalized.match(/(?:^|[^\w])(?:<|&lt;)\s*(\d{2,4})\b/);
        if (match) {
            return { summary: `below ${match[1]}`, label: `<${match[1]}` };
        }

        match = normalized.match(/(?:^|[^\w])(?:>|&gt;)\s*(\d{2,4})\b/);
        if (match) {
            return { summary: `above ${match[1]}`, label: `${match[1]}+` };
        }

        if (/second digit/.test(normalized)) {
            return { summary: 'the numbered-course rule', label: 'numbering' };
        }

        if (/last two digits/.test(normalized)) {
            return { summary: 'the last-two-digits rule', label: 'numbering' };
        }

        return null;
    }

    async function inferRequirementSubjectCodes(requirement, trackerContext) {
        const programMatch = getRequirementProgramContext(requirement, trackerContext);
        if (!programMatch?.matched || !programMatch.programSlug) return [];

        const programIndex = await loadProgramIndexData();
        const program = programIndex?.programs?.[programMatch.programSlug];
        const groups = Array.isArray(program?.groups) ? program.groups : [];
        if (!groups.length) return [];

        const subjectCounts = new Map();
        groups.forEach((group) => {
            (Array.isArray(group?.courses) ? group.courses : []).forEach((course) => {
                const subject = extractSubjectFromCourseCode(course);
                if (!subject) return;
                subjectCounts.set(subject, (subjectCounts.get(subject) || 0) + 1);
            });
        });

        const rankedSubjects = [...subjectCounts.entries()]
            .map(([subject, count]) => ({ subject, count }))
            .sort((a, b) => b.count - a.count);
        if (!rankedSubjects.length) return [];

        const topCount = rankedSubjects[0].count;
        return rankedSubjects
            .filter(({ count }) => count >= Math.max(3, Math.ceil(topCount * 0.45)))
            .map(({ subject }) => subject)
            .slice(0, 3);
    }

    async function resolveStructuredRequirementActionDescriptor(requirement, trackerContext) {
        const rawTitle = String(requirement?.title || '').trim();
        const searchTitle = stripRequirementPrefix(rawTitle) || rawTitle;
        if (extractStandaloneCourseSearch(searchTitle)) return null;

        const rule = parseStructuredRequirementRule(rawTitle) || parseStructuredRequirementRule(searchTitle);
        if (!rule) return null;

        let subjects = extractExplicitSubjectCodesFromTitle(rawTitle);
        if (!subjects.length) {
            subjects = await inferRequirementSubjectCodes(requirement, trackerContext);
        }
        subjects = dedupeStrings(subjects);
        if (!subjects.length) return null;

        if (subjects.length === 1) {
            const subject = subjects[0];
            return {
                mode: 'direct-search',
                searchSpec: {
                    type: 'subject_only',
                    subject,
                    summary: rule.summary,
                },
            };
        }

        return {
            mode: 'button-actions',
            choiceConfig: {
                label: 'Choose a Department Search',
                sourceNote: 'Open the most relevant department and narrow further from there.',
                options: subjects.map((subject) => ({
                    label: `${subject} ${rule.label}`,
                    searchMode: 'subject_only',
                    searchSubject: subject,
                    searchSummary: rule.summary,
                    searchTitle: `${subject} ${rule.label}`,
                })),
            },
        };
    }

    let sharedTrackerResolverPromise = null;

    // Load the shared, browser-agnostic resolver (extension/tracker-resolve.mjs).
    // It is the single source of truth for how requirements map to Class Search
    // actions, shared with scripts/test-tracker-pipeline.mjs.
    function loadSharedTrackerResolver() {
        if (sharedTrackerResolverPromise) return sharedTrackerResolverPromise;
        const moduleUrl = safeRuntimeGetUrl('extension/tracker-resolve.mjs');
        sharedTrackerResolverPromise = import(moduleUrl).catch((error) => {
            console.warn('[TarHeelRatings] Falling back to legacy resolver; shared module failed to load:', error);
            return null;
        });
        return sharedTrackerResolverPromise;
    }

    let officialCourses = {};
    let officialCoursesChanged = false;

    async function resolveRequirementActionDescriptor(requirement, trackerContext) {
        try {
            const resolver = await loadSharedTrackerResolver();
            if (resolver?.resolveRequirementAction) {
                const [programIndex, lookupEntries] = await Promise.all([
                    loadProgramIndexData(),
                    loadRequirementLookupEntries(),
                ]);
                const descriptor = resolver.resolveRequirementAction(requirement, {
                    activePrograms: Array.isArray(trackerContext?.activePrograms) ? trackerContext.activePrograms : [],
                    programIndex,
                    lookupEntries,
                    officialCourses,
                });
                if (descriptor?.mode) return descriptor;
            }
        } catch (error) {
            console.warn('[TarHeelRatings] Shared resolver error; using legacy resolver:', error);
        }
        return resolveRequirementActionDescriptorLegacy(requirement, trackerContext);
    }

    async function resolveRequirementActionDescriptorLegacy(requirement, trackerContext) {
        const rawTitle = String(requirement?.title || '').trim();
        const searchTitle = stripRequirementPrefix(rawTitle) || rawTitle;
        const genEdValues = findGenEdValue(rawTitle).length ? findGenEdValue(rawTitle) : findGenEdValue(searchTitle);
        if (genEdValues.length) {
            return {
                mode: 'direct-search',
            };
        }

        const structuredDescriptor = await resolveStructuredRequirementActionDescriptor(requirement, trackerContext);
        if (structuredDescriptor) {
            return structuredDescriptor;
        }

        const standaloneCourse = extractStandaloneCourseSearch(searchTitle);
        if (standaloneCourse) {
            return {
                mode: 'direct-search',
            };
        }

        const choiceConfig = getRequirementChoiceConfig(rawTitle);
        if (choiceConfig?.options?.length) {
            return {
                mode: 'button-actions',
                choiceConfig,
            };
        }

        const staticCourses = getStaticSubCourses(rawTitle);
        if (staticCourses?.length) {
            return {
                mode: 'button-actions',
                courses: staticCourses,
                metadata: {
                    label: 'Fulfilling Courses',
                    source: 'static',
                },
            };
        }

        const resolved = await resolveRequirementCandidateCourses(requirement, trackerContext);
        if (resolved?.courses?.length) {
            return {
                mode: 'button-actions',
                courses: resolved.courses,
                metadata: resolved,
            };
        }

        return {
            mode: 'disabled',
            note: 'Direct Class Search is not available for this requirement yet.',
        };
    }

    function buildTrackerRequirementCardHtml(requirement, reqKey, actionDescriptor = {}) {
        const actionMode = actionDescriptor.mode || 'disabled';
        const drillable = isSectionsDrillable(requirement, actionDescriptor);
        const sectionMeta = requirement.sectionLabel &&
            normalizeProgramMatchText(requirement.sectionLabel) !== normalizeProgramMatchText(requirement.title)
            ? '<div class="thr-tracker-card-meta">' + escapeHtml(requirement.sectionLabel) + '</div>'
            : '';
        const subHtml = actionDescriptor.choiceConfig
            ? buildRequirementChoiceSectionHtml(actionDescriptor.choiceConfig)
            : (getCourseCodesForActionDescriptor(requirement, actionDescriptor).length
                ? buildSubcourseSectionHtml(
                    getCourseCodesForActionDescriptor(requirement, actionDescriptor),
                    actionDescriptor.metadata,
                    { reqKey, title: requirement.title }
                )
                : '');
        const actionNote = actionDescriptor.note
            ? '<div class="thr-tracker-card-action-note">' + escapeHtml(actionDescriptor.note) + '</div>'
            : '';
        const isDirectSearch = actionMode === 'direct-search';
        const ideaSearch = isIdeaSearchRequirement(requirement, actionDescriptor);
        const isSubjectOnly = actionDescriptor?.searchSpec?.type === 'subject_only';
        const hasChoice = !!actionDescriptor?.choiceConfig?.options?.length;
        const isConstraintKind = actionDescriptor?.kind === 'constraint';

        let eyebrow = '';
        if (ideaSearch) {
            eyebrow = '<div class="thr-tracker-card-eyebrow"><span>IDEA search, Class Search only</span></div>';
        } else if (isSubjectOnly) {
            eyebrow = '<div class="thr-tracker-card-eyebrow"><span>Department search</span></div>';
        } else if (hasChoice) {
            eyebrow = '<div class="thr-tracker-card-eyebrow"><span>Pick an option to search</span></div>';
        } else if (isConstraintKind) {
            eyebrow = '<div class="thr-tracker-card-eyebrow"><span>Tracked on your record</span></div>';
        }

        const searchCta = isDirectSearch
            ? '<button type="button" class="thr-tracker-search-cta">Search classes</button>'
            : '';
        const titleText = ideaSearch
            ? 'Open in Sections for IDEA Class Search'
            : (isSubjectOnly
                ? 'Runs a department Class Search — narrow by course number there'
                : (drillable
                    ? 'Click to browse sections for this category'
                    : (hasChoice || actionMode === 'button-actions'
                        ? 'Pick a course or option below to search'
                        : (isConstraintKind
                            ? 'Tracked on your record — not a Class Search'
                            : 'Direct Class Search is not available for this requirement'))));

        return '<div class="thr-tracker-card' + (drillable ? ' thr-tracker-card--sections' : '') + '" data-req-key="' + escapeHtml(reqKey) + '" data-req-title="' + escapeHtml(requirement.title) + '" data-thr-action-mode="' + escapeHtml(actionMode) + '"' + (drillable ? ' data-thr-sections-drillable="1"' : '') + (actionDescriptor.kind ? ' data-thr-action-kind="' + escapeHtml(actionDescriptor.kind) + '"' : '') + ' title="' + escapeHtml(titleText) + '">' +
            '<div class="thr-tracker-card-title">' + escapeHtml(requirement.title) + '</div>' +
            eyebrow +
            sectionMeta +
            '<div class="thr-tracker-card-details">' + escapeHtml(requirement.details || '') + '</div>' +
            actionNote +
            searchCta +
            subHtml +
            '</div>';
    }

    async function runGenEdSearchAttempt(searchTitle, matchedValues) {
        setTrackerSearchStatus('Resetting existing filters for a Gen Ed search…', 'info', true);
        const kept = readClassSearchDefaults();
        const reset = await resetClassSearchFilters();
        const missing = reset ? await ensureClassSearchDefaults(kept) : '';
        if (missing) return { ok: false, failureMessage: missing };

        setTrackerSearchStatus('Setting Course Attribute to IDEA…', 'info', true);
        const attributeSet = await selectAnyAutocompleteOption(
            'Course Attribute',
            ['IDEA'],
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR']
        );
        if (!attributeSet) {
            return {
                ok: false,
                failureMessage: `Couldn't set Course Attribute to IDEA for ${searchTitle}. Please retry.`,
            };
        }

        const attributeConfirmed = await waitForFieldValue(
            'Course Attribute',
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR'],
            ['IDEA'],
            2200
        );
        if (!attributeConfirmed) {
            return {
                ok: false,
                failureMessage: `Course Attribute would not stay on IDEA for ${searchTitle}. Please retry.`,
            };
        }

        const valueInteractive = await waitForFieldInteractive(
            'Course Attribute Value',
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR_VALUE'],
            3500
        );
        if (!valueInteractive) {
            return {
                ok: false,
                failureMessage: `Course Attribute Value is still loading for ${searchTitle}. Please retry.`,
            };
        }

        setTrackerSearchStatus(`Setting Course Attribute Value to ${matchedValues[0]}…`, 'info', true);
        const valueSet = await selectAnyAutocompleteOption(
            'Course Attribute Value',
            matchedValues,
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR_VALUE']
        );
        if (!valueSet) {
            return {
                ok: false,
                failureMessage: `Couldn't set Course Attribute Value for ${searchTitle}. Please retry.`,
            };
        }

        const attributeStillSet = await waitForFieldValue(
            'Course Attribute',
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR'],
            ['IDEA'],
            1800
        );
        const valueStillSet = await waitForFieldValue(
            'Course Attribute Value',
            ['input#SSR_CLSRCH_WRK_COURSE_ATTR_VALUE'],
            matchedValues,
            1800
        );
        if (!attributeStillSet || !valueStillSet) {
            return {
                ok: false,
                failureMessage: `The Class Search filters did not stay filled in for ${searchTitle}. Please retry.`,
            };
        }

        setTrackerSearchStatus('Running Class Search…', 'info', true);
        const searched = await clickSearchButton();
        if (!searched) {
            return {
                ok: false,
                failureMessage: `Couldn't trigger Class Search for ${searchTitle}. Please retry.`,
            };
        }

        return { ok: true };
    }

    async function fillClassSearchSubjectField(searchTitle, subject) {
        const subjectCandidates = buildSubjectAutocompleteCandidates(subject);
        setTrackerSearchStatus(`Setting Subject to ${subject}…`, 'info', true);
        const subjectSet = await selectAnyAutocompleteOption('Subject', subjectCandidates, ['input#SUBJECT']);
        if (!subjectSet) {
            return {
                ok: false,
                failureMessage: `Couldn't set Subject to ${subject} for ${searchTitle}. Please retry.`,
            };
        }

        const subjectConfirmed = await waitForFieldValue('Subject', ['input#SUBJECT'], subjectCandidates, 2200);
        if (!subjectConfirmed) {
            return {
                ok: false,
                failureMessage: `Subject would not stay on ${subject} for ${searchTitle}. Please retry.`,
            };
        }

        return { ok: true };
    }

    async function runCourseSearchAttempt(searchTitle, subject, catalog) {
        setTrackerSearchStatus(`Setting up Class Search for ${subject} ${catalog}…`, 'info', true);
        const kept = readClassSearchDefaults();
        const reset = await resetClassSearchFilters();
        const missing = reset ? await ensureClassSearchDefaults(kept) : '';
        if (missing) return { ok: false, failureMessage: missing };

        const subjectResult = await fillClassSearchSubjectField(searchTitle, subject);
        if (!subjectResult.ok) return subjectResult;

        setTrackerSearchStatus(`Setting Catalog Nbr to ${catalog}…`, 'info', true);
        const catalogSet = await selectAnyAutocompleteOption('Catalog Nbr', [catalog], ['input#CATALOG_NBR']);
        if (!catalogSet) {
            return {
                ok: false,
                failureMessage: `Couldn't set Catalog Nbr to ${catalog} for ${searchTitle}. Please retry.`,
            };
        }

        const catalogConfirmed = await waitForFieldValue('Catalog Nbr', ['input#CATALOG_NBR'], [catalog], 1800);
        if (!catalogConfirmed) {
            return {
                ok: false,
                failureMessage: `Catalog Nbr would not stay on ${catalog} for ${searchTitle}. Please retry.`,
            };
        }

        if (setShowOpenClassesOnly(false)) {
            hidOpenOnlyFilter = true;
            await delay(100);
        }

        setTrackerSearchStatus('Running Class Search…', 'info', true);
        const searched = await clickSearchButton(100000);
        if (!searched) {
            return {
                ok: false,
                failureMessage: `Couldn't trigger Class Search for ${searchTitle}. Please retry.`,
            };
        }

        return { ok: true };
    }

    async function runSubjectDepartmentSearchAttempt(searchTitle, subject, searchSpec = {}) {
        setTrackerSearchStatus(
            searchSpec?.summary
                ? `Opening ${subject}. ConnectCarolina cannot directly filter ${searchSpec.summary} here.`
                : `Opening ${subject} courses in Class Search.`,
            'info',
            true
        );
        const kept = readClassSearchDefaults();
        const reset = await resetClassSearchFilters();
        const missing = reset ? await ensureClassSearchDefaults(kept) : '';
        if (missing) return { ok: false, failureMessage: missing };

        const subjectResult = await fillClassSearchSubjectField(searchTitle, subject);
        if (!subjectResult.ok) return subjectResult;

        setTrackerSearchStatus('Running Class Search…', 'info', true);
        const searched = await clickSearchButton();
        if (!searched) {
            return {
                ok: false,
                failureMessage: `Couldn't trigger Class Search for ${subject}. Please retry.`,
            };
        }

        return { ok: true };
    }

    // ── Search Execution ──

    async function handleRequirementClick(title, options = {}) {
        if (!isClassSearchPage()) return;
        const rawTitle = String(title || '').trim();
        if (!rawTitle || isSearchFormBusy()) return;
        searchFormInUse = true;
        hidOpenOnlyFilter = false;
        const cardKey = String(options?.cardKey || '').trim();
        const searchSpec = options?.searchSpec || null;
        advanceClassSearchTutorial(CLASS_SEARCH_TUTORIAL_ACTION_STEP, CLASS_SEARCH_TUTORIAL_PLAN_STEP);

        const searchTitle = stripRequirementPrefix(rawTitle) || rawTitle;
        console.log('[TarHeelRatings] Auto-searching for:', searchTitle);
        setTrackerCardSearching(cardKey, rawTitle);
        setTrackerSearchStatus(`Working on ${searchTitle}…`, 'info', true);

        try {
            const formReady = await waitForClassSearchFormReady(8000);
            if (!formReady) {
                reportClassSearchFailure(searchTitle, 'Class Search is still loading. Please wait a moment and retry.');
                return;
            }

            if (!await waitForPreviousSearch()) {
                reportClassSearchFailure(searchTitle, 'ConnectCarolina is still working on the last search. Try again in a minute.');
                return;
            }
            const missing = await ensureClassSearchDefaults();
            if (missing) {
                reportClassSearchFailure(searchTitle, missing);
                return;
            }
            const matchedValuesFromTitle = findGenEdValue(rawTitle).length
                ? findGenEdValue(rawTitle)
                : findGenEdValue(searchTitle);
            const matchedValues = matchedValuesFromTitle.length
                ? matchedValuesFromTitle
                : (searchSpec?.type === 'IDEA' && searchSpec.attributeValue
                    ? [searchSpec.attributeValue]
                    : (Array.isArray(options?.genEdValues) ? options.genEdValues.filter(Boolean) : []));

            if (searchSpec?.type === 'subject_only' && searchSpec.subject) {
                console.log('[TarHeelRatings] Subject-only department search:', searchSpec.subject, searchSpec.summary || '');
                let attemptResult = null;
                for (let attempt = 0; attempt < 2; attempt++) {
                    if (attempt > 0) {
                        setTrackerSearchStatus(`Retrying ${searchSpec.subject} department search…`, 'info', true);
                    }
                    attemptResult = await runSubjectDepartmentSearchAttempt(searchTitle, searchSpec.subject, searchSpec);
                    if (attemptResult?.ok) break;
                    await delay(250);
                }
                if (!attemptResult?.ok) {
                    reportClassSearchFailure(searchTitle, attemptResult?.failureMessage);
                    return;
                }

                setTrackerSearchStatus(
                    searchSpec?.summary
                        ? `Class Search opened for ${searchSpec.subject}. Narrow manually for ${searchSpec.summary}.`
                        : `Class Search opened for ${searchSpec.subject}.`,
                    'success',
                    false
                );
                return;
            }

            if (matchedValues.length > 0) {
                console.log('[TarHeelRatings] Gen Ed search: IDEA →', matchedValues[0]);
                setTrackerSearchStatus(`Searching Class Search for IDEA: ${matchedValues[0]}.`, 'info', true);
                let attemptResult = null;
                for (let attempt = 0; attempt < 2; attempt++) {
                    if (attempt > 0) {
                        setTrackerSearchStatus(`Retrying Class Search for IDEA: ${matchedValues[0]}…`, 'info', true);
                    }
                    attemptResult = await runGenEdSearchAttempt(searchTitle, matchedValues);
                    if (attemptResult?.ok) break;
                    await delay(250);
                }
                if (!attemptResult?.ok) {
                    reportClassSearchFailure(searchTitle, attemptResult?.failureMessage);
                    return;
                }

                setTrackerSearchStatus(`Class Search updated for IDEA: ${matchedValues[0]}.`, 'success', false);
                return;
            }

            const standaloneCourse = extractStandaloneCourseSearch(searchTitle);
            if (standaloneCourse) {
                const subject = standaloneCourse.subject;
                const catalog = standaloneCourse.catalog;
                const check = await runSingleCourseCheck(subject, catalog, searchTitle, { announce: true });
                if (check.error || check.parseFailed) {
                    reportClassSearchFailure(
                        searchTitle,
                        check.failureMessage || `Couldn't finish Class Search for ${subject} ${catalog}.`
                    );
                    return;
                }
                if (check.state === 'empty') {
                    clearSectionsPanelLoadingForCourse(`${subject} ${catalog}`);
                    if (options.openSectionsPanel) {
                        openSectionsPanelForCourse(`${subject} ${catalog}`, {
                            reqKey: options.cardKey || '',
                            loading: false,
                        });
                    }
                    clearTrackerSearchStatus();
                    return;
                }
                if (check.state === 'unknown' || !check.sections?.length) {
                    reportClassSearchFailure(
                        searchTitle,
                        check.failureMessage || `Couldn't confirm sections for ${subject} ${catalog}.`
                    );
                    return;
                }
                const courseLabel = `${subject} ${catalog}`;
                renderCourseSectionChips(options.cardKey, courseLabel, check.sections);
                if (options.openSectionsPanel) {
                    openSectionsPanelForCourse(courseLabel, {
                        reqKey: options.cardKey || '',
                        loading: false,
                    });
                }
                setTrackerSearchStatus(`Class Search updated for ${subject} ${catalog}.`, 'success', false);
                return;
            }

            reportClassSearchFailure(searchTitle, 'Direct Class Search is not available for this requirement yet.');
        } catch (err) {
            console.error('[TarHeelRatings] Auto-search error:', err);
            clearSectionsPanelLoading();
            if (trackerTab === 'sections') renderSectionsPanel({ clearLoading: true });
            setTrackerSearchStatus(err?.message || 'That search did not complete cleanly.', 'error', true);
        } finally {
            restoreOpenOnlyFilter();
            searchFormInUse = false;
            window.setTimeout(() => {
                clearTrackerCardSearching();
            }, 1200);
        }
    }

    // Search one course, detect availability, parse sections, classify red/yellow/green.
    // Returns { state, sections, error, failureMessage }.
    async function runSingleCourseCheck(subject, catalog, searchTitle, opts = {}) {
        const label = `${subject} ${catalog}`;
        if (opts.announce) setTrackerSearchStatus(`Searching Class Search for ${label}.`, 'info', true);
        const notChecked = (outcome) => {
            classSearchCourseStates.set(normalizeCourseKey(label), 'unknown');
            applyUnavailableCourseStyles();
            clearSectionsPanelLoadingForCourse(label);
            if (trackerTab === 'sections') renderSectionsPanel();
            return {
                state: 'unknown',
                sections: [],
                error: true,
                stop: outcome,
                failureMessage: outcome === 'slow'
                    ? `ConnectCarolina is answering slowly, so ${label} was not checked. Try again in a minute.`
                    : `Another search started, so ${label} was not checked.`,
            };
        };
        setCourseChipChecking(label, true);

        try {
            let attemptResult = null;
            for (let attempt = 0; attempt < 2; attempt++) {
                if (attempt > 0 && opts.announce) {
                    setTrackerSearchStatus(`Retrying Class Search for ${label}…`, 'info', true);
                }
                attemptResult = await runCourseSearchAttempt(searchTitle || label, subject, catalog);
                if (attemptResult?.ok) break;
                await delay(250);
            }
            if (!attemptResult?.ok) {
                classSearchCourseStates.set(normalizeCourseKey(label), 'unknown');
                applyUnavailableCourseStyles();
                clearSectionsPanelLoadingForCourse(label);
                if (trackerTab === 'sections') renderSectionsPanel({ clearLoading: false });
                return { state: 'unknown', sections: [], error: true, failureMessage: attemptResult?.failureMessage };
            }

            const outcome = await detectCourseSearchOutcome(subject, catalog);
            if (outcome === 'empty') {
                setCourseAvailability(subject, catalog, true);
                classSearchCourseStates.delete(normalizeCourseKey(label));
                // Persist [] so Sections knows this course was checked (not "unscanned").
                persistCourseSectionsForTerm(label, []);
                applyUnavailableCourseStyles();
                clearSectionsPanelLoadingForCourse(label);
                if (trackerTab === 'sections') renderSectionsPanel();
                return { state: 'empty', sections: [] };
            }

            if (outcome === 'slow' || outcome === 'interrupted') return notChecked(outcome);

            setCourseAvailability(subject, catalog, false);
            const sections = await waitForParsedSections(subject, catalog);
            if (!sections.length) {
                console.warn('[TarHeelRatings] Class Search showed', label, 'but section parse returned empty after wait');
                classSearchCourseStates.set(normalizeCourseKey(label), 'unknown');
                applyUnavailableCourseStyles();
                queueEnhanceClassSearchResultCards();
                clearSectionsPanelLoadingForCourse(label);
                if (trackerTab === 'sections') renderSectionsPanel();
                return {
                    state: 'unknown',
                    sections: [],
                    parseFailed: true,
                    error: true,
                    failureMessage: `Found ${label}, but couldn't read its sections. Try Check unchecked again.`,
                };
            }
            // A partial list could call a course full when a later page has seats.
            const stopped = await readLaterResultPages(subject, catalog, sections);
            if (stopped) return notChecked(stopped);
            const state = await classifyCourseFromSections(label, sections);
            if (opts.announce && pagerButton('Go to first page')) await goToResultPage('Go to first page');
            queueEnhanceClassSearchResultCards();
            return { state, sections };
        } finally {
            setCourseChipChecking(label, false);
        }
    }

    // Collect the unique, searchable course chips that belong to ONE requirement
    // card's Possible Courses panel. Guarded so it can never pull chips from a
    // sibling card in the same program section.
    function collectCardSpeedrunCourses(cardEl) {
        const panel = cardEl?.querySelector?.('.thr-subcourses');
        if (!panel) return [];

        const unique = [];
        const seen = new Set();
        panel.querySelectorAll('.thr-subcourse-btn[data-course]').forEach((btn) => {
            // Hard guard: never accept a chip that isn't inside this card.
            if (!cardEl.contains(btn) || btn.hidden) return;
            const code = btn.getAttribute('data-course');
            const parsed = extractStandaloneCourseSearch(code);
            if (!parsed) return;
            const key = normalizeCourseKey(code);
            if (seen.has(key)) return;
            seen.add(key);
            unique.push({ code, parsed });
        });
        return unique;
    }

    // "Check sections" for the course chips of a single requirement card only.
    async function runCardSpeedrun(cardEl) {
        const panelEl = cardEl?.querySelector?.('.thr-subcourses');
        if (!cardEl || !panelEl || panelEl.dataset.thrSpeedrunning === '1' || speedrunActive) return;

        const unique = collectCardSpeedrunCourses(cardEl);
        if (!unique.length) {
            setTrackerSearchStatus('No searchable course chips in this requirement.', 'warning', false);
            return;
        }

        panelEl.dataset.thrSpeedrunning = '1';
        const btn = panelEl.querySelector('.thr-card-speedrun');
        if (btn) { btn.disabled = true; btn.classList.add('thr-card-speedrun--busy'); }

        try {
            await runTrackerCourseSpeedrun(unique.slice(0, MAX_COURSES_PER_CHECK), {
                onFinish: () => {
                    if (btn) { btn.disabled = false; btn.classList.remove('thr-card-speedrun--busy'); }
                    panelEl.dataset.thrSpeedrunning = '0';
                },
            });
        } catch (_) {
            if (btn) { btn.disabled = false; btn.classList.remove('thr-card-speedrun--busy'); }
            panelEl.dataset.thrSpeedrunning = '0';
        }
    }

    /* ConnectCarolina handles one request at a time, so let a course list finish first. */
    async function pauseCourseListReading(courseCount) {
        safeLocalStorageSet({ [SECTION_CHECK_KEY]: Date.now() + 30000 + courseCount * 15000 });
        for (;;) {
            const busyUntil = await new Promise((resolve) => {
                safeLocalStorageGet([OFFICIAL_COURSES_KEY], (data) => resolve(data?.[OFFICIAL_COURSES_KEY]?.busyUntil || 0));
            });
            if (busyUntil <= Date.now()) return;
            await new Promise((resolve) => window.setTimeout(resolve, 300));
        }
    }

    async function runTrackerCourseSpeedrun(courseItems, opts = {}) {
        const unique = Array.isArray(courseItems) ? courseItems : [];
        if (!unique.length || speedrunActive) {
            if (!unique.length) {
                setTrackerSearchStatus(opts.emptyMessage || 'Nothing left to check.', 'info', false);
            }
            return;
        }

        if (isSearchFormBusy()) {
            opts.onFinish?.();
            return;
        }
        speedrunActive = true;
        speedrunCancelRequested = false;
        hidOpenOnlyFilter = false;
        showSpeedrunProgress(0, unique.length, '', unique.length * SPEEDRUN_DEFAULT_SECONDS_PER_COURSE);
        setTrackerToggleBusyState(true);
        setClassSearchTrackerOpen(true);

        const finish = (message, tone) => {
            safeLocalStorageRemove([SECTION_CHECK_KEY]);
            speedrunActive = false;
            speedrunCancelRequested = false;
            restoreOpenOnlyFilter();
            hideSpeedrunProgress();
            setTrackerToggleBusyState(false);
            sectionsPanelLoadingCourse = '';
            if (typeof opts.onFinish === 'function') opts.onFinish();
            if (message) setTrackerSearchStatus(message, tone || 'success', false);
            renderScheduleCalendar();
            if (trackerTab === 'sections') renderSectionsPanel({ clearLoading: true });
            updateTrackerCartBadge();
        };

        await pauseCourseListReading(unique.length);
        await loadBusyMeetingsForTerm();
        const formReady = await waitForClassSearchFormReady(8000);
        if (!formReady) {
            finish('Class Search is still loading. Try again in a moment.', 'error');
            return;
        }

        if (!await waitForPreviousSearch()) {
            finish('ConnectCarolina is still working on the last search. Try again in a minute.', 'error');
            return;
        }
        const missing = await ensureClassSearchDefaults();
        if (missing) {
            finish(missing, 'error');
            return;
        }

        let done = 0;
        let stopped = false;
        let stopMessage = '';
        let totalElapsedMs = 0;
        for (const { code, parsed } of unique) {
            if (speedrunCancelRequested) {
                stopped = true;
                break;
            }
            const remaining = unique.length - done;
            const avgSec = done > 0
                ? (totalElapsedMs / done) / 1000
                : SPEEDRUN_DEFAULT_SECONDS_PER_COURSE;
            showSpeedrunProgress(done, unique.length, code, remaining * avgSec);
            setTrackerSearchStatus(
                `Checking ${code} (${done + 1}/${unique.length}) · ${formatSpeedrunEta(remaining * avgSec)} left…`,
                'info',
                true
            );
            if (trackerTab === 'sections' && sectionsPanelMode === 'category') {
                sectionsPanelLoadingCourse = normalizeCourseKey(code);
                renderSectionsPanel({ courseCode: code, loading: true });
            }
            const started = Date.now();
            // Keep background course-list reading paused, however slow this gets.
            safeLocalStorageSet({ [SECTION_CHECK_KEY]: Date.now() + 120000 });
            try {
                const check = await runSingleCourseCheck(parsed.subject, parsed.catalog, code, { announce: false });
                if (check?.stop && speedrunCancelRequested) {
                    stopped = true;
                    break;
                }
                if (check?.stop) stopMessage = check.failureMessage;
            } catch (err) {
                console.warn('[TarHeelRatings] Speedrun error for', code, err);
            }
            if (normalizeCourseKey(sectionsPanelLoadingCourse) === normalizeCourseKey(code)) {
                sectionsPanelLoadingCourse = '';
            }
            if (stopMessage) break;
            totalElapsedMs += Math.max(250, Date.now() - started);
            done++;
            const nextRemaining = unique.length - done;
            const nextAvg = (totalElapsedMs / done) / 1000;
            showSpeedrunProgress(done, unique.length, code, nextRemaining * nextAvg);
            if (speedrunCancelRequested) {
                stopped = true;
                break;
            }
            await delay(150);
        }

        if (stopMessage) {
            finish(`${stopMessage} Checked ${done} of ${unique.length}.`, 'warning');
        } else if (stopped) {
            finish(`Stopped after ${done} of ${unique.length} course${unique.length === 1 ? '' : 's'}.`, 'warning');
        } else {
            finish(`Checked ${unique.length} course${unique.length === 1 ? '' : 's'}.`, 'success');
        }
    }

    function startSectionsCourseCheck(courseCodes, { missingOnly = true } = {}) {
        const unique = collectTrackerSpeedrunCourses(courseCodes, { missingOnly }).slice(0, MAX_COURSES_PER_CHECK);
        if (!unique.length) {
            const all = collectTrackerSpeedrunCourses(courseCodes, { missingOnly: false });
            setTrackerSearchStatus(
                all.length
                    ? 'All listed courses are already checked for this term.'
                    : 'No courses to check in this view.',
                'info',
                false
            );
            return;
        }
        const eta = formatSpeedrunEta(unique.length * SPEEDRUN_DEFAULT_SECONDS_PER_COURSE);
        setTrackerSearchStatus(`Checking ${unique.length} course${unique.length === 1 ? '' : 's'} · ${eta}…`, 'info', true);
        runTrackerCourseSpeedrun(unique);
    }

    // Render selectable section chips beneath a course after a search.
    function renderCourseSectionChips(cardKey, courseCode, sections) {
        const card = cardKey
            ? document.querySelector(`.thr-tracker-card[data-req-key="${escapeSelectorAttrValue(cardKey)}"]`)
            : null;
        const host = card || document.querySelector('.thr-tracker-card--searching');
        if (!host) return;

        host.querySelector('.thr-course-sections')?.remove();
        if (!Array.isArray(sections) || !sections.length) return;

        const wrap = document.createElement('div');
        wrap.className = 'thr-course-sections';
        wrap.innerHTML = '<div class="thr-course-sections__label">' + escapeHtml(courseCode) + ' sections</div>';

        const grid = document.createElement('div');
        grid.className = 'thr-course-sections__grid';

        sections.forEach((section) => {
            if (!section.meetings || !section.meetings.length) return;
            const m = section.meetings[0];
            const timeText = m.start ? `${m.daysRaw} ${m.start}${m.end ? '–' + m.end : ''}` : (m.daysRaw || 'TBA');
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'thr-section-chip' + (section.isOpen === false ? ' thr-section-chip--closed' : '');
            chip.setAttribute('draggable', 'true');
            chip.dataset.course = courseCode;
            chip.dataset.section = section.section || '';
            chip.dataset.classNbr = section.classNbr || '';
            chip.dataset.component = section.component || '';
            chip.dataset.meeting = JSON.stringify({ code: courseCode, section: section.section, classNbr: section.classNbr, meetings: section.meetings });
            chip.innerHTML = '<span class="thr-section-chip__id">' + escapeHtml(section.section || 'Section') + '</span>' +
                '<span class="thr-section-chip__time">' + escapeHtml(timeText) + '</span>';

            chip.addEventListener('dragstart', (e) => {
                e.dataTransfer?.setData('text/thr-meeting', chip.dataset.meeting);
                e.dataTransfer?.setData('text/plain', chip.dataset.meeting);
            });
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                addTemporaryMeetingFromChip(chip);
            });

            grid.appendChild(chip);
        });

        wrap.appendChild(grid);
        host.appendChild(wrap);

        // Apply green/yellow markers immediately from current busy set.
        loadScheduleConflict().then((mod) => {
            if (mod) applySectionChipFitStyles(courseCode, sections, getBusyMeetings(), mod);
        });
    }

    function addTemporaryMeetingFromChip(chip) {
        try {
            const data = JSON.parse(chip.dataset.meeting || '{}');
            addTemporaryMeeting({
                code: data.code,
                section: data.section,
                classNbr: data.classNbr,
                meetings: data.meetings,
                temporary: true,
            }, { announce: true });
        } catch (_) { /* ignore */ }
    }

    /* ── Week calendar modal ── */

    const CALENDAR_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr'];
    const CALENDAR_START_MIN = 7 * 60;    // 7:00 am
    const CALENDAR_END_MIN = 19 * 60;     // 7:00 pm
    const CALENDAR_START_HOUR = 7;
    const CALENDAR_END_HOUR = 19;
    let calendarModalOpen = false;
    let calendarEscBound = false;

    function getCalendarModal() {
        return document.getElementById(CALENDAR_MODAL_ID);
    }

    function buildCalendarHourRail() {
        const hourRows = [];
        for (let h = CALENDAR_START_HOUR; h <= CALENDAR_END_HOUR; h++) {
            const label = h === 12 ? '12 pm' : (h < 12 ? `${h} am` : `${h - 12} pm`);
            hourRows.push('<div class="thr-cal-hour"><span>' + label + '</span></div>');
        }
        return hourRows.join('');
    }

    // Paint enrolled (green) + temporary (yellow) blocks into a calendar body element.
    async function paintWeekGrid(bodyEl) {
        if (!bodyEl) return;
        const mod = await loadScheduleConflict();
        const dayLabel = (code) => (mod ? mod.dayLabel(code) : code);
        const norm = (m) => (mod ? mod.normalizeMeeting(m) : null);
        const timeLabel = (min) => (mod ? mod.minutesToLabel(min) : '');
        const formatRange = (n) => {
            const start = timeLabel(n.startMin);
            const end = timeLabel(n.endMin);
            if (!start && !end) return '';
            if (start && end) return `${start}–${end}`;
            return start || end;
        };

        const enrolled = enrolledMeetingsForTerm
            .map((m) => ({ raw: m, n: norm(m) }))
            .filter((x) => x.n);
        const temporary = temporaryMeetingsForTerm
            .flatMap((t) => (t.meetings || [t]).map((m) => ({ raw: t, n: norm(m) })))
            .filter((x) => x.n);

        const totalMin = CALENDAR_END_MIN - CALENDAR_START_MIN;
        // Clamp meetings that spill past the 7am–7pm window so layout stays sane.
        const clampTop = (min) => Math.min(Math.max(min, CALENDAR_START_MIN), CALENDAR_END_MIN);
        const pctTop = (min) => `${((clampTop(min) - CALENDAR_START_MIN) / totalMin) * 100}%`;
        const pctHeight = (a, b) => `${((clampTop(b) - clampTop(a)) / totalMin) * 100}%`;
        const spills = (n) => n.startMin < CALENDAR_START_MIN || n.endMin > CALENDAR_END_MIN;

        const columns = CALENDAR_DAYS.map((day) => {
            const blocks = [];
            enrolled.forEach(({ raw, n }) => {
                if (!n.days.includes(day)) return;
                const range = formatRange(n);
                const code = raw.code || 'Enrolled';
                const kind = raw.waitlisted ? 'waitlisted' : 'enrolled';
                blocks.push(
                    '<div class="thr-cal-block thr-cal-block--' + kind + (spills(n) ? ' thr-cal-block--spill' : '') + '" style="top:' + pctTop(n.startMin) + ';height:' + pctHeight(n.startMin, n.endMin) + '" title="' + escapeHtml(code + (raw.waitlisted ? ' (waitlisted)' : '') + (range ? ' · ' + range : '')) + '">' +
                    '<span class="thr-cal-block__code">' + escapeHtml(code) + '</span>' +
                    (range ? '<span class="thr-cal-block__time">' + escapeHtml(range) + '</span>' : '') +
                    '</div>'
                );
            });
            temporary.forEach(({ raw, n }) => {
                if (!n.days.includes(day)) return;
                const id = raw.id || `${raw.code || ''}|${raw.section || ''}|${raw.classNbr || ''}`;
                const range = formatRange(n);
                const code = raw.code || 'Planned';
                const sectionBit = raw.section ? ` ${raw.section}` : '';
                blocks.push(
                    '<div class="thr-cal-block thr-cal-block--temp' + (spills(n) ? ' thr-cal-block--spill' : '') + '" data-temp-id="' + escapeHtml(id) + '" style="top:' + pctTop(n.startMin) + ';height:' + pctHeight(n.startMin, n.endMin) + '" title="' + escapeHtml(code + sectionBit + (range ? ' · ' + range : '')) + '">' +
                    '<span class="thr-cal-block__code">' + escapeHtml(code) + '</span>' +
                    (range ? '<span class="thr-cal-block__time">' + escapeHtml(range) + '</span>' : '') +
                    '<button type="button" class="thr-cal-block__remove" aria-label="Remove">&times;</button></div>'
                );
            });
            return '<div class="thr-cal-col" data-day="' + day + '">' +
                '<div class="thr-cal-col__label">' + escapeHtml(dayLabel(day)) + '</div>' +
                '<div class="thr-cal-col__track">' + blocks.join('') + '</div></div>';
        }).join('');

        bodyEl.innerHTML = columns;

        bodyEl.querySelectorAll('.thr-cal-block__remove').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.closest('.thr-cal-block')?.getAttribute('data-temp-id');
                if (id) removeTemporaryMeeting(id);
            });
        });

        wireCalendarDropTargets(bodyEl);
    }

    // Refresh whatever calendar surface is currently mounted (the modal).
    async function renderScheduleCalendar() {
        const modal = getCalendarModal();
        if (!modal || !calendarModalOpen) return;
        await paintWeekGrid(modal.querySelector('.thr-cal-modal__body'));
    }

    function wireCalendarDropTargets(root) {
        root.querySelectorAll('.thr-cal-col__track').forEach((track) => {
            if (track.dataset.thrDropBound === '1') return;
            track.dataset.thrDropBound = '1';
            track.addEventListener('dragover', (e) => {
                e.preventDefault();
                track.classList.add('thr-cal-col__track--over');
            });
            track.addEventListener('dragleave', () => track.classList.remove('thr-cal-col__track--over'));
            track.addEventListener('drop', (e) => {
                e.preventDefault();
                track.classList.remove('thr-cal-col__track--over');
                const raw = e.dataTransfer?.getData('text/thr-meeting') || e.dataTransfer?.getData('text/plain');
                if (!raw) return;
                try {
                    const data = JSON.parse(raw);
                    addTemporaryMeeting({ code: data.code, section: data.section, classNbr: data.classNbr, meetings: data.meetings, temporary: true });
                } catch (_) { /* ignore */ }
            });
        });
    }

    function buildCalendarModalHtml() {
        const termLabel = classSearchTermKey ? escapeHtml(classSearchTermKey) : 'This term';
        return '<div class="thr-cal-modal__backdrop"></div>' +
            '<div class="thr-cal-modal__panel" role="dialog" aria-modal="true" aria-label="Weekly schedule">' +
            '<div class="thr-cal-modal__header">' +
            '<div class="thr-cal-modal__titles">' +
            '<div class="thr-cal-modal__title">My Week</div>' +
            '<div class="thr-cal-modal__sub">' + termLabel + ' · 7 am – 7 pm</div>' +
            '</div>' +
            '<button type="button" class="thr-cal-modal__close" aria-label="Close calendar">&times;</button>' +
            '</div>' +
            '<div class="thr-cal-modal__legend">' +
            '<span class="thr-cal-legend thr-cal-legend--enrolled">Enrolled</span>' +
            '<span class="thr-cal-legend thr-cal-legend--waitlisted">Waitlisted</span>' +
            '<span class="thr-cal-legend thr-cal-legend--temp">Planned</span>' +
            '<span class="thr-cal-modal__hint">Add a section from the Sections tab to plan it here.</span>' +
            '</div>' +
            '<div class="thr-cal-modal__grid">' +
            '<div class="thr-cal-hours">' + buildCalendarHourRail() + '</div>' +
            '<div class="thr-cal-modal__body"></div>' +
            '</div>' +
            '</div>';
    }

    function ensureCalendarModal() {
        let modal = getCalendarModal();
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = CALENDAR_MODAL_ID;
        modal.className = 'thr-cal-modal';
        modal.innerHTML = buildCalendarModalHtml();
        document.body.appendChild(modal);

        modal.querySelector('.thr-cal-modal__backdrop')?.addEventListener('click', () => closeCalendarModal());
        modal.querySelector('.thr-cal-modal__close')?.addEventListener('click', () => closeCalendarModal());

        if (!calendarEscBound) {
            calendarEscBound = true;
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && calendarModalOpen) closeCalendarModal();
            });
        }
        return modal;
    }

    function openCalendarModal() {
        const modal = ensureCalendarModal();
        // Keep the term subtitle fresh in case preferences changed since mount.
        const sub = modal.querySelector('.thr-cal-modal__sub');
        if (sub) sub.textContent = (classSearchTermKey || 'This term') + ' · 7 am – 7 pm';
        calendarModalOpen = true;
        modal.classList.add('thr-cal-modal--open');
        getCalendarLauncher()?.classList.add('is-open');
        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_CALENDAR_STEP) completeClassSearchTutorial();
        loadBusyMeetingsForTerm(() => { renderScheduleCalendar(); });
    }

    function closeCalendarModal() {
        calendarModalOpen = false;
        getCalendarModal()?.classList.remove('thr-cal-modal--open');
        getCalendarLauncher()?.classList.remove('is-open');
    }

    function toggleCalendarModal() {
        if (calendarModalOpen) closeCalendarModal();
        else openCalendarModal();
    }

    /* ── Validate bridge (Phase 3) ── */

    function findCartValidateButton() {
        const candidates = [...document.querySelectorAll('button, a[role="button"], a')];
        return candidates.find((el) => /validate selected classes/i.test((el.textContent || '').trim())) || null;
    }

    // On the Shopping Cart page: check rows matching temporary sections, then Validate.
    async function runValidateBridge() {
        await loadBusyMeetingsForTerm();
        if (!isShoppingCartPage()) {
            reportBridgeStatus('Open your Shopping Cart, then click "Validate my planned classes".', 'warning', false);
            const cartUrl = SHOPPING_CART_URL;
            try { window.open(cartUrl, '_blank'); } catch (_) { /* ignore */ }
            return;
        }

        const wanted = new Set(
            temporaryMeetingsForTerm
                .map((t) => String(t.classNbr || '').trim())
                .filter(Boolean)
        );
        // A cart row without a class number must match on course and section.
        const sectionKey = (code, section) => `${normalizeCourseKey(code)}|${(String(section || '').match(/\d{2}[0-9A-Z][A-Z]?/) || [''])[0]}`;
        const wantedSections = new Set(temporaryMeetingsForTerm.map((t) => sectionKey(t.code, t.section)));

        const grid = document.querySelector('[aria-label="Enrollment_Classes"]');
        if (!grid) {
            reportBridgeStatus('Could not find your cart rows to validate.', 'error', true);
            return;
        }

        let checked = 0;
        grid.querySelectorAll('[role="row"]').forEach((row) => {
            const text = (row.textContent || '');
            const nbrMatch = text.match(/\((\d{3,6})\)/);
            const rowNbr = nbrMatch ? nbrMatch[1] : '';
            const named = text.match(/([A-Z]{2,5}\s+\d{2,3}[A-Z]?)[-\s]*(\d{2}[0-9A-Z][A-Z]?)(?!\d)/);
            const match = rowNbr ? wanted.has(rowNbr) : !!named && wantedSections.has(sectionKey(named[1], named[2]));
            if (!match) return;
            const checkbox = row.querySelector('input[type="checkbox"]');
            if (checkbox && !checkbox.checked) {
                triggerElementClick(checkbox);
                checked++;
            } else if (checkbox) {
                checked++;
            }
        });

        if (!checked) {
            reportBridgeStatus('None of your planned sections are in the Shopping Cart yet. Add them, then validate.', 'warning', false);
            return;
        }

        const validateBtn = findCartValidateButton();
        if (!validateBtn) {
            reportBridgeStatus('Selected ' + checked + ' class(es), but could not find the Validate button.', 'warning', false);
            return;
        }

        reportBridgeStatus('Validating ' + checked + ' selected class(es)…', 'info', true);
        triggerElementClick(validateBtn);
        window.setTimeout(surfaceValidateMessages, 2500);
    }

    let cartToastTimer = 0;
    function showCartToast(message, tone = 'info') {
        let toast = document.getElementById('thr-cart-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'thr-cart-toast';
            toast.className = 'thr-cart-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = message || '';
        toast.dataset.tone = tone;
        toast.classList.add('thr-cart-toast--visible');
        window.clearTimeout(cartToastTimer);
        cartToastTimer = window.setTimeout(() => {
            toast.classList.remove('thr-cart-toast--visible');
        }, 5000);
    }

    // Prefer the tracker status line; fall back to a cart toast when the
    // sidebar is not present (e.g. on the Shopping Cart page).
    function reportBridgeStatus(message, tone, sticky) {
        if (getTrackerSearchStatusEl()) {
            setTrackerSearchStatus(message, tone === 'warning' ? 'warning' : tone, sticky);
        } else {
            showCartToast(message, tone);
        }
    }

    function ensureCartValidateLauncher() {
        if (!isShoppingCartPage()) return;
        if (document.getElementById('thr-cart-validate-launcher')) return;

        loadBusyMeetingsForTerm(() => {
            const btn = document.getElementById('thr-cart-validate-launcher');
            if (btn) {
                const count = temporaryMeetingsForTerm.length;
                btn.querySelector('.thr-cart-validate-launcher__count').textContent = count ? String(count) : '';
                btn.style.display = count ? 'inline-flex' : 'none';
            }
        });

        const launcher = document.createElement('button');
        launcher.id = 'thr-cart-validate-launcher';
        launcher.type = 'button';
        launcher.className = 'thr-cart-validate-launcher';
        launcher.style.display = 'none';
        launcher.innerHTML = '<span>Validate my planned classes</span>' +
            '<span class="thr-cart-validate-launcher__count"></span>';
        launcher.addEventListener('click', (e) => {
            e.stopPropagation();
            runValidateBridge();
        });
        document.body.appendChild(launcher);
    }

    function surfaceValidateMessages() {
        const grid = document.querySelector('[aria-label="Enrollment_Classes"]');
        const text = (grid?.textContent || document.body?.innerText || '');
        if (/prerequisite|requisite/i.test(text)) {
            reportBridgeStatus('Validate found a prerequisite/requisite issue — see the cart rows.', 'error', true);
        } else if (/conflict/i.test(text)) {
            reportBridgeStatus('Validate found a time conflict — see the cart rows.', 'error', true);
        } else if (/closed|full|wait\s*list/i.test(text)) {
            reportBridgeStatus('Validate flagged a closed/waitlisted section — see the cart rows.', 'warning', false);
        } else if (/ok to add|available to enroll|no error|success/i.test(text)) {
            reportBridgeStatus('Validate passed for your selected classes.', 'success', false);
        } else {
            reportBridgeStatus('Validation ran — check the cart rows for results.', 'info', false);
        }
    }



    /* ── Tracker Sidebar Injection ── */
    function injectTrackerSidebar() {
        if (!isClassSearchPage()) return;

        // Prevent double injection in nested/hidden iframes
        if (window !== window.top && window.name !== 'TargetContent' && document.body.clientWidth < 500) return;

        ensureClassSearchTrackerBindings();
        ensureClassSearchHeaderLauncher();

        if (getTrackerContainer()) {
            syncClassSearchTrackerChrome();
            syncTrackerTabChrome();
            loadBusyMeetingsForTerm(() => {
                recolorAllCourseChips();
                applyUnavailableCourseStyles();
                if (trackerTab === 'sections') renderSectionsPanel();
                if (trackerTab === 'cart') renderCartPanel();
                updateTrackerCartBadge();
            });
            return;
        }

        // Clean up legacy sidebar if it exists
        const legacy = getTrackerSidebar();
        if (legacy && !legacy.closest(`#${CLASS_SEARCH_TRACKER_CONTAINER_ID}`)) legacy.remove();

        safeLocalStorageGet(['thr_missing_requirements', 'thr_tracker_context', 'thr_tracker_status', 'thr_tracker_error', OFFICIAL_COURSES_KEY, COURSE_SECTIONS_KEY, CLASS_SEARCH_PREF_KEYS.term], async (result) => {
            officialCourses = result[OFFICIAL_COURSES_KEY]?.lists || {};
            officialCoursesChanged = false;
            const reqs = Array.isArray(result.thr_missing_requirements) ? result.thr_missing_requirements : [];
            const trackerContext = result.thr_tracker_context || {};
            const status = result.thr_tracker_status || '';
            const error = result.thr_tracker_error || '';

            const currentTerm = getCurrentClassSearchTerm() || normalizeCourseKey(result[CLASS_SEARCH_PREF_KEYS.term]);
            classSearchTermKey = currentTerm || '';
            setCourseSectionsFromMap(result[COURSE_SECTIONS_KEY] || {}, currentTerm);
            const requirementActionByRequirement = new WeakMap();
            classSearchTrackerContext = trackerContext || {};
            classSearchMissingRequirements = reqs;
            classSearchTrackerMeta = {
                status,
                count: reqs.length,
            };

            // Double check inside the async callback to avoid race conditions
            if (getTrackerContainer()) {
                ensureClassSearchHeaderLauncher();
                syncClassSearchTrackerChrome();
                loadBusyMeetingsForTerm(() => {
                    recolorAllCourseChips();
                    applyUnavailableCourseStyles();
                    queueEnhanceClassSearchResultCards();
                });
                return;
            }

            requirementRecordsByKey = new Map();
            if (reqs.length) {
                const actionRecords = await Promise.all(
                    reqs.map(async (requirement) => ({
                        requirement,
                        actionDescriptor: await resolveRequirementActionDescriptor(requirement, trackerContext),
                    }))
                );
                actionRecords.forEach(({ requirement, actionDescriptor }) => {
                    requirementActionByRequirement.set(requirement, actionDescriptor);
                });

                if (getTrackerContainer()) {
                    ensureClassSearchHeaderLauncher();
                    syncClassSearchTrackerChrome();
                    return;
                }
            }

            const container = document.createElement('div');
            container.id = CLASS_SEARCH_TRACKER_CONTAINER_ID;
            container.className = 'thr-tracker-container';

            const edgeHandle = document.createElement('button');
            edgeHandle.className = 'thr-tracker-edge-handle';
            edgeHandle.type = 'button';
            edgeHandle.setAttribute('aria-label', 'Open TarHeel Tracker sidebar');
            edgeHandle.innerHTML = `
                <img class="thr-tracker-edge-handle__icon" src="${safeRuntimeGetUrl('icons/logo128px.png')}" alt="">
                <span class="thr-tracker-edge-handle__label">Tracker</span>
            `;

            const sidebar = document.createElement('aside');
            sidebar.id = CLASS_SEARCH_TRACKER_SIDEBAR_ID;
            sidebar.className = 'thr-tracker-sidebar';

            let html = '<div class="thr-tracker-header">' +
                '<div class="thr-tracker-heading">' +
                '<span class="thr-tracker-heading__title">TarHeelRatings</span>' +
                '<span class="thr-tracker-heading__note">Unofficial</span>' +
                '<button class="thr-tracker-close" type="button" title="Close" aria-label="Close tracker">&times;</button>' +
                '</div>' +
                '<nav class="thr-tracker-tabs" role="tablist" aria-label="Tracker sections">' +
                '<button type="button" class="thr-tracker-tab thr-tracker-tab--active" role="tab" data-tab="tracker" aria-selected="true">My Tracker</button>' +
                '<button type="button" class="thr-tracker-tab" role="tab" data-tab="sections" aria-selected="false">Sections</button>' +
                '<button type="button" class="thr-tracker-tab" role="tab" data-tab="cart" aria-selected="false">Plan <span class="thr-tracker-tab__badge" hidden>0</span></button>' +
                '</nav>' +
                '</div>' +
                '<div id="thr-tracker-search-status" class="thr-tracker-search-status" aria-live="polite"></div>' +
                '<div class="thr-tracker-panels">' +
                '<div id="thr-tracker-panel-tracker" class="thr-tracker-panel thr-tracker-panel--active" role="tabpanel">' +
                '<div class="thr-tracker-content">';

            const stateHtml = (title, detail, tone = '') => '<div class="thr-tracker-state' + (tone ? ' thr-tracker-state--' + tone : '') + '" role="status">' +
                '<div class="thr-tracker-state__title">' + escapeHtml(title) + '</div>' +
                '<div class="thr-tracker-state__detail">' + escapeHtml(detail) + '</div></div>';
            const showList = reqs.length > 0 && status !== 'all_satisfied';
            if (showList && status === 'error') {
                html += stateHtml('Last sync failed. Showing your previous list.', error, 'error');
            }

            if (status === 'parsing' && !showList) {
                html += stateHtml('Syncing your Tar Heel Tracker…', 'Keep the tracker page open until syncing finishes.');
            } else if (status === 'error' && !showList) {
                html += stateHtml('Tracker sync failed', error || 'Open the tracker page again and click Sync Requirements.', 'error');
            } else if (!status) {
                html += stateHtml('No requirements yet', 'Open the Tar Heel Tracker page and click Sync Requirements.');
            } else if (status === 'all_satisfied') {
                html += stateHtml('All tracked requirements are satisfied', 'Sync again from the Tar Heel Tracker page if something changes.', 'done');
            } else {
                const sections = buildTrackerRequirementSections(reqs, trackerContext);
                let requirementIndex = 0;

                sections.forEach((section) => {
                    html += '<section class="thr-tracker-section">' +
                        '<div class="thr-tracker-section-header">' +
                        '<div class="thr-tracker-section-eyebrow">' + escapeHtml(section.eyebrow) + '</div>' +
                        '<div class="thr-tracker-section-title">' + escapeHtml(section.title) + '</div>' +
                        (section.note ? '<div class="thr-tracker-section-note">' + escapeHtml(section.note) + '</div>' : '') +
                        '</div>';

                    section.requirements.forEach((requirement) => {
                        const reqKey = `req-${requirementIndex++}`;
                        const actionDescriptor = requirementActionByRequirement.get(requirement) || { mode: 'disabled', note: 'Direct Class Search is not available for this requirement yet.' };
                        requirementRecordsByKey.set(reqKey, { requirement, actionDescriptor });
                        html += buildTrackerRequirementCardHtml(requirement, reqKey, actionDescriptor);
                    });

                    html += '</section>';
                });
            }

            html += '</div></div>' +
                '<div id="thr-tracker-panel-sections" class="thr-tracker-panel" role="tabpanel" hidden>' +
                '<div class="thr-sections-panel__header">' +
                '<button type="button" class="thr-sections-panel__back" hidden>← All categories</button>' +
                '<div class="thr-sections-panel__title">Sections</div>' +
                '<div class="thr-sections-panel__sub"></div>' +
                '</div>' +
                '<div class="thr-sections-panel__toolbar" hidden></div>' +
                '<div class="thr-sections-panel__body">' +
                '<div class="thr-sections-panel__empty">Open a category on My Tracker or use Check unchecked.</div>' +
                '<div class="thr-sections-panel__content" hidden></div>' +
                '</div>' +
                '</div>' +
                '<div id="thr-tracker-panel-cart" class="thr-tracker-panel" role="tabpanel" hidden>' +
                '<div class="thr-cart-panel__header">' +
                '<div class="thr-cart-panel__title">Planned classes</div>' +
                '<div class="thr-cart-panel__sub"></div>' +
                '</div>' +
                '<div class="thr-cart-panel__body">' +
                '<div class="thr-cart-panel__empty">Add sections from the Sections tab. These are for your week calendar only. To register, also add them in ConnectCarolina Shopping Cart before Validate.</div>' +
                '<div class="thr-cart-panel__list" hidden></div>' +
                '</div>' +
                '<div class="thr-cart-panel__footer">' +
                '<button type="button" class="thr-cart-panel__open-cc">Open Shopping Cart</button>' +
                '<button type="button" class="thr-cart-panel__validate">Validate picks</button>' +
                '</div>' +
                '</div>' +
                '</div>';
            sidebar.innerHTML = html + '<div class="thr-fit-note">' + prerequisiteNote() + '</div>';

            container.appendChild(edgeHandle);
            container.appendChild(sidebar);
            document.body.appendChild(container);
            applyUnavailableCourseStyles();
            loadBusyMeetingsForTerm(() => {
                recolorAllCourseChips();
                renderScheduleCalendar();
                updateTrackerCartBadge();
            });
            ensureClassSearchHeaderLauncher();
            syncClassSearchTrackerChrome();
            syncTrackerTabChrome();
            wireTrackerTabBar(sidebar);

            edgeHandle.addEventListener('click', (e) => {
                e.stopPropagation();
                setClassSearchTrackerOpen(true);
            });

            edgeHandle.addEventListener('mouseenter', () => {
                if (!classSearchTrackerOpen) {
                    setClassSearchTrackerPeek(true);
                }
            });

            edgeHandle.addEventListener('mouseleave', () => {
                if (!classSearchTrackerOpen) {
                    queueClassSearchTrackerPeekHide(120);
                }
            });

            container.addEventListener('mouseenter', () => {
                if (!classSearchTrackerOpen) {
                    setClassSearchTrackerPeek(true);
                }
            });

            container.addEventListener('mouseleave', () => {
                if (!classSearchTrackerOpen) {
                    queueClassSearchTrackerPeekHide(120);
                }
            });

            container.querySelector('.thr-tracker-close').addEventListener('click', (e) => {
                e.stopPropagation();
                setClassSearchTrackerOpen(false);
            });

            // Handle Card Clicks for Auto-Search
            sidebar.addEventListener('click', async (e) => {
                // Any control that does something moves the tutorial on, including a course
                // that was checked earlier and only opens its saved sections.
                if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_ACTION_STEP
                    && e.target.closest('.thr-subcourse-btn, .thr-card-view-sections, .thr-card-speedrun, .thr-requirement-option-btn, .thr-tracker-search-cta, .thr-tracker-card[data-thr-sections-drillable="1"], .thr-tracker-card[data-thr-action-mode="direct-search"]')
                    && !e.target.closest('.thr-subcourses-more')) {
                    advanceClassSearchTutorial(CLASS_SEARCH_TUTORIAL_ACTION_STEP, CLASS_SEARCH_TUTORIAL_PLAN_STEP);
                }

                // Section chips add to the plan — never re-run Class Search.
                const sectionChip = e.target.closest('.thr-section-chip');
                if (sectionChip) {
                    e.stopPropagation();
                    addTemporaryMeetingFromChip(sectionChip);
                    return;
                }

                const viewSectionsBtn = e.target.closest('.thr-card-view-sections');
                if (viewSectionsBtn) {
                    e.stopPropagation();
                    const cardEl = viewSectionsBtn.closest('.thr-tracker-card');
                    if (cardEl) openSectionsPanelForGroup(cardEl);
                    return;
                }

                const speedrunBtn = e.target.closest('.thr-card-speedrun');
                if (speedrunBtn) {
                    e.stopPropagation();
                    const cardEl = speedrunBtn.closest('.thr-tracker-card');
                    const panelEl = cardEl?.querySelector('.thr-subcourses');
                    // Never fall back to a program section: require a card + its own panel.
                    if (cardEl && panelEl) runCardSpeedrun(cardEl);
                    return;
                }

                const moreBtn = e.target.closest('.thr-subcourses-more');
                if (moreBtn) {
                    e.stopPropagation();
                    moreBtn.parentElement.querySelectorAll('.thr-subcourse-btn[hidden]').forEach((btn) => { btn.hidden = false; });
                    moreBtn.remove();
                    return;
                }

                // Check if they clicked a sub-course button
                const subBtn = e.target.closest('.thr-subcourse-btn');
                if (subBtn) {
                    e.stopPropagation();
                    const c = subBtn.getAttribute('data-course');
                    const cardEl = subBtn.closest('.thr-tracker-card');
                    const cardKey = cardEl?.getAttribute('data-req-key') || '';
                    if (!c) return;
                    const alreadyChecked = isCourseScanChecked(c);
                    if (!alreadyChecked && isSearchFormBusy()) return;
                    openSectionsPanelForCourse(c, {
                        reqKey: cardKey,
                        loading: !alreadyChecked,
                    });
                    // Empty [] is a finished check — do not re-run Class Search.
                    if (alreadyChecked) return;
                    handleRequirementClick(c, { cardKey, openSectionsPanel: true });
                    return;
                }

                const optionBtn = e.target.closest('.thr-requirement-option-btn');
                if (optionBtn) {
                    e.stopPropagation();
                    const optionTitle = optionBtn.getAttribute('data-search-title');
                    const optionMode = optionBtn.getAttribute('data-search-mode') || '';
                    const optionSubject = optionBtn.getAttribute('data-search-subject') || '';
                    const optionSummary = optionBtn.getAttribute('data-search-summary') || '';
                    const cardKey = optionBtn.closest('.thr-tracker-card')?.getAttribute('data-req-key') || '';
                    if (optionMode === 'subject_only' && optionSubject) {
                        handleRequirementClick(optionTitle || optionSubject, {
                            cardKey,
                            searchSpec: {
                                type: 'subject_only',
                                subject: optionSubject,
                                summary: optionSummary,
                            },
                        });
                        return;
                    }
                    if (optionTitle) handleRequirementClick(optionTitle, { cardKey });
                    return;
                }

                const searchCta = e.target.closest('.thr-tracker-search-cta');
                if (searchCta) {
                    e.stopPropagation();
                    const card = searchCta.closest('.thr-tracker-card');
                    const reqKey = card?.getAttribute('data-req-key') || '';
                    const record = requirementRecordsByKey.get(reqKey);
                    const requirement = record?.requirement;
                    const title = requirement?.title || card?.getAttribute('data-req-title');
                    if (!title) return;
                    handleRequirementClick(title, {
                        cardKey: reqKey,
                        searchSpec: record?.actionDescriptor?.searchSpec || null,
                    });
                    return;
                }

                const card = e.target.closest('.thr-tracker-card');
                if (card) {
                    const actionMode = card.getAttribute('data-thr-action-mode') || '';
                    const reqKey = card.getAttribute('data-req-key') || '';
                    const record = requirementRecordsByKey.get(reqKey);

                    if (card.getAttribute('data-thr-sections-drillable') === '1') {
                        openSectionsPanelForCategory(card);
                        return;
                    }

                    if (actionMode === 'direct-search') {
                        const requirement = record?.requirement;
                        const title = requirement?.title || card.getAttribute('data-req-title');
                        if (!title) return;
                        handleRequirementClick(title, {
                            cardKey: reqKey,
                            searchSpec: record?.actionDescriptor?.searchSpec || null,
                        });
                        return;
                    }

                    if (actionMode === 'disabled' || actionMode === 'button-actions') {
                        const kind = record?.actionDescriptor?.kind || card.getAttribute('data-thr-action-kind') || '';
                        if (kind === 'constraint' || /tracked automatically/i.test(record?.actionDescriptor?.note || '')) {
                            setTrackerSearchStatus('Tracked on your record — not a Class Search.', 'info', false);
                        } else if (actionMode === 'button-actions') {
                            setTrackerSearchStatus('Pick a course or option on this card to search.', 'info', false);
                        } else {
                            setTrackerSearchStatus('No Class Search action for this requirement yet.', 'warning', false);
                        }
                    }
                }
            });

            queueClassSearchTutorialRefresh();
        });
    }

    function loadFeatureTutorialStep(callback) {
        safeLocalStorageGet([FEATURE_TUTORIAL_STORAGE_KEY, FEATURE_TUTORIAL_CLOSED_STORAGE_KEY], (result) => {
            featureTutorialStep = result[FEATURE_TUTORIAL_STORAGE_KEY] || '';
            featureTutorialClosed = !!result[FEATURE_TUTORIAL_CLOSED_STORAGE_KEY];
            featureTutorialStepLoaded = true;
            if (callback) callback(featureTutorialStep);
        });
    }

    function ensureFeatureTutorialStepLoaded(callback) {
        if (featureTutorialStepLoaded) {
            if (callback) callback(featureTutorialStep);
            return;
        }

        loadFeatureTutorialStep(callback);
    }

    function setFeatureTutorialStep(step) {
        const next = String(step || '').trim();
        if (next === featureTutorialStep) return;
        featureTutorialStep = next;
        if (featureTutorialStep) {
            safeLocalStorageSet({ [FEATURE_TUTORIAL_STORAGE_KEY]: featureTutorialStep });
        } else {
            safeLocalStorageRemove([FEATURE_TUTORIAL_STORAGE_KEY]);
        }
    }

    function clearFeatureTutorialStep() {
        setFeatureTutorialStep('');
    }

    function setFeatureTutorialClosed(closed) {
        featureTutorialClosed = !!closed;
        if (featureTutorialClosed) {
            safeLocalStorageSet({ [FEATURE_TUTORIAL_CLOSED_STORAGE_KEY]: true });
        } else {
            safeLocalStorageRemove([FEATURE_TUTORIAL_CLOSED_STORAGE_KEY]);
        }
    }

    function clearClassSearchTutorialCompletion() {
        classSearchTutorialCompletedAt = 0;
    }

    function markClassSearchTutorialCompleted() {
        clearClassSearchTutorialCompletion();
        classSearchTutorialCompletedAt = Date.now();
    }

    function shouldShowClassSearchTutorialCompletion() {
        return featureTutorialStep === CLASS_SEARCH_TUTORIAL_COMPLETE_STEP;
    }

    function advanceClassSearchTutorial(from, to) {
        if (featureTutorialStep !== from) return;
        setFeatureTutorialStep(to);
        queueClassSearchTutorialRefresh();
    }

    function completeClassSearchTutorial() {
        setFeatureTutorialStep(CLASS_SEARCH_TUTORIAL_COMPLETE_STEP);
        markClassSearchTutorialCompleted();
        queueClassSearchTutorialRefresh();
    }

    function finalizeClassSearchTutorial() {
        clearClassSearchTutorialCompletion();
        setFeatureTutorialClosed(true);
        clearFeatureTutorialStep();
        removeClassSearchTutorial();
        queueClassSearchTutorialRefresh();
    }

    function hasVisibleBox(el) {
        if (!el) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
        const rect = el.getBoundingClientRect();
        return rect.width >= 2 && rect.height >= 2;
    }

    function getClassSearchTutorialGuide() {
        return document.getElementById('thr-class-search-tour-guide');
    }

    function ensureClassSearchTutorialGuide() {
        let guide = getClassSearchTutorialGuide();
        if (guide) return guide;

        guide = document.createElement('div');
        guide.id = 'thr-class-search-tour-guide';
        guide.innerHTML = `
            <div class="thr-tracker-guide__spotlight"></div>
        `;
        document.body.appendChild(guide);
        return guide;
    }

    function getClassSearchTutorialPanel() {
        return document.getElementById('thr-class-search-tour-panel');
    }

    function ensureClassSearchTutorialPanel() {
        let panel = getClassSearchTutorialPanel();
        if (panel) return panel;

        panel = document.createElement('div');
        panel.id = 'thr-class-search-tour-panel';
        panel.innerHTML = `
            <div id="thr-class-search-tour-eyebrow" class="thr-tracker-sync-panel__eyebrow">Tutorial</div>
            <div id="thr-class-search-tour-title" class="thr-tracker-sync-panel__title">Follow the next step</div>
            <div id="thr-class-search-tour-detail" class="thr-tracker-sync-panel__detail"></div>
            <div id="thr-class-search-tour-actions" class="thr-class-search-tour-panel__actions" hidden>
                <button id="thr-class-search-tour-open" class="thr-class-search-tour-panel__open" type="button" hidden>Open TarHeel Tracker</button>
                <button id="thr-class-search-tour-done" class="thr-class-search-tour-panel__done" type="button">Done</button>
            </div>
        `;
        panel.querySelector('#thr-class-search-tour-open')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_CALENDAR_STEP) openCalendarModal();
            else if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_PLAN_STEP) {
                advanceClassSearchTutorial(CLASS_SEARCH_TUTORIAL_PLAN_STEP, CLASS_SEARCH_TUTORIAL_CALENDAR_STEP);
            } else openTrackerFromTutorial();
        });
        panel.querySelector('#thr-class-search-tour-done')?.addEventListener('click', finalizeClassSearchTutorial);
        document.body.appendChild(panel);
        return panel;
    }

    function removeTourClickProxy() {
        document.getElementById('thr-tour-click-proxy')?.remove();
    }

    function openTrackerFromTutorial() {
        ensureClassSearchHeaderLauncher();
        setClassSearchTrackerOpen(true);
        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_TOGGLE_STEP) {
            setFeatureTutorialStep(CLASS_SEARCH_TUTORIAL_ACTION_STEP);
        }
        removeTourClickProxy();
        queueClassSearchTutorialRefresh();
    }

    function removeClassSearchTutorial() {
        getClassSearchTutorialGuide()?.remove();
        getClassSearchTutorialPanel()?.remove();
        removeTourClickProxy();
    }

    function hideClassSearchTutorialTarget() {
        const guide = getClassSearchTutorialGuide();
        if (guide) guide.dataset.thrTargetSig = '';
        if (!guide) return;
        guide.querySelectorAll('.thr-tracker-guide__spotlight')
            .forEach((el) => {
                el.style.display = 'none';
            });
        removeTourClickProxy();
    }

    function setClassSearchTutorialPanelState({ eyebrow, title, detail = '', showDone = false, action = '' }) {
        const panel = ensureClassSearchTutorialPanel();
        const eyebrowEl = panel.querySelector('#thr-class-search-tour-eyebrow');
        const titleEl = panel.querySelector('#thr-class-search-tour-title');
        const detailEl = panel.querySelector('#thr-class-search-tour-detail');
        const actionsEl = panel.querySelector('#thr-class-search-tour-actions');
        const openBtn = panel.querySelector('#thr-class-search-tour-open');
        const doneBtn = panel.querySelector('#thr-class-search-tour-done');
        const isCompletionState = featureTutorialStep === CLASS_SEARCH_TUTORIAL_COMPLETE_STEP;
        if (eyebrowEl) eyebrowEl.textContent = eyebrow || '';
        showTutorialProgress(panel, eyebrow); // in content.js
        if (titleEl) titleEl.textContent = title || '';
        if (detailEl) {
            detailEl.textContent = detail;
            detailEl.style.display = detail ? '' : 'none';
        }
        if (openBtn) {
            openBtn.hidden = !action;
            openBtn.textContent = action;
        }
        if (doneBtn) {
            doneBtn.textContent = showDone && isCompletionState ? 'Done' : 'Skip Tutorial';
            doneBtn.classList.toggle('thr-dashboard-tour-panel__ghost', !isCompletionState);
        }
        if (actionsEl) actionsEl.hidden = false;
    }

    function positionClassSearchTutorialPanel(target, options = {}) {
        const panel = ensureClassSearchTutorialPanel();
        if (!panel) return;

        const preferredMode = typeof options.preferredMode === 'string' ? options.preferredMode : '';
        const margin = 24;
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const panelWidth = Math.min(380, Math.max(260, panel.offsetWidth || 380));
        const panelHeight = Math.max(140, panel.offsetHeight || 190);
        const targetRect = target?.getBoundingClientRect?.() || null;

        const expandedTarget = targetRect
            ? {
                left: Math.max(0, targetRect.left - 20),
                top: Math.max(0, targetRect.top - 20),
                right: Math.min(viewportWidth, targetRect.right + 20),
                bottom: Math.min(viewportHeight, targetRect.bottom + 20),
            }
            : null;

        const candidateByMode = {
            'top-right': {
                top: margin,
                left: Math.max(margin, viewportWidth - panelWidth - margin),
                mode: 'top-right',
            },
            'bottom-right': {
                top: Math.max(margin, viewportHeight - panelHeight - margin),
                left: Math.max(margin, viewportWidth - panelWidth - margin),
                mode: 'bottom-right',
            },
            'top-left': {
                top: margin,
                left: margin,
                mode: 'top-left',
            },
            'bottom-left': {
                top: Math.max(margin, viewportHeight - panelHeight - margin),
                left: margin,
                mode: 'bottom-left',
            },
        };
        const candidateOrder = preferredMode
            ? [preferredMode, 'top-left', 'top-right', 'bottom-left', 'bottom-right']
            : ['top-right', 'bottom-right', 'top-left', 'bottom-left'];
        const candidates = candidateOrder
            .map((mode) => candidateByMode[mode])
            .filter((candidate, index, list) => candidate && list.findIndex((entry) => entry.mode === candidate.mode) === index);

        const overlapsTarget = (candidate) => {
            if (!expandedTarget) return false;
            const candidateRight = candidate.left + panelWidth;
            const candidateBottom = candidate.top + panelHeight;
            return !(
                candidateRight < expandedTarget.left ||
                candidate.left > expandedTarget.right ||
                candidateBottom < expandedTarget.top ||
                candidate.top > expandedTarget.bottom
            );
        };

        let chosen = candidates.find((candidate) => !overlapsTarget(candidate)) || candidates[0];

        if (expandedTarget) {
            chosen = candidates
                .map((candidate) => {
                    const centerX = candidate.left + (panelWidth / 2);
                    const centerY = candidate.top + (panelHeight / 2);
                    const targetCenterX = (expandedTarget.left + expandedTarget.right) / 2;
                    const targetCenterY = (expandedTarget.top + expandedTarget.bottom) / 2;
                    const distance = Math.hypot(centerX - targetCenterX, centerY - targetCenterY);
                    return {
                        ...candidate,
                        overlaps: overlapsTarget(candidate),
                        distance,
                    };
                })
                .sort((a, b) => {
                    if (a.overlaps !== b.overlaps) return a.overlaps ? 1 : -1;
                    return b.distance - a.distance;
                })[0] || chosen;
        }

        panel.dataset.thrPanelMode = chosen.mode;
        panel.style.top = `${chosen.top}px`;
        panel.style.left = `${chosen.left}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
    }

    function positionClassSearchTutorialTarget(target) {
        const guide = ensureClassSearchTutorialGuide();
        if (!guide || !hasVisibleBox(target)) {
            hideClassSearchTutorialTarget();
            return;
        }

        const rect = target.getBoundingClientRect();
        // Skip rewrite when geometry is unchanged — CX mutates often; redrawing the
        // full-page scrim every time freezes the tab (esp. steps 8–9).
        const sig = [
            featureTutorialStep,
            Math.round(rect.top),
            Math.round(rect.left),
            Math.round(rect.width),
            Math.round(rect.height),
        ].join('|');
        if (guide.dataset.thrTargetSig === sig) return;
        guide.dataset.thrTargetSig = sig;

        const spotlight = guide.querySelector('.thr-tracker-guide__spotlight');
        if (!spotlight) return;

        const pad = 10;
        const top = Math.max(8, rect.top - pad);
        const left = Math.max(8, rect.left - pad);
        const width = Math.min(window.innerWidth - left - 8, rect.width + (pad * 2));
        const height = Math.min(window.innerHeight - top - 8, rect.height + (pad * 2));

        spotlight.style.display = 'block';
        spotlight.style.top = `${top}px`;
        spotlight.style.left = `${left}px`;
        spotlight.style.width = `${width}px`;
        spotlight.style.height = `${height}px`;


    }

    function bindClassSearchTutorialTarget(target, step, nextStep) {
        if (!target || !step) return;
        const boundKey = `${step}->${nextStep || 'done'}`;
        if (target.dataset.thrClassSearchTutorialBound === boundKey) return;

        target.dataset.thrClassSearchTutorialBound = boundKey;
        const advance = () => {
            if (featureTutorialStep !== step) return;
            if (nextStep) setFeatureTutorialStep(nextStep);
            else {
                completeClassSearchTutorial();
            }
            queueClassSearchTutorialRefresh();
        };

        target.addEventListener('click', advance);
        target.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                advance();
            }
        });
    }

    function getTrackerSidebarToggleTarget() {
        const launcher = getClassSearchTrackerLauncher();
        return hasVisibleBox(launcher) ? launcher : null;
    }

    function getActionableTrackerTargets() {
        const sidebar = document.getElementById('thr-tracker-sidebar');
        if (!sidebar) return [];

        const directCards = [...sidebar.querySelectorAll('.thr-tracker-card[data-thr-action-mode="direct-search"]')]
            .filter((el) => hasVisibleBox(el));
        if (directCards.length) return directCards;

        return [...sidebar.querySelectorAll('.thr-subcourse-btn[data-thr-action-control="1"], .thr-requirement-option-btn[data-thr-action-control="1"]')]
            .filter((el) => hasVisibleBox(el));
    }

    function getFirstActionableTrackerTarget() {
        return getActionableTrackerTargets()[0] || null;
    }

    function getActionableTargetLabel(target) {
        if (!target) return 'a synced search action';
        if (target.matches('.thr-tracker-card')) {
            return target.querySelector('.thr-tracker-card-title')?.textContent?.trim() || 'a synced requirement';
        }

        return target.textContent?.trim()
            || target.getAttribute('data-course')
            || target.getAttribute('data-search-title')
            || 'a synced search action';
    }

    function refreshClassSearchTutorial() {
        if (!isClassSearchPage()) {
            clearClassSearchTutorialCompletion();
            removeClassSearchTutorial();
            return;
        }

        if (featureTutorialClosed) {
            if (featureTutorialStep) {
                clearFeatureTutorialStep();
            }
            clearClassSearchTutorialCompletion();
            removeClassSearchTutorial();
            return;
        }

        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_COMPLETE_STEP || shouldShowClassSearchTutorialCompletion()) {
            const sidebar = getTrackerSidebar();
            setClassSearchTutorialPanelState({
                eyebrow: 'Tutorial Complete',
                title: "That's it!",
                detail: 'Your plan is saved in this browser only. Register in ConnectCarolina as usual.',
                showDone: true,
            });
            // Low in the corner, clear of the calendar's title and key.
            positionClassSearchTutorialPanel(calendarModalOpen ? null : sidebar, { preferredMode: calendarModalOpen ? 'bottom-left' : 'top-left' });
            hideClassSearchTutorialTarget();
            return;
        }

        if (!featureTutorialStep || ![CLASS_SEARCH_TUTORIAL_TOGGLE_STEP, CLASS_SEARCH_TUTORIAL_ACTION_STEP, CLASS_SEARCH_TUTORIAL_PLAN_STEP, CLASS_SEARCH_TUTORIAL_CALENDAR_STEP].includes(featureTutorialStep)) {
            removeClassSearchTutorial();
            return;
        }

        window.clearTimeout(classSearchTutorialPollTimer);
        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_PLAN_STEP) {
            // Sections are drawn by this script, whose own changes the page observer skips.
            classSearchTutorialPollTimer = window.setTimeout(queueClassSearchTutorialRefresh, 600);
            const sidebar = getTrackerSidebar();
            const inSidebar = [...(sidebar?.querySelectorAll('.thr-sec-card__add:not([disabled])') || [])].some(hasVisibleBox);
            const inCard = !inSidebar && [...(sidebar?.querySelectorAll('.thr-section-chip') || [])].some(hasVisibleBox);
            const inResults = !inSidebar && !inCard && [...document.querySelectorAll('.thr-result-fit__add:not([disabled])')].some(hasVisibleBox);
            setClassSearchTutorialPanelState({
                eyebrow: 'Tutorial, step 11 of 12',
                title: inSidebar || inCard || inResults ? 'Add a section to your plan' : 'Sections appear here',
                detail: inSidebar
                    ? 'Click the calendar button beside a section.'
                    : inCard ? 'Click a section to add it.'
                    : (inResults ? 'Click Add to plan beside a result.' : 'Each one shows whether it is open and fits your week. If there are none, click Next.'),
                action: 'Next',
            });
            positionClassSearchTutorialPanel(sidebar, { preferredMode: 'top-left' });
            if (sidebar && !inResults) positionClassSearchTutorialTarget(sidebar);
            else hideClassSearchTutorialTarget();
            return;
        }

        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_CALENDAR_STEP) {
            const launcher = getCalendarLauncher();
            setClassSearchTutorialPanelState({
                eyebrow: 'Tutorial, step 12 of 12',
                title: 'Open your week',
                detail: 'The calendar shows planned classes beside the ones you already have.',
                action: 'Open Calendar',
            });
            positionClassSearchTutorialPanel(launcher, { preferredMode: 'bottom-left' });
            if (launcher) positionClassSearchTutorialTarget(launcher);
            else hideClassSearchTutorialTarget();
            return;
        }

        const container = getTrackerContainer();
        // The step is shared by every open tab, so a tab whose sidebar is closed shows
        // the "open it" step itself. Writing it back would undo the other tab's progress.
        const sidebarClosed = !!container && !container.classList.contains('thr-open');
        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_TOGGLE_STEP || sidebarClosed) {
            const launcher = getTrackerSidebarToggleTarget();
            if (container?.classList.contains('thr-open')) {
                setFeatureTutorialStep(CLASS_SEARCH_TUTORIAL_ACTION_STEP);
                queueClassSearchTutorialRefresh();
                return;
            }

            setClassSearchTutorialPanelState({
                eyebrow: 'Tutorial, step 9 of 12',
                title: 'Open TarHeel Tracker',
                detail: launcher
                    ? 'Click Open TarHeel Tracker below, or the logo button beside Preferences.'
                    : 'Click Open TarHeel Tracker below once Class Search finishes loading.',
                action: 'Open TarHeel Tracker',
            });
            // Keep the coach panel away from the header controls so it cannot cover them.
            positionClassSearchTutorialPanel(null, { preferredMode: 'bottom-left' });
            bindClassSearchTutorialTarget(launcher, CLASS_SEARCH_TUTORIAL_TOGGLE_STEP, CLASS_SEARCH_TUTORIAL_ACTION_STEP);
            if (launcher) {
                if (launcher.dataset.thrToggleTutorialBound !== '1') {
                    launcher.dataset.thrToggleTutorialBound = '1';
                    launcher.addEventListener('click', () => {
                        if (featureTutorialStep !== CLASS_SEARCH_TUTORIAL_TOGGLE_STEP) return;
                        window.setTimeout(() => {
                            if (getTrackerContainer()?.classList.contains('thr-open')
                                && featureTutorialStep === CLASS_SEARCH_TUTORIAL_TOGGLE_STEP) {
                                setFeatureTutorialStep(CLASS_SEARCH_TUTORIAL_ACTION_STEP);
                                queueClassSearchTutorialRefresh();
                            }
                        }, 0);
                    });
                }
                positionClassSearchTutorialTarget(launcher);
            } else {
                hideClassSearchTutorialTarget();
            }
            return;
        }

        if (featureTutorialStep === CLASS_SEARCH_TUTORIAL_ACTION_STEP) {
            const targets = getActionableTrackerTargets();
            const target = targets[0] || null;
            const sidebar = getTrackerSidebar();
            setClassSearchTutorialPanelState({
                eyebrow: 'Tutorial, step 10 of 12',
                title: target
                    ? 'Click a course'
                    : (trackerTab === 'tracker' ? 'Wait for a searchable requirement' : 'Go back to My Tracker'),
                detail: target
                    ? 'TarHeelRatings looks up its sections for this term.'
                    : (trackerTab === 'tracker'
                        ? 'Only requirements with a real Class Search action stay active.'
                        : 'Open the My Tracker tab, then click any course listed there.'),
            });
            positionClassSearchTutorialPanel(sidebar || target, { preferredMode: 'top-left' });
            targets.forEach((actionTarget) => {
                bindClassSearchTutorialTarget(actionTarget, CLASS_SEARCH_TUTORIAL_ACTION_STEP, CLASS_SEARCH_TUTORIAL_PLAN_STEP);
            });
            if (sidebar) positionClassSearchTutorialTarget(sidebar);
            else if (target) positionClassSearchTutorialTarget(target);
            else hideClassSearchTutorialTarget();
            return;
        }
    }

    let classSearchTutorialRefreshTimer = 0;
    let classSearchTutorialPollTimer = 0;

    function queueClassSearchTutorialRefresh() {
        // Debounce hard: ConnectCarolina mutates the DOM constantly, and rewriting
        // the tutorial spotlight scrim on every mutation freezes the page.
        if (classSearchTutorialRefreshTimer) return;
        classSearchTutorialRefreshTimer = window.setTimeout(() => {
            classSearchTutorialRefreshTimer = 0;
            classSearchTutorialRefreshFrame = 0;
            refreshClassSearchTutorial();
        }, 220);
    }

    addSafeStorageChangeListener((changes, namespace) => {
        if (namespace !== 'local') return;
        if (changes[FEATURE_TUTORIAL_STORAGE_KEY]) {
            featureTutorialStep = changes[FEATURE_TUTORIAL_STORAGE_KEY].newValue || '';
            queueClassSearchTutorialRefresh();
        }
        if (changes[FEATURE_TUTORIAL_CLOSED_STORAGE_KEY]) {
            featureTutorialClosed = !!changes[FEATURE_TUTORIAL_CLOSED_STORAGE_KEY].newValue;
            queueClassSearchTutorialRefresh();
        }

        if (changes[COURSE_HISTORY_KEY] && isClassSearchPage()) setCourseHistory(changes[COURSE_HISTORY_KEY].newValue);

        // Show new course lists once they are all in, without interrupting another tab.
        const lists = changes[OFFICIAL_COURSES_KEY];
        if (lists?.newValue?.status === 'done' && JSON.stringify(lists.newValue.lists) !== JSON.stringify(officialCourses)) {
            officialCoursesChanged = true;
        }
        const synced = changes.thr_missing_requirements || changes.thr_tracker_context || changes.thr_tracker_status || changes.thr_tracker_error;
        if (!synced && !(officialCoursesChanged && trackerTab === 'tracker' && !speedrunActive)) return;
        if (!isClassSearchPage()) return;
        rebuildTrackerSidebar();
    });

    function rebuildTrackerSidebar() {
        const existing = getTrackerContainer();
        if (existing) {
            trackerTab = 'tracker';
            clearSectionsPanelFocus();
            existing.remove();
        }
        injectTrackerSidebar();
    }

    /* ── Bootstrap ── */

    function init() {
        const isCart = isShoppingCartPage();
        const isSearch = isClassSearchPage();
        if (isSchedulePage()) scrapeAndStoreEnrolledSchedule();
        if (!isCart && !isSearch) {
            trackerTab = 'tracker';
            clearSectionsPanelFocus();
            getTrackerContainer()?.remove();
            removeClassSearchHeaderLauncher();
            removeClassSearchTutorial();
            return;
        }

        if (isSearch) {
            ensureClassSearchTrackerBindings();
            wireClassSearchPreferencePersistence();
            ensureFeatureTutorialStepLoaded(() => {
                queueClassSearchTutorialRefresh();
            });
            ensureClassSearchHeaderLauncher();
            injectTrackerSidebar();
            queueEnhanceClassSearchResultCards();
        } else {
            trackerTab = 'tracker';
            clearSectionsPanelFocus();
            getTrackerContainer()?.remove();
            removeClassSearchHeaderLauncher();
            removeClassSearchTutorial();
        }

        if (isCart) {
            injectToggle();
            ensureCartValidateLauncher();
            if (currentView === 'card') waitForGridRows(buildCards);
        }
    }

    watchStudentSearches();
    setTimeout(init, 300);

    let reskinObserverTimer = 0;
    const observer = new MutationObserver((mutations) => {
        // Ignore our own tutorial/tracker chrome so guide updates cannot re-enter init work.
        if (mutations.length && mutations.every((mutation) => {
            const t = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
            if (!t) return false;
            return !!(
                t.closest?.('#thr-tracker-container, #thr-class-search-tour-panel, #thr-class-search-tour-guide, #thr-calendar-modal')
                || (typeof t.id === 'string' && /^(thr-tracker|thr-class-search-tour|thr-calendar)/.test(t.id))
            );
        })) {
            return;
        }

        if (reskinObserverTimer) return;
        reskinObserverTimer = window.setTimeout(() => {
            reskinObserverTimer = 0;
            const isCart = isShoppingCartPage();
            const isSearch = isClassSearchPage();
            if (isSchedulePage()) scrapeAndStoreEnrolledSchedule();
            if (!isCart && !isSearch) {
                trackerTab = 'tracker';
                clearSectionsPanelFocus();
                getTrackerContainer()?.remove();
                removeClassSearchHeaderLauncher();
                removeClassSearchTutorial();
                return;
            }

            if (isSearch) {
                ensureClassSearchTrackerBindings();
                wireClassSearchPreferencePersistence();
                // Never queue tutorial refresh from the observer — that freezes step 8.
                ensureFeatureTutorialStepLoaded();
                ensureClassSearchHeaderLauncher();
                injectTrackerSidebar();
                refreshIfTermChanged();
                queueEnhanceClassSearchResultCards();
            } else {
                trackerTab = 'tracker';
                clearSectionsPanelFocus();
                getTrackerContainer()?.remove();
                removeClassSearchHeaderLauncher();
                removeClassSearchTutorial();
            }

            if (isCart) {
                injectToggle();
                ensureCartValidateLauncher();
                const cards = document.querySelector('.thr-card-grid');
                const cartGrid = document.querySelector('[aria-label="Enrollment_Classes"]');
                if (cards && cartGrid && cards.thrSignature !== cartSignature(cartGrid)) {
                    cards.remove();
                    cartGrid.style.display = '';
                }
                if (currentView === 'card' && !document.querySelector('.thr-card-grid')) {
                    waitForGridRows(buildCards, 20);
                }
            }
        }, 280);
    });

    // React changes plain text in place, so watch text as well as elements.
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();
