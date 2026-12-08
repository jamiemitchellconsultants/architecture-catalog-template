# 03 — The README (Task 12)

[← Overview](00-overview.md) · [Ontology](../../ontology.md)

Delivers B18 and B22. Depends on increments 1 and 2, whose commands the README describes. When it
is done, the README tells a team how to try the sample, start its own catalog and see the sample
again.

### Task 12: README sections

**Files:**
- Modify: `README.md`
- Test: `scripts/readme.test.mjs`

**Interfaces:** none; the sections are prose the test pins.

- [ ] **Step 1: Write the failing test**

**File:** `scripts/readme.test.mjs`

```js
// The README tells a team how to start a catalog from the template and how to see the sample (B18, B22).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isInitialised } from "./template-state.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const README = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const SKIP = isInitialised(ROOT) ? "an initialised copy has its own README" : false;

test("B18: the README says how to start a catalog from the template", { skip: SKIP }, () => {
  assert.match(README, /^## Start a catalog from this template$/m);
  for (const text of ["Use this template", "npm run init-catalog -- --name", "--contact-route", "--steward", "protect `main`", ".pencils-down/catalog.json"]) assert.ok(README.includes(text), text);
});

test("B22: the README says how to see the sample", { skip: SKIP }, () => {
  assert.match(README, /^## See it with sample data$/m);
  for (const text of ["releases", "npm run seed"]) assert.ok(README.includes(text), text);
});
```

- [ ] **Step 2: Run it and see it fail.** `node --test scripts/readme.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Add the sections.** Append to `README.md`:

```markdown
## Start a catalog from this template

1. Select **Use this template** on GitHub and create your repository. It starts with the sample
   catalog, an invented organisation's guidance, so its first releases publish the sample: try
   searching it, authoring an entry and reading a release before you commit to your own content.
   Each release says how many of its entries are sample content.
2. When you are ready, clear the sample, in the copy you tried things in or in a fresh copy:

   ```
   npm ci
   npm run init-catalog -- --name "Your catalog" --contact-route "How to reach the catalog's stewards" --steward your-login
   ```

   Repeat `--steward` for each steward (a login or an org/team). It keeps any entries you added
   while trying the sample, refuses if one of them depends on the sample, and changes nothing
   when it refuses. Commit the result on a branch and open a pull request.
3. Protect `main` (`node scripts/catalog.mjs required-checks --apply`, or the branch settings), so
   every change is reviewed.
4. Point a pencils-down repository's `.pencils-down/catalog.json` at your catalog's releases.

## See it with sample data

The template's own [releases](https://github.com/jamiemitchellconsultants/architecture-catalog-template/releases)
always hold the sample catalog. To load it into a checkout that has not been initialised, run
`npm run seed`; it writes `test/fixtures/sample-catalog/` into `catalog/`. Once a copy is
initialised, `seed` refuses, so sample content never reaches a live catalog's releases.
```

Before writing step 3's `required-checks` command, check `node scripts/catalog.mjs help` lists
`required-checks`; if its option is not `--apply`, use the option it shows.

- [ ] **Step 4: Run it and see it pass.** `node --test scripts/readme.test.mjs`, then `npm test`
and `node scripts/check-ontology-terms.mjs` — all pass.

- [ ] **Step 5: Commit and push**

```
git add -A
git commit -m "docs(readme): start a catalog from the template, and see it with sample data (#13)"
git push
```

**End of the build.** Wait for CI to be green, tick the [Dev] Build boxes on #13, and post the
handoff to the user phase. Stop.
