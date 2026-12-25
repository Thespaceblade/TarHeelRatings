/* ── Shared Tar Heel Tracker → Class Search resolver ──
 *
 * Source of truth for turning an unmet requirement into a Class Search action,
 * shared by scripts/test-tracker-pipeline.mjs and extension/reskin.js (dynamic import).
 *
 * PURE: no chrome APIs, no DOM, no fetch. Callers pass in the loaded program index
 * and requirement lookup so this module stays environment-agnostic.
 * extension/rmp.js uses matchTrackerPrograms from here when it saves a sync.
 */

import {
    classifyRequirement,
    extractExplicitSubjectCodes,
    normalizeText,
    stripRequirementPrefix,
} from './tracker-classify.mjs';

const PROGRAM_MATCH_STOP_WORDS = new Set([
    'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with',
    'course', 'courses', 'requirement', 'requirements', 'major', 'minor', 'program', 'check',
]);

const DEGREE_TOKENS = new Set(['bs', 'ba', 'bfa', 'bsph', 'baed', 'bmus', 'ab', 'bsba', 'bsn', 'bsbme']);

const GROUP_MATCH_THRESHOLD = 72;
const LOOKUP_MATCH_THRESHOLD = 60;

/* ── Text helpers ── */

function normalizeProgramMatchText(text) {
    return normalizeText(text)
        .toLowerCase()
        .replace(/[–—-]/g, ' ')
        .replace(/[^\w\s]/g, ' ')
        .replace(/\bbachelor of (?:music|fine arts)\b/g, ' ')
        .replace(/\bb\s*s\b/g, 'bs')
        .replace(/\bb\s*a\b/g, 'ba')
        .replace(/\bb\s*f\s*a\b/g, 'bfa')
        .replace(/\bb\s*s\s*p\s*h\b/g, 'bsph')
        .replace(/\bb\s*a\s*e\s*d\b/g, 'baed')
        .replace(/\bb\s*m\s*u\s*s\b/g, 'bmus')
        .replace(/\bb\s*s\s*b\s*a\b/g, 'bsba')
        .replace(/\bb\s*s\s*n\b/g, 'bsn')
        .replace(/\s+/g, ' ')
        .trim();
}

function tokenizeProgramMatchText(text) {
    return normalizeProgramMatchText(text)
        .split(' ')
        .map((token) => token.trim())
        .filter((token) => token && token.length > 1 && !PROGRAM_MATCH_STOP_WORDS.has(token));
}

function dedupeStrings(values) {
    return [...new Set((Array.isArray(values) ? values : [])
        .map((value) => String(value || '').trim())
        .filter(Boolean))];
}

function extractSubjectFromCourseCode(code) {
    const match = String(code || '').trim().match(/^([A-Z]{2,5})\s+\d/i);
    return match ? match[1].toUpperCase() : '';
}

/* Program label stem: normalized tokens with trailing degree designators removed. */
function programStem(label) {
    return tokenizeProgramMatchText(label)
        .filter((token) => !DEGREE_TOKENS.has(token))
        .join(' ')
        .trim();
}

/* ── Program matching ── */

function getProgramKindsForMatching(kind) {
    const normalized = String(kind || '').toLowerCase();
    if (!normalized) return [];
    // "Asian Studies - Chinese (BA)" is a major whose catalog page is a concentration.
    if (normalized === 'major' || normalized === 'majors') return ['major', 'concentration', 'track'];
    if (normalized === 'minors') return ['minor'];
    if (normalized === 'additional') {
        return ['track', 'concentration', 'certificate', 'program', 'major', 'minor'];
    }
    return [normalized];
}

