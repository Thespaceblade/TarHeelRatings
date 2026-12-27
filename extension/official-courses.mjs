/*
 * UNC's own list of the courses that count for each unmet requirement: the data behind
 * the tracker's "View Courses" buttons.
 *
 * ConnectCarolina answers a student's requests one at a time, about five seconds each,
 * so lists are read singly in the background and pause while sections are being checked.
 */
import { classifyRequirement } from './tracker-classify.mjs';

export const OFFICIAL_KEY = 'thr_official_courses';
export const SECTION_CHECK_KEY = 'thr_section_check_until';
const REQUEST_LIMIT_MS = 25000; // Chrome stops a service worker whose fetch takes 30 s
const RESUME_WITHIN_MS = 30 * 60 * 1000;

const pad = (value, length) => String(value).padStart(length, '0');
export const refOf = (requirement, line = '') => `${Number(requirement)}${line ? `:${Number(line)}` : ''}`;

/* The page's own report request, accepted only from the tracker script on UNC's site. */
export function cleanReportUrl(value) {
    try {
        const url = new URL(value);
        const known = url.protocol === 'https:' && url.hostname.endsWith('.cc.unc.edu') &&
            /\.H_DEGREE_PROGRESS\.FieldFormula\.IScript_DegreeProgress$/.test(url.pathname);
        return known ? url.href : '';
    } catch (_) {
        return '';
    }
}

/* The student's Course List page, beside the tracker: every course taken, with grades. */
export function courseHistoryUrl(reportUrl) {
    const report = cleanReportUrl(reportUrl);
    return report && report.split('?')[0].replace(/\.H_DEGREE_PROGRESS\.FieldFormula\.IScript_DegreeProgress$/, '.H_COURSE_LIST.FieldFormula.IScript_Main');
}

function namedCourses(kind) {
    if (kind.kind === 'course_code') return [`${kind.course.subject} ${kind.course.catalog}`];
    return kind.kind === 'or_choice' ? kind.courses : [];
}

/* Whole-program lines ("Minor Courses") list hundreds of courses and take UNC half a minute. */
const CATCH_ALL = /^(?:(?:Major|Minor|Core|Additional) (?:Courses|Requirements)|.*\bHours at UNC\b.*)$/i;

function wantsList(requirement) {
    if (!requirement.ref || CATCH_ALL.test(requirement.title)) return false;
    const { kind } = classifyRequirement(requirement);
    return ['program_group', 'level_rule', 'lookup'].includes(kind) ||
        (kind === 'constraint' && /^Subfield Check/i.test(requirement.title));
}

/*
 * What to read for each saved requirement. A section heading stands for its unmet lines,
 * and a line that names its courses needs no request.
 */
export function planReads(requirements, report) {
    const rows = (report?.groups || []).flatMap((group) => (group.requirements || []).map((row) => ({
        group: row.rqrmnt_group || group.rqrmnt_group,
        requirement: row.requirement,
        line: row.rq_line_nbr,
        title: row.rl_descr || '',
        open: row.rl_satisfied === false && !!row.hasCourses && !!row.rq_line_nbr,
    })));
    const plan = {};
    for (const requirement of requirements.filter(wantsList)) {
        const [number, line] = requirement.ref.split(':');
        const mine = rows.filter((row) => row.open && refOf(row.requirement) === number && (!line || refOf(row.requirement, row.line) === requirement.ref));
        const parts = [];
        for (const row of mine) {
            const ref = refOf(row.requirement, row.line);
            const kind = classifyRequirement({ title: row.title, programLabel: requirement.programLabel || 'program' });
            const named = namedCourses(kind);
            if (parts.some((part) => part.ref === ref)) continue;
            if (named.length) parts.push({ ref, courses: named });
            else if (line || !['constraint', 'gen_ed', 'ignore_noise'].includes(kind.kind)) parts.push({ ref, group: row.group, requirement: row.requirement, line: row.line });
        }
        if (parts.length) plan[requirement.ref] = parts;
    }
    return plan;
}

/* Courses still open to the student, as "STOR 415". */
export function readCourses(response) {
    if (!Array.isArray(response?.courses)) throw new Error('Unexpected course list.');
    return [...new Set(response.courses
        .filter((course) => !course.is_taken && !course.is_in_progress && course.subject && course.catalog_nbr)
        .map((course) => `${String(course.subject).trim()} ${String(course.catalog_nbr).trim()}`))];
}

