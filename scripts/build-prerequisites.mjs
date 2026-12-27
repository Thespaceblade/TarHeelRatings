#!/usr/bin/env node
// Collects each course's "Requisites" text from UNC's public catalog, plus any
// "Required preparation" sentence, which UNC puts in the description instead.
//   node scripts/build-prerequisites.mjs [--out <file>]
// The wording is kept as UNC writes it. Courses with none listed are left out,
// so a missing course means "none listed", not "none needed".
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://catalog.unc.edu/courses/';
const CONCURRENCY = 5;

// Who may enroll, from the description: "Majors only.", "Permission of the instructor required."
const LIMIT = /\b(?:majors?|minors?|students|program) only\b|\bopen only to\b|\bonly open to\b|\brestricted to\b|\b(?:permission|admission|approval|standing)\b.*\brequired\b/i;

export function plainText(html) {
    return html
        .replace(/<[^>]+>/g, '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&(nbsp|lt|gt|quot|apos|rsquo|lsquo|ndash|mdash);/g, (_, n) => ({ nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—' })[n])
        .replace(/&amp;/g, '&')
        .replace(/[\s\u00a0\u200b]+/g, ' ')
        .replace(/ +([,;.)])/g, '$1')
        .trim();
}

export function parseCourses(html) {
    const courses = [];
    for (const block of html.split('<div class="courseblock">').slice(1)) {
        const code = plainText(block.match(/detail-code[^>]*>(.*?)<\/span>/s)?.[1] || '').replace(/\.$/, '');
        if (!/^[A-Z]{3,4} \d{1,3}[A-Z]{0,2}$/.test(code)) {
            courses.push({ code, bad: true });
            continue;
        }
        const field = block.match(/detail-requisites[^>]*>(.*?)<\/div>/s)?.[1] || '';
        const requisites = plainText(field).replace(/^Requisites:\s*/i, '').replace(/\.$/, '');
        const about = plainText(block.match(/courseblockextra[^>]*>(.*?)<\/p>/s)?.[1] || '');
        const preparation = about.match(/Required preparation.*?(?=\.\s+[A-Z]|\.?$)/)?.[0] || '';
        const text = [requisites, preparation].filter((t) => t && !/^\w+, N\/A$/.test(t)).join('. ');
        const limit = about.split(/(?<=\.)\s+(?=[A-Z])/).map((sentence) => sentence.trim())
            .filter((sentence) => sentence.length < 170 && !/^Required preparation/.test(sentence) && LIMIT.test(sentence)).join(' ');
        const same = (plainText(block.match(/detail-same_as[^>]*>(.*?)<\/div>/s)?.[1] || '').match(/[A-Z]{3,4} \d{1,3}[A-Z]{0,2}/g) || []);
        courses.push({ code, text, limit, same });
    }
    return courses;
}

async function get(url) {
    for (let attempt = 1; ; attempt++) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
            if (res.ok) return await res.text();
            throw new Error(`HTTP ${res.status}`);
        } catch (error) {
            if (attempt === 3) throw new Error(`${url}: ${error.message}`);
            await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
    }
}

async function main() {
    const at = process.argv.indexOf('--out');
    const out = at > 0 ? process.argv[at + 1] : path.join(root, 'extension/data/unc-prerequisites.json');
    const index = await get(BASE);
    const departments = [...new Set([...index.matchAll(/href="\/courses\/([a-z0-9-]+)\/"/g)].map((m) => m[1]))].sort();
    if (departments.length < 100) throw new Error(`Only ${departments.length} departments found; the catalog layout may have changed.`);

    const found = {};
    const limits = {};
    const same = {};
    const seen = new Set();
    const problems = [];
    const queue = departments.filter((d) => d !== 'course-numbering');
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
        while (queue.length) {
            const department = queue.shift();
            const courses = parseCourses(await get(`${BASE}${department}/`));
            if (!courses.length) problems.push(`${department}: no courses`);
            for (const { code, text, limit, same: twins, bad } of courses) {
                if (bad) { problems.push(`${department}: unreadable code "${code}"`); continue; }
                seen.add(code);
                if (limit) limits[code] = limit;
                if (twins?.length) same[code] = twins;
                if (!text) continue;
                if (found[code] && found[code] !== text) problems.push(`${code}: two different texts`);
                found[code] = text;
            }
        }
    }));
    const sort = (map) => Object.fromEntries(Object.keys(map).sort().map((code) => [code, map[code]]));
    const data = { requisites: sort(found), limits: sort(limits), same: sort(same) };
    await fs.writeFile(out, JSON.stringify(data).replace(/([\]"]),"(?=[A-Z]{3,4} \d+[A-Z]*":)/g, '$1,\n"') + '\n');
    console.log(`${departments.length} departments, ${seen.size} courses: ${Object.keys(found).length} with prerequisites, ${Object.keys(limits).length} with enrollment limits, ${Object.keys(same).length} cross-listed`);
    problems.forEach((p) => console.log('note', p));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