function scoreProgramMatch(label, program) {
    const normalizedLabel = normalizeProgramMatchText(label);
    const aliases = (Array.isArray(program?.normalizedAliases) && program.normalizedAliases.length
        ? program.normalizedAliases
        : [program?.title, program?.pageTitle])
        .map(normalizeProgramMatchText)
        .filter(Boolean);

    if (!normalizedLabel || !aliases.length) return 0;
    if (aliases.includes(normalizedLabel)) return 100;

    const labelTokens = tokenizeProgramMatchText(normalizedLabel);
    if (!labelTokens.length) return 0;

    let best = 0;
    for (const alias of aliases) {
        const aliasTokens = tokenizeProgramMatchText(alias);
        if (!aliasTokens.length) continue;
        const overlap = labelTokens.filter((token) => aliasTokens.includes(token)).length;
        if (!overlap) continue;
        best = Math.max(best, Math.round((overlap / Math.max(labelTokens.length, aliasTokens.length)) * 78));
    }
    return Math.max(best, scoreAbbreviatedMatch(normalizedLabel, aliases));
}

/*
 * ConnectCarolina cuts program names to 30 characters: "Comm & Glbl Public Health (BS)",
 * "Heritage & Global Engmnt Minor". A short word stands for a longer one that starts
 * with the same letter and contains its letters in order.
 */
function isAbbreviation(a, b) {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (short === long) return true;
    if (short.length < 3 || short[0] !== long[0]) return false;
    let at = 0;
    for (const letter of long) if (letter === short[at]) at += 1;
    return at === short.length;
}

function scoreAbbreviatedMatch(label, aliases) {
    const split = (text) => {
        const tokens = tokenizeProgramMatchText(text).filter((token) => !/^(?:min|mnr|concentration|track)$/.test(token));
        return { degree: tokens.find((token) => DEGREE_TOKENS.has(token)), words: tokens.filter((token) => !DEGREE_TOKENS.has(token)) };
    };
    const wanted = split(label);
    const degrees = aliases.map((alias) => split(alias).degree).filter(Boolean);
    if (wanted.degree && degrees.length && !degrees.some((degree) => degree.startsWith(wanted.degree))) return 0;

    // Every word has to pair up, in order, or it is a different program.
    return aliases.some((alias) => {
        const { words } = split(alias);
        return words.length > 0 && words.length === wanted.words.length &&
            words.every((word, i) => word === wanted.words[i] || (words.length > 1 && isAbbreviation(wanted.words[i], word)));
    }) ? 90 : 0;
}

function matchOneProgram(trackerProgram, candidates) {
    const candidateKinds = getProgramKindsForMatching(trackerProgram.kind);
    const scoped = candidates.filter((candidate) => candidateKinds.includes(candidate.kind));
    let best = null;
    let bestScore = 0;
    let second = 0;

    scoped.forEach((candidate) => {
        const score = scoreProgramMatch(trackerProgram.label, candidate);
        // A whole major beats one of its concentrations with the same name.
        const whole = !!best && score === bestScore && !candidate.title.includes('–') && best.title.includes('–');
        if (whole) second = 0;
        if (score > bestScore || whole) {
            if (!whole) second = bestScore;
            bestScore = score;
            best = candidate;
        } else if (score > second) {
            second = score;
        }
    });

    const confident = !!best && bestScore >= 72 && (bestScore >= 96 || (bestScore - second) >= 8);
    return {
        ...trackerProgram,
        matched: confident,
        programSlug: confident ? best.slug : '',
        programTitle: confident ? best.title : '',
        programKind: confident ? best.kind : '',
        matchScore: confident ? bestScore : 0,
    };
}

/*
 * Match each tracker program declaration to a catalog program slug.
 * "Additional:" declarations prefer an already-matched major/minor sharing the
 * same label stem, so e.g. "Additional: Statistics and Analytics" binds to an
 * active Statistics major rather than a same-named minor.
 */
