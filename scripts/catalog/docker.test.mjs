import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const text = (path) => readFileSync(`${ROOT}${path}`, "utf8");

test("the image runs Node.js 24 with git and installs the locked dependencies", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^FROM node:24-bookworm-slim$/m);
  assert.match(dockerfile, /git/);
  assert.match(dockerfile, /npm ci --omit=dev/);
});

test("the image carries gh from GitHub's apt repository, with the repository's signing key pinned by hash", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^ARG GH_KEYRING_SHA256=[0-9a-f]{64}$/m);
  assert.match(dockerfile, /curl -fsSL -o \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg https:\/\/cli\.github\.com\/packages\/githubcli-archive-keyring\.gpg/);
  assert.match(dockerfile, /echo "\$\{GH_KEYRING_SHA256\}  \/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg" \| sha256sum -c -/);
  assert.match(dockerfile, /signed-by=\/etc\/apt\/keyrings\/githubcli-archive-keyring\.gpg\] https:\/\/cli\.github\.com\/packages stable main/);
  assert.match(dockerfile, /apt-get install -y --no-install-recommends gh/);
  assert.ok(dockerfile.indexOf("sha256sum -c -") < dockerfile.indexOf("install -y --no-install-recommends gh"), "the key is checked before gh is installed");
});

test("B27: the image carries gitleaks at the version the pull request's scan installs, checked against a pinned SHA-256", () => {
  const dockerfile = text("Dockerfile");
  const action = parse(text(".github/actions/install-gitleaks/action.yml"));
  assert.match(dockerfile, new RegExp(`^ARG GITLEAKS_VERSION=${action.inputs.version.default.replace(/\./g, "\\.")}$`, "m"));
  assert.match(dockerfile, /^ARG GITLEAKS_SHA256_AMD64=[0-9a-f]{64}$/m);
  assert.match(dockerfile, /^ARG GITLEAKS_SHA256_ARM64=[0-9a-f]{64}$/m);
  assert.ok(dockerfile.indexOf('sha256sum -c - \\\n && tar -xzf /tmp/gitleaks.tar.gz') > 0, "the archive is checked before it is unpacked");
});

test("the catalog service mounts the clone, hides the host's node_modules and keeps a cache volume", () => {
  const compose = parse(text("compose.yaml"));
  const service = compose.services.catalog;
  assert.ok(service.volumes.includes(".:/workspace"));
  assert.ok(service.volumes.includes("/workspace/node_modules"));
  assert.ok(service.volumes.includes("catalog-cache:/cache"));
  assert.equal(service.environment.CATALOG_CACHE_DIR, "/cache");
  assert.ok("catalog-cache" in compose.volumes);
});

test("Q5: the service takes the GitHub token from the developer's environment at run time", () => {
  const service = parse(text("compose.yaml")).services.catalog;
  assert.equal(service.environment.GH_TOKEN, "${GH_TOKEN:-}");
});

test("the entrypoint refuses to run on a stale image and keeps Unix line endings", () => {
  assert.match(text("docker/entrypoint.sh"), /docker compose build catalog/);
  assert.match(text(".gitattributes"), /^docker\/entrypoint\.sh text eol=lf$/m);
});

test("B9, Q2: the image keeps npm's cache on the cache volume, so the contract check is downloaded once per check commit", () => {
  const dockerfile = text("Dockerfile");
  assert.match(dockerfile, /^ENV npm_config_cache=\/cache\/npm$/m);
  assert.ok(dockerfile.indexOf("npm ci --omit=dev") < dockerfile.indexOf("ENV npm_config_cache=/cache/npm"), "the image's own install does not use the volume");
});
