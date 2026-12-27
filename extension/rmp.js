import { parseTrackerPageData } from './tracker-parser.mjs';
import { matchTrackerPrograms } from './tracker-resolve.mjs';
import { SECTION_CHECK_KEY, courseHistoryUrl, queueOfficialCourses, readOfficialCourses } from './official-courses.mjs';
import { readCourseHistory } from './prerequisites.mjs';

const CACHE_DURATION = 3 * 24 * 60 * 60 * 1000; // 3 day cache
const CACHE_SIZE = 100;
const CACHE_VERSION = 'v6'; // bumped: older versions could hold another professor's rating
const PROGRAM_INDEX_DATA_URL = chrome?.runtime?.getURL
    ? chrome.runtime.getURL('extension/data/unc-program-index.json')
    : '';
const REPLACEMENTS = {
    // Add UNC-specific name overrides here if needed
    // e.g. "Portal Name": "RMP Name"
};

/* ── Helpers ── */

const SUFFIXES_RE = /\b(jr\.?|sr\.?|ii|iii|iv|phd|ph\.d\.?|md|m\.d\.?|dr\.?)\s*$/i;

/**
 * Strip diacritics / accents:  "José" → "Jose"
 */
function stripAccents(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalize a name for comparison: lowercase, trim, strip accents & suffixes.
 */
function normForMatch(str) {
    return stripAccents(str)
        .toLowerCase()
        .trim()
        .replace(SUFFIXES_RE, '')
        .trim();
}

let programIndexPromise = null;
let programIndexData = null;

async function loadProgramIndexData() {
    if (programIndexData) return programIndexData;
    if (!PROGRAM_INDEX_DATA_URL) return null;
    if (!programIndexPromise) {
        programIndexPromise = fetch(PROGRAM_INDEX_DATA_URL)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Program index request failed with ${response.status}`);
                }
                return response.json();
            })
            .then((payload) => {
                programIndexData = payload || { programs: {} };
                return programIndexData;
            })
            .catch((error) => {
                console.warn('[TarHeelRatings] Failed to load program index data:', error);
                programIndexData = { programs: {} };
                return programIndexData;
            });
    }

    return programIndexPromise;
}

function findMatchedTrackerProgram(activePrograms, requirement) {
    return (Array.isArray(activePrograms) ? activePrograms : []).find((program) =>
        program.label === requirement.programLabel &&
        program.kind === requirement.programKind
    ) || null;
}

function parseCatalogYearStart(value) {
    const match = String(value || '').match(/(20\d{2})-(20\d{2})/);
    return match ? Number.parseInt(match[1], 10) : 0;
}

async function buildTrackerContext(parseResult) {
    const matchedPrograms = matchTrackerPrograms(parseResult?.context?.activePrograms, await loadProgramIndexData());
    const programIndex = await loadProgramIndexData();
    const trackerCatalogYear = parseResult?.context?.catalogYear || '';
    const programCatalogYear = programIndex?.catalogYear || '';

    return {
        catalogYear: trackerCatalogYear,
        catalogSourceYear: programCatalogYear,
        usesApproximateCatalogYear:
            !!trackerCatalogYear &&
            !!programCatalogYear &&
            parseCatalogYearStart(trackerCatalogYear) > 0 &&
            parseCatalogYearStart(programCatalogYear) > parseCatalogYearStart(trackerCatalogYear),
        activePrograms: matchedPrograms,
    };
}

function enrichRequirementsWithProgramMatches(requirements, trackerContext) {
    return (Array.isArray(requirements) ? requirements : []).map((requirement) => {
        if (!requirement?.programLabel) {
            return {
                ...requirement,
                programSlug: '',
            };
        }

        const matchedProgram = findMatchedTrackerProgram(trackerContext?.activePrograms, requirement);
        return {
            ...requirement,
            programSlug: matchedProgram?.matched ? matchedProgram.programSlug : '',
        };
    });
}

/* ── Cache management ── */

async function maintainCacheSize() {
    const allItems = await chrome.storage.local.get(null);
    const entries = Object.entries(allItems)
        .filter(([, value]) => value && value.timestamp)
        .sort(([, a], [, b]) => a.timestamp - b.timestamp);

    if (entries.length >= CACHE_SIZE) {
        const toDelete = entries.slice(0, 50).map(([key]) => key);
        await chrome.storage.local.remove(toDelete);
    }
}

/* ── Name matching ── */

/**
 * Robust name matcher.  Handles:
 *   - Trailing spaces in RMP data        ("Prairie " vs "Prairie")
 *   - Middle names / initials            ("Prairie Rose Goodwin" vs "Prairie Goodwin")
 *   - Accented characters                ("José" vs "Jose")
 *   - Suffixes                           ("Smith Jr." vs "Smith")
 *   - Single-initial first names         ("J Smith" matches "John Smith")
 *   - Hyphenated last names              ("Smith-Jones" must match exactly)
 */
function namesMatch(searchName, rmpFirstName, rmpLastName) {
    const search = normForMatch(searchName);
    const rmpFirst = normForMatch(rmpFirstName);
    const rmpLast  = normForMatch(rmpLastName);
    if (search === `${rmpFirst} ${rmpLast}`) return true;

    const searchTokens = search.split(/\s+/);
    if (searchTokens.length < 2) return false; // need at least first + last

    // Last name: the final word, or a longer tail for names like "Mosquera Muriel".
    const lastMatches = searchTokens.slice(1).some((_, i) => searchTokens.slice(i + 1).join(' ') === rmpLast);
    if (!lastMatches) return false;

    // First name: a single initial compares by letter, otherwise one must be a short
    // form of the other.
    const searchFirst = searchTokens[0].replace(/\./g, '');
    const rmpFirstWord = rmpFirst.split(/\s+/)[0].replace(/\./g, '');
    if (!searchFirst || !rmpFirstWord) return false;
    if (searchFirst.length === 1 || rmpFirstWord.length === 1) return searchFirst[0] === rmpFirstWord[0];
    // "Dan" is Daniel, but Eric is not Erica and Paul is not Paula.
    const [short, long] = [searchFirst, rmpFirstWord].sort((a, b) => a.length - b.length);
    return short === long || (short.length >= 3 && long.length - short.length >= 3 && long.startsWith(short)) ||
        NICKNAMES.some((group) => group.includes(searchFirst) && group.includes(rmpFirstWord));
}

const NICKNAMES = [
    ['william', 'bill', 'billy', 'will', 'liam'], ['robert', 'bob', 'bobby', 'rob'], ['richard', 'rick', 'dick', 'rich'],
    ['james', 'jim', 'jimmy', 'jamie'], ['john', 'jack', 'johnny'], ['michael', 'mike'], ['thomas', 'tom'],
    ['joseph', 'joe'], ['charles', 'charlie', 'chuck'], ['edward', 'ed', 'eddie', 'ted'], ['anthony', 'tony'],
    ['elizabeth', 'liz', 'beth', 'betsy', 'eliza'], ['katherine', 'catherine', 'kathryn', 'kate', 'katie', 'kathy', 'cathy'],
    ['margaret', 'maggie', 'meg', 'peggy'], ['jennifer', 'jen', 'jenny'], ['rebecca', 'becky'], ['patricia', 'pat', 'patty', 'tricia'],
    ['philip', 'phillip', 'phil'], ['peter', 'pete'], ['david', 'dave'], ['vincent', 'vince'], ['timothy', 'tim'],
    ['deborah', 'debra', 'debbie'], ['susan', 'sue'], ['stephen', 'steven', 'steve'], ['lawrence', 'larry'], ['andrew', 'andy', 'drew'],
];

/* ── RMP Query ── */

const RMP_TEACHER_QUERY = `
    query ($text: String!, $schoolID: ID!) {
        newSearch {
            teachers(query: { text: $text, schoolID: $schoolID }) {
                edges {
                    node {
                        legacyId
                        firstName
                        lastName
                        avgRating
                        avgDifficulty
                        wouldTakeAgainPercent
                        numRatings
                        department
                        ratings(first: 1) {
                            edges { node { date } }
                        }
                    }
                }
            }
        }
    }`;
const UNC_SCHOOL_ID = 'U2Nob29sLTEyMzI=';

/**
 * Look up one professor. Resolves to null when RMP answered and has no match;
 * throws when RMP could not answer, so failures are never cached as "not found".
 */
async function queryRMP(name) {
    const resolvedName = REPLACEMENTS[name] || name;
    const cacheKey = `rmp_${CACHE_VERSION}_${resolvedName.toLowerCase().trim()}`;

    const stored = await chrome.storage.local.get(cacheKey);
    const cached = stored[cacheKey];
    if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
        return cached.data;
    }

    const response = await fetch('https://www.ratemyprofessors.com/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query: RMP_TEACHER_QUERY,
            variables: { text: resolvedName, schoolID: UNC_SCHOOL_ID },
        }),
    });
    if (!response.ok) throw new Error(`RateMyProfessors returned ${response.status}`);
    const professors = (await response.json())?.data?.newSearch?.teachers?.edges;
    if (!Array.isArray(professors)) throw new Error('RateMyProfessors returned an unexpected response');

    // Only accept someone whose name matches. The same first name beats a nickname or an
    // initial, and when several different people could match, show nothing.
    const firstWord = (value) => normForMatch(value).split(/\s+/)[0];
    const matches = professors
        .map((edge) => edge.node)
        .filter((node) => namesMatch(resolvedName, node.firstName, node.lastName))
        .sort((a, b) => b.numRatings - a.numRatings);
    const sameName = matches.filter((node) => firstWord(node.firstName) === firstWord(resolvedName));
    const people = new Set(matches.map((node) => firstWord(node.firstName)));
    const match = sameName[0] || (people.size === 1 ? matches[0] : null);
    if (match) match.lastRating = match.ratings?.edges?.[0]?.node?.date || null;

    await maintainCacheSize();
    await chrome.storage.local.set({ [cacheKey]: { data: match, timestamp: Date.now() } });
    return match;
}

// The last good list stays in storage until a new sync succeeds.
const COURSE_HISTORY_KEY = 'thr_course_history';

/*
 * Saves the courses a student has taken, to check prerequisites against. Without them the
 * extension only shows the catalog's wording, so a failure here never stops a sync.
 */
async function saveCourseHistory(reportUrl) {
    let history = null;
    try {
        const url = courseHistoryUrl(reportUrl);
        const response = url && await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(25000) });
        if (response?.ok) history = readCourseHistory(await response.text());
    } catch (error) {
        console.warn('[TarHeelRatings] Could not read the course list:', error?.message || error);
    }
    // An old list could belong to someone else who used this browser.
    if (history) await chrome.storage.local.set({ [COURSE_HISTORY_KEY]: { ...history, at: Date.now() } });
    else await chrome.storage.local.remove(COURSE_HISTORY_KEY);
}

async function parseAndStoreTrackerText(text, url, reportUrl) {
    const save = (values) => chrome.storage.local.set({
        thr_tracker_error: '',
        thr_tracker_updated_at: Date.now(),
        ...values,
    });
    await save({ thr_tracker_status: 'parsing' });

    try {
        if (/H_WHAT_IF/i.test(url || '')) throw new Error('This is a What-If report. Sync from your own Tar Heel Tracker instead.');
        const parseResult = parseTrackerPageData(text);
        const closed = [...new Set(parseResult.closedSections)];
        if (closed.length) {
            throw new Error(`Some unmet sections are closed (${closed.slice(0, 3).join(', ')}${closed.length > 3 ? '…' : ''}). Click Expand Lines on the tracker, then sync again.`);
        }

        const trackerContext = await buildTrackerContext(parseResult);
        const requirements = enrichRequirementsWithProgramMatches(parseResult.requirements, trackerContext);
        if (!requirements.length) {
            if (/\bNOT SATISFIED\b/i.test(text)) {
                throw new Error('Tracker page loaded, but requirement details were not expanded enough to sync.');
            }
            const summary = text.match(/\b(\d+)\s+of\s+(\d+)\s+Requirements Satisfied\b/i);
            const allSatisfied = (summary && summary[1] === summary[2]) || /\bComplete\s+100%/i.test(text);
            if (!allSatisfied) throw new Error('Tar Heel Tracker page is still loading.');
        }

        const syncedAt = Date.now();
        await queueOfficialCourses(requirements, reportUrl, syncedAt);
        await save({
            thr_missing_requirements: requirements,
            thr_tracker_context: trackerContext,
            thr_tracker_status: requirements.length ? 'parsed' : 'all_satisfied',
            thr_tracker_synced_at: syncedAt,
        });
        saveCourseHistory(reportUrl).finally(readOfficialCourses);
        return requirements;
    } catch (error) {
        await save({ thr_tracker_status: 'error', thr_tracker_error: error?.message || String(error) });
        throw error;
    }
}

/* ── Message listener ── */

// ConnectCarolina asks its portal for the icon font without the student's sign-in, gets a login page
// back, and shows icon names ("home", "school") instead. Fetched from here, the sign-in is included.
const ICON_FONT_URL = 'https://pa.cc.unc.edu/paprd/images/H_FONT_MATERIAL_ICONS.wof';
const ICON_FONT_KEY = 'thr_icon_font';
const FONT_SIGNATURES = ['wOF2', 'wOFF', 'OTTO', '\x00\x01\x00\x00'];

async function getIconFont() {
    const saved = (await chrome.storage.local.get(ICON_FONT_KEY))[ICON_FONT_KEY];
    if (saved) return saved;
    const response = await fetch(ICON_FONT_URL, { credentials: 'include', signal: AbortSignal.timeout(15000) });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!response.ok || !FONT_SIGNATURES.includes(String.fromCharCode(...bytes.subarray(0, 4)))) return null;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const font = btoa(binary);
    await chrome.storage.local.set({ [ICON_FONT_KEY]: font });
    return font;
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    // Lets the welcome window greet new students and tell existing ones what changed.
    chrome.runtime.onInstalled.addListener(({ reason }) => {
        if (reason !== 'install') return;
        chrome.storage.local.set({ thr_first_version: chrome.runtime.getManifest().version.split('.').slice(0, 2).join('.') });
    });

    // Pick up where a stopped worker or a section check left off.
    readOfficialCourses();
    chrome.storage.onChanged.addListener((changes) => {
        if (changes[SECTION_CHECK_KEY] && !changes[SECTION_CHECK_KEY].newValue) readOfficialCourses();
    });

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.type === 'PARSE_TRACKER_TEXT' && request.text) {
            parseAndStoreTrackerText(request.text, request.url || sender?.tab?.url || '', request.reportUrl)
                .then(requirements => {
                    sendResponse({ success: true, count: requirements.length });
                })
                .catch(err => {
                    console.error('[TarHeelRatings] Tracker text parse error:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;
        }

        if (request.type === 'GET_ICON_FONT') {
            getIconFont().then((font) => sendResponse({ font }), () => sendResponse({ font: null }));
            return true;
        }

        if (request.professorName) {
            queryRMP(request.professorName)
                .then(data => {
                    if (data) {
                        sendResponse({ success: true, data });
                    } else {
                        sendResponse({ success: false, error: "Not found" });
                    }
                })
                .catch(err => {
                    console.warn('[TarHeelRatings] RMP lookup failed:', err.message);
                    sendResponse({ success: false, unavailable: true, error: err.message });
                });
            return true;
        }
    });
}
