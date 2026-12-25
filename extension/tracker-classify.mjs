/* ── Shared Tar Heel Tracker requirement classifier ──
 *
 * Source of truth for how a single unmet requirement is understood, shared by:
 *   - scripts/test-tracker-pipeline.mjs (offline regression harness)
 *   - extension/reskin.js (Class Search sidebar, via dynamic import of tracker-resolve.mjs)
 *
 * This module is intentionally PURE: no chrome APIs, no DOM, no fetch. It classifies
 * requirements by their *title shape* so behaviour is major-agnostic. The concrete
 * Class Search action (course lists, program matching, etc.) lives in tracker-resolve.mjs.
 *
 * Kinds returned by classifyRequirement():
 *   ignore_noise  – informational/attribution lines that should never become a card
 *   gen_ed        – IDEA focus-capacity / high-impact curriculum requirements
 *   constraint    – non-searchable rules (residency hours, GPA, course checks, CLE)
 *   course_code   – a single explicit course, e.g. "STOR 455"
 *   or_choice     – "A or B (or C…)" list of explicit courses
 *   level_rule    – course-number rules, e.g. "One STOR course at the 500 level"
 *   program_group – electives / subfield / named program group titles
 *   lookup        – no program context; fall back to the global requirement lookup
 */

/* Curriculum map: tracker focus-capacity titles → ConnectCarolina IDEA dropdown values.
 * This is shared across ALL students (a curriculum map, not per-major data).
 * Keep in sync with GEN_ED_VALUE_MAP in extension/reskin.js, which performs the
 * live IDEA autofill at search time. */
export const GEN_ED_VALUE_MAP = {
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
    'Triple-I': ['Ideas, Information and Inquiry', 'Ideas, Information, and Inquiry'],
};

