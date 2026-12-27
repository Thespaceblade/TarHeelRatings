// Synthetic ConnectCarolina pages. No real student data belongs in this file.
// Shapes follow the live site as seen on 2026-12-22.
const BASE = 'https://cs.cc.unc.edu/psc/campus/EMPLOYEE/SA/s/';
export const URLS = {
    search: `${BASE}WEBLIB_HCX_CM.H_CLASS_SEARCH.FieldFormula.IScript_Main?institution=UNCCH&term=2272`,
    cart: `${BASE}WEBLIB_HCX_EN.H_SHOPPING_CART.FieldFormula.IScript_Main`,
    schedule: `${BASE}WEBLIB_HCX_EN.H_SCHEDULE.FieldFormula.IScript_Main`,
    tracker: `${BASE}WEBLIB_HCX_RE.H_DEGREE_PROGRESS.FieldFormula.IScript_Main`,
    report: `${BASE}WEBLIB_HCX_RE.H_DEGREE_PROGRESS.FieldFormula.IScript_DegreeProgress`, // and ...Crs
    history: `${BASE}WEBLIB_HCX_RE.H_COURSE_LIST.FieldFormula.IScript_Main`,
    dashboard: `${BASE}WEBLIB_HCX_GN.H_DASHBOARD.FieldFormula.IScript_Main`,
    whatIf: `${BASE}WEBLIB_HCX_RE.H_WHAT_IF.FieldFormula.IScript_Main/report/1/group/__all__`,
};

const page = (title, body, script = '') => `<!doctype html><html><head><title>${title}</title>
<style>body{font:14px sans-serif;margin:0;padding:16px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.cx-MuiCard-root{border:1px solid #ccc;padding:12px;margin:8px 0}[role=row]{display:flex}[role=gridcell],[role=columnheader],[role=rowheader]{width:130px;padding:6px}
[role=option]{padding:4px;background:#eef}</style></head><body>
<header><h1>${title}</h1><div><button aria-label="Preferences Menu">Preferences Menu</button></div></header>
${body}<script>${script}</script></body></html>`;

// Each course maps to its sections: [section, classNbr, days, start, end, instructor, status, seats].
export const sec = (n, nbr, days, start, end, prof, status = 'Open', seats = '16/45') => ({ n, nbr, days, start, end, prof, status, seats });
export const COURSES = {
    'AAAD 101': { title: 'Introduction to Africa', sections: [sec('001', 6204, 'MoWeFr', '9:05 am', '9:55 am', 'Kevin Example')] },
    'STOR 320': { title: 'Introduction to Data Science', sections: [sec('001', 6201, 'TuTh', '3:30 pm', '4:45 pm', 'Alice Tester')] },
    'STOR 455': { title: 'Methods of Data Analysis', sections: [sec('001', 6202, 'TuTh', '3:30 pm', '4:45 pm', 'BOB SAMPLE,Carol Mock'), sec('003', 6203, 'MoWeFr', '12:20 pm', '1:10 pm', 'Alice Tester')] },
    // The real site returns 455H when you search for 455.
    'STOR 455H': { title: 'Methods of Data Analysis', sections: [sec('001', 7349, 'TuTh', '2:00 pm', '3:15 pm', 'Kevin Example', 'Waitlisted', '0/24')] },
    // Offered, but every section is full: hidden while "Show Open Classes Only" is ticked.
    'STOR 415': { title: 'Introduction to Optimization', sections: [sec('001', 6300, 'TuTh', '11:00 am', '12:15 pm', 'Carol Mock', 'Closed', '0/40')] },
    // First-year seminars have two-digit numbers, and some first-year sections look like "03F".
    'AMST 65': { title: 'First-Year Seminar', sections: [sec('03F', 6400, 'TuTh', '9:30 am', '10:45 am', 'Alice Tester')] },
    // STOR 520 is deliberately not offered.
};
const SUBJECTS = ['AFRICAN, AFR-AMER, DIASPORA', 'BIOSTATISTICS', 'STATS AND OPERATIONS RESEARCH', 'COMPUTER SCIENCE'];
const CODE_FOR = { [SUBJECTS[0]]: 'AAAD', [SUBJECTS[1]]: 'BIOS', [SUBJECTS[2]]: 'STOR', [SUBJECTS[3]]: 'COMP' };

