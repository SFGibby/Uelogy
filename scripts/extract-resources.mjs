#!/usr/bin/env node
// Pull the Finance Resource Guide out of Colten's legacy HTML export
// (scripts/source/resources.html, no longer served publicly) and fold it into
// the authored Resources content the app reads.
//
//   node scripts/extract-resources.mjs          # dry run: report what would change
//   node scripts/extract-resources.mjs --write  # merge into the files below
//   node scripts/extract-resources.mjs --calc   # only refresh calc-financiers.json
//
// Outputs (only with --write):
//   lib/sales-ops/resources-content.json  Resources tabs (ResourceFrame, search, chat)
//   lib/sales-ops/calc-financiers.json    financier table for the native calculator
//   public/sales-ops/data/serviceable-states.json
//
// resources-content.json is hand-edited too (Solrite, Current cycle, tab
// labels), so --write merges instead of overwriting: sections that came from
// the HTML are replaced by id (or title), authored-only sections and tabs are
// kept where they are, and tab labels + heroes stay as authored. The schema
// is fixed; other code reads it.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'scripts', 'source', 'resources.html');
const OUT = join(ROOT, 'lib', 'sales-ops', 'resources-content.json');
const CALC_OUT = join(ROOT, 'lib', 'sales-ops', 'calc-financiers.json');
const WRITE = process.argv.includes('--write');
const CALC_ONLY = process.argv.includes('--calc');

const html = readFileSync(SRC, 'utf8');

const TAB_LABELS = {
  sales: 'Contact Guide',
  finance: 'Finance',
  calc: 'Calculator',
  adders: 'Adders',
  equipment: 'Equipment',
  faqs: 'FAQs',
};

// --- primitives ----------------------------------------------------------

function decode(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(s) {
  return decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function sanitize(innerHtml) {
  let out = innerHtml;
  out = out.replace(/\s(on\w+)="[^"]*"/g, '');
  out = out.replace(/\sstyle="[^"]*"/g, '');
  out = out.replace(/\scontenteditable="[^"]*"/g, '');
  out = out.replace(/<a\s+/g, '<a target="_blank" rel="noopener noreferrer" ');
  return out.trim();
}

// Grab the slice of HTML for a single <div class="page..." id="page-{key}">...
// up to the next sibling page div. We rely on the authored structure where
// each page is a top-level div inside the body.
function pageSlice(key) {
  const open = html.indexOf(`id="page-${key}"`);
  if (open === -1) return '';
  // Find start of opening tag before this id
  const divStart = html.lastIndexOf('<div', open);
  // Walk forward and track div depth to find the matching close.
  let i = divStart;
  let depth = 0;
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = i;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('</')) {
      depth--;
      if (depth === 0) return html.slice(divStart, m.index + m[0].length);
    } else {
      depth++;
    }
  }
  return html.slice(divStart);
}

// Match balanced <div ...>...</div>. Pass the index at the opening tag.
function matchBalancedDiv(src, openStart) {
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = openStart;
  let depth = 0;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith('</')) {
      depth--;
      if (depth === 0) return { end: m.index + m[0].length, inner: src.slice(openStart, m.index + m[0].length) };
    } else {
      depth++;
    }
  }
  return { end: src.length, inner: src.slice(openStart) };
}

function findAllDivsByClass(src, cls) {
  // Return list of { start, inner } for each <div class="..."> whose class list contains `cls`.
  const results = [];
  const re = /<div\s+class="([^"]*)"[^>]*>/g;
  let m;
  while ((m = re.exec(src))) {
    const classes = m[1].split(/\s+/);
    if (!classes.includes(cls)) continue;
    const { end, inner } = matchBalancedDiv(src, m.index);
    results.push({ start: m.index, end, inner, openTag: m[0], attrs: m[1] });
  }
  return results;
}

function attr(openTag, name) {
  const re = new RegExp(`\\s${name}="([^"]*)"`);
  const m = openTag.match(re);
  return m ? m[1] : '';
}

