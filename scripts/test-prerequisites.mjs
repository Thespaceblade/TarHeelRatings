#!/usr/bin/env node
// Checks the prerequisite collector on sample catalog markup, and the saved data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCourses } from './build-prerequisites.mjs';

const block = (code, about, field) => `<div class="courseblock"><span class="text detail-code big"><strong>${code}.</strong></span>` +
    `<div class="noindent"><p class="courseblockextra"> ${about}</p></div>` +
    (field ? `<div class="noindent"><span class="text detail-requisites x"><span class="label"><strong>Requisites: </strong></span>${field}</span></div>` : '') + '</div>';
const one = (...args) => parseCourses(block(...args))[0].text;

const link = (code, shown) => `<a href="/search/?P=${code}" title="${code}">${shown}</a>`;
assert.equal(one('COMP 1', 'About.', `Prerequisites, ${link('COMP 110', 'COMP&#160;110')} and ${link('MATH 231', 'MATH 231')} ; C or better.`), 'Prerequisites, COMP 110 and MATH 231; C or better');
assert.equal(one('COMP 2', 'Required preparation, a course in algorithms (e.g., COMP 550). Covers graphs.', ''), 'Required preparation, a course in algorithms (e.g., COMP 550)');
assert.equal(one('COMP 3', 'Required preparation, calculus.', 'Corequisite, COMP 2.'), 'Corequisite, COMP 2. Required preparation, calculus');
assert.equal(one('COMP 4', 'This is the prerequisite to later courses.', ''), '');
assert.equal(one('COMP 5', 'About.', 'Prerequisite, N/A.'), '');

const data = JSON.parse(fs.readFileSync(new URL('../extension/data/unc-prerequisites.json', import.meta.url), 'utf8'));
const entries = Object.entries(data.requisites);
assert.ok(entries.length > 2500, `only ${entries.length} courses have prerequisites`);
for (const [code, text] of entries) {
    assert.match(code, /^[A-Z]{3,4} \d{1,3}[A-Z]{0,2}$/);
    assert.ok(text.length > 8 && text.length < 600 && !/[<>]|&\w+;|\s{2}/.test(text), `${code}: ${text}`);
}
for (const code of ['COMP 210', 'STOR 455', 'NURS 484', 'BIOL 202', 'MUSC 163']) assert.ok(data.requisites[code], `${code} is missing`);
console.log(`Prerequisites: ${entries.length} courses, 0 failed`);

