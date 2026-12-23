import { parseTrackerPageData, normalizeTrackerPageTitle, normalizeSearchScopeKind } from './tracker-parser.mjs';

const CACHE_DURATION = 3 * 24 * 60 * 60 * 1000; // 3 day cache
const CACHE_SIZE = 100;
const CACHE_VERSION = 'v5'; // bumped: v4 could hold another professor's rating or a failed lookup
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

function normalizeProgramMatchText(text) {
    return normalizeTrackerPageTitle(text)
        .toLowerCase()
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
        .filter((token) => token && token.length > 1 && !PROGRAM_MATCH_STOP_WORDS.has(token));
}

const PROGRAM_MATCH_STOP_WORDS = new Set([
    'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with',
    'major', 'minor', 'program',
]);
let programIndexPromise = null;
let programIndexData = null;

const PROGRAM_DEGREE_TOKENS = new Set(['bs', 'ba', 'bfa', 'bsph', 'baed', 'bmus', 'ab', 'bsba', 'bsn', 'bsbme']);

// Normalized program label with trailing degree designators (BS/BA/…) dropped.
function programLabelStem(label) {
    return tokenizeProgramMatchText(label)
        .filter((token) => !PROGRAM_DEGREE_TOKENS.has(token))
        .join(' ')
        .trim();
}

function getProgramKindsForMatching(kind) {
    const normalized = normalizeSearchScopeKind(kind);
    if (!normalized) return [];
    if (normalized === 'additional') {
        return ['track', 'concentration', 'certificate', 'program', 'major', 'minor'];
    }
    return [normalized];
}

function scoreProgramMatch(label, program) {
    const normalizedLabel = normalizeProgramMatchText(label);
    const aliases = Array.isArray(program?.normalizedAliases) && program.normalizedAliases.length
        ? program.normalizedAliases.map((alias) => normalizeProgramMatchText(alias)).filter(Boolean)
        : [program?.title, program?.pageTitle].map(normalizeProgramMatchText).filter(Boolean);

    if (!normalizedLabel || !aliases.length) return 0;
    if (aliases.includes(normalizedLabel)) return 100;
    if (aliases.some((alias) => alias.includes(normalizedLabel) || normalizedLabel.includes(alias))) return 88;

    const labelTokens = tokenizeProgramMatchText(normalizedLabel);
    if (!labelTokens.length) return 0;

    let bestScore = 0;
    for (const alias of aliases) {
        const aliasTokens = tokenizeProgramMatchText(alias);
        if (!aliasTokens.length) continue;

        const overlapCount = labelTokens.filter((token) => aliasTokens.includes(token)).length;
        if (overlapCount === 0) continue;

        const tokenScore = Math.round((overlapCount / Math.max(labelTokens.length, aliasTokens.length)) * 78);
        if (tokenScore > bestScore) {
            bestScore = tokenScore;
        }
    }

    return bestScore;
}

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