// Shapes below were checked against the live site on 2026-12-22: a treegrid table in wide
// windows, cards below ~1150px, the course code only in the heading, and most values
// repeated for screen readers. Reset leaves old results up; clicking Search clears them.
// `slow` gives one course its own delay; answers can then arrive out of step with the clicks.
export function searchPage({ latency = 300, results = [], layout = 'table', slow = {}, terms = ['2027 Spring'], term = terms[0], courses = COURSES, subjects = {}, career = 'Undergraduate', extraMeetings = 'stacked' } = {}) {
    const labels = [...SUBJECTS, ...Object.values(subjects)];
    const codeFor = { ...CODE_FOR, ...Object.fromEntries(Object.entries(subjects).map(([code, label]) => [label, code])) };
    const ids = { TERM: 'bd30e068-9add', ACAD_CAREER: '27a88226-e48b', SUBJECT: '66d9bc1c-2ef3', CATALOG_NBR: 'CATALOG_NBR' };
    const field = (key, label) => `<div class="cx-MuiFormControl-root"><label for="${ids[key]}">${label}</label><input id="${ids[key]}" autocomplete="off"></div>`;
    return page('Class Search', `
<form onsubmit="return false">${field('TERM', 'Term *')}${field('ACAD_CAREER', 'Acad Career *')}${field('SUBJECT', 'Subject')}${field('CATALOG_NBR', 'Catalog #')}
<button type="submit" id="go">Search</button><button type="button" id="reset">Reset Filters</button>
<label class="cx-MuiFormControlLabel-root"><span><input type="checkbox" id="openOnly" value="true" checked></span><span>Show Open Classes Only</span></label></form>
<div id="options"></div><div id="results"><p>Select search criteria to view classes.</p></div>`, `
const COURSES=${JSON.stringify(courses)},CODE_FOR=${JSON.stringify(codeFor)},IDS=${JSON.stringify(ids)};
const OPT={TERM:${JSON.stringify(terms)},ACAD_CAREER:['Undergraduate','Graduate'],SUBJECT:${JSON.stringify(labels)}};
const $=id=>document.getElementById(IDS[id]||id); window.searches=[]; window.openOnlySeen=[];
$('TERM').value='${term}'; const SLOW=${JSON.stringify(slow)}; $('ACAD_CAREER').value='${career}';
const DAY={Mo:'Monday',Tu:'Tuesday',We:'Wednesday',Th:'Thursday',Fr:'Friday',Sa:'Saturday'};
const twice=(v,sr)=>'<span aria-hidden="true">'+v+'</span><span class="sr-only">'+(sr||v)+'</span>';
const days=d=>twice(d,d.match(/../g).map(x=>DAY[x]).join(' '));
const stat=s=>'<div><span>'+s.status+'</span> <span>'+(s.status==='Waitlisted'?'985/999':s.seats)+'</span>'+(s.status==='Waitlisted'?' <span>Open</span> <span>'+s.seats+'</span>':'')+' <span class="sr-only">'+s.status+', '+s.seats.replace('/',' of ')+' seats available</span></div>';
// Several meeting times: the live site stacks them in one row ('stacked'); 'rows' is a spare.
const meets=s=>[[s.days,s.start,s.end],...(s.more||[])]; const EXTRA='${extraMeetings}';
const col=(s,i)=>(EXTRA==='stacked'?meets(s):meets(s).slice(0,1)).map(m=>'<div>'+(m[i]?(i?twice(m[i]):days(m[i])):twice('-'))+'</div>').join('');
const more=s=>EXTRA==='stacked'?'':meets(s).slice(1).map(m=>'<tr class="cx-MuiTableRow-root"><td></td><td></td><td></td><td>'+days(m[0])+'</td><td>'+twice(m[1])+'</td><td>'+twice(m[2])+'</td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
const row=s=>'<tbody class="cx-MuiTableBody-root"><tr class="cx-MuiTableRow-root"><td><button aria-expanded="false" aria-label="Expand"></button></td><td>'+s.n+' - '+(s.comp||'LEC')+' ('+s.nbr+') <span class="sr-only">Lecture Section '+s.n+', Class Number '+s.nbr+'</span></td><td>'+twice('A','Session A')+'</td><td>'+col(s,0)+'</td><td>'+col(s,1)+'</td><td>'+col(s,2)+'</td><td>'+twice('Hanes Hall-Rm 0120')+'</td><td><div class="instr"><span>'+s.prof+'</span></div></td><td>01/06 - 05/06</td><td>'+stat(s)+'</td><td><span class="sr-only">Lecture Section '+s.n+', Class Number '+s.nbr+' Additional Actions</span><button>...</button></td></tr>'+more(s)+'</tbody>';
const HEADS=['SECTION','SESSION','DAYS','START','END','ROOM','INSTRUCTOR','DATES','STATUS'];
const table=(c)=>'<table role="treegrid" class="cx-MuiTable-root"><thead><tr><th><span class="sr-only">Expand/Collapse</span></th>'+HEADS.map(h=>'<th role="columnheader"><div>'+h+'</div></th>').join('')+'<th><span class="sr-only">Actions</span></th></tr></thead><tbody><tr><td></td></tr></tbody>'+c.sections.map(row).join('')+'</table>';
const cards=(c)=>c.sections.map(s=>'<div class="cx-MuiPaper-root cx-MuiCard-root"><div class="cx-MuiCardHeader-root"><span aria-hidden="true">'+s.n+'-'+(s.comp||'LEC')+' ('+s.nbr+')</span> <span class="sr-only">Lecture Section '+s.n+', Class Number '+s.nbr+'</span></div><div class="cx-MuiCardContent-root"><div>Section: '+s.n+'</div><div>Session: Session A</div><div>Status: '+stat(s)+'</div>'+meets(s).map(m=>'<div>Days: '+(m[0]?days(m[0]):'TBA')+'</div><div>Start: '+twice(m[1]||'-')+'</div><div>End: '+twice(m[2]||'-')+'</div>').join('')+'<div>Room: '+twice('Hanes Hall-Rm 0120')+'</div><div class="f"><span>Instructor:</span><span class="nm">'+s.prof+'</span></div><div>Dates: 01/06 - 05/06</div></div></div>').join('');
// 50 sections to a page, with a pager above and below, as on the live site.
const PAGE=50; window.pagesSeen=[]; let lastCodes=[];
const pager=(n,of)=>of<2?'':'<nav>'+[['Go to first page',1,n===1],['Go to previous page',n-1,n===1],...Array.from({length:of},(_,i)=>[(i+1===n?'':'Go to ')+'page '+(i+1),i+1,false,i+1===n]),['Go to next page',n+1,n===of],['Go to last page',of,n===of]].map(([l,to,off,cur])=>'<button type="button" aria-label="'+l+'" '+(cur?'aria-current="true" ':'')+(off?'disabled ':'')+'onclick="turnTo('+to+')">'+to+'</button>').join('')+'</nav>';
window.turnTo=n=>{window.pagesSeen.push(n);$('results').innerHTML='<nav><button aria-current="true" aria-label="page '+n+'">'+n+'</button></nav><div role="progressbar">...</div>';setTimeout(()=>window.showCourses(lastCodes,n),${latency})};
const cut=(list,n)=>{let at=0;const from=(n-1)*PAGE;return list.map(([code,c])=>{const own=c.sections.filter((s,i)=>at+i>=from&&at+i<from+PAGE);at+=c.sections.length;return [code,{...c,sections:own}]}).filter(([,c])=>c.sections.length)};
window.showCourses=(codes,pageNo=1)=>{lastCodes=codes;const open=$('openOnly').checked;const list=codes.map(c=>[c,COURSES[c]]).filter(([,c])=>c&&(!c.career||c.career===$('ACAD_CAREER').value)).map(([code,c])=>[code,{...c,sections:c.sections.filter(s=>!open||s.status==='Open')}]).filter(([,c])=>c.sections.length);
 const bar=pager(pageNo,Math.ceil(list.reduce((n,[,c])=>n+c.sections.length,0)/PAGE));
 $('results').innerHTML=list.length?bar+cut(list,pageNo).map(([code,c])=>'<div class="cx-MuiGrid-root cx-MuiGrid-item"><h2 class="cx-MuiTypography-root cx-MuiTypography-h2">'+c.title+' <span class="cx-MuiTypography-root">| '+code+'</span></h2>'+('${layout}'==='cards'?cards(c):table(c))+'</div>').join('')+bar:"<p>We're sorry, no classes were found that match your search criteria. Try adjusting your search criteria.</p>"};
for(const id in OPT){$(id).addEventListener('input',e=>{const q=e.target.value.toLowerCase();$('options').innerHTML='';
 if(!q)return; OPT[id].filter(o=>o.toLowerCase().includes(q)).forEach(o=>{const d=document.createElement('div');d.setAttribute('role','option');d.textContent=o;
 d.onclick=()=>{$(id).value=o;$('options').innerHTML=''};$('options').append(d)})})}
$('reset').onclick=()=>{for(const id of ['SUBJECT','CATALOG_NBR'])$(id).value=''};
$('go').onclick=()=>{const code=(CODE_FOR[$('SUBJECT').value]||'?')+' '+$('CATALOG_NBR').value;window.searches.push(code);window.openOnlySeen.push($('openOnly').checked);
 $('results').innerHTML='<div role="progressbar"></div>';
 setTimeout(()=>window.showCourses(Object.keys(COURSES).filter(c=>c.startsWith(code))),SLOW[code]||${latency})};
if(${JSON.stringify(results)}.length)window.showCourses(${JSON.stringify(results)});`);
}