export function matchTrackerPrograms(activePrograms, programIndex) {
    const candidates = Object.values(programIndex?.programs || {});
    const programs = Array.isArray(activePrograms) ? activePrograms : [];

    const matched = programs.map((trackerProgram) => {
        const found = matchOneProgram(trackerProgram, candidates);
        // "Global Studies - Asia (BA)": the catalog may only know the major itself.
        const [, major, degree] = String(trackerProgram.label).match(/^(.*?) - .*?(\([A-Za-z]+\))?$/) || [];
        if (found.matched || !major) return found;
        return { ...matchOneProgram({ ...trackerProgram, label: `${major} ${degree || ''}`.trim() }, candidates), label: trackerProgram.label };
    });

    // Rebind "additional" declarations onto an already-matched non-additional plan
    // with the same label stem (prevents Additional → wrong minor when the major exists).
    matched.forEach((program) => {
        if (String(program.kind).toLowerCase() !== 'additional') return;
        const stem = programStem(program.label);
        if (!stem) return;

        const twin = matched.find((other) =>
            other !== program &&
            other.matched &&
            String(other.kind).toLowerCase() !== 'additional' &&
            programStem(other.label) === stem
        );
        if (!twin) return;
        if (program.matched && program.programSlug === twin.programSlug) return;

        program.matched = true;
        program.programSlug = twin.programSlug;
        program.programTitle = twin.programTitle;
        program.programKind = twin.programKind;
        program.matchScore = twin.matchScore;
        program.reboundFrom = 'additional-twin';
    });

    return matched;
}

export function enrichRequirements(requirements, matchedPrograms) {
    const programs = Array.isArray(matchedPrograms) ? matchedPrograms : [];
    return (Array.isArray(requirements) ? requirements : []).map((requirement) => {
        if (!requirement?.programLabel) {
            return { ...requirement, programSlug: '' };
        }
        const match = programs.find((program) =>
            program.label === requirement.programLabel &&
            (!requirement.programKind || program.kind === requirement.programKind)
        ) || programs.find((program) => program.label === requirement.programLabel);
        return {
            ...requirement,
            programSlug: match?.matched ? match.programSlug : '',
            programMatchedTitle: match?.matched ? match.programTitle : '',
            programMatchScore: match?.matchScore || 0,
        };
    });
}

/* ── Program group / lookup scoring ── */

function getRequirementProgramContext(requirement, activePrograms) {
    const programs = Array.isArray(activePrograms) ? activePrograms : [];
    const found = programs.find((program) =>
        program.label === requirement?.programLabel &&
        program.kind === requirement?.programKind
    ) || programs.find((program) => program.label === requirement?.programLabel);

    if (found) {
        return {
            matched: !!found.matched || !!requirement?.programSlug,
            programSlug: found.programSlug || requirement?.programSlug || '',
            programTitle: found.programTitle || found.label,
            kind: found.kind,
            label: found.label,
            order: found.order ?? 0,
        };
    }

    if (requirement?.programSlug) {
        return {
            matched: true,
            programSlug: requirement.programSlug,
            programTitle: requirement.programMatchedTitle || requirement.programLabel,
            kind: requirement.programKind || '',
            label: requirement.programLabel || '',
            order: 0,
        };
    }

    return null;
}

const GENERIC_SECTION_LABELS = /^(?:(?:Major|Minor|Additional) (?:Rules|Courses)|(?:School )?Core (?:Courses|Requirements)|Electives):?$/i;

// Catalog wording that describes how many to pick, not what the group is about.
const GROUP_FILLER = new Set(['select', 'selection', 'choose', 'take', 'one', 'two', 'three', 'four', 'following', 'options', 'option', 'being', 'level', 'additional']);

function groupSubjectTokens(text) {
    return tokenizeProgramMatchText(text).filter((token) => !GROUP_FILLER.has(token) && !/^\d+$/.test(token));
}

