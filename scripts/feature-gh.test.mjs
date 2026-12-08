import { test } from "node:test";
import assert from "node:assert/strict";
import { closesIssue, makeGh } from "./feature-gh.mjs";

const REPO_URL = "https://api.github.com/repos/o/r";

function fakeRunner(responses) {
  const calls = [];
  const runner = (args) => {
    calls.push(args);
    const path = args.find((a) => a.startsWith("repos/") || a === "user");
    const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
    const key = `${method} ${path}`;
    if (!(key in responses)) return "";
    const value = responses[key];
    return typeof value === "string" ? value : JSON.stringify(value);
  };
  return { runner, calls };
}

function exercise(gh) {
  gh.createIssue({ title: "t", body: "b", labels: ["feature"], assignee: "alice" });
  gh.addSubIssue(1, 2);
  gh.listFeatures();
  gh.listSideIssues(1);
  gh.linkedPullRequests(2);
  gh.viewIssue(1);
  gh.viewPr(8);
  gh.readPrFile("docs/a b.md", "abc");
  gh.loadFeature(1);
  gh.comment(1, "hi");
  gh.reopen(2);
  gh.close(2);
  gh.addLabels(2, ["pushback"]);
  gh.removeLabels(2, ["pushback", "absent"]);
  gh.editBody(1, "new");
}

const responses = {
  "POST repos/{owner}/{repo}/issues": { number: 42 },
  "GET repos/{owner}/{repo}/issues/2": "123",
  "GET repos/{owner}/{repo}/issues?labels=feature&state=open&per_page=100": [[
    { number: 1, title: "Feature: X", body: "feature body" },
    { number: 8, title: "a PR", body: "", pull_request: {} },
  ]],
  "GET repos/{owner}/{repo}/issues?labels=side-issue&state=open&per_page=100": [[
    { number: 9, title: "side", body: "Side issue of #1, noticed." },
    { number: 10, title: "other", body: "Side issue of #11, noticed." },
  ]],
  "GET repos/{owner}/{repo}/issues/1": {
    number: 1, title: "Feature: X", body: "<!-- feature: slug=x mode=full -->", state: "OPEN", labels: [{ name: "feature" }],
  },
  "GET repos/{owner}/{repo}/pulls/8": { body: "Closes #2", labels: [{ name: "l" }], head: { ref: "feat", sha: "abc" } },
  "GET repos/{owner}/{repo}/pulls/8/files?per_page=100": [[{ filename: "a.md", status: "added" }], [{ filename: "b.md", status: "removed" }]],
};

test("every GitHub call goes through the REST API, never the GraphQL porcelain", () => {
  const { runner, calls } = fakeRunner(responses);
  try {
    exercise(makeGh(runner));
  } catch {
    // Parsing failures are covered by other tests; this one only checks the command shape.
  }
  assert.ok(calls.length > 0);
  for (const args of calls) {
    assert.equal(args[0], "api", `expected gh api, got gh ${args.join(" ")}`);
    assert.ok(!args.includes("graphql"), `GraphQL call: gh ${args.join(" ")}`);
  }
});

test("createIssue posts title, body, labels and assignee and returns the new number", () => {
  const { runner, calls } = fakeRunner(responses);
  const n = makeGh(runner).createIssue({ title: "T=1", body: "@body", labels: ["feature", "x"], assignee: "alice" });
  assert.equal(n, 42);
  assert.deepEqual(calls[0], [
    "api", "-X", "POST", "repos/{owner}/{repo}/issues", "-f", "title=T=1", "-f", "body=@body",
    "-f", "labels[]=feature", "-f", "labels[]=x", "-f", "assignees[]=alice",
  ]);
});

test("createIssue resolves @me to the authenticated login", () => {
  const { runner, calls } = fakeRunner({ ...responses, "GET user": "alice\n" });
  makeGh(runner).createIssue({ title: "t", body: "b", assignee: "@me" });
  assert.deepEqual(calls[0], ["api", "user", "--jq", ".login"]);
  assert.ok(calls[1].includes("assignees[]=alice"));
});