// Narrow windows: the Schedule and Shopping Cart lists turn into labelled cards.
const fields = (pairs) => pairs.map(([k, v]) => `<div><dt>${k}<span aria-hidden="true">:</span></dt><dd><div>${v}</div></dd></div>`).join('');
export const scheduleCardsPage = (rows) => page('Schedule', `<div class="cx-MuiFormControl-root"><label for="t1">Term *</label><input id="t1" value="2027 Spring"></div><ul aria-label="Class Schedule">
${rows.map(([code, prof, days, start, end, wait]) => `<li><div class="cx-MuiPaper-root cx-MuiCard-root"><div class="cx-MuiCardHeader-root"><h3>${code}</h3><button>View Details<span class="sr-only">for ${code}</span></button></div><div class="cx-MuiCardContent-root"><dl>${fields([['Section', '001'], ['Wait List Position', wait], ['Units', '3']])}</dl><dl>${fields([['Instructor', prof], ['Days', days], ['Start', start], ['End', end], ['Dates', '01/06 - 05/06']])}</dl></div></div></li>`).join('')}</ul>`);
export const cartCardsPage = (rows) => page('Shopping Cart', `<div><input id="search" placeholder="Search"></div><ul>
${rows.map(([code, prof]) => `<li><div class="cx-MuiPaper-root"><h3>${code}: A CLASS</h3><dl>${fields([['Section', '001-LEC (6201)'], ['Units', '3']])}</dl><dl>${fields([['Days', 'TuTh'], ['Start', '3:30 pm'], ['End', '4:45 pm'], ['Instructor', prof]])}</dl></div></li>`).join('')}</ul>`);

