/*
 * Checks a course's catalog prerequisites against the courses a student has taken.
 *
 * UNC writes prerequisites as sentences, so every answer is one of four: met, met once a
 * current class is passed, missing, or unsure. Wording that can be read two ways, or that
 * no transcript can settle ("graduate standing"), is unsure and shown as written.
 */
const NO = 0, UNSURE = 1, PENDING = 2, YES = 3;

const GRADES = ['F', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
const rank = (grade) => GRADES.indexOf(grade === 'D-' ? 'D' : grade);
const NOT_PASSED = /^(?:F|FA|FN|W|WC|WE|WF|WP|WX|NP|U|NC|NR|DR|AU|XF|L\/F)$/;
const NOT_FINAL = /^(?:NG|IN|AB|I|IP|SP|)$/;
const CREDIT = /^(?:TR|BE|T|CR|EX|PL|H|P|L)$/; // transfer, by-examination and graduate passes

// Many students skip these by placement, which their course list doesn't show.
const PLACEMENT = /^(?:MATH (?:110|129P?|130)|(?:ARAB|CHIN|CZCH|FREN|GERM|GREK|HEBR|HIUR|ITAL|JAPN|KOR|LATN|PLSH|PORT|PRSN|RUSS|SPAN|SWAH|TURK|YORU) (?:1\d\d|20[1-4]))$/;

/* ── Reading the sentence ── */

const TOKEN = /\{([A-Z]{3,4} \d{1,3}[A-Z]{0,2}(?:\|[A-Z]{3,4} \d{1,3}[A-Z]{0,2})*)\}/;
const NUMBER_WORDS = { a: 1, an: 1, any: 1, one: 1, two: 2, three: 3, four: 4 };

/* "COMP 211 and 301" -> "{COMP 211} and {COMP 301}" */
function markCourses(text) {
    let subject = '';
    return text
        .replace(/\b([A-Z][a-z]{2,3})(?= \d{3}\b)/g, (word) => word.toUpperCase()) // "Law 280"
        .replace(/\b([A-Z]{3,4})\/([A-Z]{3,4})(?:\/([A-Z]{3,4}))? (\d{1,3}[A-Z]{0,2})\b/g, (_, a, b, c, n) => [a, b, c].filter(Boolean).map((x) => `${x} ${n}`).join('/'))
        .replace(/\b([A-Z]{3,4})[ /]?(\d{1,3}[A-Z]{0,2})\b(?!-level)|\b(\d{2,3}[A-Z]{0,2})\b(?![-%]| (?:or (?:higher|above)|level|semester|credit|hour|or better))/g, (all, s, n, bare, at) => {
        if (s) { subject = s; return `{${s} ${n}}`; }
        const before = text.slice(0, at);
        return subject && /(?:,|\bor|\band|\/|\beither|\bboth|:)\s*$/.test(before) ? `{${subject} ${bare}}` : all;
    }).replace(/\}\s*\/\s*\{/g, '|') // "MATH 347/547" is one choice
        .replace(/\{([A-Z]+ \d+)\} or \{\1[HI]\}/g, '{$1}'); // honors versions always count
}

const all = (kids) => (kids.length === 1 ? kids[0] : { all: kids });
const any = (kids) => (kids.length === 1 ? kids[0] : { any: kids });
const readings = (...kids) => ({ readings: kids });
const unknown = (text) => ({ unknown: text.trim() });

function atom(raw) {
    const text = raw.trim().replace(/^(?:either|both|completion of|completed|credit for)\s+/i, '').replace(/\s+(?:is|are) required$|\s+or (?:an )?equivalents?(?: courses?)?$/i, '');
    const course = text.match(new RegExp(`^${TOKEN.source}$`));
    if (course) return any(course[1].split('|').map((code) => ({ course: code })));
    // "one additional course above {STOR 455}", "any LATN course numbered 220 or higher", "one previous PHIL course"
    const above = text.match(/^(any|an?|one|two|three)(?: additional| other)* courses? above \{([A-Z]{3,4}) (\d+)[A-Z]*\}$/i);
    if (above) return { count: NUMBER_WORDS[above[1].toLowerCase()], subject: above[2], from: Number(above[3]) + 1, text: `${above[1]} ${above[2]} course above ${above[3]}` };
    const some = text.match(/^(any|an?|one|two|three)(?: additional| other| previous)* ([A-Z]{3,4}) courses?(?: (?:numbered |above |at the )?(\d{2,3})(-level)?( or (?:higher|above))?)?$/i);
    if (some && some[2] === some[2].toUpperCase()) return { count: NUMBER_WORDS[some[1].toLowerCase()], subject: some[2], from: Number(some[3] || 0), text: text.replace(/[{}]/g, '') };
    return unknown(text);
}

/* No commas in here: "A and B", "A or B", or a mix that can be read two ways. */
function phrase(text) {
    const whole = atom(text); // "any LATN course numbered 220 or higher"
    if (whole.count) return whole;
    const either = text.match(/^(.+?) and (?:either|one of) (.+)$/i);
    if (either) return all([phrase(either[1]), phrase(either[2])]);
    const both = text.match(/^(.+?) or both (.+)$/i);
    if (both) return any([phrase(both[1]), phrase(both[2])]);
    const parts = text.split(/\s+(and|or)\s+/i);
    const atoms = parts.filter((_, i) => i % 2 === 0).map(atom);
    const joins = parts.filter((_, i) => i % 2).map((word) => word.toLowerCase());
    if (!joins.includes('or')) return all(atoms);
    if (!joins.includes('and')) return any(atoms);
    const group = (loose, looseNode, tightNode) => {
        const groups = [[atoms[0]]];
        joins.forEach((join, i) => (join === loose ? groups.push([atoms[i + 1]]) : groups.at(-1).push(atoms[i + 1])));
        return looseNode(groups.map(tightNode));
    };
    return readings(group('and', all, any), group('or', any, all));
}

function list(text) {
    const few = text.match(/^(.*?)(?:\band |,\s*)?\b(?:any |at least )?(one|two|three)(?: additional)?(?: courses?)?(?: chosen)? (?:of|from)(?: the following)?(?: courses)?:?\s*(\{.+)$/i);
    if (few) {
        const options = few[3].split(/\s*,\s*(?:or |and )?|\s+or\s+/i).filter(Boolean).map(phrase);
        const need = NUMBER_WORDS[few[2].toLowerCase()];
        const node = need === 1 ? any(options) : { atLeast: need, of: options };
        const before = few[1].replace(/[,\s]+$|\s+and\s*$/gi, '').trim();
        return before ? all([list(before), node]) : node;
    }
    const segments = text.split(/\s*,\s*/).filter(Boolean).map((part) => {
        const lead = part.match(/^(and|or)\s+(.*)$/i);
        return { lead: lead?.[1].toLowerCase() || '', node: phrase(lead ? lead[2] : part), text: lead ? lead[2] : part };
    });
    const nodes = segments.map((segment) => segment.node);
    if (nodes.length === 1) return nodes[0];
    const leads = segments.map((segment) => segment.lead);
    const hasAnd = leads.indexOf('and'), hasOr = leads.indexOf('or');
    const first = segments[0], last = segments.at(-1);
    if (hasAnd > 0 && hasOr < 0) return all(nodes);
    if (hasOr > 0 && hasAnd < 0) {
        // "A and B, C, or D"
        if (first.node.all && nodes.length > 2) return readings(all([...first.node.all.slice(0, -1), any([first.node.all.at(-1), ...nodes.slice(1)])]), any(nodes));
        return any(nodes);
    }
    if (hasAnd > 0 && hasAnd < hasOr) return all([...nodes.slice(0, hasAnd), any(nodes.slice(hasAnd))]);
    if (hasOr > 0) return readings(all([any(nodes.slice(0, hasAnd)), ...nodes.slice(hasAnd)]), any([...nodes.slice(0, hasOr), all(nodes.slice(hasOr))]));
    // No "and" or "or" before any item: the last item may carry it ("A, B or C").
    const plain = nodes.slice(0, -1).every((node) => node.course);
    if (plain && last.node.any) return any([...nodes.slice(0, -1), ...last.node.any]);
    if (plain && last.node.all) return all([...nodes.slice(0, -1), ...last.node.all]);
    if (first.node.all && last.node.any) return all([...first.node.all.slice(0, -1), any([first.node.all.at(-1), ...nodes.slice(1, -1), ...last.node.any])]);
    return readings(all(nodes), any(nodes));
}

/* "A- in STOR 215 may substitute for MATH 381" */
function allowInstead(node, code, other) {
    if (node.course) return node.course === code ? any([node, { course: other }]) : node;
    const copy = { ...node };
    for (const key of ['all', 'any', 'of', 'readings']) if (copy[key]) copy[key] = copy[key].map((kid) => allowInstead(kid, code, other));
    return copy;
}

const LABEL = /^(or\s+)?(pre-?\s*(?:or|and|\/)\s*co-?requisites?|co-?requisites?|prerequisites?|required preparation)\b\s*[,:]?\s*/i;
const GRADE = /(?:\b(?:an?|minimum|minimal|final|letter)\s+)*(?:\bgrades? of (?:at least )?(?:an? )?)?(?<![A-Za-z{])([A-D][+-]?)(?= or (?:better|higher|above))\s+or (?:better|higher|above)(?:\s+(?:is |are )?required)?/;

/* -> { before, together, permission, placement }: what must come first, and what may be taken alongside. */
export function parsePrerequisite(text) {
    const result = { before: null, together: null, permission: false, placement: /placement|exam\b|waive/i.test(text) };
    let mode = 'before';
    let floor = '';
    const floors = {};
    const add = (node, or) => { result[mode] = !result[mode] ? node : or ? any([result[mode], node]) : all([result[mode], node]); };

    for (const raw of String(text || '').split(/\s*;\s*|\.\s+(?=[A-Z])/)) {
        let clause = raw.trim().replace(/\.$/, '');
        const label = clause.match(LABEL);
        if (label) {
            mode = /co-?req/i.test(label[2]) ? 'together' : 'before';
            clause = clause.slice(label[0].length);
        }
        let or = !!label?.[1];
        clause = clause.replace(/^as well as\b/i, 'and').replace(/^(and|or)\s+/i, (_, word) => { or = or || /or/i.test(word); return ''; });

        if (/not required|^recommended\b|^highly recommended/i.test(clause)) continue;

        const permission = clause.match(/(?:,\s*)?(?:\b(or|and)\s+)?(?:\b(?:with|by|obtain)\s+)?\b(?:instructor(?:'s|’s)?\s+|departmental\s+)?(?:permission|consent)\b.*$/i);
        if (permission) {
            clause = clause.slice(0, permission.index).trim();
            const needed = /and/i.test(permission[1] || '') || (!clause && label && !/lacking|without/i.test(permission[0]));
            if (needed && !or) add(unknown(permission[0]));
            else result.permission = true;
            if (!clause) continue;
        }

        clause = markCourses(clause.replace(/^for undergraduates:?\s*/i, '').replace(/\bOR\b/g, 'or').replace(/^both (?=with a grade)/i, ''))
            .replace(/\s*\((?:or )?equivalents?\)|,? or (?:an |its |the )?(?:approved )?equivalents?(?: courses?| experience| preparation)?\b/gi, '')
            .replace(/\s*\((?![^)]*[{\d]|[^)]*(?:permission|better))[^)]*\)/gi, '')
            .replace(/,\s*(?:and\s+)?\{[^}]*\}(?: is| are)?(?: strongly| highly)? recommended$/i, '');
        if (/^[^,]*\}(?: is| are)?(?: strongly| highly)? recommended$/i.test(clause)) continue;
        const grade = clause.match(GRADE);
        if (grade) {
            const named = [...clause.matchAll(new RegExp(TOKEN, 'g'))].flatMap((match) => match[1].split('|'));
            if (!label && result.before && /^(?:an?\s|minimum\s|grades?\b|requires?\b|with\s|[A-D][+-]? or)/i.test(clause)) {
                const swap = clause.match(new RegExp(`in ${TOKEN.source} may substitute for ${TOKEN.source}$`, 'i'));
                if (swap) {
                    floors[swap[1]] = grade[1];
                    result[mode] = allowInstead(result[mode], swap[2], swap[1]);
                    continue;
                }
                if (/substitute/i.test(clause)) { add(unknown(clause)); continue; }
                if (named.length) named.forEach((code) => { floors[code] = grade[1]; });
                else floor = grade[1];
                continue;
            }
            named.forEach((code) => { floors[code] = grade[1]; });
            clause = clause.replace(GRADE, '').replace(/\(\s*\)|\[\s*\]/g, '').replace(/^\s*in (?:both |each of )?/i, '').replace(/\s+(?:with|in)\s*(?=$|,)/i, '').trim();
        }
        clause = clause.replace(/\s*\((?:formerly|or equivalent|previously)[^)]*\)/gi, '').trim();
        if (!clause) continue;
        if (/[()[\]]/.test(clause) || /recommend|prefer/i.test(clause)) add(unknown(clause), or);
        else add(list(clause), or);
    }
    result.floor = floor;
    result.floors = floors;
    return result;
}

/* ── The student ── */

const baseCode = (code) => code.replace(/(\d)[HI]$/, '$1');
const SEASONS = ['WINTER', 'SPRING', 'MAYMESTER', 'SUMMER I', 'SUMMER II', 'SUMMER', 'FALL'];
export function termOrder(term) {
    const text = String(term || '').toUpperCase().replace(/\s+/g, ' ');
    const year = Number(text.match(/\b(20\d\d)\b/)?.[1]);
    const season = SEASONS.indexOf(text.replace(/\b20\d\d\b/, '').trim());
    return year && season >= 0 ? year * 10 + season : 0;
}

/*
 * catalog: { requisites, limits, same }   history: { done: { code: grade }, now: { code: term } }
 * term: the term being planned, such as "2027 Spring".
 */
export function createChecker(catalog, history, term) {
    const parsed = new Map();
    const read = (code) => {
        const names = [code, baseCode(code), ...(catalog.same[code] || [])]; // a cross-listed course may only be described once
        const text = names.map((name) => catalog.requisites[name]).find(Boolean) || '';
        if (!parsed.has(text)) parsed.set(text, text ? parsePrerequisite(text) : null);
        return { text, rule: parsed.get(text) };
    };

    const done = new Map();
    const now = new Map();
    const eachName = (code, use) => [code, ...(catalog.same[code] || []), ...(catalog.same[baseCode(code)] || [])].forEach((name) => use(baseCode(name)));
    for (const [code, grade] of Object.entries(history.done || {})) {
        if (NOT_PASSED.test(grade)) continue;
        if (NOT_FINAL.test(grade)) { eachName(code, (name) => now.set(name, 'pending')); continue; }
        eachName(code, (name) => { if (!done.has(name) || rank(grade) > rank(done.get(name))) done.set(name, grade); });
    }
    const planned = termOrder(term);
    for (const [code, when] of Object.entries(history.now || {})) {
        const start = termOrder(when);
        eachName(code, (name) => { if (!now.has(name)) now.set(name, planned && start && start >= planned ? 'same' : 'pending'); });
    }

    // Whoever took MATH 231 was already past MATH 110 and 130, on the list or not.
    const implied = new Map();
    const queue = [...done.keys(), ...now.keys()];
    const seen = new Set(queue);
    const imply = (node, sure) => {
        if (!node) return;
        if (node.course) {
            const code = baseCode(node.course);
            if (done.has(code) || implied.get(code)) return;
            implied.set(code, sure);
            if (sure && !seen.has(code)) { seen.add(code); queue.push(code); }
        } else if (node.all) node.all.forEach((kid) => imply(kid, sure));
        else (node.any || node.readings || node.of || []).forEach((kid) => imply(kid, false));
    };
    while (queue.length) {
        const { rule } = read(queue.shift());
        // An instructor may have let them in without it.
        if (rule) imply(rule.before, !rule.permission);
    }

    const hasCourse = (wanted, floor, together) => {
        const code = baseCode(wanted);
        const grade = done.get(code);
        if (grade !== undefined) {
            if (!floor || CREDIT.test(grade)) return YES;
            return rank(grade) < 0 ? UNSURE : rank(grade) >= rank(floor) ? YES : now.has(code) ? PENDING : NO;
        }
        if (now.get(code) === 'pending') return PENDING;
        if (now.get(code) === 'same' && together) return YES;
        if (implied.has(code)) return implied.get(code) && !floor ? YES : UNSURE;
        return PLACEMENT.test(code) ? UNSURE : NO;
    };

    function evaluate(node, rule, together) {
        const value = (kid) => evaluate(kid, rule, together);
        if (node.course) return hasCourse(node.course, rule.floors[node.course] || rule.floor, together);
        if (node.all) return Math.min(...node.all.map(value));
        if (node.any) return Math.max(...node.any.map(value));
        if (node.of) return node.of.map(value).sort((a, b) => b - a)[node.atLeast - 1] ?? UNSURE;
        if (node.count) {
            const mine = (codes) => [...codes].filter((code) => code.startsWith(`${node.subject} `) && Number(code.match(/\d+/)[0]) >= node.from).length;
            const finished = mine(done.keys());
            const coming = mine([...now].filter(([, state]) => state === 'pending' || together).map(([code]) => code));
            return finished >= node.count ? YES : finished + coming >= node.count ? PENDING : NO;
        }
        if (node.readings) {
            const values = node.readings.map(value);
            return Math.min(...values) >= PENDING || values.every((v) => v === values[0]) ? Math.min(...values) : UNSURE;
        }
        return UNSURE;
    }

    const name = (node, rule) => {
        if (node.course) {
            const floor = rule.floors[node.course] || rule.floor;
            return done.has(baseCode(node.course)) && floor ? `${floor} or better in ${node.course}` : node.course;
        }
        if (node.all) return node.all.map((kid) => name(kid, rule)).join(' and ');
        if (node.any) {
            const names = [...new Set(node.any.map((kid) => name(kid, rule)))];
            return names.length > 4 ? `one of ${names.slice(0, 3).join(', ')} or ${names.length - 3} others` : names.join(names.some((x) => x.includes(' and ')) ? ', or ' : ' or ');
        }
        if (node.of) return `${node.atLeast} of ${node.of.map((kid) => name(kid, rule)).join(', ')}`;
        if (node.readings) return 'other courses';
        return node.text || node.unknown;
    };
    // The parts of a rule that are below the wanted value, each named once.
    const short = (node, rule, together, wanted) => {
        if (evaluate(node, rule, together) !== wanted) return [];
        if (node.all) return node.all.flatMap((kid) => short(kid, rule, together, wanted));
        if (node.readings) return []; // unclear which: the catalog's wording says it better
        if (node.any && wanted === PENDING) return node.any.flatMap((kid) => short(kid, rule, together, wanted)).slice(0, 1);
        return [name(node, rule)];
    };

    return function check(code) {
        const { text, rule } = read(code);
        const limit = catalog.limits[code] || '';
        if (!rule) return { state: 'none', text: '', limit, missing: [], pending: [], together: [], permission: false };
        let value = rule.before ? evaluate(rule.before, rule, false) : YES;
        if (value === NO && rule.placement) value = UNSURE;
        const alongside = rule.together ? evaluate(rule.together, rule, true) : YES;
        return {
            state: value === NO ? 'missing' : value === UNSURE || alongside === UNSURE ? 'unsure' : value === PENDING ? 'pending' : 'met',
            text,
            limit,
            missing: value === NO ? [...new Set(short(rule.before, rule, false, NO))] : [],
            pending: value === PENDING ? [...new Set(short(rule.before, rule, false, PENDING))] : [],
            together: alongside === NO ? [...new Set(short(rule.together, rule, true, NO))] : [],
            permission: rule.permission,
        };
    };
}

/* ── ConnectCarolina's Course List page ── */

/* Keeps only course codes, grades and terms. Returns null for a sign-in page. */
export function readCourseHistory(html) {
    const packed = String(html || '').match(/window\.highpoint\s*=\s*JSON\.parse\(decodeURIComponent\(escape\(atob\(\s*[`'"]([A-Za-z0-9+/=\s]+)[`'"]/)?.[1];
    if (!packed) return null;
    const bytes = Uint8Array.from(atob(packed.replace(/\s+/g, '')), (char) => char.charCodeAt(0));
    const page = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(page.taken)) return null;
    const codeOf = (course) => `${String(course.subject || '').trim()} ${String(course.catalog_nbr || '').trim()}`.toUpperCase();
    const history = { done: {}, now: {} };
    const keep = (code, grade) => {
        const old = history.done[code];
        if (old === undefined || NOT_PASSED.test(old) || (!NOT_PASSED.test(grade) && rank(grade) > rank(old))) history.done[code] = grade;
    };
    for (const course of page.taken) keep(codeOf(course), String(course.crse_grade_off || course.crse_grade_input || '').trim());
    for (const course of page.transferred || []) if (course.earn_credit !== 'N') keep(codeOf(course), String(course.crse_grade_off || 'TR').trim());
    for (const course of page.progress || []) if (course.stdnt_enrl_status === 'E') history.now[codeOf(course)] = String(course.term_descr || course.term || '').trim();
    return history;
}
