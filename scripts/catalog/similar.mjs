// Finds the entries closest to a draft (B30), so the authoring skill can refer to what the catalog
// already holds by id instead of drafting it again. The draft is embedded as a passage, the way
// publication embeds every entry, and compared with each entry's vector by cosine similarity.
// Every entry is ranked: there is no relevance threshold, because the skill judges the scores. An
// entry at or above the vector set's duplicate threshold is marked as a likely duplicate, so the
// authoring skill offers to change that entry instead of drafting a new one (B32).

import { decodeVector, dot } from "./embedders/vectors.mjs";
import { entryPassage } from "./index-builder.mjs";
import { parseDocument } from "./markdown.mjs";
import { vectorSetFor } from "./search.mjs";
import { compareOrdinal } from "./order.mjs";

/** How many entries similar shows unless told otherwise. */
export const SIMILAR_LIMIT = 5;

const GUIDANCE_LINE = /^\s*> Guidance:/;
const PLACEHOLDER = /^<[\s\S]*>$/;

/**
 * The text a draft entry is compared from: the same passage publication embeds for an entry, with
 * any template guidance left out.
 * @param {string} text  The draft file's text.
 * @returns {string} Its title, summary, description or reason, agent considerations and when to use it.
 * @throws {Error} When the draft cannot be parsed.
 */
export function draftPassage(text) {
  const doc = parseDocument(text.split("\n").filter((line) => !GUIDANCE_LINE.test(line)).join("\n"));
  if (doc.error) throw new Error(doc.error);
  const title = doc.frontmatter.title;
  const frontmatter = typeof title === "string" && PLACEHOLDER.test(title.trim()) ? { ...doc.frontmatter, title: undefined } : doc.frontmatter;
  return entryPassage({ doc: { ...doc, frontmatter } });
}

/**
 * Ranks the index's entries by similarity to a text.
 * @param {{index: object, embedder: import("./embedders/index.mjs").Embedder, text: string, limit?: number}} input
 *   The embedder must be the one that made the vector set with its id. limit defaults to SIMILAR_LIMIT.
 * @returns {Promise<{results: (import("./search.mjs").ScoredRecord & {duplicate: boolean})[], vectorSet: object}>}
 *   Entry records only, never domains, best first, at most the limit. duplicate says whether the
 *   score is at or above the vector set's duplicate threshold.
 * @throws {Error} When the index has no vector set for the embedder, or its dimensions differ.
 */
export async function similarWith({ index, embedder, text, limit = SIMILAR_LIMIT }) {
  const vectorSet = vectorSetFor(index, embedder.id);
  const [vector] = await embedder.embedPassages([text]);
  if (vector.length !== vectorSet.dimensions) {
    throw new Error(`the text has ${vector.length} dimensions but vector set "${vectorSet.id}" has ${vectorSet.dimensions}`);
  }
  const vectors = new Map(vectorSet.vectors.map(({ key, vector: encoded }) => [key, encoded]));
  const results = index.records
    .filter((record) => record.type === "entry" && vectors.has(record.key))
    .map((record) => ({ record, score: dot(vector, decodeVector(vectors.get(record.key))) }))
    .sort((a, b) => b.score - a.score || compareOrdinal(a.record.key, b.record.key))
    .slice(0, limit)
    .map((result) => ({ ...result, duplicate: result.score >= vectorSet.thresholds.duplicate }));
  return { results, vectorSet };
}

/** The mark after an entry at or above the duplicate threshold (B32). */
export const LIKELY_DUPLICATE = "likely duplicate";

/**
 * Writes the closest entries as plain text, one line each.
 * @param {{index: object, source: {tag?: string, indexFile?: string}, results: {record: object, score: number, duplicate?: boolean}[], threshold?: number}} input
 *   threshold is the duplicate threshold, named in the advice after a likely duplicate.
 * @returns {string} The revision compared against, then "<score> <id> — <title> (<kind>, strength:
 *   <strength>)" for each entry, the score to two decimal places, ending " — likely duplicate" at
 *   or above the duplicate threshold; or a line saying the index holds no entries. When any entry
 *   is a likely duplicate, a last line says to offer a change to it, keeping its id.
 */
export function formatSimilar({ index, source, results, threshold }) {
  const revision = String(index.catalogRevision).slice(0, 7);
  const from = source.tag ?? `local index file ${source.indexFile}`;
  const lines = [`Catalog revision ${revision} (${from}), entries closest to the draft:`];
  if (results.length === 0) lines.push("The index holds no entries.");
  for (const { record, score, duplicate } of results) {
    const mark = duplicate ? ` — ${LIKELY_DUPLICATE}` : "";
    lines.push(`${score.toFixed(2)} ${record.id} — ${record.title} (${record.kind}, strength: ${record.strength})${mark}`);
  }
  if (results.some(({ duplicate }) => duplicate)) {
    const at = typeof threshold === "number" ? ` (${threshold.toFixed(2)})` : "";
    lines.push(`An entry marked ${LIKELY_DUPLICATE} is at or above the duplicate threshold${at}: offer to change that entry, keeping its id, instead of drafting a new one.`);
  }
  return `${lines.join("\n")}\n`;
}
