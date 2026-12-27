#!/usr/bin/env node
// Loads the real extension in Chromium against mock ConnectCarolina pages.
//   node tests/e2e/run.mjs [--ref <git ref>|WORKTREE ...] [--only <text>] [--headed]
// All traffic is intercepted: nothing reaches UNC or RateMyProfessors.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { historyPage, URLS, searchPage, cartPage, schedulePage, trackerPage, reportApi, shellPage, dashboardPage, SHELL_URL, TRACKER, scheduleCardsPage, cartCardsPage } from './mock-pages.mjs';
import { STUDENTS, studentPages } from './students.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const refs = argv.flatMap((a, i) => (a === '--ref' ? [argv[i + 1]] : []));
if (!refs.length) refs.push('WORKTREE');
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : '';
const headless = !argv.includes('--headed');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thr-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function browserPath() {
    if (fs.existsSync(chromium.executablePath())) return chromium.executablePath();
    const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
    const builds = fs.existsSync(cache) ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)) : [];
    builds.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const b of builds) {
        const p = path.join(cache, b, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
        if (fs.existsSync(p)) return p;
    }
    throw new Error('No Chromium found. Run: npx playwright install chromium');
}

function extensionDir(ref) {
    if (ref === 'WORKTREE') return root;
    const dir = fs.mkdtempSync(path.join(tmp, 'ext-'));
    const tar = execFileSync('git', ['archive', ref, 'manifest.json', 'extension', 'icons'], { cwd: root, maxBuffer: 1 << 28 });
    execFileSync('tar', ['-x', '-C', dir], { input: tar });
    return dir;
}

const prof = (firstName, lastName, avgRating, extra = {}) => ({ node: { legacyId: 1, firstName, lastName, avgRating, avgDifficulty: 2.5, wouldTakeAgainPercent: 80, numRatings: 40, department: 'X', ratings: { edges: [] }, ...extra } });
const RMP = {
    'Kevin Example': [prof('Kevin', 'Example', 4.4)],
    'Alice Tester': [prof('Alice', 'Tester', 3.2)],
    'Bob Sample': [prof('Bob', 'Sample', 2.1)],
    'Carol Mock': [prof('Carol', 'Mock', 4.9)],
    'Jane Newhire': [prof('Robert', 'Otherperson', 1.3)],
    'Mal Markup': [prof('Mal<b id="injected">x</b>', 'Markup', 4.0)],
};

async function open(ext, pages, rmp) {
    const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(tmp, 'p-')), {
        headless, executablePath: browserPath(), viewport: { width: 1280, height: 900 },
        args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    const calls = [];
    await context.route('**/*', async (route) => {
        const url = route.request().url();
        if (url.startsWith('chrome-extension:')) return route.continue();
        if (url.includes('ratemyprofessors.com/graphql')) {
            const { query = '', variables } = JSON.parse(route.request().postData() || '{}');
            const name = variables?.text ?? query.match(/text: "([^"]*)"/)?.[1] ?? '';
            calls.push({ name, query });
            const custom = rmp?.(name, calls.length, query);
            return route.fulfill(custom || { json: { data: { newSearch: { teachers: { edges: RMP[name] || [] } } } } });
        }
        if (url === SHELL_URL && pages.shell) return route.fulfill({ contentType: 'text/html', body: pages.shell });
        for (const [key, html] of Object.entries(pages)) {
            if (key === 'shell') continue;
            if (url.startsWith(URLS[key].split('?')[0])) return route.fulfill({ contentType: 'text/html', body: typeof html === 'function' ? await html(url) : html });
        }
        return route.abort();
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|favicon/.test(m.text())) errors.push(m.text()); });
    return { context, worker, page, calls, errors, storage: () => worker.evaluate(() => chrome.storage.local.get(null)) };
}

const ICON_FONT = 'https://pa.cc.unc.edu/paprd/images/H_FONT_MATERIAL_ICONS.wof';
const fontDir = path.join(root, 'node_modules/playwright-core/lib/vite/traceViewer');
const TEST_FONT = fs.readFileSync(path.join(fontDir, fs.readdirSync(fontDir).find((f) => f.endsWith('.ttf')))); // any real font will do

const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
async function until(fn, ms, msg) {
    const end = Date.now() + ms; let last;
    while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(100); }
    throw new Error(typeof msg === 'function' ? await msg() : msg);
}
const text = (page, sel) => page.locator(sel).allInnerTexts();
const badges = (page) => page.locator('.thr-professor .thr-link').count();

async function syncTracker(t) {
    await t.page.goto(URLS.tracker);
    const btn = t.page.locator('#thr-tracker-sync-btn');
    await btn.waitFor({ state: 'visible', timeout: 8000 });
    await btn.click();
    await until(async () => (await t.storage()).thr_tracker_status === 'parsed', 5000,
        async () => `sync never finished: ${JSON.stringify(Object.fromEntries(Object.entries(await t.storage()).filter(([k]) => /status|error/.test(k))))}`);
}
async function openSidebar(t) {
    await t.page.goto(URLS.search);
    await t.page.locator('#thr-class-search-launcher').waitFor({ timeout: 8000 });
    await t.page.locator('#thr-tracker-container').waitFor({ state: 'attached', timeout: 8000 });
    if (!await t.page.evaluate(() => document.querySelector('#thr-tracker-container').classList.contains('thr-open'))) {
        await t.page.locator('#thr-class-search-launcher').click();
    }
}

const SCHEDULE_320 = schedulePage([['STOR 320 001-LEC (6201)', 'DS', 'Alice Tester', 'TuTh', '3:30 PM', '4:45 PM', '01/06 - 05/06', 'Hanes', '-', '3', 'Open menu']]);
const CART = (code, name) => [`<input type="checkbox"> ${code}`, 'A CLASS', 'TuTh', '3:30PM', '4:45PM', name, '3.00', 'Open 39/40'];

// A tracker page whose content can be swapped mid-test.
const live = { map: new Map() };
const swap = (id) => () => trackerPage(live.map.get(id));
const titlesOf = (page) => page.locator('.thr-tracker-card-title').allTextContents();
const resync = async (t) => {
    await t.page.goto(URLS.tracker);
    const btn = t.page.locator('#thr-tracker-sync-btn');
    await btn.waitFor({ state: 'visible', timeout: 8000 });
    const before = (await t.storage()).thr_tracker_updated_at;
    await btn.click();
    await until(async () => { const s = await t.storage(); return s.thr_tracker_updated_at !== before && s.thr_tracker_status !== 'parsing'; }, 6000, 'second sync never finished');
    await sleep(5000); // allow its retries to finish
};

async function checkAllSections(t) {
    await t.page.locator('.thr-tracker-tab[data-tab="sections"]').click();
    await t.page.locator('.thr-sections-toolbar__check').first().click({ timeout: 5000 });
    await until(async () => /Checked \d+ course|Stopped/.test((await text(t.page, '#thr-tracker-search-status')).join()), 60000, 'check never finished');
    await sleep(1000);
}

const apiLog = { lists: {}, pause: {} };