/* ── Checking them against a student's courses ── */
const { createChecker, parsePrerequisite, readCourseHistory } = await import('../extension/prerequisites.mjs');
const TERM = '2027 SPRING';
const state = (text, done = {}, now = {}, same = {}) => createChecker({ requisites: { 'TEST 500': text }, limits: {}, same }, { done, now }, TERM)('TEST 500');
const B = (...codes) => Object.fromEntries(codes.map((code) => [code, 'B']));
const cases = [
    ['Prerequisite, STOR 435 or 535; and STOR 455', B('STOR 435'), {}, 'missing', 'STOR 455'],
    ['Prerequisite, STOR 435 or 535; and STOR 455', B('STOR 535', 'STOR 455'), {}, 'met'],
    ['Prerequisites, COMP 211 and 301', B('COMP 211'), {}, 'missing', 'COMP 301'],
    ['Prerequisite, STOR 120, or 155', {}, {}, 'missing', 'STOR 120 or STOR 155'],
    ['Prerequisite, COMP 110; a grade of C or better is required', { 'COMP 110': 'C-' }, {}, 'missing', 'C or better in COMP 110'],
    ['Prerequisite, COMP 110; a grade of C or better is required', { 'COMP 110': 'TR' }, {}, 'met'],
    ['Prerequisite, COMP 110; a grade of C or better is required', { 'COMP 110': 'PS' }, {}, 'unsure'],
    ['Prerequisite, ECON 101 with a grade of C or better; MATH 152, 231, STOR 112, or 113 with a grade of C- or better', { 'ECON 101': 'C', 'MATH 231': 'C-' }, {}, 'met'],
    ['Prerequisite, COMP 210', { 'COMP 210': 'F' }, {}, 'missing', 'COMP 210'],
    ['Prerequisite, COMP 210', { 'COMP 210': 'W' }, {}, 'missing', 'COMP 210'],
    ['Prerequisite, COMP 210', { 'COMP 210': 'NG' }, {}, 'pending'],
    ['Prerequisite, COMP 210', {}, { 'COMP 210': '2026 Fall' }, 'pending'],
    ['Prerequisite, COMP 210', {}, { 'COMP 210': '2027 Spring' }, 'missing', 'COMP 210'],
    ['Pre- or corequisite, COMP 210', {}, { 'COMP 210': '2027 Spring' }, 'met'],
    ['Prerequisite, MATH 381', B('MATH 381H'), {}, 'met'],
    ['Prerequisite, NSCI 222', B('PSYC 222'), {}, 'met', '', { 'PSYC 222': ['NSCI 222'] }],
    ['Prerequisite, any LATN course numbered 220 or higher', B('LATN 101'), {}, 'missing'],
    ['Prerequisites, BIOL 201 and 202; or BIOL 103 and 104', B('BIOL 103', 'BIOL 104'), {}, 'met'],
    ['Prerequisites, COMP 116 or BMME 201 and MATH 233', B('COMP 116'), {}, 'unsure'],
    ['Prerequisite, SPAN 203', {}, {}, 'unsure'], // placement skips it
    ['Prerequisite, MATH 381; A grade of A- or better in STOR 215 may substitute for MATH 381', B('MATH 381'), {}, 'met'],
    ['Prerequisite, MATH 381; A grade of A- or better in STOR 215 may substitute for MATH 381', { 'STOR 215': 'A' }, {}, 'met'],
    ['Prerequisite, MATH 381; A grade of A- or better in STOR 215 may substitute for MATH 381', B('STOR 215'), {}, 'missing'],
    ['Prerequisites, COMP 211 and 301; or COMP 401 and 410; as well as MATH 231', B('COMP 211', 'COMP 301'), {}, 'missing', 'MATH 231'],
    ['Prerequisites, COMP 301 and 311; as well as at least two chosen from COMP 421, 423, 426', B('COMP 301', 'COMP 311', 'COMP 421', 'COMP 426'), {}, 'met'],
    ['Prerequisite, graduate standing', {}, {}, 'unsure'],
    ['Prerequisite, PLAN 363 is recommended but not required', {}, {}, 'met'],
];
for (const [text, done, now, want, missing, same] of cases) {
    const got = state(text, done, now, same);
    assert.equal(got.state, want, `${text} with ${JSON.stringify({ done, now })}: ${JSON.stringify(got)}`);
    if (missing) assert.equal(got.missing.join(' + '), missing, text);
}
// Having taken MATH 233 shows a student was past MATH 231, even if placement skipped it.
const chain = createChecker({ requisites: { 'MATH 232': 'Prerequisite, MATH 231', 'MATH 233': 'Prerequisite, MATH 232', 'PHYS 118': 'Prerequisite, MATH 231' }, limits: {}, same: {} }, { done: B('MATH 233'), now: {} }, TERM);
assert.equal(chain('PHYS 118').state, 'met');
const waived = createChecker({ requisites: { 'DATA 521': 'Prerequisite, MATH 233; permission of the instructor for students lacking the prerequisite', 'COMP 576': 'Prerequisite, MATH 233' }, limits: {}, same: {} }, { done: B('DATA 521'), now: {} }, TERM);
assert.equal(waived('COMP 576').state, 'unsure');
assert.equal(state('Prerequisite, COMP 210; permission of the instructor for students lacking the prerequisite').permission, true);

const listPage = (data) => `<script>window.highpoint = JSON.parse(decodeURIComponent(escape(atob(\`${Buffer.from(JSON.stringify(data)).toString('base64')}\`))));</script>`;
const course = (subject, catalog_nbr, crse_grade_off, more) => ({ subject, catalog_nbr, crse_grade_off, ...more });
assert.deepEqual(readCourseHistory(listPage({ student_id: 'x', student_name: 'Zoë', taken: [course('COMP', '110', 'D'), course('COMP', '110', 'B'), course('STOR', '155', 'W')],
    transferred: [course('MATH', '231', 'TR', { earn_credit: 'Y' })], planned: [course('COMP', '550')],
    progress: [{ subject: 'COMP', catalog_nbr: '210', stdnt_enrl_status: 'E', term_descr: '2026 Fall' }, { subject: 'COMP', catalog_nbr: '423', stdnt_enrl_status: 'W' }] })),
{ done: { 'COMP 110': 'B', 'STOR 155': 'W', 'MATH 231': 'TR' }, now: { 'COMP 210': '2026 Fall' } });
assert.equal(readCourseHistory('<html>Sign in</html>'), null);

// Every catalog entry can be read, and for someone who has taken nothing most give a definite answer.
const newcomer = createChecker(data, { done: {}, now: {} }, TERM);
const tally = {};
for (const [code, text] of entries) { parsePrerequisite(text); const { state: s } = newcomer(code); tally[s] = (tally[s] || 0) + 1; }
assert.ok(tally.unsure / entries.length < 0.2, `too many unclear: ${JSON.stringify(tally)}`);
console.log(`Prerequisite checks: ${cases.length} students, 0 failed; for a new student ${tally.missing} courses need something first, ${tally.unsure} show UNC's wording only`);
