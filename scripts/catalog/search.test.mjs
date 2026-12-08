import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeEmbedder } from "./embedders/fake.mjs";
import { normalise } from "./embedders/vectors.mjs";
import { chooseVectorSet, rank, searchWith } from "./search.mjs";
import { domainMarkdown, fakeIndex, searchCatalogFiles } from "./test-support.mjs";

const embedder = fakeEmbedder();
const keys = (scored) => scored.map(({ record }) => record.key);

test("B14: a query in the developer's own words finds the entry that answers it first", async () => {
  const { results } = await searchWith({ index: await fakeIndex(), embedder, query: "stop calls to a failing dependency" });
  assert.equal(results[0].record.key, "entry:circuit-breaker");
  assert.equal(results[0].record.title, "Circuit breaker");
});

test("B17: only results at or above the relevance threshold are returned, best first", async () => {
  const index = await fakeIndex();
  const vector = await embedder.embedQuery("calls to a failing dependency, replaced by event streaming");
  const all = rank(index, "fake-test", vector, { limit: 10 });
  assert.deepEqual(keys(all.results), ["entry:legacy-esb", "entry:circuit-breaker"], "neither domain reaches the threshold");
  for (const { score } of all.results) assert.ok(score >= 0.3);
  const scores = all.results.map(({ score }) => score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.equal(rank(index, "fake-test", vector, { limit: 1 }).results.length, 1);
});

test("B42: a domain is ranked with the entries and returned as a domain", async () => {
  const { results, closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query: "who decides on identity providers" });
  assert.deepEqual(keys(results), ["domain:identity-and-access"]);
  assert.equal(results[0].record.type, "domain");
  assert.equal(results[0].record.authority, "Identity design authority");
  assert.deepEqual(keys(closestDomains), ["domain:identity-and-access", "domain:integration"], "no entry passed, so the closest domains are named too");
});

test("B41: when no entry passes the threshold, the one to three closest domains are named", async () => {
  const query = "can I use a low-code workflow SaaS for our crew rostering approvals";
  const { results, closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query });
  assert.deepEqual(results, []);
  assert.deepEqual(keys(closestDomains), ["domain:integration", "domain:identity-and-access"]);
  assert.ok(closestDomains[0].score >= closestDomains[1].score);
});

test("B41: no more than three domains are named", async () => {
  const files = searchCatalogFiles();
  for (const id of ["data", "hosting", "payments"]) {
    files[`catalog/domains/${id}.md`] = domainMarkdown({ id, name: id, description: `The ${id} domain.` });
  }
  const { closestDomains } = await searchWith({ index: await fakeIndex(files), embedder, query: "crew rostering" });
  assert.equal(closestDomains.length, 3);
});

test("when an entry passes the threshold, no closest domains are added", async () => {
  const { closestDomains } = await searchWith({ index: await fakeIndex(), embedder, query: "stop calls to a failing dependency" });
  assert.deepEqual(closestDomains, []);
});

test("the vector set searched is the first one this toolkit can run, unless one is named", async () => {
  const index = await fakeIndex();
  const unknown = { ...index.vectorSets[0], id: "some-future-model" };
  const both = { ...index, vectorSets: [unknown, index.vectorSets[0]] };
  assert.equal(chooseVectorSet(both).id, "fake-test");
  assert.equal(chooseVectorSet(both, "some-future-model").id, "some-future-model");
  assert.throws(() => chooseVectorSet(both, "missing"), /the index has no vector set "missing"; it has: some-future-model, fake-test/);
  assert.throws(() => chooseVectorSet({ ...index, vectorSets: [unknown] }), /no vector set this toolkit can search \(it has: some-future-model\)/);
});

test("a query vector of the wrong length is refused", async () => {
  const index = await fakeIndex();
  assert.throws(() => rank(index, "fake-test", normalise([1, 0])), /the query has 2 dimensions but vector set "fake-test" has 64/);
});
