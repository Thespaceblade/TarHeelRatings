#!/usr/bin/env node
/**
 * Offline Tar Heel Tracker → Class Search resolution report.
 *
 * Usage:
 *   node scripts/test-tracker-pipeline.mjs fixtures/tracker/latest.txt
 *   node scripts/test-tracker-pipeline.mjs fixtures/tracker/latest.txt --out report.json
 *
 * Does NOT open ConnectCarolina. Uses the same shared, browser-agnostic modules
 * that drive the live Class Search sidebar:
 *   - extension/tracker-parser.mjs   (DOM text → requirements + program context)
 *   - extension/tracker-resolve.mjs  (program matching + Class Search resolution)
 *   - extension/tracker-classify.mjs (requirement shape classification)
 *   - extension/data/unc-program-index.json
 *   - extension/data/unc-requirement-lookup.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
    const args = { input: '', out: '', jsonOnly: false };
    const positional = [];
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--out' && argv[i + 1]) {
            args.out = argv[++i];
        } else if (arg === '--json') {
            args.jsonOnly = true;
        } else if (arg === '--help' || arg === '-h') {
            console.log(`Usage: node scripts/test-tracker-pipeline.mjs <fixture.txt> [--out report.json] [--json]`);
            process.exit(0);
        } else if (!arg.startsWith('-')) {
            positional.push(arg);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    args.input = positional[0] || '';
    return args;
}

function stripFixtureHeader(raw) {
    const text = String(raw || '');
    if (text.startsWith('<!-- thr-tracker-fixture ')) {
        const end = text.indexOf('-->');
        if (end !== -1) return text.slice(end + 3).replace(/^\s+/, '');
    }
    return text;
}

function importFromExtension(relativePath) {
    return import(pathToFileURL(path.join(repoRoot, 'extension', relativePath)).href);
}

function printReport(report, jsonOnly) {
    if (jsonOnly) {
        console.log(JSON.stringify(report, null, 2));
        return;
    }

    console.log(`Fixture: ${report.input}`);
    console.log(`Chars: ${report.chars}`);
    console.log(`Catalog year (index): ${report.catalogYear}`);
    console.log(`Catalog year (tracker): ${report.trackerCatalogYear || '(none)'}`);
    console.log(`Parsed unmet: ${report.requirements.length}`);
    console.log('\nPrograms:');
    for (const program of report.programs) {
        const mark = program.matched ? '✓' : '✗';
        const rebind = program.reboundFrom ? ' (rebound)' : '';
        console.log(`  ${mark} [${program.kind}] ${program.label} → ${program.programSlug || '(no match)'} (${program.matchScore})${rebind}`);
    }

    const byMode = report.actions.reduce((acc, row) => {
        acc[row.action.mode] = (acc[row.action.mode] || 0) + 1;
        return acc;
    }, {});
    console.log('\nAction summary:', byMode);

    console.log('\nRequirements → Class Search');
    for (const row of report.actions) {
        const req = row.requirement;
        const act = row.action;
        const where = [req.programLabel, req.sectionLabel].filter(Boolean).join(' / ');
        console.log(`\n• ${req.title}`);
        if (where) console.log(`  context: ${where}`);
        if (req.details) console.log(`  details: ${req.details}`);
        console.log(`  action: ${act.mode} (${act.kind}) — ${act.note}`);
        if (act.courses?.length) {
            console.log(`  courses[${act.courses.length}]: ${act.courses.slice(0, 8).join(', ')}${act.courses.length > 8 ? '…' : ''}`);
        }
        if (act.choiceConfig?.options?.length) {
            console.log(`  options: ${act.choiceConfig.options.map((o) => o.label).join(' | ')}`);
        }
    }

    const disabled = report.actions.filter((row) => row.action.mode === 'disabled');
    if (disabled.length) {
        console.log(`\nⓘ ${disabled.length} disabled / informational:`);
        disabled.forEach((row) => console.log(`  - [${row.action.kind}] ${row.requirement.title} (${row.action.note})`));
    }
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (!args.input) {
        throw new Error('Usage: node scripts/test-tracker-pipeline.mjs <fixture.txt> [--out report.json]');
    }

    const inputPath = path.resolve(repoRoot, args.input);
    const raw = await fs.readFile(inputPath, 'utf8');
    const text = stripFixtureHeader(raw);

    const { parseTrackerPageData } = await importFromExtension('tracker-parser.mjs');
    const { matchTrackerPrograms, enrichRequirements, resolveRequirementAction } = await importFromExtension('tracker-resolve.mjs');

    const programIndex = JSON.parse(await fs.readFile(path.join(repoRoot, 'extension/data/unc-program-index.json'), 'utf8'));
    const lookup = JSON.parse(await fs.readFile(path.join(repoRoot, 'extension/data/unc-requirement-lookup.json'), 'utf8'));
    const lookupEntries = Array.isArray(lookup.entries) ? lookup.entries : [];

    const parsed = parseTrackerPageData(text);
    const activePrograms = parsed.context?.activePrograms || [];
    const programs = matchTrackerPrograms(activePrograms, programIndex);
    const requirements = enrichRequirements(parsed.requirements || [], programs);

    const actions = requirements.map((requirement) => ({
        requirement,
        action: resolveRequirementAction(requirement, {
            activePrograms: programs,
            programIndex,
            lookupEntries,
        }),
    }));

    const report = {
        generatedAt: new Date().toISOString(),
        input: path.relative(repoRoot, inputPath),
        chars: text.length,
        catalogYear: programIndex.catalogYear || '',
        trackerCatalogYear: parsed.context?.catalogYear || '',
        programs,
        requirements,
        actions,
        summary: {
            unmet: requirements.length,
            directSearch: actions.filter((a) => a.action.mode === 'direct-search').length,
            buttonActions: actions.filter((a) => a.action.mode === 'button-actions').length,
            disabled: actions.filter((a) => a.action.mode === 'disabled').length,
        },
    };

    const outPath = args.out
        ? path.resolve(repoRoot, args.out)
        : inputPath.replace(/\.txt$/i, '.report.json');
    await fs.writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    report.reportPath = path.relative(repoRoot, outPath);

    printReport(report, args.jsonOnly);
    if (!args.jsonOnly) {
        console.log(`\nWrote ${report.reportPath}`);
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