function buildRequirementSearchVariants(requirement, { withSection = true } = {}) {
    const title = normalizeText(requirement?.title || '');
    const strippedTitle = stripRequirementPrefix(title) || title;
    // "Core Courses" and the like say nothing about which courses count.
    const rawSection = stripRequirementPrefix(requirement?.sectionLabel || '');
    const sectionLabel = !withSection || GENERIC_SECTION_LABELS.test(rawSection) ? '' : rawSection;
    return dedupeStrings([
        title,
        strippedTitle,
        sectionLabel,
        sectionLabel && strippedTitle ? `${sectionLabel}: ${strippedTitle}` : '',
    ]).filter((value) => !GENERIC_SECTION_LABELS.test(value));
}

function scoreTextVariants(searchVariants, targetVariants) {
    let best = 0;

    for (const searchVariant of searchVariants) {
        const normalizedSearch = normalizeProgramMatchText(searchVariant);
        if (!normalizedSearch) continue;
        const searchTokens = tokenizeProgramMatchText(normalizedSearch);

        for (const targetVariant of targetVariants) {
            const normalizedTarget = normalizeProgramMatchText(targetVariant);
            if (!normalizedTarget) continue;

            if (normalizedSearch === normalizedTarget) return 100;
            // "Optimization (select one)" covers "Optimization and Multivariate Thinking".
            const subject = groupSubjectTokens(normalizedTarget);
            const wanted = groupSubjectTokens(normalizedSearch);
            if (subject.length === 1 && wanted[0] === subject[0]) {
                best = Math.max(best, 88);
                continue;
            }
            // Containing a single common word ("core", "additional") is not a match.
            const contained = normalizedSearch.includes(normalizedTarget) ? subject : wanted;
            if ((normalizedSearch.includes(normalizedTarget) || normalizedTarget.includes(normalizedSearch)) && contained.length >= 2) {
                best = Math.max(best, 90);
                continue;
            }

            const targetTokens = tokenizeProgramMatchText(normalizedTarget);
            if (!searchTokens.length || !targetTokens.length) continue;

            const overlap = searchTokens.filter((token) => targetTokens.includes(token));
            if (!overlap.length) continue;

            const smaller = searchTokens.length <= targetTokens.length ? searchTokens : targetTokens;
            const larger = searchTokens.length <= targetTokens.length ? targetTokens : searchTokens;
            const subset = smaller.every((token) => larger.includes(token));
            // "Additional" and "two" say nothing about the subject.
            const shared = new Set(smaller.filter((token) => !GROUP_FILLER.has(token) && !/^\d+$/.test(token)));
            if (subset && shared.size >= 2) {
                best = Math.max(best, 86);
                continue;
            }

            if (overlap.length === 1 && Math.min(searchTokens.length, targetTokens.length) > 1) continue;
            best = Math.max(best, Math.round((overlap.length / Math.max(searchTokens.length, targetTokens.length)) * 78));
        }
    }

    return best;
}

function findProgramGroupMatches(program, requirement) {
    const groups = Array.isArray(program?.groups) ? program.groups : [];
    if (!groups.length) return [];

    // The catalog often uses the tracker's own wording, even for "Core Requirements".
    const wanted = normalizeProgramMatchText(requirement?.title);
    const exact = groups.filter((group) => group.courses?.length && normalizeProgramMatchText(group.title) === wanted);
    if (wanted && exact.length) return exact.map((group) => ({ group, score: 100 }));

    // "Three Additional Courses" means picking from the catalog's lists "Group A", "Group B", …
    if (/^\w+ Additional Courses$/i.test(normalizeText(requirement?.title))) {
        const lists = groups.filter((group) => /^Group [A-Z]$/i.test(group.title || '') && group.courses?.length);
        if (lists.length) return lists.map((group) => ({ group, score: 100 }));
    }

    // The line's own title says more than the section it sits in.
    const byTitle = scoreGroups(groups, buildRequirementSearchVariants(requirement, { withSection: false }));
    return byTitle[0]?.score >= 86 ? byTitle : scoreGroups(groups, buildRequirementSearchVariants(requirement));
}