export function schedulePage(rows) {
    const heads = ['Class', 'Description', 'Instructor', 'Days', 'Start', 'End', 'Dates', 'Room', 'Wait List Position', 'Units', 'Actions'];
    return page('Schedule', `<div class="cx-MuiFormControl-root"><label for="t1">Term *</label><input id="t1" value="2027 Spring"></div><div role="treegrid" aria-label="Class Schedule">
<div style="display:none"><div role="progressbar"></div></div>
<div role="row">${heads.map((h) => `<div role="columnheader">${h}</div>`).join('')}</div>
${rows.map((r) => `<div role="row"><div style="display:flex">${r.map((c) => `<div role="gridcell"><span>${c}</span></div>`).join('')}</div></div>`).join('')}</div>`);
}

export function cartPage(rows) {
    const heads = ['CLASS', 'DESCRIPTION', 'DAYS', 'START', 'END', 'INSTRUCTOR', 'UNITS', 'STATUS'];
    return page('Shopping Cart', `<div><input id="search" placeholder="Search"></div><div role="treegrid" aria-label="Enrollment_Classes">
<div role="row">${heads.map((h) => `<div role="columnheader">${h}</div>`).join('')}</div>
${rows.map((r) => `<div role="row">${r.map((c) => `<div role="gridcell"><span>${c}</span></div>`).join('')}</div>`).join('')}</div>`);
}