export function courseListUrl(reportUrl, report, part) {
    const page = new URL(reportUrl);
    const url = new URL(page.href.split('?')[0].replace(/IScript_DegreeProgress$/, 'IScript_DegreeProgressCrs'));
    url.search = new URLSearchParams({
        institutionId: page.searchParams.get('institution') || 'UNCCH',
        acad_career: page.searchParams.get('acad_career') || 'UGRD',
        saa_career_rpt: report.saa_career_rpt || page.searchParams.get('acad_career') || 'UGRD',
        analysis_db_seq: report.analysis_db_seq,
        rqrmnt_group: pad(part.group, 6),
        requirement: pad(part.requirement, 9),
        rq_line_nbr: pad(part.line, 4),
        tscrpt_type: report.tscrpt_type || '',
    });
    return url.href;
}

/* A list is ready once every part of it has been read. */
export function assembleLists(plan, read) {
    const lists = {};
    for (const [ref, parts] of Object.entries(plan)) {
        const found = parts.map((part) => part.courses || read[part.ref]);
        if (found.every(Boolean)) lists[ref] = [...new Set(found.flat())];
    }
    return lists;
}

async function getJson(url) {
    const response = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(REQUEST_LIMIT_MS) });
    if (!response.ok) throw new Error(`ConnectCarolina answered ${response.status}.`);
    return response.json(); // a sign-in page is not JSON, which ends the run
}

const load = async () => (await chrome.storage.local.get(OFFICIAL_KEY))[OFFICIAL_KEY];
const save = (state) => chrome.storage.local.set({ [OFFICIAL_KEY]: state });

/* Remember what to read. Lists from the last sync keep working until new ones arrive. */
export async function queueOfficialCourses(requirements, reportUrl, syncedAt) {
    const wanted = requirements.filter(wantsList).map((requirement) => requirement.ref);
    const old = (await load())?.lists || {};
    const url = cleanReportUrl(reportUrl);
    await save({
        syncedAt,
        reportUrl: url,
        status: url && wanted.length ? 'waiting' : 'done',
        lists: Object.fromEntries(Object.entries(old).filter(([ref]) => wanted.includes(ref))),
        read: {},
        failed: [],
    });
}

let running = false;

export async function readOfficialCourses() {
    if (running) return;
    running = true;
    try {
        for (;;) {
            const stored = await chrome.storage.local.get([OFFICIAL_KEY, SECTION_CHECK_KEY, 'thr_missing_requirements']);
            const state = stored[OFFICIAL_KEY];
            if (!state || !['waiting', 'reading'].includes(state.status)) return;
            if (Date.now() - state.syncedAt > RESUME_WITHIN_MS) {
                await save({ ...state, status: 'done', busyUntil: 0 });
                return;
            }
            // Clearing the key when the check ends wakes this again.
            if (stored[SECTION_CHECK_KEY] > Date.now()) return;

            await save({ ...state, status: 'reading', busyUntil: Date.now() + REQUEST_LIMIT_MS });
            let next = { ...state, status: 'reading' };
            try {
                if (!state.plan) {
                    const report = await getJson(state.reportUrl);
                    next.plan = planReads(stored.thr_missing_requirements || [], report);
                    next.report = { saa_career_rpt: report.saa_career_rpt, analysis_db_seq: report.analysis_db_seq, tscrpt_type: report.tscrpt_type };
                } else {
                    const part = Object.values(state.plan).flat()
                        .find((entry) => !entry.courses && !state.read[entry.ref] && !state.failed.includes(entry.ref));
                    if (part) {
                        try {
                            next.read = { ...state.read, [part.ref]: readCourses(await getJson(courseListUrl(state.reportUrl, state.report, part))) };
                        } catch (error) {
                            if (error instanceof SyntaxError) throw error; // signed out
                            next.failed = [...state.failed, part.ref];
                        }
                    }
                }
                next.lists = { ...state.lists, ...assembleLists(next.plan, next.read) };
                const left = Object.values(next.plan).flat().filter((entry) => !entry.courses && !next.read[entry.ref] && !next.failed.includes(entry.ref));
                if (!left.length) next.status = 'done';
            } catch (error) {
                console.warn('[TarHeelRatings] Course lists unavailable; using the catalog.', error?.message);
                next = { ...state, status: 'done' };
            }
            // A newer sync replaced this one while the request was out.
            if ((await load())?.syncedAt !== state.syncedAt) continue;
            await save({ ...next, busyUntil: 0 });
        }
    } finally {
        running = false;
    }
}
