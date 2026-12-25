// Made-up students, each with their own tracker, term offerings and schedule. No real
// student data. Requirement wording follows UNC's catalog and What-If reports; the
// graduate tracker is a best guess.
import { cartPage, schedulePage, searchPage, trackerPage, sec } from './mock-pages.mjs';

const SUBJECTS = { BIOL: 'BIOLOGY', CHEM: 'CHEMISTRY', PHYS: 'PHYSICS', NURS: 'NURSING', ECON: 'ECONOMICS', POLI: 'POLITICAL SCIENCE', MATH: 'MATHEMATICS', BIOS: 'BIOSTATISTICS', EPID: 'EPIDEMIOLOGY', ENGL: 'ENGLISH', IDST: 'INTERDISCIPLINARY STUDIES', RELI: 'RELIGIOUS STUDIES' };
const HEAD = ['View PDF', 'Collapse All', 'Requirement Group', '4 of 11 Requirements Satisfied'];
const done = (title, ref) => [title, 'SATISFIED', `(${ref}) Met.`];
const need = (title, ref, count = '0/1') => [title, 'NOT SATISFIED', `(${ref})`, 'Courses', count];
const group = (title, rg) => [title, 'NOT SATISFIED', `(${rg}) Requirements.`];
const lab = (n, nbr, ...rest) => ({ ...sec(n, nbr, ...rest), comp: 'LAB' });
const rec = (n, nbr, ...rest) => ({ ...sec(n, nbr, ...rest), comp: 'REC' });
const row = (code, id, days, start, end, wait = '-') => [`${code} ${id}`, 'A CLASS', 'Alice Tester', days, start, end, '01/06 - 05/06', 'Hall', wait, '3', 'Open menu'];

const CHEM102 = { title: 'General Chemistry II', sections: [sec('001', 5001, 'MoWeFr', '10:10 am', '11:00 am', 'Alice Tester'), rec('601', 5002, 'Th', '3:30 pm', '4:20 pm', 'Bob Sample'), rec('602', 5003, 'Fr', '1:25 pm', '2:15 pm', 'Bob Sample', 'Closed', '0/24')] };
const CHEM102L = { title: 'Chemistry Lab II', sections: [lab('401', 5004, 'Tu', '2:00 pm', '4:50 pm', 'Carol Mock'), lab('402', 5005, 'We', '6:00 pm', '8:50 pm', 'Carol Mock')] };

