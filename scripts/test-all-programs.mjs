#!/usr/bin/env node
/*
 * Runs a made-up tracker page for every program in the catalog through the real
 * parser and resolver: each program must be recognised, and each of its course
 * groups must show up as a requirement offering that group's courses.
 */
import fs from 'node:fs';
import { parseTrackerPageData } from '../extension/tracker-parser.mjs';
import { matchTrackerPrograms, enrichRequirements, resolveRequirementAction } from '../extension/tracker-resolve.mjs';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../extension/data/${name}`, import.meta.url)));
const programIndex = read('unc-program-index.json');
const lookupEntries = read('unc-requirement-lookup.json').entries;
const programs = Object.values(programIndex.programs);
const familyOf = new Map(programs.flatMap((p) => (p.members || []).map((slug) => [slug, p.slug])));

// "Asian Studies, B.A.–Chinese Concentration" is "Major: Asian Studies (BA)" on the tracker.
function trackerLabel(program) {
    if (program.kind === 'minor') return `Minor: ${program.title.replace(/ Minor\b/, '')}`;
    const [, name, degree] = program.title.split('–')[0].match(/^(.*?)(?: Major)?, (.*)$/);
    return `Major: ${name} (${(degree.match(/B\.[\w.]*/) || [degree])[0].replace(/\./g, '')})`;
}

const failures = [];
let groupCount = 0;
for (const program of programs.filter((p) => !p.members)) {
    const label = trackerLabel(program);
    const groups = new Map();
    program.groups.filter((g) => g.title.length < 90).forEach((g) => groups.set(g.title, [...(groups.get(g.title) || []), ...g.courses]));
    const page = [
        'Collapse All', label, 'NOT SATISFIED', `${program.kind === 'minor' ? 'Minor' : 'Major'} Rules:`,
        ...[...groups.keys()].flatMap((title) => [title, 'NOT SATISFIED', '(RQ1000:LN0010)', 'Courses', '0/1']),
    ].join('\n');

    const parsed = parseTrackerPageData(page);
    const matched = matchTrackerPrograms(parsed.context.activePrograms, programIndex);
    const baseTitle = program.title.split('–')[0];
    const found = matched[0];
    if (!found?.matched || !(found.programSlug === program.slug || found.programSlug === familyOf.get(program.slug) || found.programTitle === baseTitle)) {
        failures.push(`${label}: matched ${found?.programTitle || 'nothing'}, expected ${program.title}`);
        continue;
    }
    if (found.programTitle === baseTitle && found.programSlug !== program.slug) continue; // a track of a major with its own page

    const requirements = enrichRequirements(parsed.requirements, matched);
    for (const [title, courses] of groups) {
        groupCount += 1;
        const wanted = title.replace(/\s+/g, ' ').trim();
        const requirement = requirements.find((r) => r.title === wanted);
        if (!requirement) { failures.push(`${program.title}: "${title}" was dropped`); continue; }
        const action = resolveRequirementAction(requirement, { activePrograms: matched, programIndex, lookupEntries });
        // A title that names its courses is searched for those, whatever table follows it.
        if (['gen_ed', 'constraint', 'or_choice'].includes(action.kind)) continue;
        const missing = courses.filter((course) => !action.courses?.includes(course));
        if (missing.length) failures.push(`${program.title}: "${title}" is missing ${missing.slice(0, 3).join(', ')}`);
    }
}

// ConnectCarolina's own, shortened names must find a program, and never a wrong one.
const names = JSON.parse(fs.readFileSync(new URL('../fixtures/tracker/program-names.json', import.meta.url)));
const claimed = new Map();
for (const kind of ['major', 'minor']) {
    for (const label of names[kind]) {
        const [found] = matchTrackerPrograms([{ kind, label, order: 0 }], programIndex);
        if (found.matched === names.notInCatalog.includes(label)) failures.push(`"${label}" matched ${found.programTitle || 'nothing'}`);
        if (!found.matched) continue;
        if (programIndex.programs[found.programSlug].title.includes('–')) failures.push(`"${label}" matched only one concentration, ${found.programTitle}`);
        claimed.set(found.programSlug, [...(claimed.get(found.programSlug) || []), label]);
    }
}
for (const [slug, labels] of claimed) if (labels.length > 1) console.log(`note ${labels.join(' and ')} share ${slug}`);

const wording = JSON.parse(fs.readFileSync(new URL('../fixtures/tracker/real-wording.json', import.meta.url)));
for (const [label, title] of Object.entries(wording.programs)) {
    const [found] = matchTrackerPrograms([{ kind: 'major', label, order: 0 }], programIndex);
    if (found.programTitle !== title) failures.push(`"${label}" matched ${found.programTitle || 'nothing'}, expected ${title}`);
}
for (const [label, title, courses] of wording.requirements) {
    const parsed = parseTrackerPageData(['Collapse All', `Major: ${label}`, title, 'NOT SATISFIED', '(RQ1000:LN0010)', 'Standard Major Rules:', 'NOT SATISFIED', '(RQ1001)'].join('\n'));
    const matched = matchTrackerPrograms(parsed.context.activePrograms, programIndex);
    const [requirement, ...junk] = enrichRequirements(parsed.requirements, matched);
    const action = resolveRequirementAction(requirement, { activePrograms: matched, programIndex, lookupEntries });
    const claimed = action.metadata?.source === 'program_catalog_fallback' ? [] : action.courses || [];
    if (junk.length) failures.push(`${label}: listed "${junk[0].title}" as a requirement`);
    if (claimed.join() !== courses.join()) failures.push(`${label}: "${title}" offered ${claimed.slice(0, 4).join(', ') || 'nothing'}`);
}

failures.forEach((line) => console.log(`fail ${line}`));
console.log(`${programs.length} programs, ${groupCount} course groups, ${failures.length} failed`);
process.exitCode = failures.length ? 1 : 0;