function scoreGroups(groups, searchVariants) {
    if (!searchVariants.length) return [];
    const scored = groups
        .map((group) => {
            const groupVariants = dedupeStrings([
                group.title,
                group.header,
                group.header && group.title ? `${group.header}: ${group.title}` : '',
            ]);
            return { group, score: scoreTextVariants(searchVariants, groupVariants) };
        })
        .filter(({ group, score }) => score >= GROUP_MATCH_THRESHOLD && Array.isArray(group?.courses) && group.courses.length > 0)
        .sort((a, b) => b.score - a.score);

    if (!scored.length) return [];
    const bestScore = scored[0].score;
    return scored.filter(({ score }) => score >= Math.max(GROUP_MATCH_THRESHOLD, bestScore - 6));
}

function inferSubjectCodesFromProgram(program) {
    const groups = Array.isArray(program?.groups) ? program.groups : [];
    if (!groups.length) return [];

    const counts = new Map();
    groups.forEach((group) => {
        (Array.isArray(group?.courses) ? group.courses : []).forEach((course) => {
            const subject = extractSubjectFromCourseCode(course);
            if (!subject) return;
            counts.set(subject, (counts.get(subject) || 0) + 1);
        });
    });

    const ranked = [...counts.entries()]
        .map(([subject, count]) => ({ subject, count }))
        .sort((a, b) => b.count - a.count);
    if (!ranked.length) return [];

    const topCount = ranked[0].count;
    return ranked
        .filter(({ count }) => count >= Math.max(3, Math.ceil(topCount * 0.45)))
        .map(({ subject }) => subject)
        .slice(0, 3);
}

function normalizeLookupTitle(text) {
    return normalizeProgramMatchText(stripRequirementPrefix(text));
}

function scoreLookupEntry(title, entry) {
    return scoreTextVariants([title], dedupeStrings([entry?.title, entry?.normalizedTitle]));
}

function findLookupMatch(title, lookupEntries) {
    const entries = Array.isArray(lookupEntries) ? lookupEntries : [];
    let best = null;
    let bestScore = 0;
    entries.forEach((entry) => {
        const score = scoreLookupEntry(title, entry);
        if (score > bestScore) {
            bestScore = score;
            best = entry;
        }
    });
    if (!best || bestScore < LOOKUP_MATCH_THRESHOLD || !Array.isArray(best.courses) || !best.courses.length) {
        return null;
    }
    return { entry: best, score: bestScore };
}

/* ── Candidate courses (program-scoped preferred, global lookup fallback) ── */

function resolveProgramScopedCourses(requirement, program, programIndex, activePrograms) {
    const matches = findProgramGroupMatches(program, requirement);
    if (!matches.length) return null;

    const courses = dedupeStrings(matches.flatMap(({ group }) => group.courses));
    if (!courses.length) return null;

    const sharedPrograms = [];
    (Array.isArray(activePrograms) ? activePrograms : []).forEach((other) => {
        if (!other?.matched || !other.programSlug || other.programSlug === program.slug) return;
        const otherProgram = programIndex?.programs?.[other.programSlug];
        if (!otherProgram) return;
        const otherMatches = findProgramGroupMatches(otherProgram, requirement);
        if (!otherMatches.length) return;
        const otherCourses = dedupeStrings(otherMatches.flatMap(({ group }) => group.courses));
        const overlap = courses.filter((course) => otherCourses.includes(course));
        if (!overlap.length) return;
        sharedPrograms.push({
            title: other.programTitle || otherProgram.title || other.label,
            overlapCount: overlap.length,
        });
    });

    return {
        courses,
        source: 'program_catalog',
        label: 'Possible Courses',
        matchTitle: matches[0].group.title,
        matchTitles: dedupeStrings(matches.map(({ group }) => group.title)),
        score: matches[0].score,
        programs: [{ slug: program.slug, title: program.title, kind: program.kind }],
        sharedPrograms,
    };
}

/* ── Action descriptors ── */

