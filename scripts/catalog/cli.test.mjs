import { test } from "node:test";
import assert from "node:assert/strict";
import { EXIT, main, parseOptions, UsageError } from "./cli.mjs";
import { GitHubError, makeGitHub } from "./github.mjs";

function capture() {
  let out = "";
  let err = "";
  const io = {
    stdout: (text) => { out += text; },
    stderr: (text) => { err += text; },
    cwd: process.cwd(),
    env: {},
    github: null,
  };
  return { io, out: () => out, err: () => err };
}

const registry = {
  greet: async () => ({
    summary: "Says hello.",
    run: async (argv, io) => {
      io.stdout(`hello ${argv.join(" ")}\n`);
      return EXIT.OK;
    },
  }),
  broken: async () => ({
    summary: "Always throws.",
    run: async () => {
      throw new Error("boom");
    },
  }),
  usage: async () => ({
    summary: "Rejects its options.",
    run: async (argv) => {
      parseOptions(argv, { name: { type: "string" } });
      return EXIT.OK;
    },
  }),
};

test("help lists every subcommand with its summary, in alphabetical order", async () => {
  const c = capture();
  assert.equal(await main(["help"], c.io, registry), EXIT.OK);
  assert.match(c.out(), /^Usage: node scripts\/catalog\.mjs <subcommand> \[options\]/);
  const broken = c.out().indexOf("broken  Always throws.");
  const greet = c.out().indexOf("greet   Says hello.");
  assert.ok(broken > 0 && greet > broken, c.out());
});

test("no subcommand prints the help and succeeds", async () => {
  const c = capture();
  assert.equal(await main([], c.io, registry), EXIT.OK);
  assert.match(c.out(), /Subcommands:/);
});

test("an unknown subcommand is an error that names it", async () => {
  const c = capture();
  assert.equal(await main(["nope"], c.io, registry), EXIT.ERROR);
  assert.match(c.err(), /unknown subcommand "nope"/);
});

test("a subcommand gets its arguments and its exit code is returned", async () => {
  const c = capture();
  assert.equal(await main(["greet", "a", "b"], c.io, registry), EXIT.OK);
  assert.equal(c.out(), "hello a b\n");
});

test("an exception becomes exit code 1 with the subcommand named", async () => {
  const c = capture();
  assert.equal(await main(["broken"], c.io, registry), EXIT.ERROR);
  assert.equal(c.err(), "catalog broken: boom\n");
});

test("a bad option becomes exit code 1", async () => {
  const c = capture();
  assert.equal(await main(["usage", "--colour", "red"], c.io, registry), EXIT.ERROR);
  assert.match(c.err(), /catalog usage: .*colour/);
});

test("parseOptions throws a UsageError for an unknown option", () => {
  assert.throws(() => parseOptions(["--x"], {}), UsageError);
});

test("makeGitHub calls gh api with method, path, headers and a JSON body on standard input", () => {
  const calls = [];
  const github = makeGitHub((args, options) => {
    calls.push({ args, options });
    return '{"ok":true}';
  });
  const result = github.json("repos/{owner}/{repo}/releases", {
    method: "POST",
    headers: { Accept: "application/vnd.github+json" },
    body: { tag_name: "index-abc1234" },
  });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls[0].args, [
    "api", "-X", "POST", "repos/{owner}/{repo}/releases",
    "-H", "Accept: application/vnd.github+json",
    "--input", "-",
  ]);
  assert.equal(calls[0].options.input, '{"tag_name":"index-abc1234"}');
});

test("makeGitHub reports a failed call with its HTTP status", () => {
  const github = makeGitHub(() => {
    throw Object.assign(new Error("exit 1"), { stderr: "gh: Not Found (HTTP 404)" });
  });
  assert.throws(
    () => github.api("repos/{owner}/{repo}/releases/latest"),
    (error) => error instanceof GitHubError && error.httpStatus === 404 && /Not Found/.test(error.message),
  );
});

test("makeGitHub returns null for an empty response", () => {
  const github = makeGitHub(() => "");
  assert.equal(github.json("repos/{owner}/{repo}/git/refs/tags/x", { method: "DELETE" }), null);
});
