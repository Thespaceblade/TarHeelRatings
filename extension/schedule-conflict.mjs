// Pure, dependency-free helpers for parsing meeting times and detecting
// schedule conflicts. Imported dynamically by reskin.js and unit-tested
// offline via scripts/test-schedule-conflict.mjs.

export const DAY_CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const FULL_DAY_TO_CODE = {
    monday: 'Mo',
    tuesday: 'Tu',
    wednesday: 'We',
    thursday: 'Th',
    friday: 'Fr',
    saturday: 'Sa',
    sunday: 'Su',
};

const DAY_LABELS = {
    Mo: 'Mon',
    Tu: 'Tue',
    We: 'Wed',
    Th: 'Thu',
    Fr: 'Fri',
    Sa: 'Sat',
    Su: 'Sun',
};

export function dayLabel(code) {
    return DAY_LABELS[code] || code;
}

// "WeFr" -> ['We','Fr']; "MoWeFr" -> ['Mo','We','Fr'];
// "Tuesday Thursday" -> ['Tu','Th']; "TuTh" -> ['Tu','Th'].
export function parseDayCodes(raw) {
    if (!raw) return [];
    let text = String(raw);

    const found = [];
    const pushUnique = (code) => {
        if (code && !found.includes(code)) found.push(code);
    };

    // Full names first, then strip them out so leftover codes can scan cleanly.
    Object.keys(FULL_DAY_TO_CODE).forEach((name) => {
        const re = new RegExp(name, 'gi');
        if (re.test(text)) {
            pushUnique(FULL_DAY_TO_CODE[name]);
            text = text.replace(re, ' ');
        }
    });

    // Two-letter PeopleSoft codes.
    const codeOrder = { MO: 'Mo', TU: 'Tu', WE: 'We', TH: 'Th', FR: 'Fr', SA: 'Sa', SU: 'Su' };
    const compact = text.replace(/[^A-Za-z]/g, '');
    let i = 0;
    while (i < compact.length - 1) {
        const two = compact.substring(i, i + 2).toUpperCase();
        if (codeOrder[two]) {
            pushUnique(codeOrder[two]);
            i += 2;
        } else {
            i += 1;
        }
    }

    // Preserve canonical week order.
    return DAY_CODES.filter((code) => found.includes(code));
}

// "3:35 pm" -> 935; "10:00 AM" -> 600; "12:00 pm" -> 720; "12:15 am" -> 15.
// Returns null when unparseable / TBA.
export function parseTimeToMinutes(raw) {
    if (!raw) return null;
    const m = String(raw).trim().match(/(\d{1,2})\s*:\s*(\d{2})\s*([APap][Mm])?/);
    if (!m) return null;
    let hour = parseInt(m[1], 10);
    const minute = parseInt(m[2], 10);
    const meridiem = (m[3] || '').toLowerCase();
    if (Number.isNaN(hour) || Number.isNaN(minute)) return null;

    if (meridiem === 'pm' && hour !== 12) hour += 12;
    else if (meridiem === 'am' && hour === 12) hour = 0;

    return hour * 60 + minute;
}

export function minutesToLabel(minutes) {
    if (minutes == null) return 'TBA';
    const total = ((minutes % 1440) + 1440) % 1440;
    let hour = Math.floor(total / 60);
    const minute = total % 60;
    const meridiem = hour >= 12 ? 'pm' : 'am';
    hour = hour % 12;
    if (hour === 0) hour = 12;
    return `${hour}:${String(minute).padStart(2, '0')} ${meridiem}`;
}

// Normalize a loose meeting into { days:[codes], startMin, endMin } or null
// when it has no usable day/time footprint.
export function normalizeMeeting(meeting) {
    if (!meeting) return null;
    const days = Array.isArray(meeting.days)
        ? meeting.days.filter((d) => DAY_CODES.includes(d))
        : parseDayCodes(meeting.days ?? meeting.daysRaw ?? '');
    const startMin = meeting.startMin != null
        ? meeting.startMin
        : parseTimeToMinutes(meeting.start ?? meeting.startTime ?? '');
    let endMin = meeting.endMin != null
        ? meeting.endMin
        : parseTimeToMinutes(meeting.end ?? meeting.endTime ?? '');

    if (startMin != null && (endMin == null || endMin <= startMin)) {
        // Assume a 75-minute block when only a start is known.
        endMin = startMin + 75;
    }

    if (!days.length || startMin == null || endMin == null) return null;
    return { days, startMin, endMin };
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
}

export function meetingsOverlap(a, b) {
    const na = normalizeMeeting(a);
    const nb = normalizeMeeting(b);
    if (!na || !nb) return false;
    const sharedDay = na.days.some((d) => nb.days.includes(d));
    if (!sharedDay) return false;
    return intervalsOverlap(na.startMin, na.endMin, nb.startMin, nb.endMin);
}

// Does any candidate meeting conflict with any busy meeting?
export function hasConflict(candidateMeetings, busyMeetings) {
    const candidates = (Array.isArray(candidateMeetings) ? candidateMeetings : [candidateMeetings])
        .map(normalizeMeeting)
        .filter(Boolean);
    const busy = (Array.isArray(busyMeetings) ? busyMeetings : [busyMeetings])
        .map(normalizeMeeting)
        .filter(Boolean);
    if (!candidates.length || !busy.length) return false;
    return candidates.some((c) => busy.some((b) => meetingsOverlap(c, b)));
}