function directSearchAction(kind, note, extra = {}) {
    return { mode: 'direct-search', kind, note, ...extra };
}

function buttonActionsAction(kind, note, extra = {}) {
    return { mode: 'button-actions', kind, note, ...extra };
}

function disabledAction(kind, note) {
    return { mode: 'disabled', kind, note };
}

function resolveLevelRuleAction(classification, requirement, activePrograms, programIndex) {
    const { rule } = classification;
    let subjects = dedupeStrings(classification.subjects || []);

    if (!subjects.length) {
        const context = getRequirementProgramContext(requirement, activePrograms);
        const program = context?.programSlug ? programIndex?.programs?.[context.programSlug] : null;
        if (program) subjects = inferSubjectCodesFromProgram(program);
    }
    subjects = dedupeStrings(subjects);

    if (!subjects.length) {
        return disabledAction('level_rule', `This is a course-numbering rule (${rule.summary}). Pick a department in Class Search and narrow by course number.`);
    }

    // Never emit pseudo-codes like "STOR (500)" — those are not Class Search course chips
    // and incorrectly mark the card as Sections-drillable.
    if (subjects.length === 1) {
        const subject = subjects[0];
        return directSearchAction('level_rule', '', {
            searchSpec: { type: 'subject_only', subject, summary: rule.summary },
        });
    }

    return buttonActionsAction('level_rule', '', {
        choiceConfig: {
            label: 'Choose a Department Search',
            sourceNote: 'Open the most relevant department and narrow further from there.',
            options: subjects.map((subject) => ({
                label: `${subject} ${rule.label}`,
                searchMode: 'subject_only',
                searchSubject: subject,
                searchSummary: rule.summary,
                searchTitle: `${subject} ${rule.label}`,
            })),
        },
    });
}

function collectProgramCourses(program) {
    const groups = Array.isArray(program?.groups) ? program.groups : [];
    return dedupeStrings(groups.flatMap((group) => (Array.isArray(group?.courses) ? group.courses : [])));
}

function resolveProgramGroupFallback(program) {
    const courses = collectProgramCourses(program);
    if (courses.length) {
        return buttonActionsAction('program_catalog', 'No exact group match — showing courses from this program.', {
            courses,
            metadata: {
                source: 'program_catalog_fallback',
                label: 'Program Courses',
                matchTitle: program.title || '',
                score: 0,
                programs: [{ slug: program.slug, title: program.title, kind: program.kind }],
            },
        });
    }

    const subjects = inferSubjectCodesFromProgram(program);
    if (subjects.length === 1) {
        return directSearchAction('program_group', `Open ${subjects[0]} in Class Search to browse this program.`, {
            searchSpec: { type: 'subject_only', subject: subjects[0], summary: program.title || '' },
        });
    }
    if (subjects.length > 1) {
        return buttonActionsAction('program_group', 'No exact group match — choose a department to browse.', {
            choiceConfig: {
                label: 'Choose a Department Search',
                sourceNote: 'Open the most relevant department and browse from there.',
                options: subjects.map((subject) => ({
                    label: subject,
                    searchMode: 'subject_only',
                    searchSubject: subject,
                    searchSummary: program.title || '',
                    searchTitle: subject,
                })),
            },
        });
    }

    return disabledAction('program_group', 'No confident catalog group match — open the department in Class Search and browse.');
}

/*
 * Resolve one requirement into a Class Search action descriptor.
 * context = { activePrograms, programIndex, lookupEntries }
 */
