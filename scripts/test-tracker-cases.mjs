#!/usr/bin/env node
/**
 * Shape-level regression gate for the shared tracker resolver.
 *
 * Runs every fixtures/tracker/cases/*.txt through the real parse → program-match →
 * resolve pipeline (extension/tracker-parser.mjs + extension/tracker-resolve.mjs)
 * and asserts the resolved action kinds match fixtures/tracker/cases/expected.json.
 *
 * These are tiny synthetic shape fixtures (one requirement shape each) so the
 * resolver is exercised across many majors, not just one captured student.
 *
 * Usage: node scripts/test-tracker-cases.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const casesDir = path.join(repoRoot, 'fixtures/tracker/cases');

function importFromExtension(relativePath) {
    return import(pathToFileURL(path.join(repoRoot, 'extension', relativePath)).href);
}

function stripFixtureHeader(raw) {
    const text = String(raw || '');
    if (text.startsWith('<!-- thr-tracker-fixture ')) {
        const end = text.indexOf('-->');
        if (end !== -1) return text.slice(end + 3).replace(/^\s+/, '');
    }
    return text;
}

async function main() {
    const { parseTrackerPageData } = await importFromExtension('tracker-parser.mjs');
    const { matchTrackerPrograms, enrichRequirements, resolveRequirementAction } = await importFromExtension('tracker-resolve.mjs');

    const programIndex = JSON.parse(await fs.readFile(path.join(repoRoot, 'extension/data/unc-program-index.json'), 'utf8'));
    const lookup = JSON.parse(await fs.readFile(path.join(repoRoot, 'extension/data/unc-requirement-lookup.json'), 'utf8'));
    const lookupEntries = Array.isArray(lookup.entries) ? lookup.entries : [];
    const expected = JSON.parse(await fs.readFile(path.join(casesDir, 'expected.json'), 'utf8'));

    const files = (await fs.readdir(casesDir)).filter((name) => name.endsWith('.txt')).sort();

    let failures = 0;
    for (const file of files) {
        const raw = await fs.readFile(path.join(casesDir, file), 'utf8');
        const text = stripFixtureHeader(raw);
        const parsed = parseTrackerPageData(text);
        const programs = matchTrackerPrograms(parsed.context?.activePrograms || [], programIndex);
        const requirements = enrichRequirements(parsed.requirements || [], programs);
        const kinds = requirements.map((requirement) =>
            resolveRequirementAction(requirement, { activePrograms: programs, programIndex, lookupEntries }).kind
        );

        const want = expected[file]?.kinds;
        if (!want) {
            console.log(`?  ${file}: no expectation defined — got [${kinds.join(', ')}]`);
            failures += 1;
            continue;
        }

        const ok = kinds.length === want.length && kinds.every((kind, index) => kind === want[index]);
        if (ok) {
            console.log(`✓  ${file}: [${kinds.join(', ')}]`);
        } else {
            console.log(`✗  ${file}: expected [${want.join(', ')}], got [${kinds.join(', ')}]`);
            failures += 1;
        }
    }

    console.log(`\n${files.length - failures}/${files.length} shape cases passed.`);
    if (failures) process.exitCode = 1;
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