// A section fits when none of its meetings conflict with the busy set.
export function sectionFits(sectionMeetings, busyMeetings) {
    return !hasConflict(sectionMeetings, busyMeetings);
}

const courseKey = (code) => (String(code || '').toUpperCase().match(/([A-Z]{2,5})\s*(\d{2,3}[A-Z]?)/) || []).slice(1).join(' ');

// A class never conflicts with itself, or with another section it would replace.
// A lecture and its recitation do count against each other.
function busyForSection(section, busyMeetings, code) {
    const own = courseKey(code || section.code);
    return (Array.isArray(busyMeetings) ? busyMeetings : [busyMeetings]).filter((busy) => {
        if (!busy) return false;
        if (section.classNbr && String(busy.classNbr || '') === String(section.classNbr)) return false;
        if (!own || courseKey(busy.code) !== own) return true;
        return !!busy.section && sectionComponent(busy) !== sectionComponent(section);
    });
}

// Taken along with the lecture, not instead of it.
const SECONDARY_COMPONENTS = new Set(['REC', 'LAB', 'DIS', 'CLN', 'CLI']);

// "001-LEC" / "600-REC" → "LEC" / "REC". Defaults to LEC when unknown.
export function sectionComponent(section) {
    if (!section) return 'LEC';
    if (typeof section === 'string') {
        const m = section.match(/-([A-Za-z]{2,4})\b/);
        return m ? m[1].toUpperCase() : 'LEC';
    }
    if (section.component) return String(section.component).toUpperCase();
    const fromId = String(section.section || '').match(/-([A-Za-z]{2,4})\b/);
    return fromId ? fromId[1].toUpperCase() : 'LEC';
}

function isSecondaryComponent(comp) {
    return SECONDARY_COMPONENTS.has(String(comp || '').toUpperCase());
}

// Per-section fit flags for UI markers. Closed sections get fits:false, closed:true.
// Sections with no set time neither fit nor conflict; they get noTime:true.
export function annotateSectionFits(sections, busyMeetings, options = {}) {
    const openOnly = !!options.openOnly;
    return (Array.isArray(sections) ? sections : []).map((section) => {
        const closed = openOnly && section.isOpen === false;
        const meetings = section.meetings || section;
        const noTime = ![].concat(meetings).some(normalizeMeeting);
        const fits = !closed && !noTime && sectionFits(meetings, busyForSection(section, busyMeetings, options.code));
        return {
            ...section,
            component: sectionComponent(section),
            closed: !!closed,
            fits,
            noTime,
            conflict: !closed && !noTime && !fits,
        };
    });
}

// Bare Class Search list columns: "MoWe 11:15 am 12:30 pm" (no Days:/Start: labels).
export function extractLabelFreeMeetings(raw) {
    const text = String(raw || '');
    const dayTokens = [...text.matchAll(/\b((?:Mo|Tu|We|Th|Fr|Sa|Su){2,14})\b/gi)].map((m) => m[1]);
    const fullDayChunks = [...text.matchAll(/\b((?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))*)\b/gi)]
        .map((m) => m[1]);
    const daysRawList = dayTokens.length ? dayTokens : fullDayChunks;
    const times = [...text.matchAll(/\b(\d{1,2}:\d{2}\s*[AaPp][Mm])\b/g)].map((m) => m[1]);
    if (!daysRawList.length || times.length < 1) return [];

    const meetings = [];
    for (let i = 0; i < daysRawList.length; i++) {
        const start = times[i * 2] || times[0] || '';
        const end = times[i * 2 + 1] || times[1] || '';
        if (!start) continue;
        meetings.push({ daysRaw: daysRawList[i], start, end });
    }
    return meetings;
}

// Classify a list of sections for one course against a busy set (options.code names it).
// Returns 'empty' | 'full' | 'conflict' | 'notime' | 'fits'.
//
// Rules:
//   - Every required part must work: a lecture-type section, plus one of each REC / LAB / clinical
//   - openOnly: a part with nothing open makes the course 'full'
//   - Within a part, any ONE section that fits is enough; one with no set time is 'notime'
export function classifySections(sections, busyMeetings, options = {}) {
    const list = Array.isArray(sections) ? sections : [];
    if (!list.length) return 'empty';

    const parts = new Map();
    list.forEach((section) => {
        const comp = sectionComponent(section);
        const part = isSecondaryComponent(comp) ? comp : 'primary';
        if (!parts.has(part)) parts.set(part, []);
        parts.get(part).push(section);
    });

    const states = [...parts.values()].map((part) => {
        const open = annotateSectionFits(part, busyMeetings, options).filter((section) => !section.closed);
        if (!open.length) return 'full';
        if (open.some((section) => section.fits)) return 'fits';
        return open.some((section) => section.noTime) ? 'notime' : 'conflict';
    });
    return ['full', 'conflict', 'notime'].find((state) => states.includes(state)) || 'fits';
}