test("listFeatures skips pull requests that the REST issues endpoint also returns", () => {
  const { runner } = fakeRunner(responses);
  assert.deepEqual(makeGh(runner).listFeatures(), [{ number: 1, title: "Feature: X", body: "feature body" }]);
});

test("listSideIssues keeps only side issues of the given feature", () => {
  const { runner } = fakeRunner(responses);
  assert.deepEqual(makeGh(runner).listSideIssues(1), [{ number: 9, title: "side" }]);
});

test("viewIssue lower-cases state and flattens labels", () => {
  const { runner } = fakeRunner(responses);
  assert.deepEqual(makeGh(runner).viewIssue(1), {
    number: 1, title: "Feature: X", body: "<!-- feature: slug=x mode=full -->", state: "open", labels: ["feature"],
  });
});

test("viewPr reads files across pages and reports removed files as deleted", () => {
  const { runner } = fakeRunner(responses);
  assert.deepEqual(makeGh(runner).viewPr(8), {
    body: "Closes #2", files: ["a.md", "b.md"], deleted: ["b.md"], labels: ["l"], head: "feat", headSha: "abc",
  });
});

test("linkedPullRequests returns same-repo pull requests whose body closes the issue", () => {
  const pr = (number, body, extra = {}) => ({
    event: "cross-referenced",
    source: { issue: { number, body, state: "open", repository_url: REPO_URL, pull_request: { merged_at: null }, ...extra } },
  });
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/issues/2": { repository_url: REPO_URL, html_url: "https://github.com/o/r/issues/2" },
    "GET repos/{owner}/{repo}/issues/2/timeline?per_page=100": [
      [pr(8, "Closes #2\n\nbody"), pr(8, "Closes #2"), { event: "labeled" }],
      [
        pr(11, "Mentions #2 only"),
        pr(12, "Fixes #2", { state: "closed", pull_request: { merged_at: "2026-11-30T00:00:00Z" } }),
        pr(13, "Closes #2", { repository_url: "https://api.github.com/repos/o/other" }),
        pr(14, "Closes #2", { pull_request: undefined }),
        pr(15, "resolves https://github.com/o/r/issues/2"),
      ],
    ],
  });
  assert.deepEqual(makeGh(runner).linkedPullRequests(2), [
    { number: 8, state: "open" },
    { number: 12, state: "merged" },
    { number: 15, state: "open" },
  ]);
});

test("loadFeature rejects an issue without a feature marker", () => {
  const { runner } = fakeRunner({
    "GET repos/{owner}/{repo}/issues/1": { number: 1, title: "F", body: "x", state: "open", labels: [] },
    "GET repos/{owner}/{repo}/issues/1/sub_issues": [[{ number: 2, body: "", state: "open", labels: [] }]],
  });
  assert.throws(() => makeGh(runner).loadFeature(1), /not a feature issue/);
});

test("removeLabels deletes only labels the issue carries", () => {
  const { runner, calls } = fakeRunner({
    "GET repos/{owner}/{repo}/issues/2": { number: 2, title: "t", body: "", state: "open", labels: [{ name: "pushback" }] },
  });
  makeGh(runner).removeLabels(2, ["pushback", "absent"]);
  const deletes = calls.filter((c) => c.includes("DELETE"));
  assert.deepEqual(deletes, [["api", "-X", "DELETE", "repos/{owner}/{repo}/issues/2/labels/pushback"]]);
});

test("close and reopen patch the issue state", () => {
  const { runner, calls } = fakeRunner({});
  const gh = makeGh(runner);
  gh.close(2);
  gh.reopen(2);
  assert.deepEqual(calls, [
    ["api", "-X", "PATCH", "repos/{owner}/{repo}/issues/2", "-f", "state=closed"],
    ["api", "-X", "PATCH", "repos/{owner}/{repo}/issues/2", "-f", "state=open"],
  ]);
});

test("closesIssue matches GitHub closing keywords for the exact issue only", () => {
  assert.ok(closesIssue("Closes #2", 2));
  assert.ok(closesIssue("fixed: #2.", 2));
  assert.ok(closesIssue("Resolves #2", 2));
  assert.ok(!closesIssue("Closes #21", 2));
  assert.ok(!closesIssue("See #2", 2));
  assert.ok(!closesIssue("Closes o/r#2", 2));
});