export function resolveRequirementAction(requirement, context = {}) {
    const activePrograms = Array.isArray(context.activePrograms) ? context.activePrograms : [];
    const programIndex = context.programIndex || { programs: {} };
    const lookupEntries = Array.isArray(context.lookupEntries) ? context.lookupEntries : [];

    const classification = classifyRequirement(requirement);

    // UNC's own list beats anything worked out from the catalog.
    const official = context.officialCourses?.[requirement?.ref];
    if (official?.length && !['ignore_noise', 'gen_ed', 'course_code', 'or_choice'].includes(classification.kind)) {
        return buttonActionsAction('program_catalog', '', {
            courses: official,
            metadata: { label: 'Courses that count', source: 'official' },
        });
    }

    switch (classification.kind) {
        case 'ignore_noise':
            return disabledAction('ignore_noise', 'Informational line — not a searchable requirement.');

        case 'gen_ed': {
            if (classification.optionConfig?.options?.length) {
                return buttonActionsAction('gen_ed', '', {
                    choiceConfig: classification.optionConfig,
                });
            }
            const value = classification.genEdValues?.[0] || '';
            return directSearchAction('gen_ed', '', {
                searchSpec: { type: 'IDEA', attributeValue: value },
                genEdValues: classification.genEdValues,
            });
        }

        case 'constraint':
            return disabledAction('constraint', 'Tracked automatically — this rule is checked from your record, not a Class Search.');

        case 'course_code': {
            const { subject, catalog } = classification.course;
            return directSearchAction('course_code', '', {
                searchSpec: { type: 'course', subject, catalog },
                courses: [`${subject} ${catalog}`],
            });
        }

        case 'or_choice':
            return buttonActionsAction('or_choice', '', {
                courses: classification.courses,
                // "BIOL 101 and 101L" needs both; "PHYS 114 or 118" needs one.
                metadata: { label: /\b(?:or|one|two|three|four|five|any|from|of)\b/i.test(requirement?.title || '') || !/\band\b/i.test(requirement?.title || '') ? 'Choose a Course' : 'Required Courses', source: 'or_choice' },
            });

        case 'level_rule': {
            // A rule the catalog spells out word for word comes with its course list.
            const program = programIndex.programs?.[getRequirementProgramContext(requirement, activePrograms)?.programSlug];
            const listed = program && resolveProgramScopedCourses(requirement, program, programIndex, activePrograms);
            if (listed?.score === 100) {
                return buttonActionsAction('program_catalog', '', { courses: listed.courses, metadata: listed });
            }
            return resolveLevelRuleAction(classification, requirement, activePrograms, programIndex);
        }

        case 'program_group': {
            const programContext = getRequirementProgramContext(requirement, activePrograms);
            if (!programContext?.matched || !programContext.programSlug) {
                return disabledAction('unmatched_program', `Catalog match unavailable for ${requirement.programLabel || 'this program'} yet.`);
            }
            const program = programIndex?.programs?.[programContext.programSlug];
            if (!program) {
                return disabledAction('unmatched_program', `Catalog data unavailable for ${programContext.programTitle || requirement.programLabel} yet.`);
            }
            const scoped = resolveProgramScopedCourses(requirement, program, programIndex, activePrograms);
            if (scoped?.courses?.length) {
                return buttonActionsAction('program_catalog', '', {
                    courses: scoped.courses,
                    metadata: scoped,
                });
            }
            // Generic titles like "Minor Courses" often fail group match — fall back to
            // the program course list / department browse instead of a dead disabled card.
            return resolveProgramGroupFallback(program);
        }

        case 'lookup':
        default: {
            const match = findLookupMatch(classification.searchTitle || requirement?.title || '', lookupEntries);
            if (match?.entry?.courses?.length) {
                return buttonActionsAction('catalog', '', {
                    courses: match.entry.courses,
                    metadata: {
                        source: 'catalog',
                        label: 'Possible Courses',
                        matchTitle: match.entry.title,
                        score: match.score,
                        programs: Array.isArray(match.entry.programs) ? match.entry.programs : [],
                    },
                });
            }
            return disabledAction('unresolved', 'No direct Class Search is available for this requirement yet.');
        }
    }
}

export {
    getRequirementProgramContext,
    findProgramGroupMatches,
    scoreTextVariants,
    programStem,
    normalizeProgramMatchText,
};
