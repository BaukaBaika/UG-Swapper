// Warwick reference data + helpers.
// Term dates come live from the public Tabula API (https://tabula.warwick.ac.uk/api/v1/termdates).
// The snapshot below is used only when the live call is not possible.
// Departments/modules: a starter list. When Tabula sync is configured (see README),
// the database tables `departments` and `modules` are filled from the official API.

export const TERMS_SNAPSHOT = [
  ['Pre-term vacation', '2025-08-01', '2025-10-05'], ['Autumn term', '2025-10-06', '2025-12-14'],
  ['Christmas vacation', '2025-12-15', '2026-01-11'], ['Spring term', '2026-01-12', '2026-03-22'],
  ['Easter vacation', '2026-03-23', '2026-04-26'], ['Summer term', '2026-04-27', '2026-07-05'],
  ['Summer vacation', '2026-07-06', '2026-10-04'],
  ['Pre-term vacation', '2026-08-01', '2026-10-04'], ['Autumn term', '2026-10-05', '2026-12-13'],
  ['Christmas vacation', '2026-12-14', '2027-01-10'], ['Spring term', '2027-01-11', '2027-03-21'],
  ['Easter vacation', '2027-03-22', '2027-04-25'], ['Summer term', '2027-04-26', '2027-07-04'],
  ['Summer vacation', '2027-07-05', '2027-10-03'],
  ['Pre-term vacation', '2027-08-01', '2027-10-03'], ['Autumn term', '2027-10-04', '2027-12-12'],
  ['Christmas vacation', '2027-12-13', '2028-01-09'], ['Spring term', '2028-01-10', '2028-03-19'],
  ['Easter vacation', '2028-03-20', '2028-04-23'], ['Summer term', '2028-04-24', '2028-07-02'],
  ['Summer vacation', '2028-07-03', '2028-10-01'],
].map(([name, start, end]) => ({ name, start, end }));

// Turn a Tabula termdates response into [{name,start,end}]
export function parseTerms(json) {
  const t = json?.terms;
  if (!Array.isArray(t) || !t.length) return null;
  return t.map(x => ({ name: /term$/i.test(x.name) || /vacation/i.test(x.name) ? x.name : x.name + ' term', start: x.start, end: x.end }))
    .filter(x => x.start && x.end);
}

// "Autumn term · week 9" for today
export function termLabel(terms, now = new Date()) {
  const d = now.toISOString().slice(0, 10);
  // the newest matching period wins (vacations overlap at year boundaries)
  const cur = [...terms].reverse().find(t => t.start <= d && d <= t.end);
  if (!cur) return '';
  if (/vacation/i.test(cur.name)) return cur.name;
  const week = Math.floor((Date.parse(d) - Date.parse(cur.start)) / 6048e5) + 1;
  return `${cur.name} · week ${week}`;
}

export const FACULTIES = ['Arts', 'Social Sciences', 'Science, Engineering and Medicine', 'Cross-faculty'];

// code = module-code prefix used by that department
export const DEPARTMENTS = [
  ['CX', 'Classics and Ancient History', 'Arts'],
  ['EN', 'English and Comparative Literary Studies', 'Arts'],
  ['FI', 'Film and Television Studies', 'Arts'],
  ['HI', 'History', 'Arts'],
  ['HA', 'History of Art', 'Arts'],
  ['FR', 'Modern Languages and Cultures — French', 'Arts'],
  ['GE', 'Modern Languages and Cultures — German', 'Arts'],
  ['IT', 'Modern Languages and Cultures — Italian', 'Arts'],
  ['HP', 'Modern Languages and Cultures — Hispanic Studies', 'Arts'],
  ['PH', 'Philosophy', 'Arts'],
  ['TH', 'Theatre and Performance Studies', 'Arts'],
  ['IB', 'Warwick Business School', 'Social Sciences'],
  ['EC', 'Economics', 'Social Sciences'],
  ['IE', 'Education Studies', 'Social Sciences'],
  ['LA', 'Law', 'Social Sciences'],
  ['PO', 'Politics and International Studies', 'Social Sciences'],
  ['SO', 'Sociology', 'Social Sciences'],
  ['IM', 'Centre for Interdisciplinary Methodologies', 'Social Sciences'],
  ['CH', 'Chemistry', 'Science, Engineering and Medicine'],
  ['CS', 'Computer Science', 'Science, Engineering and Medicine'],
  ['ES', 'Engineering', 'Science, Engineering and Medicine'],
  ['LF', 'Life Sciences', 'Science, Engineering and Medicine'],
  ['BS', 'Life Sciences (BS modules)', 'Science, Engineering and Medicine'],
  ['MA', 'Mathematics', 'Science, Engineering and Medicine'],
  ['PX', 'Physics', 'Science, Engineering and Medicine'],
  ['PS', 'Psychology', 'Science, Engineering and Medicine'],
  ['ST', 'Statistics', 'Science, Engineering and Medicine'],
  ['MD', 'Warwick Medical School', 'Science, Engineering and Medicine'],
  ['MS', 'Warwick Medical School (MS modules)', 'Science, Engineering and Medicine'],
  ['WM', 'WMG', 'Science, Engineering and Medicine'],
  ['IL', 'Institute for Advanced Teaching and Learning', 'Cross-faculty'],
  ['GD', 'Global Sustainable Development', 'Cross-faculty'],
].map(([code, name, faculty]) => ({ code, name, faculty }));

export const deptOf = code => String(code || '').toUpperCase().slice(0, 2);

export const FORUM_SPECIAL = [
  { key: 'general', name: 'General', desc: 'Anything about timetables, modules and student life.' },
  { key: 'swaps', name: 'Swap tips', desc: 'How swaps work, who to ask, what to watch out for.' },
];

export const CATALOGUE_URL = 'https://courses.warwick.ac.uk/';
export const TERMDATES_URL = 'https://tabula.warwick.ac.uk/api/v1/termdates';
