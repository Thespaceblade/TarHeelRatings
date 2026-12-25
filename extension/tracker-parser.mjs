/* ── Tar Heel Tracker DOM text parsing helpers ── */

const TRACKER_PAGE_IGNORE_PATTERNS = [
    /^(Tar Heel Tracker|Current page|Requirement Group|Careers|View PDF|View All|Expand All|Hide Satisfied Requirements|Expand Lines|Collapse Lines|Collapse All|Finished Loading)$/i,
    /^Navigated to /i,
    /^Lines$/i,
    /^for /i,
    /^Reminder:/i,
    /^Important\b/i,
    /^Note:/i,
    /^[•*·-]\s*/i,
    /^\d+\)\s*/i,
    /^Catalog Year\b/i,
    /^Requirement Term:/i,
    /^Requirement overview$/i,
    /^Courses$/i,
    /^\d+ (?:courses?|units?) needed$/i,
    /^\d+$/,
    /^\d+\.\d+$/,
    /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/,
    /^\d+\s+of\s+\d+\s+Requirements Satisfied$/i,
    /^Complete \d+%$/i,
    /^View Courses$/i,
    /^No Courses$/i,
    /^In Progress$/i,
    /^Completed Courses$/i,
    /^Required$/i,
    /^Completed$/i,
    /^Needed$/i,
    /^Required\s+Completed\s+Needed$/i,
    /^(SATISFIED|SATISFIED - IP|NOT SATISFIED)$/i,
    /^\((RG|RQ)\d+/i,
    /^(RG|RQ)\d+/i,
    /\((RG|RQ)\d+\)$/i,
    /^Global Limits$/i,
    /^Degree Requirements$/i,
    /^In-Progress Courses(?:\/Temporary Grades)?$/i,
    /^General Education Notices$/i,
    /^(?:Standard )?(?:Major|Minor|Additional) Rules:?$/i,
    /^First-Year Foundations$/i,
    /^Courses Taken\b.*\bLater$/i,
    /^Focus Capacities$/i,
    /^Empirical Investigative Lab(?:oratory)?$/i,
    /^Reflection and Integration:/i,
    /^Disciplinary Distribution$/i,
    /^Major: /i,
    /^Minor: /i,
    /^Additional: /i,
    /^Core Courses$/i,
    /^Subfield Check$/i,
    /^University Requirements for (Majors|Minors)$/i,
    /^Electives$/i,
    /^Non-Degree Applicable Courses$/i,
    /^Focus Capacities Tally$/i,
    /^Graduation Clearance$/i,
    /^Minimum Degree Hours\b/i,
    /^Minimum Cumulative Grade Point Average\b/i,
    /^You are following /i,
    /^Calculated Hours for Your Enrollment Appointment$/i,
    /^Required Major Courses Fulfilling General Education Requirements$/i,
    /^School Core Courses$/i,
    /^Additional Courses$/i,
    /^Additional Requirements$/i,
    /^Supplemental General Education$/i,
    /^Degree Requirements:\s+/i,
    /^Gateway:\s+/i,
    /^Level\s+\d+\s*$/i,
    /^Units$/i,
    /^Choice$/i,
    /^Minimum of \d+ credits?\b/i,
    /^Psychology Program Areas(?:\s*\([^)]*\))?$/i,
    /^(?:Major|Minor|MEJO) Courses In-Progress$/i,
    /:\s*FC-[A-Z0-9]+$/i,
    /^Required [A-Za-z ]+Fulfilling General Education/i,
    /\bBased on the\s+\d{4}-\d{4}\s+Catalog\b/i,
    /^Major\/Minor Requirements\b/i,
    /\bLimits?$/i,
    /^Grades Pending\b/i,
];

const TRACKER_CONTAINER_SUMMARY_PATTERNS = [
    /^\d+\s+of\s+\d+\s+Requirements Satisfied$/i,
    /^Complete \d+%$/i,
    /^Expand All$/i,
    /^Expand Lines$/i,
    /^Collapse Lines$/i,
    /^Collapse All$/i,
    /^Finished Loading$/i,
];

const TRACKER_REQUIREMENT_DETAIL_PATTERNS = [
    /^Required$/i,
    /^Completed$/i,
    /^Needed$/i,
    /^Required\s+Completed\s+Needed$/i,
    /^\d+$/,
    /^\d+\.\d+$/,
    /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/,
];