export function trackerPage(custom) {
    const lines = custom || ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied',
        'Major: Statistics and Analytics (BS)', 'NOT SATISFIED', 'Major Rules:', 'Core Courses',
        'STOR 320 or STOR 520', 'NOT SATISFIED', 'Courses', '0/1', 'STOR 455', 'NOT SATISFIED', 'Courses', '0/1'];
    return page('Tar Heel Tracker', lines.map((l) => (/^(View PDF|Collapse All)$/.test(l) ? `<div><button>${l}</button></div>` : `<div>${l}</div>`)).join('\n'));
}

/*
 * The page students actually use: a left menu around a TargetContent frame. The outer
 * page copies the frame's title, and the menu slides open when it is used.
 */
export const SHELL_URL = URLS.search.split('WEBLIB')[0].replace('/psc/', '/psp/') + 'WEBLIB_HCX_GN.H_DASHBOARD.FieldFormula.IScript_Main';
export const dashboardPage = () => page('Dashboard', '<p>Class Search, Shopping Cart, Academics</p>');
export function shellPage() {
    const section = (title, id, links) => `<li><div><button role="link" title="${title}" onclick="toggle('${id}')"><span>${title}</span></button></div>
<ul id="${id}" hidden>${links.map(([label, url]) => `<li><a role="link" href="${url}" onclick="go(event, this)">${label}</a></li>`).join('')}</ul></li>`;
    return `<!doctype html><html><head><title>Dashboard</title><style>body{margin:0;font:14px sans-serif}
#nav{position:fixed;z-index:2;left:0;top:0;bottom:0;width:64px;overflow:hidden;background:#13294b;transition:width .6s}#nav.wide{width:320px}
#nav ul{list-style:none;margin:0;padding:0}#nav button,#nav a{display:block;width:100%;height:40px;box-sizing:border-box;padding:10px;text-align:left}#nav a{background:#cdd}
iframe{position:fixed;left:64px;top:0;border:0;width:calc(100vw - 64px);height:100vh}</style></head><body>
<nav id="nav"><ul>${section('Class Information', 'HPT_CX_CLASS_INFORMATION_CHILDREN', [['Browse Classes', '#'], ['Class Search', URLS.search]])}
<li><a role="link" title="Schedule" href="${URLS.schedule}" onclick="go(event, this)"><span>Schedule</span></a></li>
${section('Academics', 'HPT_CX_RECORDS_CHILDREN', [['Test Scores', '#'], ['Tar Heel Tracker', URLS.tracker]])}</ul></nav>
<iframe id="main_iframe" name="TargetContent" src="${URLS.dashboard}"></iframe><script>
const frame = document.querySelector('iframe'), nav = document.getElementById('nav');
frame.onload = () => { document.title = frame.contentDocument.title; };
function toggle(id) { nav.classList.add('wide'); const list = document.getElementById(id); list.hidden = !list.hidden; }
function go(event, link) { event.preventDefault(); nav.classList.remove('wide'); document.querySelectorAll('#nav ul ul').forEach((ul) => { ul.hidden = true; }); frame.src = link.href; }
</script></body></html>`;
}

/* The Course List page keeps its data packed in a script. Rows are "COMP 110 B", or "COMP 210 2026 Fall" while in progress. */
export function historyPage({ taken = [], transferred = [], progress = [], waitlisted = [] }) {
    const rows = (list, make) => list.map((row) => { const [subject, catalog_nbr, ...rest] = row.split(' '); return { subject, catalog_nbr, ...make(rest.join(' ')) }; });
    const data = { student_id: 'SECRET-ID', student_name: 'SECRET NAME', planned: rows(['STOR 415'], () => ({})),
        taken: rows(taken, (crse_grade_off) => ({ crse_grade_off })), transferred: rows(transferred, () => ({ crse_grade_off: 'TR', earn_credit: 'Y' })),
        progress: [...rows(progress, (term_descr) => ({ term_descr, stdnt_enrl_status: 'E' })), ...rows(waitlisted, (term_descr) => ({ term_descr, stdnt_enrl_status: 'W' }))] };
    return page('Course List', '', 'window.highpoint = JSON.parse(decodeURIComponent(escape(atob(`' + Buffer.from(JSON.stringify(data)).toString('base64') + '`))));');
}

/*
 * The data behind the tracker's "View Courses" buttons. `lists` maps "requirement:line"
 * to [title, courses, delay]. Records how many requests overlap and when each began.
 */