async function matchTrackerPrograms(context) {
    const programIndex = await loadProgramIndexData();
    const programsBySlug = programIndex?.programs || {};
    const candidates = Object.values(programsBySlug);

    const matched = (Array.isArray(context?.activePrograms) ? context.activePrograms : []).map((trackerProgram) => {
        const candidateKinds = getProgramKindsForMatching(trackerProgram.kind);
        const scopedCandidates = candidates.filter((candidate) => candidateKinds.includes(candidate.kind));
        let bestMatch = null;
        let bestScore = 0;
        let secondScore = 0;

        scopedCandidates.forEach((candidate) => {
            const score = scoreProgramMatch(trackerProgram.label, candidate);
            if (score > bestScore) {
                secondScore = bestScore;
                bestScore = score;
                bestMatch = candidate;
            } else if (score > secondScore) {
                secondScore = score;
            }
        });

        const confident = !!bestMatch && bestScore >= 72 && (bestScore >= 96 || (bestScore - secondScore) >= 8);
        return {
            ...trackerProgram,
            matched: confident,
            programSlug: confident ? bestMatch.slug : '',
            programTitle: confident ? bestMatch.title : '',
            programKind: confident ? bestMatch.kind : '',
            matchScore: confident ? bestScore : 0,
        };
    });

    // Rebind "additional" declarations onto an already-matched non-additional plan
    // sharing the same label stem, so e.g. "Additional: Statistics and Analytics"
    // binds to an active Statistics major rather than a same-named minor.
    // Keep in sync with matchTrackerPrograms in extension/tracker-resolve.mjs.
    matched.forEach((program) => {
        if (normalizeSearchScopeKind(program.kind) !== 'additional') return;
        const stem = programLabelStem(program.label);
        if (!stem) return;

        const twin = matched.find((other) =>
            other !== program &&
            other.matched &&
            normalizeSearchScopeKind(other.kind) !== 'additional' &&
            programLabelStem(other.label) === stem
        );
        if (!twin) return;
        if (program.matched && program.programSlug === twin.programSlug) return;

        program.matched = true;
        program.programSlug = twin.programSlug;
        program.programTitle = twin.programTitle;
        program.programKind = twin.programKind;
        program.matchScore = twin.matchScore;
    });

    return matched;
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
    const matchedPrograms = await matchTrackerPrograms(parseResult?.context || {});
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

    // First name: initials compare by letter, otherwise one must start the other
    // or both must be forms of the same name.
    const searchFirst = searchTokens[0].replace(/\./g, '');
    const rmpFirstWord = rmpFirst.split(/\s+/)[0].replace(/\./g, '');
    if (!searchFirst || !rmpFirstWord) return false;
    if (searchFirst.length <= 2 || rmpFirstWord.length <= 2) return searchFirst[0] === rmpFirstWord[0];
    return rmpFirstWord.startsWith(searchFirst) || searchFirst.startsWith(rmpFirstWord) ||
        NICKNAMES.some((group) => group.includes(searchFirst) && group.includes(rmpFirstWord));
}

const NICKNAMES = [
    ['william', 'bill', 'billy', 'will', 'liam'], ['robert', 'bob', 'bobby', 'rob'], ['richard', 'rick', 'dick', 'rich'],
    ['james', 'jim', 'jimmy', 'jamie'], ['john', 'jack', 'johnny'], ['michael', 'mike'], ['thomas', 'tom'],
    ['joseph', 'joe'], ['charles', 'charlie', 'chuck'], ['edward', 'ed', 'eddie', 'ted'], ['anthony', 'tony'],
    ['elizabeth', 'liz', 'beth', 'betsy', 'eliza'], ['katherine', 'catherine', 'kathryn', 'kate', 'katie', 'kathy', 'cathy'],
    ['margaret', 'maggie', 'meg', 'peggy'], ['jennifer', 'jen', 'jenny'], ['rebecca', 'becky'], ['patricia', 'pat', 'patty', 'tricia'],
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

    // Only accept someone whose name matches, and prefer the most-rated profile.
    const match = professors
        .map((edge) => edge.node)
        .filter((node) => namesMatch(resolvedName, node.firstName, node.lastName))
        .sort((a, b) => b.numRatings - a.numRatings)[0] || null;
    if (match) match.lastRating = match.ratings?.edges?.[0]?.node?.date || null;

    await maintainCacheSize();
    await chrome.storage.local.set({ [cacheKey]: { data: match, timestamp: Date.now() } });
    return match;
}

// The last good list stays in storage until a new sync succeeds.
async function parseAndStoreTrackerText(text, url) {
    const save = (values) => chrome.storage.local.set({
        thr_tracker_error: '',
        thr_tracker_source_url: url || '',
        thr_tracker_updated_at: Date.now(),
        ...values,
    });
    await save({ thr_tracker_status: 'parsing' });

    try {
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

        await save({
            thr_missing_requirements: requirements,
            thr_tracker_context: trackerContext,
            thr_tracker_status: requirements.length ? 'parsed' : 'all_satisfied',
            thr_tracker_synced_at: Date.now(),
        });
        return requirements;
    } catch (error) {
        await save({ thr_tracker_status: 'error', thr_tracker_error: error?.message || String(error) });
        throw error;
    }
}

/* ── Message listener ── */

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.type === 'PARSE_TRACKER_TEXT' && request.text) {
            parseAndStoreTrackerText(request.text, request.url || sender?.tab?.url || '')
                .then(requirements => {
                    sendResponse({ success: true, count: requirements.length });
                })
                .catch(err => {
                    console.error('[TarHeelRatings] Tracker text parse error:', err);
                    sendResponse({ success: false, error: err.message });
                });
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