const TESTS = [
    ['update: finished course drops off after re-sync', { tracker: swap('u1'), search: searchPage() }, async (t) => {
        await syncTracker(t); live.map.set('u1', TRACKER.after455); await resync(t); await openSidebar(t);
        const titles = await titlesOf(t.page);
        expect(titles.length === 1 && /320/.test(titles[0]), `list is ${JSON.stringify(titles)}`);
    }, null, 'tracker'],
    ['update: open Class Search tab refreshes by itself', { tracker: swap('u2'), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const search = t.page; t.page = await t.context.newPage();
        live.map.set('u2', TRACKER.after455); await resync(t);
        const titles = await titlesOf(search);
        expect(titles.length === 1, `other tab shows ${JSON.stringify(titles)}`);
        expect(await search.locator('#thr-tracker-container').count() === 1, 'sidebar was duplicated');
    }, null, 'tracker'],
    ['update: a failed sync keeps the last good list', { tracker: swap('u3'), search: searchPage() }, async (t) => {
        await syncTracker(t); live.map.set('u3', TRACKER.halfLoaded); await resync(t);
        const s = await t.storage();
        expect((s.thr_missing_requirements || []).length === 2, `status "${s.thr_tracker_status}" and the saved list is now ${JSON.stringify(s.thr_missing_requirements)}`);
    }, null, 'tracker'],
    ['update: a closed group does not silently drop its courses', { tracker: swap('u4'), search: searchPage() }, async (t) => {
        await syncTracker(t); live.map.set('u4', TRACKER.partlyCollapsed); await resync(t);
        const s = await t.storage(); const titles = (s.thr_missing_requirements || []).map((r) => r.title);
        expect(s.thr_tracker_status === 'error' || titles.some((x) => /455/.test(x)), `reported "${s.thr_tracker_status}" with only ${JSON.stringify(titles)}`);
    }, null, 'tracker'],
    ['update: long course lists can be shown in full', { tracker: trackerPage(TRACKER.longList), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const chips = (title) => t.page.locator('.thr-tracker-card', { hasText: title }).locator('.thr-subcourse-btn');
        const opt = await chips('Optimization and Multivariate').allTextContents();
        expect(opt.join() === 'MATH 560,STOR 415,STOR 612', `Optimization suggests ${opt}`);
        const visible = () => chips('Six Upper Division').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length);
        expect(await visible() === 24, `${await visible()} chips visible before Show all`);
        await t.page.evaluate(() => document.querySelector('.thr-subcourses-more').click());
        expect(await visible() === 65, `${await visible()} chips visible after Show all`);
    }, null, 'tracker'],
    ['official: UNC\u2019s own lists replace the catalog guess', { report: reportApi({ '3234:40': ['Four Tier II Courses', ['ARTS 205', 'ARTS 206', 'ARTS 209 taken']], '3234:50': ['Five Tier III Courses', ['ARTS 305']], '3234:60': ['STOR 455', ['STOR 455']] }, apiLog.lists), tracker: trackerPage(TRACKER.withRefs), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const chips = (title) => t.page.locator('.thr-tracker-card', { hasText: title }).locator('.thr-subcourse-btn').allTextContents();
        await until(async () => (await chips('Four Tier II')).join() === 'ARTS 205,ARTS 206', 8000, async () => `Tier II offers ${(await chips('Four Tier II')).slice(0, 5)}`);
        await until(async () => (await chips('Five Tier III')).join() === 'ARTS 305', 8000, async () => `Tier III offers ${(await chips('Five Tier III')).slice(0, 5)}`);
        expect(apiLog.lists.most === 1, `${apiLog.lists.most} requests at once`);
        expect(!apiLog.lists.started.some((x) => x.ref === '3234:60'), 'asked for the list of a line that names its course');
        expect(await t.page.locator('#thr-tracker-container').count() === 1, 'sidebar was duplicated');
    }, null, 'tracker'],
    ['official: signed out keeps the catalog suggestions', { report: () => '<html>Sign in</html>', tracker: trackerPage(TRACKER.withRefs), search: searchPage() }, async (t) => {
        await syncTracker(t);
        await until(async () => (await t.storage()).thr_official_courses?.status === 'done', 8000, 'never gave up');
        await openSidebar(t);
        expect(await t.page.locator('.thr-tracker-card', { hasText: 'Four Tier II' }).locator('.thr-subcourse-btn').count() > 5, 'no catalog courses');
    }, null, 'tracker'],
    ['official: reading waits while sections are checked', { report: reportApi({ '3234:40': ['Four Tier II Courses', ['STOR 320', 'STOR 455', 'STOR 415'], 4000], '3234:50': ['Five Tier III Courses', ['STOR 520'], 500] }, apiLog.pause), tracker: trackerPage(TRACKER.withRefs), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const card = t.page.locator('.thr-tracker-card', { hasText: 'STOR 455' });
        await card.waitFor({ timeout: 5000 });
        await t.worker.evaluate(() => chrome.storage.local.set({ thr_section_check_until: Date.now() + 60000 }));
        const pausedAt = Date.now() + 200;
        await sleep(3000);
        const during = apiLog.pause.started.filter((x) => x.at > pausedAt).length;
        expect(during === 0, `${during} lists were started during a check`);
        await t.worker.evaluate(() => chrome.storage.local.remove('thr_section_check_until'));
        await until(async () => (await t.storage()).thr_official_courses?.status === 'done', 8000, 'reading never resumed');
        expect(apiLog.pause.started.length === 2, `${apiLog.pause.started.length} lists read in all`);
    }, null, 'tracker'],
    ['official: a What-If report cannot replace the real list', { whatIf: trackerPage(TRACKER.withRefs) }, async (t) => {
        await t.page.goto(URLS.whatIf); await sleep(2500);
        expect(await t.page.locator('#thr-tracker-sync-panel').count() === 0, 'the Sync panel is offered on a What-If report');
    }, null, 'tracker'],
    ['update: limits are left out and list A/B courses are suggested', { tracker: trackerPage(TRACKER.limitsAndLists), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const titles = await titlesOf(t.page);
        expect(titles.join() === 'Three Additional Courses', `requirements: ${titles}`);
        const chips = await t.page.locator('.thr-subcourse-btn').allTextContents();
        expect(chips.length === 39 && chips.includes('STOR 305') && !chips.includes('MATH 231'), `suggests ${chips.length}: ${chips.slice(0, 6)}`);
    }, null, 'tracker'],
    ['update: tracker page says when the saved list is out of date', { tracker: swap('u5'), search: searchPage() }, async (t) => {
        await syncTracker(t); live.map.set('u5', TRACKER.after455);
        await t.page.goto(URLS.tracker); await t.page.locator('#thr-tracker-sync-panel').waitFor({ timeout: 8000 }); await sleep(2500);
        const panel = (await text(t.page, '#thr-tracker-sync-panel')).join(' ').replace(/\s+/g, ' ');
        const saved = (await t.storage()).thr_missing_requirements.length;
        expect(saved === 1 || !/captured/i.test(panel), `saved list still has ${saved}, page has 1, panel says: ${panel}`);
    }, null, 'tracker'],
    ['update: Sections stays open and counts up during a check', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        const st = await t.page.evaluate(() => ({ open: document.querySelector('#thr-tracker-container').classList.contains('thr-open'), tab: document.querySelector('.thr-tracker-tab--active').dataset.tab, count: document.querySelector('.thr-sections-toolbar__status')?.textContent }));
        expect(st.open && st.tab === 'sections' && /^3\/3/.test(st.count), `after the check: sidebar ${st.open ? 'open' : 'closed'}, tab "${st.tab}", counter "${st.count}"`);
    }, null, 'tracker'],
    ['update: Sections offers a way to refresh old results', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        await t.page.reload(); await sleep(3000); await openSidebar(t);
        await t.page.locator('.thr-tracker-tab[data-tab="sections"]').click(); await sleep(800);
        const bar = t.page.locator('.thr-sections-panel__toolbar');
        expect(await bar.locator('button').count() > 0, `no button left, only: ${(await bar.innerText()).replace(/\s+/g, ' ')}`);
    }, null, 'tracker'],
    ...['table', 'cards'].flatMap((layout) => [
        [`search: ratings on results (${layout})`, { search: searchPage({ layout, results: ['AAAD 101', 'STOR 455'] }) }, async (t) => {
            await t.page.goto(URLS.search);
            const want = 'Alice Tester,Bob Sample,Carol Mock,Kevin Example';
            await until(async () => (await text(t.page, '.thr-link')).sort().join() === want, 5000, async () => `ratings shown: ${await text(t.page, '.thr-link')}`);
            const doubled = await t.page.evaluate(() => [...document.querySelectorAll('.instr span, .f .nm')].filter((e) => !e.closest('.thr-multi-wrapper') && e.offsetParent && getComputedStyle(e).fontSize !== '0px').length);
            expect(doubled === 0, `${doubled} original names are still visible next to the rating`);
            await until(async () => { const [boxes, sections] = await t.page.evaluate(() => [document.querySelectorAll('.thr-result-fit__label').length, document.querySelectorAll('.cx-MuiCard-root, tr:has(.instr)').length]); return boxes > 0 && boxes === sections; }, 4000, async () => `schedule boxes: ${await text(t.page, '.thr-result-fit__label')}`);
        }],
        [`search: ratings follow new results (${layout})`, { search: searchPage({ layout, results: ['AAAD 101'] }) }, async (t) => {
            await t.page.goto(URLS.search);
            await until(async () => await badges(t.page) === 1, 5000, 'no rating on first page');
            // ConnectCarolina can also swap the text inside a cell it already drew.
            await t.page.evaluate(() => { document.querySelector('.instr span, .f .nm').textContent = 'Alice Tester'; });
            await until(async () => (await text(t.page, '.thr-link')).join() === 'Alice Tester', 4000, async () => `cell changed to Alice Tester but shows ${await text(t.page, '.thr-link')}`);
            await t.page.evaluate(() => window.showCourses(['STOR 320']));
            await until(async () => (await text(t.page, '.thr-link')).join() === 'Alice Tester', 4000, 'no rating after results changed');
        }],
    ]),
    ['search: only claims a class fits once the schedule is known', { search: searchPage({ results: ['AAAD 101'] }), schedule: schedulePage([['STOR 320 001-LEC (6201)', 'DS', 'Alice Tester', 'Sa', '3:30 PM', '4:45 PM', '01/06 - 05/06', 'Hanes', '-', '3', 'Open menu']]) }, async (t) => {
        const labels = async () => [...new Set(await text(t.page, '.thr-result-fit__label'))].join();
        await t.page.goto(URLS.search); await until(async () => await labels() === 'Open', 5000, async () => `before: ${await labels()}`);
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await t.page.goto(URLS.search); await until(async () => await labels() === 'Fits your week', 5000, async () => `after: ${await labels()}`);
    }, null, 'tracker'],
    ['schedule: ratings in instructor column', { schedule: schedulePage([['STOR 320 001-LEC (6201)', 'DS', 'Alice Tester', 'TuTh', '3:30 PM', '4:45 PM', '01/06 - 05/06', 'Hanes', '-', '3', 'Open menu'], ['STOR 455 001-LEC (6202)', 'MDA', 'BOB SAMPLE', 'MoWe', '1:25 PM', '2:15 PM', '01/06 - 05/06', 'Hanes', '-', '3', 'Open menu']]) }, async (t) => {
        await t.page.goto(URLS.schedule);
        await until(async () => (await text(t.page, '.thr-link')).join() === 'Alice Tester,Bob Sample', 5000, async () => `ratings shown: ${await text(t.page, '.thr-link')}`);
    }],
    ['schedule: narrow window still saves class times', { search: searchPage(), schedule: scheduleCardsPage([['COMP 550', 'Alice Tester', 'TuTh', '11:00 AM', '12:15 PM', '15'], ['DATA 522', 'Bob Sample', 'TuTh', '12:30 PM', '1:45 PM', '-']]) }, async (t) => {
        await t.page.goto(URLS.schedule);
        await until(async () => (await text(t.page, '.thr-link')).join() === 'Alice Tester,Bob Sample', 5000, async () => `ratings shown: ${await text(t.page, '.thr-link')}`);
        const saved = await until(async () => Object.values((await t.storage()).thr_enrolled_meetings_by_term || {})[0], 4000, 'class times were not saved, so nothing would ever conflict');
        const got = saved.map((m) => `${m.code} ${m.daysRaw} ${m.start}-${m.end}${m.waitlisted ? ' W' : ''}`).join('; ');
        expect(got === 'COMP 550 TuTh 11:00 AM-12:15 PM W; DATA 522 TuTh 12:30 PM-1:45 PM', `saved ${got}`);
    }, null, 'tracker'],
    ['cart: ratings in a narrow window', { cart: cartCardsPage([['STOR 320', 'Alice Tester'], ['STOR 455', 'Bob Sample']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => (await text(t.page, '.thr-link')).join() === 'Alice Tester,Bob Sample', 5000, async () => `ratings shown: ${await text(t.page, '.thr-link')}`);
    }],
    ['cart: ratings in instructor column', { cart: cartPage([['STOR 320-001', 'DS', 'TuTh', '3:30PM', '4:45PM', 'Alice Tester', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => await t.page.locator('.thr-professor').count() > 0, 5000, 'no rating in cart');
        await t.page.locator('.thr-toggle-btn[data-view="card"]').click();
        await until(async () => await t.page.locator('.thr-card').count() === 1, 6000, 'card view did not render');
    }],
    ['cart: page text is never run as markup in card view', { cart: cartPage([['STOR 320-001', '&lt;img src=x id=injected onerror=&quot;window.hacked=1&quot;&gt;', 'TuTh', '3:30PM', '4:45PM', 'Alice Tester', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await t.page.locator('.thr-view-toggle [data-view="card"]').click({ timeout: 6000 });
        await t.page.locator('.thr-card-title').waitFor({ timeout: 5000 }); await sleep(300);
        assert.deepEqual(await t.page.evaluate(() => [!!document.querySelector('.thr-card #injected'), !!window.hacked]), [false, false]);
        assert.match(await t.page.locator('.thr-card-title').innerText(), /<img/);
    }],
    // Whole visits by made-up students in other majors; see students.mjs.
    ...Object.entries(STUDENTS).flatMap(([who, student]) => (who === 'nursing' ? [{}, { extraMeetings: 'rows' }, { layout: 'cards' }] : [{}, { layout: 'cards' }]).map((options) =>
        [`student: ${student.about} (${Object.values(options)[0] || 'table'})`, studentPages(who, options), async (t) => {
            const { page } = t;
            await page.goto(URLS.schedule);
            // An empty schedule is only believed after a wait.
            await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 14000, 'schedule was not saved');
            await page.goto(URLS.tracker); await page.locator('#thr-tracker-sync-btn').click({ timeout: 8000 });
            await until(async () => /parsed|all_satisfied/.test((await t.storage()).thr_tracker_status), 6000, 'tracker did not sync');
            await openSidebar(t);
            await until(async () => (await titlesOf(page)).length === student.requirements, 5000, async () => `requirements: ${JSON.stringify(await titlesOf(page))}`);
            if (student.requirements) {
                if (student.career === '') {
                    await page.locator('.thr-tracker-tab[data-tab="sections"]').click(); await page.locator('.thr-sections-toolbar__check').first().click();
                    await until(async () => /Pick an Acad Career/.test((await text(page, '#thr-tracker-search-status')).join()), 9000, 'did not ask for an Acad Career');
                    expect(!(await t.storage()).thr_course_sections_by_term, 'saved results without knowing the career');
                    await page.locator('[id="27a88226-e48b"]').fill('Graduate'); await page.locator('[role=option]', { hasText: /^Graduate$/ }).click();
                    // Clicking the form closes the sidebar.
                    if (!await page.evaluate(() => document.querySelector('#thr-tracker-container').classList.contains('thr-open'))) await page.locator('#thr-class-search-launcher').click();
                }
                await checkAllSections(t);
                const got = await page.evaluate((codes) => Object.fromEntries(codes.map((code) => [code, document.querySelector(`.thr-subcourse-btn[data-course="${code}"]`)?.dataset.status])), Object.keys(student.want));
                assert.deepEqual(got, student.want);
                const add = page.locator('.thr-sec-card__add:visible');
                if (!await add.count()) await page.locator('.thr-sections-category__toggle').first().click();
                await add.first().click({ timeout: 5000 });
                await until(async () => Object.values((await t.storage()).thr_temporary_meetings_by_term || {}).flat().length === 1, 4000, 'section was not added to the plan');
            }
            await page.locator('.thr-class-search-calendar-launcher').first().click({ timeout: 5000 });
            const week = (await text(page, '#thr-calendar-modal')).join(' ');
            student.schedule.forEach(([code]) => expect(week.includes(code.split(' ').slice(0, 2).join(' ')), `calendar is missing ${code}`));
            await page.goto(URLS.cart); await until(async () => await badges(page) === 1, 6000, 'no rating in the cart');
            assert.deepEqual(t.errors, []);
        }, null, 'tracker'])),
    ['fix: a course with 123 sections is read from all three pages', studentPages('firstYear'), async (t) => {
        await syncTracker(t); await openSidebar(t);
        const chip = t.page.locator('.thr-tracker-card .thr-subcourse-btn[data-course="ENGL 105"]').first();
        await chip.click();
        await until(async () => (await t.page.evaluate(() => window.pagesSeen)).includes(2), 9000, 'never opened page 2');
        // A slow machine may only look once all three pages are in, so any save has to be the full list.
        const saved = async () => Object.values((await t.storage()).thr_course_sections_by_term || {}).map((m) => m['ENGL 105']?.sections.length).find(Boolean);
        await until(async () => { const n = await saved(); expect(!n || n === 123, `saved with only ${n} sections`); return n; }, 20000, 'never saved');
        await until(async () => await chip.getAttribute('data-status') !== null, 9000, 'never finished');
        await until(async () => (await t.page.evaluate(() => window.pagesSeen)).at(-1) === 1, 4000, 'did not return to page 1');
    }, null, 'tracker'],
    ['fix: a list refresh cannot undo a check that just finished', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t);
        const cdp = await t.page.context().newCDPSession(t.page);
        const worlds = [];
        cdp.on('Runtime.executionContextCreated', ({ context }) => worlds.push(context));
        await openSidebar(t);
        await cdp.send('Runtime.enable'); await sleep(200);
        // Deliver every list refresh 1.5 s late, so it carries results from before the check.
        let patched = 0;
        for (const { id, auxData } of worlds.filter((w) => w.auxData?.type === 'isolated')) {
            const { result } = await cdp.send('Runtime.evaluate', { contextId: id, expression: `(() => {
                if (!globalThis.chrome?.storage?.local) return false;
                const real = chrome.storage.local.get.bind(chrome.storage.local);
                chrome.storage.local.get = (keys, done) => Array.isArray(keys) && keys.length > 1 && done
                    ? real(keys, (result) => setTimeout(() => done(result), 1500)) : done ? real(keys, done) : real(keys);
                return true; })()`, returnByValue: true });
            if (result.value) patched += 1;
        }
        expect(patched > 0, 'could not reach the extension on the page');
        const status = () => t.page.locator('.thr-tracker-card .thr-subcourse-btn[data-course="STOR 455"]').first().getAttribute('data-status');
        await t.page.locator('.thr-tracker-card .thr-subcourse-btn[data-course="STOR 455"]').first().click();
        const saved = async () => Object.values((await t.storage()).thr_course_sections_by_term || {}).some((m) => m['STOR 455']);
        for (let n = 0; n < 150 && !await saved(); n++) {
            await t.worker.evaluate((stamp) => chrome.storage.local.set({ thr_tracker_error: '', thr_tracker_context: { stamp } }), n);
            await sleep(80);
        }
        expect(await saved(), 'the check never finished');
        for (let n = 0; n < 15; n++) { await sleep(200); expect(n < 3 || await status(), 'the finished check disappeared'); }
    }, null, 'tracker'],
    // Each of these showed a student something wrong in 2.1.0.
    ['fix: planned sections count as conflicts, but do not stand in for the schedule', { search: searchPage({ results: ['STOR 320', 'STOR 455'] }) }, async (t) => {
        await t.page.goto(URLS.search);
        await t.page.locator('.thr-result-fit__add').first().click({ timeout: 20000 });
        const labels = () => text(t.page, '.thr-result-fit__label');
        await until(async () => (await labels()).join() === 'Open,Conflicts with your week,Open', 5000, async () => (await labels()).join());
    }],
    ['fix: a class you are in does not conflict with itself', { search: searchPage({ results: ['STOR 320', 'STOR 455'] }), schedule: SCHEDULE_320 }, async (t) => {
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await t.page.goto(URLS.search); const labels = () => text(t.page, '.thr-result-fit__label');
        await until(async () => (await labels()).join() === 'Fits your week,Conflicts with your week,Fits your week', 5000, async () => (await labels()).join());
    }],
    ['fix: dropping every class clears the saved schedule', { schedule: SCHEDULE_320 }, async (t) => {
        const saved = async () => Object.values((await t.storage()).thr_enrolled_meetings_by_term || {})[0];
        await t.page.goto(URLS.schedule); await until(async () => (await saved())?.length === 1, 5000, 'schedule was not saved');
        await t.page.evaluate(() => document.querySelectorAll('[aria-label="Class Schedule"] [role=row]').forEach((r, i) => i && r.remove()));
        await sleep(3000); assert.equal((await saved()).length, 1, 'cleared before the page could have finished loading');
        await until(async () => (await saved())?.length === 0, 9000, 'old classes were kept');
    }],
    ['fix: classes are not saved under a Term that is still loading', { schedule: SCHEDULE_320 }, async (t) => {
        const saved = async () => Object.entries((await t.storage()).thr_enrolled_meetings_by_term || {}).map(([term, list]) => `${term} ${list.map((m) => m.code)}`).sort();
        await t.page.goto(URLS.schedule); await until(async () => (await saved()).length === 1, 5000, 'schedule was not saved');
        await t.page.evaluate(() => { document.querySelector('#t1').value = '2026 Fall'; document.body.insertAdjacentHTML('beforeend', '<div id="spin" role="progressbar" style="width:40px;height:40px">Loading</div>'); });
        await sleep(2500); assert.deepEqual(await saved(), ['2027 SPRING STOR 320']);
        await t.page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[aria-label="Class Schedule"]'), 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace('STOR 320', 'STOR 565'); document.querySelector('#spin').remove(); });
        await until(async () => (await saved()).join() === '2026 FALL STOR 565,2027 SPRING STOR 320', 5000, async () => (await saved()).join());
    }],
    ['fix: a slow answer is never read as another course', { tracker: trackerPage(TRACKER.withFull), search: searchPage({ slow: { 'STOR 320': 9500, 'STOR 520': 4000, 'STOR 415': 4000, 'STOR 455': 4000 } }) }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        const got = Object.values((await t.storage()).thr_course_sections_by_term)[0];
        assert.deepEqual(Object.fromEntries(Object.entries(got).map(([c, x]) => [c, (x.sections || x).length])), { 'STOR 320': 1, 'STOR 520': 0, 'STOR 415': 1, 'STOR 455': 2 });
    }, null, 'tracker'],
    ['fix: no answer stops the check instead of guessing', { tracker: trackerPage(TRACKER.withFull), search: searchPage({ slow: { 'STOR 320': 60000, 'STOR 520': 60000, 'STOR 415': 60000, 'STOR 455': 60000 } }) }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-tracker-tab[data-tab="sections"]').click(); await t.page.locator('.thr-sections-toolbar__check').first().click();
        await until(async () => /answering slowly.*Checked 0 of/.test((await text(t.page, '#thr-tracker-search-status')).join()), 55000, async () => (await text(t.page, '#thr-tracker-search-status')).join());
        assert.equal((await t.storage()).thr_course_sections_by_term, undefined); assert.equal((await t.page.evaluate(() => window.searches)).length, 1);
    }, null, 'tracker'],
    ['fix: a second course click waits its turn', { tracker: trackerPage(), search: searchPage({ latency: 4000 }) }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().click(); await sleep(2500);
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click();
        await t.page.locator('.thr-tracker-card', { hasText: 'STOR 455' }).last().click(); await sleep(6000);
        assert.deepEqual(await t.page.evaluate(() => window.searches), ['STOR 320']);
        assert.deepEqual(Object.entries(Object.values((await t.storage()).thr_course_sections_by_term)[0]).map(([c, x]) => [c, (x.sections || x).length]), [['STOR 320', 1]]);
        assert.equal(await t.page.locator('#openOnly').isChecked(), true, 'open-only filter was not put back');
    }, null, 'tracker'],
    ['fix: your own search during a check is not saved as its result', { tracker: trackerPage(), search: searchPage({ latency: 3000 }) }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().click();
        await until(async () => (await t.page.evaluate(() => window.searches.length)) === 1, 15000, 'no search ran');
        await t.page.locator('#CATALOG_NBR').fill('999'); await t.page.locator('#go').click(); await sleep(5000);
        assert.equal((await t.storage()).thr_course_sections_by_term, undefined);
    }, null, 'tracker'],
    ['fix: the Term you picked is kept', { tracker: trackerPage(), search: searchPage({ terms: ['2027 Spring', '2027 Fall'], term: '2027 Fall' }) }, async (t) => {
        await t.worker.evaluate(() => chrome.storage.local.set({ thr_last_class_search_term: '2027 Spring' }));
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().click();
        await until(async () => (await t.storage()).thr_course_sections_by_term, 15000, 'nothing saved');
        assert.deepEqual([await t.page.locator('[id="bd30e068-9add"]').inputValue(), ...Object.keys((await t.storage()).thr_course_sections_by_term)], ['2027 Fall', '2027 FALL']);
    }, null, 'tracker'],
    ['fix: another Term does not show this Term\'s results', { tracker: trackerPage(), search: searchPage({ terms: ['2027 Spring', '2027 Fall'] }) }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        const status = () => t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().getAttribute('data-status');
        assert.equal(await status(), 'Open');
        await t.page.locator('[id="bd30e068-9add"]').fill('2027 Fall'); await t.page.locator('[role=option]').first().click();
        await until(async () => (await status()) === null, 5000, async () => `still says ${await status()}`);
    }, null, 'tracker'],
    ['the prerequisite note shows only beside a "Fits" label', { tracker: trackerPage(), search: searchPage({ results: ['STOR 320', 'STOR 455'] }), schedule: SCHEDULE_320 }, async (t) => {
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await syncTracker(t); await openSidebar(t);
        const note = t.page.locator('.thr-fit-note');
        assert.equal(await note.isVisible(), false, 'shown before anything was checked');
        await checkAllSections(t);
const fits = (kind) => t.page.locator(`.thr-tracker-panel--active ${kind}`);
        await until(async () => await fits(':is(.thr-section-chip--fits, .thr-sec-card--fits)').count() > 0, 9000, 'nothing fits in Sections');
        assert.equal(await note.isVisible(), true, 'missing in Sections');
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click();
        await until(async () => await fits('.thr-subcourse-btn--fits').count() > 0, 9000, 'nothing fits in My Tracker');
        assert.equal(await note.isVisible(), true); assert.equal(await note.innerText(), "Prerequisites aren't checked. Sync your tracker to check them.");
        const box = await note.boundingBox(), side = await t.page.locator('.thr-tracker-sidebar').boundingBox();
        expect(box.y + box.height <= side.y + side.height + 1, 'the note is cut off');
        assert.match(await t.page.locator('.thr-tracker-panel--active .thr-subcourse-btn--fits').first().getAttribute('title'), /Prerequisites aren't checked/);
    }, null, 'tracker'],
    ['prerequisites show in the catalog\'s words, and only where it lists them', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const row = t.page.locator('.thr-subcourse-btn[data-course="STOR 455"]').first();
        await until(async () => await row.getAttribute('data-prereq'), 9000, 'STOR 455 has no prerequisite');
        assert.equal(await row.getAttribute('data-prereq'), 'Prerequisite, STOR 120, or 155');
        assert.equal((await row.textContent()).trim(), 'STOR 455', 'the course code itself changed');
        expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'the wording runs past the row');
        if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/prereq-tracker.png` });
        await row.click();
        await until(async () => await t.page.locator('.thr-sections-prereq').count() > 0, 15000, 'not shown in Sections');
        assert.equal(await t.page.locator('.thr-sections-prereq').first().innerText(), 'STOR 455 Prerequisite, STOR 120, or 155');
        if (process.env.SHOTS) { await sleep(4000); await t.page.screenshot({ path: `${process.env.SHOTS}/prereq-sections.png` }); }
    }, null, 'tracker'],
    ['prerequisites are checked against the courses a student has taken', { report: reportApi({}), history: historyPage({ taken: ['STOR 120 W', 'MATH 231 B'], progress: ['MATH 233 2026 Fall'], waitlisted: ['STOR 155 2027 Spring'] }), tracker: trackerPage(), search: searchPage({ results: ['STOR 320', 'STOR 455'] }), schedule: SCHEDULE_320 }, async (t) => {
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await syncTracker(t);
        await until(async () => (await t.storage()).thr_course_history, 9000, 'completed courses were not saved');
        const saved = await t.storage();
        assert.deepEqual([saved.thr_course_history.done, saved.thr_course_history.now], [{ 'STOR 120': 'W', 'MATH 231': 'B' }, { 'MATH 233': '2026 Fall' }]);
        expect(!/SECRET/.test(JSON.stringify(saved)), 'saved the student\'s name or ID');
        await openSidebar(t);
        const row = t.page.locator('.thr-subcourse-btn[data-course="STOR 455"]').first();
        await until(async () => await row.getAttribute('data-prereq-state') === 'missing', 9000, async () => `STOR 455 says ${await row.getAttribute('data-prereq')}`);
        assert.equal(await row.getAttribute('data-prereq'), 'Needs STOR 120 or STOR 155');
        await checkAllSections(t);
        await until(async () => await row.getAttribute('data-status') === 'Needs prereq', 9000, async () => `status is ${await row.getAttribute('data-status')}`);
        assert.equal(await t.page.locator('.thr-tracker-panel .thr-subcourse-btn--fits[data-course="STOR 455"]').count(), 0, 'still marked as fitting');
        await until(async () => (await text(t.page, '.thr-result-fit__label')).includes('Needs prerequisite'), 9000, async () => (await text(t.page, '.thr-result-fit__label')).join());
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click();
        if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/check-tracker.png` });
        await row.click();
        await until(async () => /Needs STOR 120 or STOR 155\s+Prerequisite, STOR 120, or 155/.test((await text(t.page, '.thr-sections-prereq')).join()), 9000, 'Sections does not say what is missing');
        if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/check-sections.png` });
        // A later sync that cannot read the list must not leave someone else's courses behind.
        await t.context.route('**/*H_COURSE_LIST*', (route) => route.fulfill({ contentType: 'text/html', body: 'Sign in' }));
        await syncTracker(t); await until(async () => !(await t.storage()).thr_course_history, 9000, 'the old list stayed');
    }, null, 'tracker'],
    ['fix: old checks expire and one course can be checked again', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click(); await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().click();
        assert.match(await t.page.locator('.thr-sections-recheck').innerText(), /STOR 320 checked at \d/);
        const before = await t.page.evaluate(() => window.searches.length);
        await t.page.locator('.thr-sections-recheck__btn').click(); await until(async () => (await t.page.evaluate(() => window.searches.length)) === before + 1, 9000, 'did not check again');
        await sleep(2500);
        await t.worker.evaluate(async () => { const k = 'thr_course_sections_by_term'; const m = (await chrome.storage.local.get(k))[k]; Object.values(m).forEach((x) => Object.values(x).forEach((c) => { c.at -= 7 * 3600e3; })); await chrome.storage.local.set({ [k]: m }); });
        await openSidebar(t); await sleep(1000);
        assert.equal(await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().getAttribute('data-status'), null);
    }, null, 'tracker'],
    ['fix: the Sections filter hides other sections', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click(); await t.page.locator('.thr-tracker-card', { hasText: 'STOR 455' }).last().click();
        await t.page.locator('.thr-sections-category__filter-input').first().fill('6203');
        assert.equal(await t.page.locator('.thr-sec-card:visible').count(), 1);
    }, null, 'tracker'],
    ['fix: cart cards tick the real box and follow the cart', { cart: cartPage([CART('STOR 320-001', 'Alice Tester'), CART('STOR 455-003', 'Bob Sample')]) }, async (t) => {
        await t.page.goto(URLS.cart); await t.page.locator('.thr-view-toggle [data-view="card"]').click({ timeout: 6000 });
        await t.page.locator('.thr-card input[type=checkbox]').first().click(); await sleep(300);
        const boxes = () => t.page.evaluate(() => ['[role=treegrid] input', '.thr-card input'].map((s) => [...document.querySelectorAll(s)].map((b) => b.checked)));
        assert.deepEqual(await boxes(), [[true, false], [true, false]]);
        await t.page.evaluate(() => document.querySelectorAll('[role=treegrid] [role=row]')[1].remove());
        await until(async () => await t.page.locator('.thr-card').count() === 1, 5000, 'old card stayed');
    }],
    ['fix: validating never ticks a different section', { cart: cartPage([CART('STOR 455 001-LEC (6202)', 'Bob Sample'), CART('STOR 455 003-LEC (6203)', 'Alice Tester')]) }, async (t) => {
        await t.worker.evaluate(() => chrome.storage.local.set({ thr_last_class_search_term: '2027 Spring', thr_temporary_meetings_by_term: { '2027 SPRING': [{ id: 'a', code: 'STOR 455', section: '001-LEC', classNbr: '6202', meetings: [{ daysRaw: 'TuTh', start: '3:30 pm', end: '4:45 pm' }] }] } }));
        await t.page.goto(URLS.cart); await t.page.getByText(/^Validate my /).click({ timeout: 8000 }); await sleep(800);
        assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('[role=treegrid] input')].map((b) => b.checked)), [true, false]);
    }],
    ['fix: a rating follows the name when the page edits text in place', { cart: cartPage([CART('STOR 320-001', 'Kevin Example')]) }, async (t) => {
        await t.page.goto(URLS.cart); const shown = () => t.page.evaluate(() => [...document.querySelectorAll('.thr-rating')].map((e) => e.dataset.rating).join());
        await until(async () => await shown() === '4.4 / 5', 6000, shown);
        await t.page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[role=treegrid]'), 4); while (w.nextNode()) if (/Kevin Example/.test(w.currentNode.data)) w.currentNode.data = w.currentNode.data.replace('Kevin Example', 'Alice Tester'); });
        await until(async () => await shown() === '3.2 / 5', 6000, shown);
    }],
    ['fix: similar first names are not the same person', { cart: cartPage(['Yu Chen', 'Eric Smith', 'Dan Jones', 'Pat Lee', 'Sam Hill'].map((n, i) => CART(`STOR ${i + 1}01-001`, n))) }, async (t) => {
        await t.page.goto(URLS.cart); await until(async () => t.calls.length >= 5, 8000, 'names were not looked up'); await sleep(1200);
        // Dan is Daniel; Sam could be either of two people; an exact name beats a busier near match.
        assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('.thr-rating')].map((e) => e.dataset.rating)), ['4.1 / 5', '3.9 / 5']);
    }, () => (name) => ({ json: { data: { newSearch: { teachers: { edges: { 'Yu Chen': [prof('Yi', 'Chen', 1)], 'Eric Smith': [prof('Erica', 'Smith', 1)], 'Dan Jones': [prof('Daniel', 'Jones', 4.1)], 'Pat Lee': [prof('Patrick', 'Lee', 1, { numRatings: 900 }), prof('Pat', 'Lee', 3.9)], 'Sam Hill': [prof('Samuel', 'Hill', 1), prof('Samantha', 'Hill', 2)] }[name] || [] } } } } })],
    ['rmp: never shows a different professor', { cart: cartPage([['STOR 1-001', 'X', 'TuTh', '3:30PM', '4:45PM', 'Jane Newhire', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => await t.page.locator('.thr-professor').count() > 0, 5000, 'nothing rendered');
        const header = await t.page.locator('.thr-tooltip-header').allTextContents();
        expect(!header.join().includes('Otherperson'), `Jane Newhire was given the rating of "${header[0]}"`);
    }],
    ['rmp: temporary API error is not remembered', { cart: cartPage([['STOR 320-001', 'DS', 'TuTh', '3:30PM', '4:45PM', 'Alice Tester', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => t.calls.length > 0 && await t.page.locator('.thr-professor').count() > 0, 5000, 'no lookup');
        await sleep(300); t.healthy = true;
        await t.page.reload();
        await until(async () => await badges(t.page) > 0, 4000, 'after RMP recovered, professor still shows "not found" (failure was cached for 3 days)');
    }, (t) => () => (t.healthy ? null : { status: 200, json: { errors: [{ message: 'rate limited' }], data: null } })],
    ['rmp: quotes in a name keep the query valid', { cart: cartPage([['STOR 1-001', 'X', 'TuTh', '3:30PM', '4:45PM', 'William "Bill" Sample', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => t.calls.length > 0, 5000, 'no lookup');
        expect(t.calls[0].name === 'William "Bill" Sample' && !t.calls[0].query.includes('Bill'), `name was sent as ${JSON.stringify(t.calls[0].name)}`);
    }],
    ['rmp: markup in RMP data is not rendered as HTML', { cart: cartPage([['STOR 1-001', 'X', 'TuTh', '3:30PM', '4:45PM', 'Mal Markup', '3.00', 'Open 5/40']]) }, async (t) => {
        await t.page.goto(URLS.cart);
        await until(async () => await badges(t.page) > 0 || await t.page.locator('.thr-name-plain').count() > 0, 5000, 'nothing rendered');
        expect(await t.page.locator('#injected').count() === 0, 'RMP text was inserted as live HTML');
    }, () => (name) => ({ json: { data: { newSearch: { teachers: { edges: RMP[name] } } } } })],
    ['tracker: sync, then list in Class Search', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const chips = await t.page.locator('.thr-subcourse-btn').allTextContents();
        const titles = await t.page.locator('.thr-tracker-card-title').allTextContents();
        expect(titles.length === 2, `expected 2 requirements, got ${JSON.stringify({ titles, chips })}`);
    }, null, 'tracker'],
    ['tracker: clicking a requirement runs the search', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-tracker-card', { hasText: 'STOR 455' }).locator('.thr-tracker-search-cta, .thr-subcourse-btn').first().click();
        await until(async () => (await t.page.evaluate(() => window.searches)).includes('STOR 455'), 15000, async () => `searches run: ${JSON.stringify(await t.page.evaluate(() => window.searches))}; status: ${await text(t.page, '#thr-tracker-search-status')}`);
    }, null, 'tracker'],
    ...[['table', 300], ['table', 2500], ['cards', 300]].map(([layout, latency]) =>
        [`tracker: check all (${layout}, ${latency}ms)`, { tracker: trackerPage(TRACKER.withFull), search: searchPage({ latency, layout }) }, async (t) => {
            await syncTracker(t); await openSidebar(t); await checkAllSections(t);
            const s = await t.storage(); const sections = Object.values(s.thr_course_sections_by_term || {})[0] || {};
            const brief = (c) => (sections[c]?.sections || []).map((x) => `${x.section} ${x.isOpen ? 'open' : 'not open'} ${x.meetings.map((m) => `${m.daysRaw} ${m.start}-${m.end}`).join('+')}`).join('; ');
            const want = {
                'STOR 320': '001-LEC open TuTh 3:30 pm-4:45 pm',
                'STOR 455': '001-LEC open TuTh 3:30 pm-4:45 pm; 003-LEC open MoWeFr 12:20 pm-1:10 pm',
                'STOR 415': '001-LEC not open TuTh 11:00 am-12:15 pm',
                'STOR 520': '',
            };
            const wrong = Object.keys(want).filter((c) => brief(c) !== want[c]).map((c) => `${c}: want "${want[c]}", got "${brief(c)}"`);
            const missing = Object.keys(sections).filter((c) => !sections[c].sections.length);
            if (missing.join() !== 'STOR 520') wrong.push(`marked not offered: ${missing}`);
            expect(!wrong.length, wrong.join(' | '));
            expect(await t.page.evaluate(() => document.querySelector('#openOnly').checked), '"Show Open Classes Only" was not put back');
        }, null, 'tracker']),
    ['tracker: 50-minute class does not clash with the class after it', { tracker: trackerPage(), search: searchPage(), schedule: schedulePage([['COMP 423 001-LEC (7777)', 'SE', 'Alice Tester', 'MoWeFr', '1:25 PM', '2:15 PM', '01/06 - 05/06', 'Carroll', '-', '3', 'Open menu'], ['COMP 550 001-LEC (1793)', 'ALG', 'Alice Tester', 'TuTh', '3:30 PM', '4:45 PM', '01/06 - 05/06', 'Stone', '-', '3', 'Open menu']]) }, async (t) => {
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await syncTracker(t); await openSidebar(t); await checkAllSections(t);
        const cls = await t.page.locator('.thr-subcourse-btn[data-course="STOR 320"]').first().getAttribute('class');
        expect(/--conflict/.test(cls), `STOR 320 clashes with COMP 550 but its chip is "${cls}"`);
        const cards = await t.page.evaluate(() => [...document.querySelectorAll('.thr-sec-card[data-course="STOR 455"]')].map((e) => e.className));
        expect(cards.some((c) => /--fits/.test(c)) && cards.some((c) => /--conflict/.test(c)), `STOR 455 section cards: ${JSON.stringify(cards)}`);
    }, null, 'tracker'],
    ['tracker: "Open Shopping Cart" goes to the real cart', { tracker: trackerPage(), search: searchPage(), cart: cartPage([]) }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        await t.page.locator('.thr-tracker-tab[data-tab="cart"]').click();
        const seen = []; t.context.on('request', (r) => { if (r.isNavigationRequest()) seen.push(r.url()); });
        await t.page.locator('.thr-cart-panel__open-cc').click();
        await until(async () => seen.length > 0, 4000, 'button did not navigate');
        expect(seen[0].startsWith(URLS.cart), `went to ${seen[0].split('/').pop()}, but the captured cart page is ${URLS.cart.split('/').pop()}`);
    }, null, 'tracker'],
    ['icons: a failed icon font is replaced, so icons are not words', { shell: shellPage().replace('<style>', `<style>@font-face{font-family:"Material Icons";src:url(${ICON_FONT}) format("woff2")}`).replace('<nav', '<span class="material-icons" style="position:fixed;right:0;z-index:9;font:24px Material Icons">home</span><nav'), dashboard: dashboardPage() }, async (t) => {
        let signedIn = false; const asked = { page: 0, extension: 0 };
        await t.context.route(ICON_FONT, (route) => {
            if (!route.request().serviceWorker()) { asked.page++; return route.abort(); }
            asked.extension++;
            return signedIn ? route.fulfill({ body: TEST_FONT }) : route.fulfill({ contentType: 'text/html', body: '<html>Sign in</html>' });
        });
        const faces = () => t.page.evaluate(() => [...document.fonts].filter((f) => /Material Icons/.test(f.family)).map((f) => f.status).sort().join());
        await t.page.goto(SHELL_URL);
        await until(() => asked.extension === 1, 8000, async () => `the font was never fetched: ${JSON.stringify(asked)}, ${await faces()}`);
        await sleep(500);
        expect(await faces() === 'error' && !(await t.storage()).thr_icon_font, 'a login page was used as a font');
        signedIn = true; await t.page.reload();
        await until(async () => await faces() === 'error,loaded', 8000, async () => `the font was not replaced: ${await faces()}`);
        await t.page.reload();
        await until(async () => await faces() === 'error,loaded', 8000, 'the saved font was not used');
        expect(asked.extension === 2, `the saved font was fetched again: ${asked.extension}`);
    }],
    ['tutorial: all 12 steps, inside the page students use', { shell: shellPage(), dashboard: dashboardPage(), tracker: trackerPage(), schedule: SCHEDULE_320, search: searchPage() }, async (t) => {
        const { page } = t; const frame = page.frameLocator('iframe[name="TargetContent"]');
        const panels = '#thr-dashboard-tour-panel, #thr-tracker-sync-panel, #thr-class-search-tour-panel';
        const shown = async () => [...await page.locator(panels).allInnerTexts(), ...await frame.locator(panels).allInnerTexts()].map((x) => x.replace(/\s+/g, ' '));
        const step = async (n) => {
            await until(async () => (await shown()).some((x) => new RegExp(`step ${n} of 12`, 'i').test(x)), 8000, async () => `never reached step ${n}: ${JSON.stringify(await shown())}`);
            await sleep(900);
            const now = await shown();
            expect(now.length === 1, `step ${n} shows ${now.length} panels: ${JSON.stringify(now)}`);
            expect(/Skip Tutorial/.test(now[0]), `step ${n} cannot be skipped`);
            if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/step-${String(n).padStart(2, '0')}.png` });
        };
        const covers = async (n, link) => {
            const spot = await page.locator('#thr-dashboard-tour-guide .thr-tracker-guide__spotlight').boundingBox(); const box = await link.boundingBox();
            expect(spot.x <= Math.max(8, box.x) && spot.x + spot.width >= box.x + box.width && spot.y <= box.y, `step ${n} highlights ${Math.round(spot.width)}px of a ${Math.round(box.width)}px link`);
        };
        await page.goto(SHELL_URL);
        await frame.getByText('Start Tutorial').click({ timeout: 8000 });
        await step(1);
        const font = await page.locator('#thr-dashboard-tour-panel').evaluate((e) => getComputedStyle(e).fontFamily);
        expect(/Helvetica/.test(font), `the panel took its font from the outer page: ${font}`);
        await page.locator('#nav button[title="Academics"]').click();
        await step(2); await covers(2, page.locator('#nav a', { hasText: 'Tar Heel Tracker' })); await page.locator('#nav a', { hasText: 'Tar Heel Tracker' }).click();
        await step(5); await frame.locator('#thr-tracker-sync-btn').click(); // the mock report is already open
        await step(6); await covers(6, page.locator('#nav a[title="Schedule"]')); await page.locator('#nav a[title="Schedule"]').click();
        await until(async () => Object.keys((await t.storage()).thr_enrolled_meetings_by_term || {}).length, 8000, async () => `schedule was not saved: ${Object.keys(await t.storage())}`);
        await step(7); await page.locator('#nav button[title="Class Information"]').click();
        await step(8); await covers(8, page.locator('#nav a', { hasText: 'Class Search' })); await page.locator('#nav a', { hasText: 'Class Search' }).click();
        await step(9);
        expect(await page.locator('#thr-tracker-container').count() === 0, 'the outer page has its own sidebar');
        await frame.locator('#thr-class-search-tour-open').click();
        await step(10); await frame.locator('.thr-tracker-card', { hasText: 'STOR 455' }).locator('.thr-tracker-search-cta, .thr-subcourse-btn').first().click();
        await until(async () => (await shown()).some((x) => /Add a section to your plan/.test(x)), 20000, async () => `no section offered: ${JSON.stringify(await shown())}`);
        await step(11); await frame.locator('.thr-section-chip', { hasText: '003-LEC' }).click({ timeout: 5000 });
        await step(12); await frame.locator('#thr-class-search-calendar-launcher').click();
        expect(Object.values((await t.storage()).thr_temporary_meetings_by_term || {}).flat().length === 1, 'the section was not planned');
        await until(async () => (await shown()).some((x) => /That's it/.test(x)), 5000, async () => `never finished: ${JSON.stringify(await shown())}`);
        expect(await frame.locator('.thr-cal-modal--open').count() === 1, 'the calendar did not open');
        if (process.env.SHOTS) { await sleep(500); await page.screenshot({ path: `${process.env.SHOTS}/step-13.png` }); }
        await frame.locator('#thr-class-search-tour-done').click();
        await until(async () => (await shown()).length === 0, 3000, 'tutorial still showing after Done');
    }],
    ['tutorial: finishes with a second Class Search tab open', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t);
        const other = await t.context.newPage();
        await other.goto(URLS.search); await other.locator('#thr-class-search-launcher').waitFor({ timeout: 8000 });
        await t.page.bringToFront(); await openSidebar(t);
        await t.worker.evaluate(() => {
            globalThis.stepWrites = 0;
            chrome.storage.onChanged.addListener((c) => { if (c.thr_feature_tutorial_step) globalThis.stepWrites++; });
            return chrome.storage.local.set({ thr_feature_tutorial_step: 'class_search_requirement_action' });
        });
        await sleep(2000);
        await t.page.evaluate(() => [...document.querySelectorAll('.thr-tracker-card')].find((c) => /STOR 455/.test(c.textContent)).querySelector('.thr-tracker-search-cta, .thr-subcourse-btn').click());
        const next = t.page.locator('#thr-class-search-tour-open');
        await until(async () => /step 11/.test((await text(t.page, '#thr-class-search-tour-eyebrow')).join()), 4000, 'never reached step 11'); await next.click();
        await until(async () => /step 12/.test((await text(t.page, '#thr-class-search-tour-eyebrow')).join()), 4000, 'never reached step 12'); await next.click();
        await until(async () => /That's it/.test((await text(t.page, '#thr-class-search-tour-title')).join()), 4000, async () => `still says "${await text(t.page, '#thr-class-search-tour-title')}"`);
        const writes = await t.worker.evaluate(() => globalThis.stepWrites);
        expect(writes <= 5, `tutorial step was rewritten ${writes} times`);
        await t.page.locator('#thr-class-search-tour-done').click();
        expect(await t.page.evaluate(() => document.querySelector('#thr-tracker-container').classList.contains('thr-open')), 'Done also closed the sidebar');
        await until(async () => await t.page.locator('#thr-class-search-tour-panel').count() + await other.locator('#thr-class-search-tour-panel').count() === 0, 3000, 'tutorial still showing after Done');
    }, null, 'tracker'],
    ['tutorial: moves on from a course that was already checked', { tracker: trackerPage(), search: searchPage() }, async (t) => {
        await syncTracker(t); await openSidebar(t);
        const chip = t.page.locator('.thr-tracker-card .thr-subcourse-btn[data-course="STOR 455"]').first();
        await chip.click();
        await until(async () => /thr-subcourse-btn--(fits|conflict)/.test(await chip.getAttribute('class')), 15000, async () => `STOR 455 was never checked: ${JSON.stringify([await text(t.page, '#thr-tracker-search-status'), await t.page.evaluate(() => window.searches), await chip.getAttribute('class'), Object.keys((await t.storage()).thr_course_sections_by_term || {})])}`);
        await t.worker.evaluate(() => chrome.storage.local.set({ thr_feature_tutorial_step: 'class_search_requirement_action' }));
        await until(async () => /Go back to My Tracker/.test((await text(t.page, '#thr-class-search-tour-title')).join()), 4000, async () => `on the Sections tab it says "${await text(t.page, '#thr-class-search-tour-title')}"`);
        await t.page.locator('.thr-tracker-tab[data-tab="tracker"]').click();
        await chip.click();
        await until(async () => /Add a section to your plan/.test((await text(t.page, '#thr-class-search-tour-title')).join()), 4000, async () => `still says "${await text(t.page, '#thr-class-search-tour-title')}"`);
    }, null, 'tracker'],
    ['introduction: Class Search points to what is new', { dashboard: dashboardPage(), search: searchPage() }, async (t) => {
        const { page } = t; const note = page.locator('#thr-search-note'); const box = page.locator('#thr-dashboard-welcome');
        await page.goto(URLS.search); await note.waitFor({ timeout: 8000 });
        await until(async () => /is ready/.test((await text(page, '#thr-search-note')).join()), 4000, 'a new student is told about new features');
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/note-new.png` });
        await note.locator('.thr-search-note__close').click(); expect(await note.count() === 0, 'the note did not close');
        await page.reload(); await page.locator('#thr-class-search-launcher').waitFor({ timeout: 8000 }); await sleep(800);
        expect(await note.count() === 0, 'the note came back');
        await page.goto(URLS.dashboard); await box.waitFor({ timeout: 8000 }); // it holds the data notice
        await t.worker.evaluate(() => chrome.storage.local.remove('thr_search_note_closed'));
        await page.goto(URLS.search); await note.locator('.thr-search-note__open').click({ timeout: 8000 });
        await sleep(800);
        expect(/saved in this browser only/.test((await text(page, '#thr-dashboard-welcome')).join()), 'the window did not stay open');
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/window-search.png` });
        await box.locator('.thr-dashboard-welcome__button--secondary').click();
        await sleep(800); expect(await box.count() + await note.count() === 0, 'the introduction came back');
        await page.reload(); await page.locator('#thr-class-search-launcher').waitFor({ timeout: 8000 }); await sleep(800);
        expect(await note.count() === 0, 'the note came back after the window was read');
    }],
    ['introduction: greets new students, tells existing ones what changed', { dashboard: dashboardPage(), search: searchPage() }, async (t) => {
        const title = async () => { await t.page.goto(URLS.dashboard); await t.page.locator('.thr-dashboard-welcome__title').waitFor({ timeout: 8000 }); return (await text(t.page, '.thr-dashboard-welcome__title')).join(); };
        await until(async () => (await t.storage()).thr_first_version, 4000, 'the install was not recorded');
        const fresh = await title(); expect(/^Welcome to/.test(fresh), `a new student sees "${fresh}"`);
        if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/window-new.png` });
        await t.worker.evaluate(() => chrome.storage.local.remove('thr_first_version')); // as when updating from 1.0.0
        const updated = await title(); expect(/^What.s new/.test(updated), `an existing student sees "${updated}"`);
        await t.page.goto(URLS.search); await t.page.locator('#thr-search-note').waitFor({ timeout: 8000 });
        expect(/new features/.test((await text(t.page, '#thr-search-note')).join()), 'the note does not mention new features');
    }],
    ['introduction: the tutorial can start from a Class Search page without the menu', { shell: shellPage(), dashboard: dashboardPage(), search: searchPage() }, async (t) => {
        await t.page.goto(URLS.search); await t.page.locator('#thr-tracker-container nav').waitFor({ state: 'attached', timeout: 8000 });
        await t.page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<nav aria-label="pagination">1 2 3</nav>'));
        await t.page.locator('.thr-search-note__open').click({ timeout: 8000 });
        await t.page.getByText('Start Tutorial').click({ timeout: 4000 });
        await t.page.waitForURL(SHELL_URL, { timeout: 10000 });
        await until(async () => /step 1 of 12/.test((await text(t.page, '#thr-dashboard-tour-panel')).join()), 10000, async () => `ended up on ${t.page.url()}`);
    }],
    ['tutorial: can be skipped when nothing is searchable', { search: searchPage() }, async (t) => {
        await t.page.goto(URLS.search); await t.page.locator('#thr-class-search-launcher').waitFor({ timeout: 8000 });
        await t.worker.evaluate(() => chrome.storage.local.set({ thr_feature_tutorial_step: 'class_search_tracker_toggle' }));
        await t.page.locator('#thr-class-search-tour-done').click({ timeout: 4000 });
        await until(async () => await t.page.locator('#thr-class-search-tour-panel').count() === 0, 3000, 'tutorial still showing after Skip');
    }, null, 'tracker'],
    ...['table', 'cards'].map((layout) => [`search: "Add to cart" records the right course (${layout})`, { search: searchPage({ layout, results: ['STOR 320', 'AMST 65'] }) }, async (t) => {
        await t.page.goto(URLS.search);
        await until(async () => await t.page.locator('.thr-result-fit__add').count() === 2, 5000, async () => `schedule boxes: ${await text(t.page, '.thr-result-fit__label')}`);
        await t.page.locator('.thr-result-fit__add').nth(1).click();
        const saved = await until(async () => Object.values((await t.storage()).thr_temporary_meetings_by_term || {})[0]?.[0], 4000, 'nothing was saved');
        const got = `${saved.code} ${saved.section} ${saved.classNbr} ${saved.meetings[0]?.start}`;
        expect(got === 'AMST 65 03F-LEC 6400 9:30 am', `saved ${got}`);
    }, null, 'tracker']),
    ['schedule: calendar separates waitlisted from enrolled classes', { search: searchPage(), schedule: schedulePage([['COMP 550 001-LEC (1793)', 'ALG', 'Alice Tester', 'TuTh', '11:00 AM', '12:15 PM', '01/06 - 05/06', 'Stone', '15', '3', 'Open menu'], ['DATA 522 001-LEC (9786)', 'DL', 'Alice Tester', 'TuTh', '12:30 PM', '1:45 PM', '01/06 - 05/06', 'Dey', '-', '3', 'Open menu']]) }, async (t) => {
        await t.page.goto(URLS.schedule); await until(async () => (await t.storage()).thr_enrolled_meetings_by_term, 5000, 'schedule was not saved');
        await t.page.goto(URLS.search); await t.page.locator('.thr-class-search-calendar-launcher').click({ timeout: 8000 });
        await until(async () => await t.page.locator('.thr-cal-block').count() === 4, 5000, 'calendar did not fill');
        const codes = async (k) => (await t.page.locator(`.thr-cal-block--${k} .thr-cal-block__code`).allTextContents()).join();
        const got = [await codes('waitlisted'), await codes('enrolled')].join(' / ');
        expect(got === 'COMP 550,COMP 550 / DATA 522,DATA 522', `waitlisted / enrolled: ${got}`);
    }, null, 'tracker'],
    ['page: extension goes quiet when idle', { tracker: trackerPage(), search: searchPage({ results: ['AAAD 101'] }) }, async (t) => {
        await t.page.goto(URLS.search); await sleep(2500);
        const n = await t.page.evaluate(() => new Promise((r) => { let c = 0; new MutationObserver((m) => { c += m.length; }).observe(document.body, { childList: true, subtree: true, attributes: true }); setTimeout(() => r(c), 3000); }));
        expect(n < 10, `${n} DOM changes in 3s while idle (self-triggering loop)`);
        expect(!t.errors.length, `console errors: ${t.errors.slice(0, 3).join(' | ')}`);
    }],
];

const results = [];
const jobs = [];
for (const ref of refs) {
    const ext = extensionDir(ref);
    const hasTracker = fs.existsSync(path.join(ext, 'extension/tracker-resolve.mjs'));
    for (const [name, pages, fn, rmp, needs] of TESTS) {
        if (only && !name.includes(only)) continue;
        jobs.push(async () => {
            if (needs === 'tracker' && !hasTracker) { results.push({ ref, name, state: 'n/a' }); return; }
            const t = {};
            try {
                Object.assign(t, await open(ext, pages, rmp ? rmp(t) : null));
                await fn(t);
                results.push({ ref, name, state: 'pass' });
            } catch (e) {
                results.push({ ref, name, state: 'FAIL', msg: String(e.message).split('\n').slice(0, 14).join('\n        ') });
                if (t.page) { fs.mkdirSync(path.join(root, 'dist/e2e'), { recursive: true }); await t.page.screenshot({ path: path.join(root, 'dist/e2e', `${ref}-${name}`.replace(/[^\w.-]+/g, '_') + '.png') }).catch(() => {}); }
            } finally { await t.context?.close(); }
        });
    }
}
await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
fs.rmSync(tmp, { recursive: true, force: true });
for (const ref of refs) {
    console.log(`\n== ${ref}`);
    for (const [name] of TESTS) { const r = results.find((x) => x.ref === ref && x.name === name); if (r) console.log(`${r.state.padEnd(5)} ${name}${r.msg ? `\n        ${r.msg}` : ''}`); }
}
process.exitCode = results.some((r) => r.state === 'FAIL') ? 1 : 0;
