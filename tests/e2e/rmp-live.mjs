#!/usr/bin/env node
// Real lookups through the extension's own query and name matching, to confirm
// RateMyProfessors still answers. Usage: npm run test:rmp-live -- "First Last"
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../extension/rmp.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const store = {};
const chrome = {
    runtime: { getURL: (path) => path, onMessage: { addListener() {} }, onInstalled: { addListener() {} } },
    storage: { onChanged: { addListener() {} }, local: { get: async (key) => (key === null ? { ...store } : { [key]: store[key] }), set: async (values) => { Object.assign(store, values); }, remove: async () => {} } },
};
const queryRMP = new Function('chrome', 'readOfficialCourses', 'queueOfficialCourses', `${source}\nreturn queryRMP;`)(chrome, () => {}, () => {});

const names = process.argv.slice(2);
for (const name of names.length ? names : ['Kris Jordan', 'Ketan Mayer-Patel']) {
    try {
        const match = await queryRMP(name);
        console.log(name, '->', match ? `${match.firstName} ${match.lastName} ${match.avgRating} (${match.numRatings})` : 'no match');
    } catch (error) {
        console.log(name, '-> FAILED', error.message);
        process.exitCode = 1;
    }
}