// --- unit extractors -----------------------------------------------------

function extractCards(sectionHtml) {
  const cards = [];
  const re = /<div\s+class="(info-card[^"]*)"[^>]*>/g;
  let m;
  while ((m = re.exec(sectionHtml))) {
    const classes = m[1];
    const { end, inner } = matchBalancedDiv(sectionHtml, m.index);
    const highlight = /\bhighlight\b/.test(classes);
    const titleMatch = inner.match(/<h4[^>]*>([\s\S]*?)<\/h4>/);
    const title = titleMatch ? stripTags(titleMatch[1]) : '';
    const bodyMatch = inner.match(/<div class="card-body"[^>]*>([\s\S]*?)<\/div>\s*(?=<div|$|<\/div)/);
    const body = bodyMatch ? sanitize(bodyMatch[1]) : '';
    if (title || body) cards.push({ title, body, highlight });
    re.lastIndex = end;
  }
  return cards;
}

function extractFinancierPanels(sectionHtml) {
  const panels = [];
  // Only match <div class="financier " ...> — the trailing space (or boundary)
  // distinguishes a real panel from .financier-pills / .financier-name / etc.
  const re = /<div\s+class="financier(?:\s+[^"]*)?"\s+id="([^"]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(sectionHtml))) {
    const id = m[1];
    const { end, inner } = matchBalancedDiv(sectionHtml, m.index);
    const nameMatch = inner.match(/<div class="financier-name[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const name = nameMatch ? stripTags(nameMatch[1]) : id;
    const metaMatch = inner.match(/<div class="financier-meta"[^>]*>([\s\S]*?)<\/div>/);
    const meta = metaMatch ? stripTags(metaMatch[1]) : '';
    // Grab the body wrapper to limit card extraction to inside this panel.
    const bodyIdx = inner.indexOf('class="financier-body"');
    const bodyScope = bodyIdx >= 0 ? inner.slice(bodyIdx) : inner;
    const cards = extractCards(bodyScope);
    panels.push({ id, name, meta, cards });
    re.lastIndex = end;
  }
  return panels;
}

function extractTable(src, id) {
  const re = new RegExp(`<table[^>]*id="${id}"[^>]*>([\\s\\S]*?)</table>`);
  const m = src.match(re);
  if (!m) return null;
  const body = m[1];
  const headRow = body.match(/<thead[^>]*>([\s\S]*?)<\/thead>/);
  const headings = [];
  if (headRow) {
    const ths = [...headRow[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)];
    for (const th of ths) headings.push(stripTags(th[1]));
  }
  const rows = [];
  const bodyMatch = body.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/);
  if (bodyMatch) {
    const trs = [...bodyMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)];
    for (const tr of trs) {
      const cells = [...tr[1].matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/g)].map(c => sanitize(c[2]));
      if (cells.length) rows.push(cells);
    }
  }
  return { headings, rows };
}

