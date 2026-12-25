#!/usr/bin/env node
// Offline tests for extension/schedule-conflict.mjs
// Run: node scripts/test-schedule-conflict.mjs

import {
    parseDayCodes,
    parseTimeToMinutes,
    minutesToLabel,
    normalizeMeeting,
    meetingsOverlap,
    hasConflict,
    sectionFits,
    sectionComponent,
    annotateSectionFits,
    classifySections,
    extractLabelFreeMeetings,
} from '../extension/schedule-conflict.mjs';

let passed = 0;
let failed = 0;

function eq(actual, expected, label) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a === e) {
        passed++;
    } else {
        failed++;
        console.error(`FAIL ${label}\n  expected ${e}\n  got      ${a}`);
    }
}

// Day parsing
eq(parseDayCodes('WeFr'), ['We', 'Fr'], 'parseDayCodes WeFr');
eq(parseDayCodes('MoWeFr'), ['Mo', 'We', 'Fr'], 'parseDayCodes MoWeFr');
eq(parseDayCodes('TuTh'), ['Tu', 'Th'], 'parseDayCodes TuTh');
eq(parseDayCodes('Tuesday Thursday'), ['Tu', 'Th'], 'parseDayCodes full names');
eq(parseDayCodes('MoWeFrMonday Friday'), ['Mo', 'We', 'Fr'], 'parseDayCodes mixed dedupe');
eq(parseDayCodes(''), [], 'parseDayCodes empty');

// Time parsing
eq(parseTimeToMinutes('3:35 pm'), 15 * 60 + 35, 'time 3:35 pm');
eq(parseTimeToMinutes('10:00 AM'), 600, 'time 10:00 AM');
eq(parseTimeToMinutes('12:00 pm'), 720, 'time noon');
eq(parseTimeToMinutes('12:15 am'), 15, 'time after midnight');
eq(parseTimeToMinutes('3:35pm'), 935, 'time no space');
eq(parseTimeToMinutes('TBA'), null, 'time TBA');
eq(minutesToLabel(935), '3:35 pm', 'label 935');
eq(minutesToLabel(600), '10:00 am', 'label 600');

// normalizeMeeting fills a default end when only start is present
eq(normalizeMeeting({ days: 'MoWe', start: '9:00 am' }), { days: ['Mo', 'We'], startMin: 540, endMin: 615 }, 'normalize default end');
eq(normalizeMeeting({ days: 'TBA', start: '9:00 am' }), null, 'normalize no days -> null');

// Overlap
const a = { days: 'MoWeFr', start: '9:00 am', end: '9:50 am' };
const b = { days: 'MoWeFr', start: '9:30 am', end: '10:20 am' };
const c = { days: 'TuTh', start: '9:00 am', end: '10:15 am' };
const d = { days: 'MoWeFr', start: '10:00 am', end: '10:50 am' };
eq(meetingsOverlap(a, b), true, 'overlap same day time overlap');
eq(meetingsOverlap(a, c), false, 'no overlap different days');
eq(meetingsOverlap(a, d), false, 'no overlap adjacent times');

// hasConflict / sectionFits
eq(hasConflict([a], [c, d]), false, 'no conflict vs busy');
eq(hasConflict([a], [b]), true, 'conflict vs busy');
eq(sectionFits([a], [c, d]), true, 'section fits');

// classifySections
const busy = [{ days: 'MoWeFr', start: '9:00 am', end: '9:50 am' }];
eq(classifySections([], busy), 'empty', 'classify empty');
eq(classifySections([{ meetings: [c] }], busy), 'fits', 'classify fits (different days)');
eq(classifySections([{ meetings: [b] }], busy), 'conflict', 'classify all conflict');
eq(
    classifySections([{ meetings: [b], isOpen: false }, { meetings: [c], isOpen: true }], busy, { openOnly: true }),
    'fits',
    'classify openOnly keeps open non-conflicting'
);
eq(
    classifySections([{ meetings: [c], isOpen: false }], busy, { openOnly: true }),
    'full',
    'classify openOnly with nothing open -> full'
);

// Multi-section: any one lecture that fits => green
eq(
    classifySections([
        { section: '001-LEC', meetings: [b], isOpen: true },
        { section: '002-LEC', meetings: [c], isOpen: true },
    ], busy),
    'fits',
    'multi LEC: one fitting section => fits'
);

// Lecture + recitation: both roles must have a fitting open section
eq(sectionComponent('001-LEC'), 'LEC', 'component LEC');
eq(sectionComponent('600-REC'), 'REC', 'component REC');
eq(sectionComponent({ section: '401-LAB' }), 'LAB', 'component LAB');