/* Curriculum map: multi-path gen-ed requirements → choice buttons. Shared for all students. */
export const REQUIREMENT_OPTION_MAP = {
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

/* Titles that are pure noise: attribution/informational lines that slip past the parser. */
const NOISE_TITLE_PATTERNS = [
    /:\s*FC-[A-Z]+$/i,
    /^Required Major Courses Fulfilling General Education/i,
    /^Courses? Taken\b/i,
    /^In-?Progress\b/i,
    /^Overall Requirement\b/i,
];

/* Non-searchable constraints: kept as informational (disabled) cards, never fake courses. */
const CONSTRAINT_TITLE_PATTERNS = [
    /^Course Check:/i,
    /\bCourse Checks$/i,
    /\bhours?\b[^.]*\bunc(?:-?ch)?\b/i,
    /\bunc(?:-?ch)?\b[^.]*\bhours?\b/i,
    /^(?:nine|eight|seven|six|five|four|three|twelve|fifteen|eighteen|twenty|\d+)\s+hours\b/i,
    /\bgpa\b/i,
    /\bgrade point average\b/i,
    /^Campus Life Experience$/i,
    /\bresiden(?:ce|cy)\b/i,
    /^Minimum (?:Degree|Cumulative|of)\b/i,
    /\bminimum of \d+ (?:credit|hour)/i,
];

const SUBJECT_TOKEN_STOPWORDS = new Set([
    'AND', 'OR', 'ALL', 'ANY', 'ONE', 'TWO', 'NOTE', 'FROM', 'WITH', 'MUST', 'THE', 'FOR',
    'NOT', 'BUT', 'OF', 'IN', 'AT', 'ON', 'TO', 'AN', 'A', 'IP', 'GPA', 'UNC', 'CH',
]);

export function normalizeText(text) {
    return String(text || '')
        .replace(/\u00a0/g, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
}

export function stripRequirementPrefix(title) {
    return normalizeText(title)
        .replace(/^(?:Course Check:|Subfield Check:)\s*/i, '')
        .trim();
}

function normalizeLoose(text) {
    return normalizeText(text).toLowerCase();
}

export function isNoiseTitle(title) {
    const normalized = normalizeText(title);
    if (!normalized) return true;
    return NOISE_TITLE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isConstraintTitle(title) {
    const normalized = normalizeText(title);
    if (!normalized) return false;
    return CONSTRAINT_TITLE_PATTERNS.some((pattern) => pattern.test(normalized));
}

/* Returns the ConnectCarolina IDEA dropdown values for a gen-ed focus capacity, or []. */
export function findGenEdValues(title, { exact = false } = {}) {
    const normalized = normalizeLoose(title);
    if (!normalized) return [];

    for (const [key, values] of Object.entries(GEN_ED_VALUE_MAP)) {
        const normalizedKey = normalizeLoose(key);
        if (exact && !normalized.startsWith(normalizedKey)) continue;
        if (normalized === normalizedKey || normalized.includes(normalizedKey) || normalizedKey.includes(normalized)) {
            return Array.isArray(values) ? values : [values];
        }
    }
    return [];
}

/* Returns the curriculum choice config (e.g. High Impact) for a title, or null. */
export function findRequirementOptionConfig(title) {
    const normalized = normalizeLoose(title);
    if (!normalized) return null;
    for (const [key, config] of Object.entries(REQUIREMENT_OPTION_MAP)) {
        const normalizedKey = normalizeLoose(key);
        if (normalized.includes(normalizedKey) || normalizedKey.includes(normalized)) {
            return config;
        }
    }
    return null;
}

/* "STOR 455" → { subject:'STOR', catalog:'455' }, else null. */
export function extractStandaloneCourse(title) {
    const match = normalizeText(title).match(/^([A-Za-z]{2,5})\s+(\d{1,4}[A-Za-z]?)$/);
    if (!match) return null;
    return { subject: match[1].toUpperCase(), catalog: match[2].toUpperCase() };
}

/* "STOR 320 or STOR 520" → ['STOR 320','STOR 520'], else []. */
export function extractOrChoiceCourses(title) {
    const normalized = normalizeText(title);
    if (!/^([A-Za-z]{2,5}\s+\d{1,4}[A-Za-z]?)(\s+or\s+[A-Za-z]{2,5}\s+\d{1,4}[A-Za-z]?)+$/i.test(normalized)) {
        return [];
    }
    return [...normalized.matchAll(/([A-Za-z]{2,5})\s+(\d{1,4}[A-Za-z]?)/g)]
        .map((match) => `${match[1].toUpperCase()} ${match[2].toUpperCase()}`);
}

/*
 * Every course a title spells out: "PHYS 114 or 118", "CHEM 102 and 102L",
 * "One of COMP 110, 116, or BIOL 222", "Critical Approaches (MUSC 270, 271 and 351)".
 */
export function extractListedCourses(title) {
    const courses = [];
    let subject = '';
    for (const [, code, number] of normalizeText(title).matchAll(/(?:\b([A-Z]{3,4})\s+|(?:,|\/|&|\bor\b|\band\b)\s*)(\d{2,3}[A-Z]?)\b/g)) {
        subject = code || subject;
        if (subject) courses.push(`${subject} ${number}`);
    }
    // "Any GEOG 300, 400, or 500 course" is about levels.
    return courses.every((course) => /00$/.test(course)) ? [] : [...new Set(courses)];
}

/* Explicit department codes in a title (uppercase tokens minus common words). */
export function extractExplicitSubjectCodes(title) {
    const matches = normalizeText(title).match(/\b[A-Z]{2,5}\b/g) || [];
    const seen = new Set();
    const subjects = [];
    matches.forEach((token) => {
        const upper = token.toUpperCase();
        if (SUBJECT_TOKEN_STOPWORDS.has(upper) || seen.has(upper)) return;
        seen.add(upper);
        subjects.push(upper);
    });
    return subjects;
}

/*
 * Detects course-number rules that ConnectCarolina cannot filter directly.
 * Returns { summary, label } describing the rule, or null.
 * Universal: keyed off numbering language, not any specific subject or major.
 */
export function parseLevelRule(title) {
    const normalized = normalizeLoose(title);
    if (!normalized) return null;

    const hasNumber = /\d{2,4}/.test(normalized);
    const hasDigitRule = /second digit|last two digits/.test(normalized);
    const hasStructuredCue = /\b(numbered|above|below|higher|lower|between|through|beyond|under|over|level)\b|[<>]/.test(normalized);
    if (!hasStructuredCue || (!hasNumber && !hasDigitRule)) return null;

    let match = normalized.match(/\bnumbered\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\s*(?:-|–|—|and|to|through)\s*(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
    if (match) return { summary: `numbered ${match[1]}-${match[2]}`, label: `${match[1]}-${match[2]}` };

    match = normalized.match(/\b(?:between|from)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\s*(?:-|and|to|through)\s*(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
    if (match) return { summary: `numbered ${match[1]}-${match[2]}`, label: `${match[1]}-${match[2]}` };

    match = normalized.match(/\b(?:at\s+or\s+above|above|over|higher\s+than)\s+the\s+(\d{2,4})\s+level\b/);
    if (match) return { summary: `at or above the ${match[1]} level`, label: `${match[1]}+` };

    match = normalized.match(/\bat the\s+(\d{2,4})\s+level\s+or\s+(?:above|higher)\b/);
    if (match) return { summary: `at or above the ${match[1]} level`, label: `${match[1]}+` };

    match = normalized.match(/\b(\d{2,4})-level\s+or\s+(?:above|higher)\b/);
    if (match) return { summary: `at or above the ${match[1]} level`, label: `${match[1]}+` };

    match = normalized.match(/\b(?:numbered\s+)?(?:above|over|higher than)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
    if (match) return { summary: `numbered above ${match[1]}`, label: `${match[1]}+` };

    match = normalized.match(/\b(?:numbered\s+)?(?:below|under|lower than)\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
    if (match) return { summary: `numbered below ${match[1]}`, label: `<${match[1]}` };

    match = normalized.match(/\b(?:numbered\s+)?(\d{2,4})\s*(?:or|and)\s*(?:above|higher)\b/);
    if (match) return { summary: `numbered ${match[1]} or above`, label: `${match[1]}+` };

    match = normalized.match(/\b(?:numbered\s+)?(\d{2,4})\s*(?:or|and)\s*(?:below|lower)\b/);
    if (match) return { summary: `numbered ${match[1]} or below`, label: `<${match[1]}` };

    match = normalized.match(/\bbeyond\s+(?:[a-z]{2,5}\s*)?(\d{2,4})\b/);
    if (match) return { summary: `numbered above ${match[1]}`, label: `${match[1]}+` };

    match = normalized.match(/\bat the\s+(\d{2,4})\s+level\b/);
    if (match) return { summary: `at the ${match[1]} level`, label: `${match[1]}` };

    match = normalized.match(/\b(\d{2,4})-level\b/);
    if (match) return { summary: `at the ${match[1]} level`, label: `${match[1]}` };

    match = normalized.match(/(?:^|[^\w])<\s*(\d{2,4})\b/);
    if (match) return { summary: `numbered below ${match[1]}`, label: `<${match[1]}` };

    match = normalized.match(/(?:^|[^\w])>\s*(\d{2,4})\b/);
    if (match) return { summary: `numbered above ${match[1]}`, label: `${match[1]}+` };

    if (/second digit/.test(normalized)) return { summary: 'the numbered-course rule', label: 'numbering' };
    if (/last two digits/.test(normalized)) return { summary: 'the last-two-digits rule', label: 'numbering' };

    return null;
}

/*
 * Classify a single requirement by title shape. Program context (programLabel /
 * programSlug) is used only to distinguish program-scoped rows from general rows.
 */
export function classifyRequirement(requirement) {
    const rawTitle = normalizeText(requirement?.title || '');
    const searchTitle = stripRequirementPrefix(rawTitle) || rawTitle;

    if (!rawTitle || isNoiseTitle(rawTitle) || isNoiseTitle(searchTitle)) {
        return { kind: 'ignore_noise', rawTitle, searchTitle };
    }

    // Inside a major, "interdisciplinary perspectives" is not the gen-ed of that name.
    const match = { exact: !!requirement?.programLabel };
    const genEdValues = findGenEdValues(rawTitle, match).length ? findGenEdValues(rawTitle, match) : findGenEdValues(searchTitle, match);
    if (genEdValues.length) {
        return { kind: 'gen_ed', rawTitle, searchTitle, genEdValues };
    }

    const optionConfig = findRequirementOptionConfig(rawTitle);
    if (optionConfig?.options?.length) {
        return { kind: 'gen_ed', rawTitle, searchTitle, optionConfig };
    }

    // Constraints checked against the raw title so "Course Check:" prefixes are honoured,
    // but only for rows that are not a single explicit course.
    if (!extractStandaloneCourse(searchTitle) && isConstraintTitle(rawTitle)) {
        return { kind: 'constraint', rawTitle, searchTitle };
    }

    const standalone = extractStandaloneCourse(searchTitle);
    if (standalone) {
        return { kind: 'course_code', rawTitle, searchTitle, course: standalone };
    }

    const orCourses = extractOrChoiceCourses(searchTitle);
    if (orCourses.length) {
        return { kind: 'or_choice', rawTitle, searchTitle, courses: orCourses };
    }

    const levelRule = parseLevelRule(rawTitle) || parseLevelRule(searchTitle);
    if (levelRule) {
        return {
            kind: 'level_rule',
            rawTitle,
            searchTitle,
            rule: levelRule,
            subjects: extractExplicitSubjectCodes(rawTitle),
        };
    }

    const listed = extractListedCourses(searchTitle);
    if (listed.length) {
        return { kind: 'or_choice', rawTitle, searchTitle, courses: listed };
    }

    if (requirement?.programLabel) {
        return {
            kind: 'program_group',
            rawTitle,
            searchTitle,
            hasSlug: !!requirement?.programSlug,
        };
    }

    return { kind: 'lookup', rawTitle, searchTitle };
}