const TRACKER_GENERAL_SECTION_PATTERNS = [
    /^First-Year Foundations$/i,
    /^Focus Capacities$/i,
    /^Reflection and Integration:?$/i,
    /^General Education Notices$/i,
    /^University Requirements for (Majors|Minors)$/i,
    /^Campus Life Experience$/i,
    /^Degree Requirements$/i,
    /^Global Limits$/i,
];

const TRACKER_SECTION_SCOPE_PATTERNS = [
    { pattern: /^Major Rules:?$/i, kind: 'major' },
    { pattern: /^Major Courses:?$/i, kind: 'major' },
    { pattern: /^Minor Rules:?$/i, kind: 'minor' },
    { pattern: /^Minor Courses:?$/i, kind: 'minor' },
    { pattern: /^Additional Rules:?$/i, kind: 'additional' },
    { pattern: /^Additional Courses:?$/i, kind: 'additional' },
    { pattern: /^Track Requirements:?$/i, kind: 'track' },
    { pattern: /^Concentration Requirements:?$/i, kind: 'concentration' },
];

function normalizeTrackerPageLine(line) {
    return line
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripTrackerStatusPrefix(line) {
    return normalizeTrackerPageLine(String(line || ''))
        .replace(/^[∆▲•*·-]\s*/u, '')
        .replace(/^(?:Overall Requirement\s+)?(?:Not Satisfied|Satisfied(?:\s*-\s*IP)?):\s*/i, '')
        .trim();
}

export function normalizeTrackerPageTitle(line) {
    return stripTrackerStatusPrefix(line)
        .replace(/^Expand\s+/i, '')
        .replace(/\s+details$/i, '')
        .replace(/\s*\((?:RG|RQ)\d+(?::LN\d+)?\)\s*$/i, '')
        .replace(/\s*\((?:Expand|Open)\b[^)]*\)$/i, '')
        .trim();
}

function normalizeTrackerProgramLabel(label) {
    return normalizeTrackerPageLine(String(label || ''))
        .replace(/\s*\([^)]*\)\s*$/g, (match) => /\bRG|RQ\b/i.test(match) ? '' : match)
        .trim();
}

function normalizeTrackerProgramKind(kind, label = '') {
    const normalizedKind = normalizeSearchScopeKind(kind);
    if (normalizedKind !== 'additional') return normalizedKind;

    const normalizedLabel = normalizeTrackerPageTitle(label).toLowerCase();
    if (/\bminor\b/.test(normalizedLabel)) return 'minor';
    if (/\bmajor\b/.test(normalizedLabel)) return 'major';
    if (/\btrack\b/.test(normalizedLabel)) return 'track';
    if (/\bconcentration\b/.test(normalizedLabel)) return 'concentration';
    if (/\bcertificate\b/.test(normalizedLabel)) return 'certificate';
    return 'additional';
}

export function normalizeSearchScopeKind(kind) {
    const value = normalizeTrackerPageLine(kind).toLowerCase();
    if (!value) return '';
    if (value === 'majors') return 'major';
    if (value === 'minors') return 'minor';
    return value;
}

function parseTrackerProgramDeclaration(line) {
    const match = stripTrackerStatusPrefix(line).match(/^(Major|Minor|Additional|Track|Concentration|Certificate):\s*(.+)$/i);
    if (!match) return null;

    const label = normalizeTrackerProgramLabel(match[2]);
    if (!label) return null;

    return {
        kind: normalizeTrackerProgramKind(match[1], label),
        label,
    };
}

function parseTrackerFollowingProgram(line) {
    const normalizedLine = stripTrackerStatusPrefix(line);
    if (!/^You are following /i.test(normalizedLine)) return null;

    const label = normalizeTrackerProgramLabel(
        normalizedLine
            .replace(/^You are following\s+/i, '')
            .replace(/\s+requirements?.*$/i, '')
            .trim()
    );
    if (!/\b(major|minor|track|concentration|certificate)\b/i.test(label)) return null;

    const kindMatch = label.match(/\b(major|minor|track|concentration|certificate)\b/i);
    return {
        kind: normalizeTrackerProgramKind(kindMatch?.[1] || 'additional', label),
        label,
    };
}

function parseTrackerCatalogYear(line) {
    const match = stripTrackerStatusPrefix(line).match(/^Catalog Year\b[:\s-]*(20\d{2}-20\d{2})/i);
    return match?.[1] || '';
}