export const STUDENTS = {
    firstYear: {
        about: 'first-year in Biology, nothing finished',
        requirements: 15,
        want: { 'BIOL 101': 'Fits', 'BIOL 101L': 'Fits', 'CHEM 102': 'Fits', 'CHEM 102L': 'Fits', 'PHYS 114': 'Fits', 'PHYS 118': 'Not offered', 'BIOL 103': 'Not offered', 'ENGL 105': 'Fits' },
        tracker: [...HEAD, ...group('First-Year Foundations', 'RG1001'), ...need('First-Year Thriving', 'RQ1001:LN0010'), ...need('ENGL 105', 'RQ1002:LN0010'),
            ...group('Focus Capacities', 'RG1002'), ...['Aesthetic and Interpretive Analysis', 'Creative Expression, Practice, and Production', 'Engagement with the Human Past', 'Ethical and Civic Values', 'Global Understanding and Engagement', 'Natural Scientific Investigation', 'Power, Difference, and Inequality', 'Quantitative Reasoning', 'Ways of Knowing'].flatMap((t, i) => need(t, `RQ20${i + 10}:LN0010`)),
            ...group('Major: Biology - Biology (BS)', 'RG1700'), 'Major Rules:', ...need('BIOL 101 and 101L', 'RQ3000:LN0010', '0/2'), ...need('CHEM 102 and 102L', 'RQ3000:LN0020', '0/2'), ...need('PHYS 114 or 118', 'RQ3000:LN0030'), ...need('Fundamentals Core Courses', 'RQ3000:LN0040', '0/3')],
        // Only the last of the 123 sections has a seat, on the third page.
        courses: { 'ENGL 105': { title: 'English Composition', sections: Array.from({ length: 123 }, (_, i) => sec(String(i + 1).padStart(3, '0'), 7000 + i, 'TuTh', '5:00 pm', '6:15 pm', 'Alice Tester', i === 122 ? 'Open' : 'Closed', i === 122 ? '1/19' : '0/19')) }, 'CHEM 102': CHEM102, 'CHEM 102L': CHEM102L, 'BIOL 101': { title: 'Principles of Biology', sections: [sec('001', 5010, 'MoWeFr', '9:05 am', '9:55 am', 'Kevin Example')] }, 'BIOL 101L': { title: 'Biology Lab', sections: [lab('401', 5011, 'Mo', '11:15 am', '1:05 pm', 'Kevin Example')] }, 'PHYS 114': { title: 'Physics', sections: [sec('001', 5012, 'TuTh', '8:00 am', '9:15 am', 'Bob Sample')] } },
        schedule: [],
    },
    transfer: {
        about: 'transfer in Economics with transfer credit',
        requirements: 2,
        want: { 'ECON 400': 'Fits', 'MATH 347': 'Conflicts', 'STOR 415': 'Full', 'COMP 110': 'Not offered' },
        tracker: [...HEAD, ...group('Global Limits', 'RG1026'), 'Transfer Credits', 'NOT SATISFIED', '(RQ1347) A limit.', 'ECON 1XX', 'TRANSFER', 'HIST ---', '4.00',
            ...group('Major: Economics (BS)', 'RG1705'), 'Major Rules:', ...done('Gateway Requirement', 'RQ3101:LN0010'), 'ECON 101', 'Transfer Credit', 'TR', '3.00',
            ...need('ECON 400', 'RQ3101:LN0020'), ...need('Select two of the following:', 'RQ3101:LN0030', '1/2'), 'MATH 381', 'Transfer Credit', 'TR', '3.00'],
        courses: { 'ECON 400': { title: 'Economic Statistics', sections: [sec('001', 5101, 'TuTh', '11:00 am', '12:15 pm', 'Alice Tester')] }, 'STOR 415': { title: 'Optimization', sections: [sec('001', 5102, 'MoWe', '1:25 pm', '2:40 pm', 'Bob Sample', 'Waitlisted', '0/40')] }, 'MATH 347': { title: 'Linear Algebra', sections: [sec('001', 5103, 'MoWeFr', '10:10 am', '11:00 am', 'Carol Mock')] } },
        schedule: [row('MATH 383', '001-LEC (5190)', 'MoWeFr', '10:10 AM', '11:00 AM')],
    },
    senior: {
        about: 'senior with one class left',
        requirements: 1,
        want: { 'POLI 150': 'Conflicts' },
        tracker: [...HEAD, ...done('First-Year Foundations', 'RG1001'), ...done('Focus Capacities', 'RG1002'), ...group('Major: Political Science (BA)', 'RG1711'), 'Major Rules:', ...done('POLI 100', 'RQ3200:LN0010'), ...need('POLI 150', 'RQ3200:LN0020')],
        courses: { 'POLI 150': { title: 'International Relations', sections: [sec('001', 5201, 'TuTh', '12:30 pm', '1:45 pm', 'Alice Tester')] } },
        schedule: [row('POLI 400', '001-LEC (5290)', 'TuTh', '12:30 PM', '1:45 PM')],
    },
    finished: {
        about: 'senior with everything finished',
        requirements: 0,
        want: {},
        tracker: ['View PDF', 'Collapse All', 'Requirement Group', '11 of 11 Requirements Satisfied', ...done('First-Year Foundations', 'RG1001'), 'Major: Political Science (BA)', 'SATISFIED', '(RG1711) Met.', ...done('POLI 100', 'RQ3200:LN0010'), ...done('POLI 150', 'RQ3200:LN0020')],
        courses: {}, schedule: [],
    },
    double: {
        about: 'double major with two minors that overlap',
        requirements: 7,
        want: { 'STOR 415': 'Fits', 'MATH 233': 'Conflicts', 'STOR 455': 'Fits', 'RELI 101': 'Not offered', 'CHEM 102': 'Fits' },
        tracker: [...HEAD, ...group('Major: Economics (BS)', 'RG1705'), 'Major Rules:', ...need('STOR 415', 'RQ3101:LN0030'), ...need('MATH 233', 'RQ3101:LN0040'),
            ...group('Major: Statistics and Analytics (BS)', 'RG1730'), 'Major Rules:', ...need('STOR 415', 'RQ2489:LN0010'), ...need('MATH 233', 'RQ2489:LN0020'), ...need('STOR 455', 'RQ2489:LN0030'),
            ...group('Minor: Religious Studies', 'RG2002'), 'Minor Rules:', ...need('RELI 101', 'RQ2002:LN0010'), ...group('Minor: Chemistry', 'RG2003'), 'Minor Rules:', ...need('CHEM 102', 'RQ2003:LN0010')],
        courses: { 'STOR 415': { title: 'Optimization', sections: [sec('001', 5301, 'TuTh', '11:00 am', '12:15 pm', 'Carol Mock')] }, 'MATH 233': { title: 'Calculus III', sections: [sec('001', 5302, 'MoWeFr', '8:00 am', '8:50 am', 'Carol Mock'), rec('401', 5303, 'Tu', '8:00 am', '8:50 am', 'Carol Mock')] }, 'STOR 455': { title: 'Data Analysis', sections: [sec('001', 5304, 'TuTh', '3:30 pm', '4:45 pm', 'Bob Sample')] }, 'CHEM 102': CHEM102 },
        schedule: [row('ECON 410', '001-LEC (5390)', 'Tu', '8:00 AM', '8:50 AM')],
    },
    nursing: {
        about: 'Nursing, with labs, clinicals and several meeting times',
        requirements: 4,
        want: { 'NURS 301': 'Conflicts', 'NURS 302': 'Conflicts', 'NURS 310': 'Fits', 'NURS 401': 'No set time' },
        tracker: [...HEAD, ...group('Major: Nursing (BSN)', 'RG1750'), 'Major Rules:', ...need('NURS 301', 'RQ3400:LN0010'), ...need('NURS 302', 'RQ3400:LN0020'), ...need('NURS 310', 'RQ3400:LN0030'), ...need('NURS 401', 'RQ3400:LN0040')],
        courses: {
            // The second meeting is the one that clashes.
            'NURS 301': { title: 'Foundations', sections: [{ ...sec('001', 5401, 'Mo', '8:00 am', '9:50 am', 'Alice Tester'), more: [['We', '1:00 pm', '4:50 pm']] }] },
            'NURS 302': { title: 'Health Assessment', sections: [sec('001', 5402, 'Tu', '8:00 am', '9:50 am', 'Bob Sample'), { ...sec('601', 5403, 'Fr', '7:00 am', '3:00 pm', 'Bob Sample'), comp: 'CLN' }] },
            'NURS 310': { title: 'Pathophysiology', sections: [{ ...sec('001', 5404, 'Th', '8:00 am', '9:50 am', 'Carol Mock'), more: [['Sa', '9:00 am', '11:50 am']] }] },
            'NURS 401': { title: 'Practicum', sections: [{ ...sec('001', 5405, '', '', '', 'Carol Mock'), comp: 'PRA' }] },
        },
        schedule: [row('PSYC 101', '001-LEC (5490)', 'We', '2:30 PM', '3:45 PM'), row('BIOL 252', '401-LAB (5491)', 'Fr', '9:00 AM', '11:50 AM')],
    },
    waitlisted: {
        about: 'only on waitlists, enrolled in nothing',
        requirements: 2,
        want: { 'POLI 150': 'Conflicts', 'POLI 100': 'Fits' },
        tracker: [...HEAD, ...group('Major: Political Science (BA)', 'RG1711'), 'Major Rules:', ...need('POLI 150', 'RQ3200:LN0020'), ...need('POLI 100', 'RQ3200:LN0010')],
        courses: { 'POLI 150': { title: 'International Relations', sections: [sec('001', 5201, 'TuTh', '12:30 pm', '1:45 pm', 'Alice Tester')] }, 'POLI 100': { title: 'American Government', sections: [sec('001', 5202, 'MoWe', '9:05 am', '9:55 am', 'Alice Tester')] } },
        schedule: [row('ECON 101', '001-LEC (5590)', 'TuTh', '12:30 PM', '1:45 PM', '14')],
    },
    graduate: {
        about: 'graduate student with a blank Acad Career',
        requirements: 3,
        want: { 'BIOS 660': 'Fits', 'BIOS 762': 'Fits', 'BIOS 763': 'Not offered', 'EPID 710': 'Conflicts' },
        career: '',
        tracker: [...HEAD, ...group('Major: Biostatistics (MS)', 'RG4100'), 'Major Rules:', ...need('BIOS 660', 'RQ4100:LN0010'), ...need('BIOS 762 or BIOS 763', 'RQ4100:LN0020'), ...need('EPID 710', 'RQ4100:LN0030')],
        courses: Object.fromEntries([['BIOS 660', 5601, 'MoWe'], ['BIOS 762', 5602, 'TuTh'], ['EPID 710', 5603, 'Fr']].map(([code, nbr, days]) => [code, { title: 'Graduate Course', career: 'Graduate', sections: [sec('001', nbr, days, '9:05 am', '10:20 am', 'Alice Tester')] }])),
        schedule: [row('BIOS 740', '001-LEC (5690)', 'Fr', '9:05 AM', '10:20 AM')],
    },
};

export function studentPages(name, options = {}) {
    const student = STUDENTS[name];
    return {
        tracker: trackerPage(student.tracker), schedule: schedulePage(student.schedule),
        cart: cartPage([['STOR 101-001', 'A CLASS', 'TuTh', '3:30PM', '4:45PM', 'Alice Tester', '3.00', 'Open 5/40']]),
        search: searchPage({ latency: 60, courses: student.courses, subjects: SUBJECTS, career: student.career ?? 'Undergraduate', ...options }),
    };
}
