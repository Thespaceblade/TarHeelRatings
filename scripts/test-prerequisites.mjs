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
const entries = Object.entries(data);
assert.ok(entries.length > 2500, `only ${entries.length} courses have prerequisites`);
for (const [code, text] of entries) {
    assert.match(code, /^[A-Z]{3,4} \d{1,3}[A-Z]{0,2}$/);
    assert.ok(text.length > 8 && text.length < 600 && !/[<>]|&\w+;|\s{2}/.test(text), `${code}: ${text}`);
}
for (const code of ['COMP 210', 'STOR 455', 'NURS 484', 'BIOL 202', 'MUSC 163']) assert.ok(data[code], `${code} is missing`);
console.log(`Prerequisites: ${entries.length} courses, 0 failed`);