function parseTrackerStatusLine(line) {
    const normalized = normalizeTrackerPageLine(line);
    if (!normalized) return null;

    if (/^NOT SATISFIED$/i.test(normalized)) {
        return { status: 'not_satisfied', title: '', overall: false };
    }

    const inlineMatch = normalized.match(/^(?:[∆▲•*·-]\s*)?(Overall Requirement\s+)?Not Satisfied:\s*(.+)$/i);
    if (!inlineMatch) return null;

    return {
        status: 'not_satisfied',
        title: normalizeTrackerPageTitle(inlineMatch[2]),
        overall: !!inlineMatch[1],
    };
}

function isTrackerGeneralSectionLine(line) {
    const normalized = normalizeTrackerPageTitle(line);
    return TRACKER_GENERAL_SECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

function getMostRecentProgram(activePrograms, desiredKind, currentProgram) {
    const normalizedKind = normalizeSearchScopeKind(desiredKind);
    if (currentProgram && currentProgram.kind === normalizedKind) {
        return currentProgram;
    }

    for (let index = activePrograms.length - 1; index >= 0; index -= 1) {
        const program = activePrograms[index];
        if (program.kind === normalizedKind) return program;
    }

    return null;
}

function resolveSectionProgram(line, activePrograms, currentProgram) {
    const normalized = normalizeTrackerPageTitle(line);
    if (!normalized) return { program: currentProgram, sectionLabel: '' };

    const scopedSection = TRACKER_SECTION_SCOPE_PATTERNS.find(({ pattern }) => pattern.test(normalized));
    if (scopedSection) {
        return {
            // "Additional Courses" is also a plain heading inside a major or minor.
            program: (/^Additional Courses/i.test(normalized) && currentProgram) ||
                getMostRecentProgram(activePrograms, scopedSection.kind, currentProgram),
            sectionLabel: normalized,
        };
    }

    if (isTrackerGeneralSectionLine(normalized)) {
        return {
            program: null,
            sectionLabel: normalized,
        };
    }

    if (/^(Core Courses|Electives|Subfield Check|Course Check|School Core Courses|Additional Courses|Additional Requirements|Supplemental General Education|Required Major Courses Fulfilling General Education Requirements|Degree Requirements:|Gateway:|Psychology Program Areas)\b/i.test(normalized)) {
        return {
            program: currentProgram,
            sectionLabel: normalized,
        };
    }

    return {
        program: currentProgram,
        sectionLabel: '',
    };
}

function pushActiveProgram(activePrograms, declaration) {
    const normalizedLabel = normalizeTrackerProgramLabel(declaration?.label);
    const kind = normalizeTrackerProgramKind(declaration?.kind, normalizedLabel);
    if (!normalizedLabel || !kind) return null;

    const existing = activePrograms.find((program) => program.kind === kind && program.label === normalizedLabel);
    if (existing) return existing;

    const program = {
        kind,
        label: normalizedLabel,
        order: activePrograms.length,
    };
    activePrograms.push(program);
    return program;
}

function buildTrackerLineContexts(lines) {
    const activePrograms = [];
    const lineContexts = [];
    let currentProgram = null;
    let currentSectionLabel = '';
    let catalogYear = '';

    lines.forEach((line, index) => {
        const declaration = parseTrackerProgramDeclaration(line) || parseTrackerFollowingProgram(line);
        if (declaration) {
            currentProgram = pushActiveProgram(activePrograms, declaration);
            currentSectionLabel = '';
        } else {
            const lineCatalogYear = parseTrackerCatalogYear(line);
            if (lineCatalogYear) {
                catalogYear = lineCatalogYear;
            }

            const nextScope = resolveSectionProgram(line, activePrograms, currentProgram);
            if (nextScope.program !== currentProgram || nextScope.sectionLabel) {
                currentProgram = nextScope.program;
                currentSectionLabel = nextScope.sectionLabel || currentSectionLabel;
            }
        }

        lineContexts[index] = {
            programKind: currentProgram?.kind || '',
            programLabel: currentProgram?.label || '',
            sectionLabel: currentSectionLabel || '',
        };
    });

    return {
        catalogYear,
        activePrograms,
        lineContexts,
    };
}

function isTrackerPageNoiseLine(line) {
    const normalized = normalizeTrackerPageTitle(line);
    if (!normalized) return true;
    if (normalized.length > 110) return true;
    if (/\bGPA\b|\bgrade (?:point )?average\b/i.test(normalized)) return true;
    if (/\.$/.test(normalized) && !/^(Course Check:|Subfield Check:)/i.test(normalized)) {
        return true;
    }
    if (/\b(?:students?\s+must|the following|a minimum|effective fall|if you have|this line|course sharing rules|all inquiries must be sent|courses? used|courses? with grades|below is a list)\b/i.test(normalized)) {
        return true;
    }
    return TRACKER_PAGE_IGNORE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function isTrackerContainerSummaryLine(line) {
    const normalized = normalizeTrackerPageLine(line);
    return TRACKER_CONTAINER_SUMMARY_PATTERNS.some((pattern) => pattern.test(normalized));
}

function isTrackerRequirementDetailLine(line) {
    const normalized = normalizeTrackerPageLine(line);
    if (!normalized) return true;
    return TRACKER_REQUIREMENT_DETAIL_PATTERNS.some((pattern) => pattern.test(normalized));
}

function extractTrackerRequirementDetails(lines, titleIndex, statusIndex) {
    const nearby = lines
        .slice(titleIndex + 1, statusIndex)
        .map(normalizeTrackerPageLine)
        .filter(Boolean);
    const joined = nearby.join(' ');
    const tallyMatch = joined.match(/Required\s+Completed\s+Needed\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/i);

    if (tallyMatch && Number(tallyMatch[3]) > 0) {
        return `${tallyMatch[1]} required, ${tallyMatch[2]} completed, ${tallyMatch[3]} needed`;
    }

    return '';
}

function extractInlineTrackerRequirementDetails(lines, statusIndex) {
    const boundary = Math.min(lines.length, statusIndex + 6);
    const nearby = lines
        .slice(statusIndex + 1, boundary)
        .map(normalizeTrackerPageLine)
        .filter((line) => line && !parseTrackerStatusLine(line));
    const joined = nearby.join(' ');
    const tallyMatch = joined.match(/(?:Required\s+Completed\s+Needed|Courses|Units)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/i);

    if (tallyMatch && Number(tallyMatch[3]) > 0) {
        return `${tallyMatch[1]} required, ${tallyMatch[2]} completed, ${tallyMatch[3]} needed`;
    }

    return '';
}

const NOT_A_COURSE_LINE = /\bGPA\b|grade point|\blimits?\b|in[- ]progress|grades pending|^(?:Expand|Collapse|View|Hide)\b|^(?:Major|Minor|Additional): |\(R[GQ]\d+/i;

function findTrackerRequirementTitle(lines, statusIndex, lineContexts) {
    const scanStart = Math.max(0, statusIndex - 10);

    for (let titleIndex = statusIndex - 1; titleIndex >= scanStart; titleIndex--) {
        // Anything above another status line belongs to a different requirement.
        if (parseTrackerStatusLine(lines[titleIndex])) break;
        const candidate = normalizeTrackerPageTitle(lines[titleIndex]);
        if (!candidate || isTrackerPageNoiseLine(candidate) || isTrackerRequirementDetailLine(candidate)) {
            continue;
        }

        const betweenLines = lines.slice(titleIndex + 1, statusIndex);
        if (betweenLines.some(isTrackerContainerSummaryLine)) {
            continue;
        }

        return {
            title: candidate,
            details: extractTrackerRequirementDetails(lines, titleIndex, statusIndex),
            context: lineContexts?.[titleIndex] || { programKind: '', programLabel: '', sectionLabel: '' },
        };
    }

    // An unmet course line worded like prose ("Select one of the following:") is still a
    // requirement. Only lines carry an LN number; sections list theirs separately.
    const own = normalizeTrackerPageTitle(lines[statusIndex - 1] || '');
    if (/^\(RQ\d+:LN\d+\)/i.test(lines[statusIndex + 1] || '') && lineContexts?.[statusIndex - 1]?.programLabel &&
        !isTrackerRequirementDetailLine(own) && !NOT_A_COURSE_LINE.test(own)) {
        return { title: own, details: '', context: lineContexts[statusIndex - 1], explicit: true };
    }

    return {
        title: '',
        details: '',
        context: { programKind: '', programLabel: '', sectionLabel: '' },
    };
}

/* "(RQ0991:LN0070)" next to the status identifies the line: "991:70". */
function findRequirementRef(lines, statusIndex) {
    const match = String(lines[statusIndex + 1] || '').match(/\bRQ(\d+)(?::LN(\d+))?/i);
    return match ? `${Number(match[1])}${match[2] ? `:${Number(match[2])}` : ''}` : '';
}

function pushRequirement(requirements, title, details = '', context = {}, explicit = false, ref = '') {
    let normalizedTitle = normalizeTrackerPageTitle(title);
    if (!normalizedTitle || (!explicit && isTrackerPageNoiseLine(normalizedTitle))) {
        return;
    }
    // Limits on what may count (transfer credits, repeats) are not courses to take.
    if (!context?.programLabel && /^Global Limits$/i.test(context?.sectionLabel || '')) return;
    // Shown in the summary, as a section and as a line; it is one requirement.
    if (/^Campus Life Experience(?: Requirement)?$/i.test(normalizedTitle)) {
        normalizedTitle = 'Campus Life Experience';
        context = {};
    }
    const normalizedContext = {
        programKind: context?.programKind || '',
        programLabel: normalizeTrackerProgramLabel(context?.programLabel || ''),
        sectionLabel: normalizeTrackerPageTitle(context?.sectionLabel || ''),
    };
    const existing = requirements.find((req) =>
        req.title === normalizedTitle &&
        (req.programKind || '') === normalizedContext.programKind &&
        (req.programLabel || '') === normalizedContext.programLabel &&
        (req.sectionLabel || '') === normalizedContext.sectionLabel
    );
    if (existing) {
        if (!existing.details && details) {
            existing.details = details;
        }
        // A section and its only line can share a title; the line is the exact one.
        if (ref.includes(':') && !existing.ref?.includes(':')) existing.ref = ref;
        return;
    }
    requirements.push({
        title: normalizedTitle,
        status: 'Not Satisfied',
        details,
        ...normalizedContext,
        ...(ref ? { ref } : {}),
    });
}

/*
 * Unmet sections that are closed on the page, so their courses are not in the text.
 * An open section or line is always followed by its "(RQ1234…)" description.
 */
function findClosedSections(lines) {
    const start = lines.findIndex((line) => /^(?:Expand|Collapse) (?:Lines|All)$/i.test(line));
    if (start < 0 || !lines.some((line) => /^\(RQ\d+/i.test(line))) return [];
    const closed = [];
    for (let i = start; i < lines.length; i++) {
        const status = parseTrackerStatusLine(lines[i]);
        if (status?.status !== 'not_satisfied' || status.title) continue;
        if (/^(?:\((?:RQ|RG)\d+|Required\b)/i.test(lines[i + 1] || '')) continue;
        closed.push(normalizeTrackerPageTitle(lines[i - 1] || ''));
    }
    return closed.filter(Boolean);
}

export function parseTrackerPageData(fullText) {
    const requirements = [];
    const lines = fullText
        .replace(/\r/g, '')
        .split('\n')
        .map(normalizeTrackerPageLine)
        .filter(Boolean);
    const { catalogYear, activePrograms, lineContexts } = buildTrackerLineContexts(lines);

    for (let i = 0; i < lines.length; i++) {
        const statusLine = parseTrackerStatusLine(lines[i]);
        if (!statusLine || statusLine.status !== 'not_satisfied') continue;

        if (statusLine.title) {
            if (statusLine.overall) continue;
            pushRequirement(
                requirements,
                statusLine.title,
                extractInlineTrackerRequirementDetails(lines, i),
                lineContexts?.[i] || { programKind: '', programLabel: '', sectionLabel: '' }
            );
            continue;
        }

        const { title, details, context, explicit } = findTrackerRequirementTitle(lines, i, lineContexts);
        if (title) {
            pushRequirement(requirements, title, details, context, explicit, findRequirementRef(lines, i));
        }
    }

    const campusLifeMatch = fullText.match(/Campus Life Experience[\s\S]{0,800}?Required\s+Completed\s+Needed\s+(\d+)\s+(\d+)\s+(\d+)/i);
    if (campusLifeMatch && Number(campusLifeMatch[3]) > 0) {
        pushRequirement(
            requirements,
            'Campus Life Experience',
            `${campusLifeMatch[1]} required, ${campusLifeMatch[2]} completed, ${campusLifeMatch[3]} needed`
        );
    }

    return {
        requirements,
        context: {
            catalogYear,
            activePrograms,
        },
        closedSections: findClosedSections(lines),
    };
}

export function parseTrackerPageText(fullText) {
    return parseTrackerPageData(fullText).requirements;
}

export function parseTrackerTextWithContext(fullText) {
    return parseTrackerPageData(fullText);
}

export function parseTrackerText(fullText) {
    return parseTrackerPageText(fullText);
}