function extractCategoryPills(pageHtml) {
  const pillBlock = pageHtml.match(/<div class="financier-pills"[^>]*>([\s\S]*?)<\/div>/);
  if (!pillBlock) return [];
  const pills = [...pillBlock[1].matchAll(/<button[^>]*data-(?:pill|catpill)="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  return pills.map(p => ({ key: p[1], label: stripTags(p[2]) }));
}

function extractHero(pageHtml, key) {
  const h1 = pageHtml.match(/<h1[^>]*id="[^"]*"[^>]*>([\s\S]*?)<\/h1>/);
  const sub = pageHtml.match(/<p class="sub"[^>]*>([\s\S]*?)<\/p>/);
  return {
    title: h1 ? stripTags(h1[1]) : TAB_LABELS[key],
    subtitle: sub ? stripTags(sub[1]) : '',
  };
}

// --- per-page extractors -------------------------------------------------

function extractSalesPage() {
  const page = pageSlice('sales');
  const panels = extractFinancierPanels(page);
  const sections = [];

  // Contact directory table (if present on this page)
  const dir = extractTable(page, 'contactDirectoryTable');
  if (dir) {
    sections.push({
      kind: 'table',
      title: 'Quick contact directory',
      description: 'Fastest line to each support team.',
      content: dir,
    });
  }

  // Each financier panel becomes a section with info-cards.
  for (const p of panels) {
    sections.push({
      kind: 'cards',
      id: p.id,
      title: p.name,
      cards: p.cards,
    });
  }

  return { key: 'sales', label: TAB_LABELS.sales, hero: extractHero(page, 'sales'), sections };
}

function extractFinancePage() {
  const page = pageSlice('finance');
  const sections = [];
  const compare = extractTable(page, 'compareTable');
  if (compare) {
    sections.push({
      kind: 'table',
      title: 'Quick comparison',
      description: 'All partners, side by side.',
      content: compare,
    });
  }
  const panels = extractFinancierPanels(page);
  for (const p of panels) {
    sections.push({
      kind: 'financier',
      id: p.id,
      title: p.name,
      meta: p.meta,
      cards: p.cards,
    });
  }
  return {
    key: 'finance',
    label: TAB_LABELS.finance,
    hero: extractHero(page, 'finance'),
    pills: extractCategoryPills(page),
    sections,
  };
}

function extractCollapsiblePage(key) {
  const page = pageSlice(key);
  const panels = extractFinancierPanels(page);
  const sections = panels.map(p => ({
    kind: 'cards',
    id: p.id,
    title: p.name,
    cards: p.cards,
  }));
  return {
    key,
    label: TAB_LABELS[key],
    hero: extractHero(page, key),
    pills: extractCategoryPills(page),
    sections,
  };
}

function extractFaqsPage() {
  const page = pageSlice('faqs');
  const panels = extractFinancierPanels(page);
  // Each FAQ panel contains one card; flatten into {question, answer}.
  const items = panels.map(p => ({
    id: p.id,
    question: p.name,
    answer: p.cards[0]?.body ?? '',
  }));
  return {
    key: 'faqs',
    label: TAB_LABELS.faqs,
    hero: extractHero(page, 'faqs'),
    pills: extractCategoryPills(page),
    sections: [{ kind: 'faq', title: 'FAQs', content: { items } }],
  };
}

function extractCalcPage() {
  // The calculator is a native React component now (components/sales-ops/
  // Calculator.tsx). This card only exists so search and chat can find it.
  const page = pageSlice('calc');
  const hero = extractHero(page, 'calc');
  return {
    key: 'calc',
    label: TAB_LABELS.calc,
    hero,
    sections: [
      {
        kind: 'cards',
        title: 'Comparison calculator',
        cards: [
          {
            title: 'Compare cash, loan, lease and PPA',
            body: CALC_CARD_BODY,
            highlight: true,
          },
        ],
      },
    ],
  };
}

const CALC_CARD_BODY = "<p>Enter the system price and the homeowner's utility bill, pick the financiers to compare, and see the starting payment, 25-year total and savings against staying on the utility for each one. Loans use the approved rate, term and dealer fee. Lease and PPA use the starting payment from the proposal. Estimates only, not a financing offer.</p>";

// Calculator financier table, straight from the legacy page's embedded data.
function extractCalcGuide() {
  const m = html.match(/<script type="application\/json" id="embedded-data">([\s\S]*?)<\/script>/);
  if (!m) return null;
  const guide = JSON.parse(m[1]).calcGuide;
  if (!guide) return null;
  return { financiers: guide.financiers ?? [], settings: guide.settings ?? {} };
}

// Pair an authored section with its extracted twin: same id first, then same
// title (finance ids were re-slugged for ?financier= deep links, so
// "fin-concert" in the HTML is "concert-finance-propel" in the app).
function findTwin(section, candidates) {
  return (section.id && candidates.find(c => c.id === section.id))
    || candidates.find(c => c.title === section.title)
    || null;
}

// Merge freshly extracted tabs into the authored file. See header comment.
// Matched sections keep the authored id so existing deep links still land.
function mergeTabs(authored, extracted) {
  const tabs = authored.tabs.map(at => {
    const et = extracted.find(t => t.key === at.key);
    if (!et) return at;
    const used = new Set();
    const sections = at.sections.map(s => {
      const twin = findTwin(s, et.sections.filter(c => !used.has(c)));
      if (!twin) return s;
      used.add(twin);
      return s.id ? { ...twin, id: s.id } : twin;
    });
    for (const s of et.sections) if (!used.has(s)) sections.push(s);
    return { ...at, pills: et.pills ?? at.pills, sections };
  });
  for (const et of extracted) if (!tabs.some(t => t.key === et.key)) tabs.push(et);
  return tabs;
}

// --- run ------------------------------------------------------------------

const extractedTabs = [
  extractSalesPage(),
  extractFinancePage(),
  extractCalcPage(),
  extractCollapsiblePage('adders'),
  extractCollapsiblePage('equipment'),
  extractFaqsPage(),
];

const authored = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { tabs: [] };
const out = { updatedAt: new Date().toISOString(), tabs: mergeTabs(authored, extractedTabs) };

// Union of states covered by any active financier. The map uses this as the
// "we actually service here" set.
const financeTab = out.tabs.find(t => t.key === 'finance');
const compareTable = financeTab?.sections.find(s => s.title === 'Quick comparison');
const activeRow = compareTable?.content.rows.find(row => row[0]?.toLowerCase().includes('active state'));
const serviceable = new Set();
if (activeRow) {
  for (let i = 1; i < activeRow.length; i++) {
    const cell = activeRow[i] || '';
    const matches = cell.match(/\b[A-Z]{2}\b/g) ?? [];
    for (const s of matches) serviceable.add(s);
  }
}
const serviceableOut = join(ROOT, 'public', 'sales-ops', 'data', 'serviceable-states.json');
const calcGuide = extractCalcGuide();

// Change report, so a dry run shows what --write would do.
for (const t of out.tabs) {
  const before = authored.tabs.find(a => a.key === t.key);
  const prior = before?.sections ?? [];
  const changed = t.sections.filter(s => { const p = findTwin(s, prior); return p && JSON.stringify(p) !== JSON.stringify(s); }).map(s => s.title);
  const added = t.sections.filter(s => !findTwin(s, prior)).map(s => s.title);
  console.log(`${t.key}: ${t.sections.length} sections` +
    (changed.length ? `, changed: ${changed.join(' | ')}` : '') +
    (added.length ? `, new: ${added.join(' | ')}` : ''));
}
console.log(`calculator: ${calcGuide ? calcGuide.financiers.length + ' financiers' : 'no calcGuide found'}`);
console.log(`serviceable states: ${serviceable.size}`);

if (CALC_ONLY) {
  if (calcGuide) {
    writeFileSync(CALC_OUT, JSON.stringify(calcGuide, null, 2) + '\n');
    console.log(`Wrote ${CALC_OUT}`);
  }
} else if (!WRITE) {
  console.log('Dry run. Nothing written. "changed" sections would be replaced by the HTML version,');
  console.log('dropping any hand edits made to them in resources-content.json. Re-run with --write to apply,');
  console.log('or --calc to refresh only the calculator financier table.');
} else {
  writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
  if (calcGuide) writeFileSync(CALC_OUT, JSON.stringify(calcGuide, null, 2) + '\n');
  writeFileSync(serviceableOut, JSON.stringify({ updatedAt: new Date().toISOString(), states: [...serviceable].sort() }, null, 2));
  console.log(`Wrote ${OUT}`);
  if (calcGuide) console.log(`Wrote ${CALC_OUT}`);
  console.log(`Wrote ${serviceableOut}`);
}
