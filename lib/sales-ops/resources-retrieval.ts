// Keyword retrieval over the Resources guide (resources-content.json) for the
// Sales Ops chat. The whole guide is ~57K chars, too much to send on every
// question, so it is split into small chunks (one card, one comparison-table
// row, one FAQ) and the chat gets only the best few by term overlap.
//
// Plain TF-IDF, no embeddings. Deterministic and cheap: the index is built
// once per server process.

import resourcesContent from './resources-content.json';

interface Card { title: string; body: string }
interface RawSection {
  kind: string;
  id?: string;
  title: string;
  meta?: string;
  cards?: Card[];
  content?: {
    headings?: string[];
    rows?: string[][];
    items?: Array<{ id: string; question: string; answer: string }>;
  };
}
interface RawTab { key: string; label: string; sections: RawSection[] }

export interface ResourceChunk {
  path: string;   // "Finance > Concert Finance / Propel > Underwriting Information"
  link: string;   // in-app URL to the tab (and financier, when there is one)
  text: string;   // plain text
}

interface Indexed extends ResourceChunk {
  tf: Map<string, number>;
  titleTerms: Set<string>;
}

const STOP = new Set((
  'a an and are as at be but by can do does for from has have how i if in is it its me my of on or our ' +
  'so that the their them then there these they this to us was we what when where which who why will ' +
  'with you your about any all also get got just more need not one out should than up use would ' +
  'much many there know tell give'
).split(' '));

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|tr|h\d)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

// Lowercase word tokens with a light plural strip, so "batteries" meets
// "battery" and "loans" meets "loan".
export function terms(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().match(/[a-z0-9][a-z0-9+.%-]*/g) ?? []) {
    let t = raw.replace(/[.%-]+$/, '');
    if (t.length < 2 || STOP.has(t)) continue;
    if (t.endsWith('ies') && t.length > 4) t = t.slice(0, -3) + 'y';
    else if (t.endsWith('s') && !t.endsWith('ss') && t.length > 3) t = t.slice(0, -1);
    out.push(t);
  }
  return out;
}

function chunksFromContent(): ResourceChunk[] {
  const tabs = (resourcesContent as unknown as { tabs: RawTab[] }).tabs;
  const chunks: ResourceChunk[] = [];
  for (const tab of tabs) {
    for (const s of tab.sections) {
      const link = s.kind === 'financier' && s.id
        ? `/sales-ops/resources?tab=${tab.key}&financier=${s.id}`
        : `/sales-ops/resources?tab=${tab.key}`;
      const base = `${tab.label} > ${s.title}`;
      if (s.cards) {
        for (const c of s.cards) {
          const text = stripHtml(c.body);
          if (!text) continue;
          chunks.push({ path: c.title ? `${base} > ${c.title}` : base, link, text: s.meta ? `${s.meta}\n${text}` : text });
        }
      } else if (s.kind === 'table' && s.content?.rows) {
        const heads = s.content.headings ?? [];
        for (const row of s.content.rows) {
          const label = stripHtml(row[0] ?? '');
          const cells = row.slice(1).map((cell, i) => `${heads[i + 1] ?? `Col ${i + 1}`}: ${stripHtml(cell)}`);
          chunks.push({ path: `${base} > ${label}`, link, text: cells.join('\n') });
        }
      } else if (s.kind === 'faq' && s.content?.items) {
        for (const it of s.content.items) {
          chunks.push({ path: `${base} > ${it.question}`, link, text: stripHtml(it.answer) });
        }
      }
    }
  }
  return chunks;
}

let index: { docs: Indexed[]; idf: Map<string, number> } | null = null;

function getIndex() {
  if (index) return index;
  const docs: Indexed[] = chunksFromContent().map(c => {
    const tf = new Map<string, number>();
    for (const t of terms(`${c.path}\n${c.text}`)) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { ...c, tf, titleTerms: new Set(terms(c.path)) };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = new Map<string, number>();
  for (const [t, n] of df) idf.set(t, Math.log(1 + docs.length / n));
  index = { docs, idf };
  return index;
}

/**
 * Top Resources chunks for a question, capped at `maxChars` of text in total.
 * Scores each chunk by IDF-weighted term overlap; terms in the chunk's path
 * (tab, section, card title) count double. Chunks need at least one matching
 * term to qualify.
 */
export function searchResources(question: string, opts: { limit?: number; maxChars?: number } = {}): ResourceChunk[] {
  const limit = opts.limit ?? 6;
  const maxChars = opts.maxChars ?? 9000;
  const { docs, idf } = getIndex();
  const q = [...new Set(terms(question))];
  if (q.length === 0) return [];

  const scored = docs.map(d => {
    let score = 0;
    let hits = 0;
    for (const t of q) {
      const n = d.tf.get(t);
      if (!n) continue;
      hits++;
      const w = idf.get(t) ?? 0;
      score += w * (1 + Math.log(n)) * (d.titleTerms.has(t) ? 2 : 1);
    }
    // Reward covering more of the question, not just repeating one word.
    score *= 1 + hits / q.length;
    // Mild length normalization so one giant card doesn't win every query.
    score /= Math.sqrt(1 + d.text.length / 1500);
    return { d, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);

  const out: ResourceChunk[] = [];
  let used = 0;
  for (const { d } of scored) {
    if (out.length >= limit) break;
    const text = d.text.length > 2500 ? `${d.text.slice(0, 2500)}...` : d.text;
    if (used + text.length > maxChars) continue;
    out.push({ path: d.path, link: d.link, text });
    used += text.length;
  }
  return out;
}

/** Prompt block for the chat route. Empty string when nothing matched. */
export function resourcesContext(question: string): string {
  const hits = searchResources(question);
  if (hits.length === 0) return '';
  return hits
    .map(h => `### ${h.path}\nLink: ${h.link}\n${h.text}`)
    .join('\n\n');
}