eq(
    classifySections([
        { section: '001-LEC', meetings: [c], isOpen: true },
        { section: '600-REC', meetings: [d], isOpen: true },
    ], busy),
    'fits',
    'LEC+REC both fit => fits'
);
eq(
    classifySections([
        { section: '001-LEC', meetings: [c], isOpen: true },
        { section: '600-REC', meetings: [b], isOpen: true },
    ], busy),
    'conflict',
    'LEC fits but REC conflicts => conflict'
);
eq(
    classifySections([
        { section: '001-LEC', meetings: [b], isOpen: true },
        { section: '002-LEC', meetings: [c], isOpen: true },
        { section: '600-REC', meetings: [d], isOpen: true },
    ], busy),
    'fits',
    'one LEC + one REC fit => fits'
);
eq(
    classifySections([
        { section: '001-LEC', meetings: [c], isOpen: true },
        { section: '600-REC', meetings: [b], isOpen: false },
        { section: '601-REC', meetings: [d], isOpen: true },
    ], busy, { openOnly: true }),
    'fits',
    'openOnly ignores closed REC, uses open REC that fits'
);

const annotated = annotateSectionFits([
    { section: '001-LEC', classNbr: '1', meetings: [c], isOpen: true },
    { section: '002-LEC', classNbr: '2', meetings: [b], isOpen: true },
    { section: '003-LEC', classNbr: '3', meetings: [c], isOpen: false },
], busy, { openOnly: true });
eq(annotated.map((s) => [s.classNbr, s.fits, s.conflict, s.closed]), [
    ['1', true, false, false],
    ['2', false, true, false],
    ['3', false, false, true],
], 'annotateSectionFits markers');

// Label-free Class Search list columns (COMP 421 screenshot shape)
eq(
    extractLabelFreeMeetings('001 LEC (4235) MoWe 11:15 am 12:30 pm Sitterson Hall Benjamin Berg'),
    [{ daysRaw: 'MoWe', start: '11:15 am', end: '12:30 pm' }],
    'label-free MoWe + two times'
);
eq(
    extractLabelFreeMeetings('TuTh 9:00 am 10:15 am'),
    [{ daysRaw: 'TuTh', start: '9:00 am', end: '10:15 am' }],
    'label-free TuTh'
);
eq(extractLabelFreeMeetings('No meeting pattern here'), [], 'label-free empty');
eq(extractLabelFreeMeetings('Open 16/45 Sitterson Hall'), [], 'label-free no days/times');

// One-section course: any fitting LEC => fits (COMP 421 case)
eq(
    classifySections([
        { section: '001-LEC', meetings: [{ days: 'MoWe', start: '11:15 am', end: '12:30 pm' }], isOpen: true },
    ], [{ days: 'TuTh', start: '11:15 am', end: '12:30 pm' }]),
    'fits',
    'single LEC different day => fits'
);
eq(
    classifySections([
        { section: '001-LEC', meetings: [{ days: 'MoWe', start: '11:15 am', end: '12:30 pm' }], isOpen: true },
    ], [{ days: 'MoWe', start: '11:00 am', end: '12:00 pm' }]),
    'conflict',
    'single LEC overlapping busy => conflict'
);

const tba = annotateSectionFits([{ meetings: [{ days: 'TBA', start: '-', end: '-' }], isOpen: true }, { meetings: [], isOpen: true }], [{ days: 'MoWe', start: '11:00 am', end: '12:00 pm' }]);
eq(tba.map((s) => [s.noTime, s.fits, s.conflict]), [[true, false, false], [true, false, false]], 'no set time is neither fit nor conflict');

const at = (section, start, end, extra = {}) => ({ section, isOpen: true, meetings: [{ days: 'TuTh', start, end }], ...extra });
const open = { openOnly: true, code: 'STOR 455' };
eq(classifySections([at('001-LEC', '9:00 am', '9:50 am', { isOpen: false }), at('600-REC', '1:00 pm', '1:50 pm')], [], open), 'full', 'full lecture with an open recitation is full');
eq(classifySections([at('001-LEC', '9:00 am', '9:50 am'), at('600-REC', '1:00 pm', '1:50 pm', { isOpen: false })], [], open), 'full', 'open lecture with full recitations is full');
eq(classifySections([at('001-LEC', '', '')], [], open), 'notime', 'only an untimed section is not a fit');
const mine = [{ code: 'STOR 455', section: '001-LEC', classNbr: '1', days: 'TuTh', start: '9:00 am', end: '9:50 am' }];
eq(classifySections([at('002-LEC', '9:00 am', '9:50 am')], mine, open), 'fits', 'swapping to another lecture is not a conflict');
eq(classifySections([at('600-REC', '9:00 am', '9:50 am')], mine, open), 'conflict', 'a recitation still conflicts with its own lecture');
eq(classifySections([at('001-LEC', '9:00 am', '9:50 am')], mine, { openOnly: true, code: 'STOR 455H' }), 'conflict', '455H is a different course from 455');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