export function reportApi(lists, log = {}) {
    Object.assign(log, { active: 0, most: 0, started: [] });
    return async (url) => {
        const query = new URL(url).searchParams;
        if (!/IScript_DegreeProgressCrs/.test(url)) {
            return JSON.stringify({ analysis_db_seq: '7', tscrpt_type: 'ADDAR', saa_career_rpt: 'UGRD', groups: [{ rqrmnt_group: '001730', requirements: Object.entries(lists).map(([ref, [title]]) => {
                const [requirement, line] = ref.split(':');
                return { requirement: requirement.padStart(9, '0'), rq_line_nbr: line.padStart(4, '0'), rl_descr: title, rl_satisfied: false, hasCourses: true };
            }) }] });
        }
        const ref = `${Number(query.get('requirement'))}:${Number(query.get('rq_line_nbr'))}`;
        log.started.push({ ref, at: Date.now() });
        log.most = Math.max(log.most, ++log.active);
        await new Promise((resolve) => setTimeout(resolve, lists[ref][2] || 100));
        log.active -= 1;
        return JSON.stringify({ courses: lists[ref][1].map((code) => {
            const [subject, catalog_nbr, taken] = code.split(' ');
            return { subject, catalog_nbr, is_taken: !!taken, is_in_progress: false };
        }) });
    };
}

const HEAD = ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'Major: Statistics and Analytics (BS)', 'NOT SATISFIED', 'Major Rules:', 'Core Courses'];
export const TRACKER = {
    withFull: [...HEAD, 'STOR 320 or STOR 520', 'NOT SATISFIED', 'Courses', '0/1', 'STOR 415', 'NOT SATISFIED', 'Courses', '0/1', 'STOR 455', 'NOT SATISFIED', 'Courses', '0/1'],
    // STOR 455 finished since the first sync.
    after455: [...HEAD, 'STOR 320 or STOR 520', 'NOT SATISFIED', 'Courses', '0/1', 'STOR 455', 'SATISFIED', 'Courses', '1/1'],
    // A page that rendered its header and one satisfied group, but not the rest yet.
    halfLoaded: ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'First-Year Foundations', 'SATISFIED'],
    // One group open, the group holding STOR 320/455 closed by hand.
    partlyCollapsed: ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'Major: Statistics and Analytics (BS)', 'NOT SATISFIED', 'Major Rules:', 'Core Courses', 'NOT SATISFIED',
        'Minor: Religious Studies', 'NOT SATISFIED', '(RQ2002) Requirements for the minor.', 'Minor Rules:', 'Core Courses', 'RELI 101', 'NOT SATISFIED', '(RQ2002:LN0010)', 'Courses', '0/1'],
    // 65 electives, more than fit without "Show all".
    longList: ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'Major: Data Science (BS)', 'NOT SATISFIED', 'Major Rules:', 'Core Courses', 'Six Upper Division Electives', 'NOT SATISFIED', 'Courses', '0/6', 'Optimization and Multivariate Thinking', 'NOT SATISFIED', 'Courses', '0/1'],
    // Lines with the numbers that their official course lists are filed under.
    withRefs: ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'Major: Studio Art (BFA)', 'NOT SATISFIED', '(RG1738) Major.',
        'Four Tier II Courses', 'NOT SATISFIED', '(RQ3234:LN0040)', 'Courses', '0/4', 'Five Tier III Courses', 'NOT SATISFIED', '(RQ3234:LN0050)', 'Courses', '0/5', 'STOR 455', 'NOT SATISFIED', '(RQ3234:LN0060)', 'Courses', '0/1'],
    // Seen on the live site: a limit that is not a requirement, and a pick-from-lists line.
    limitsAndLists: ['View PDF', 'Collapse All', 'Requirement Group', '5 of 9 Requirements Satisfied', 'Global Limits', 'NOT SATISFIED', '(RG1026) Limits.', 'Transfer Credits', 'NOT SATISFIED', '(RQ1347) A limit.', 'Major: Statistics and Analytics (BS)', 'NOT SATISFIED', '(RG1730) Major.', 'Major Rules:', 'Additional Courses', 'NOT SATISFIED', '(RQ2489)', 'Three Additional Courses', 'NOT SATISFIED', '(RQ2489:LN0060) From list A or B.', 'Courses', '0/3'],
};
