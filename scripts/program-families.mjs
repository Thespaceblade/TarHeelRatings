/*
 * The catalog has no page for some majors, only one page per concentration
 * ("Asian Studies, B.A.–Chinese Concentration"), while the tracker names just the
 * major. Build one major entry per such family, holding every concentration's courses.
 *
 * Refresh the shipped index without refetching the catalog:
 *   node scripts/program-families.mjs extension/data/unc-program-index.json
 */
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Names ConnectCarolina uses that cannot be worked out from the catalog title.
const CONNECT_CAROLINA_NAMES = {
    'african-african-american-diaspora-studies-major-ba': ['African and Afro-Amer Studies'],
    'best-minor': ['Baccal Educ in Sci & Teaching'],
    'general-anthropology-minor': ['Anthropology Minor'],
    'geography-major-ba': ['Geography and Environment'],
    'human-development-sustainability-rights-africa-african-diaspora-minor': ['Hum,Devel,Sustain&Rights Minor'],
    'latin-american-studies-major-ba': ['Latin Amer & Caribbean Studies'],
    'medieval-early-modern-studies-minor': ['Medieval/Early Mod Studies Min'],
    'music-major-bmus': ['Music (Performing)', 'Music - Performance'],
    'philosophy-politics-economics-minor': ['Phil, Politics, and Econ Minor'],
    'slavic-east-european-languages-cultures-minor': ['Slav&East Euro Cultures Minor'],
};

const baseTitle = (title) => title.split('–')[0].replace(/ Major,/, ',').trim();
const normalize = (text) => text.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

export function addProgramFamilies(programs) {
    const result = Object.fromEntries(Object.entries(programs).filter(([, program]) => !program.members));
    const existing = new Set(Object.values(result).map((program) => normalize(baseTitle(program.title)) + (program.title.includes('–') ? '*' : '')));
    const families = new Map();
    for (const program of Object.values(result)) {
        if (!program.title.includes('–')) continue;
        const base = baseTitle(program.title);
        if (existing.has(normalize(base))) continue; // the major has its own page
        families.set(base, [...(families.get(base) || []), program]);
    }

    for (const [title, members] of families) {
        const slug = `${normalize(title).replace(/ /g, '-')}-all-concentrations`;
        const groups = new Map();
        members.flatMap((member) => member.groups).forEach((group) => {
            groups.set(`${group.header}|${group.title}|${group.courses.join()}`, group);
        });
        const name = title.replace(/, [^,]*$/, '');
        const aliases = [title, title.replace(name, `${name} Major`), name, `${name} Major`];
        result[slug] = {
            slug,
            title,
            pageTitle: title,
            url: members[0].url,
            kind: 'major',
            members: members.map((member) => member.slug),
            aliases,
            normalizedAliases: aliases.map(normalize),
            groups: [...groups.values()],
        };
    }
    for (const [slug, names] of Object.entries(CONNECT_CAROLINA_NAMES)) {
        const program = result[slug];
        if (!program) continue;
        program.aliases = [...new Set([...program.aliases, ...names])];
        program.normalizedAliases = [...new Set([...program.normalizedAliases, ...names.map(normalize)])];
    }
    return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const index = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
    index.programs = addProgramFamilies(index.programs);
    await fs.writeFile(process.argv[2], JSON.stringify(index, null, 2) + '\n', 'utf8');
}
