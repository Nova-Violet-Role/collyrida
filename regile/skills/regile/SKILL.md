---
# SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
#
# SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

name: regile
description: >
  On-demand REUSE 3.3 triple-license governance for any repo: conjunctive
  AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 cover, LICENSES trio, REUSE.toml
  catch-all, per-file headers, full coverage sweep, SBOM, badge registration,
  and CI gate. Invoke /regile or ask for licensing help; stays quiet otherwise.
licenses: [AGPL-3.0-only, GPL-3.0-only, EUPL-1.2]
version: 0.1.0
---

# Regile — governable triple-license helper
## (AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2)

## Purpose

Put any repo under the conjunctive triple cover with every file accounted for, then queue the badge run. Regile answers when called and stays out of the way otherwise: invoke `/regile` or ask a licensing question, and it walks steps 0 through 8 below.

---

## Governing rules

Five rules carry every licensing run. They come from the precedence line and the pass criteria further down, not from any coding-timescale ladder:

1. Cover first — the project-level declaration lands before anything else, and it stays the first annotation.
2. Headers win — a file's own header overrules the catch-all; the catch-all is the default, overrides are the exceptions.
3. Most-specific wins — the longest matching path decides; a file path beats a directory glob.
4. Full coverage or red — every tracked file carries copyright plus license, or the run is not done.
5. Conjunctive only — the expression joins with `AND`; recipients meet all three licences at once.

---

## Step 0 — Project-level distribution cover

One cover, two homes: a note humans read and a note machines read.

### 0a. Top of `README.md`

Open with the SPDX comments, then the title, then the licence quote:

```markdown
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->
<!-- SPDX-FileCopyrightText: YEAR, OWNER_NAME <EMAIL> -->

# My Project

> **Distribution licence:**
> `AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2`
>
> This entire repository, as distributed, is governed by the
> conjunctive expression above. Recipients must comply with all
> three licences simultaneously. See `LICENSES/` for full texts.
```

### 0b. `REUSE.toml` catch-all

The catch-all below is the machine twin of the README note. It opens the file so it applies before any override, and the recursive entry keeps nested trees covered (measured: a bare `"*"` left nested files uncovered):

```toml
version = 1

# COVER — project-level SPDX declaration
[[annotations]]
path = ["*", "**/*"]
SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
SPDX-License-Identifier = "AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2"
```

### 0c. `LICENSE` file

Place this at the repo root:

```text
SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

This project is distributed under the conjunctive licence
expression above. The full texts of each component licence
are provided in the LICENSES/ directory:

  - LICENSES/AGPL-3.0-only.txt
  - LICENSES/GPL-3.0-only.txt
  - LICENSES/EUPL-1.2.txt

By using, modifying, or distributing this project, you agree
to comply with ALL THREE licences simultaneously.
```

> `LICENSE` stays out of `reuse lint` on its own; it speaks to humans and package managers.

### 0d. NDATA egg

Four parts travel together: NDATA-FINGERPRINT, NDATA-SEED, NDATA-BINDER, NDATA-DIFFERENTIATOR. Rendered pages show the licence quote alone; raw reads expose the egg.

Build it: 1) lift the fingerprint from the remote URL; 2) take the seed from the first commit, else `YEAR-OWNER`; 3) stamp the binder comment on both artifacts; 4) apply the differentiator (a new remote or hash means a new seed); 5) confirm raw-visible, render-hidden.

```markdown
<!-- NDATA-EGG NDATA-FINGERPRINT:github.com/USER/REPO NDATA-SEED:abc123 -->
<!-- SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2 -->
```

```toml
# NDATA-EGG NDATA-BINDER NDATA-DIFFERENTIATOR seed=<first-commit-or-YEAR-OWNER>
[[annotations]]
path = ["*", "**/*"]
SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
SPDX-License-Identifier = "AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2"
```

Egg under 900B combined. Self-fill: `git log --reverse --format=%ad --date=short | head -1`, `git config user.name`, `git config user.email`; placeholders when git stays silent. Without `reuse`: keep headers plus annotations and mark `reuse lint` deferred. Confirm with `open --raw README.md | str contains NDATA-EGG`.

---

## Step 1 — LICENSES trio

```bash
mkdir -p LICENSES
```

Fetch the three canonical texts:

```bash
# Option A: via reuse-tool (preferred)
reuse download AGPL-3.0-only GPL-3.0-only EUPL-1.2

# Option B: manual
curl -o LICENSES/AGPL-3.0-only.txt \
  "https://spdx.org/licenses/AGPL-3.0-only.txt"
curl -o LICENSES/GPL-3.0-only.txt \
  "https://spdx.org/licenses/GPL-3.0-only.txt"
curl -o LICENSES/EUPL-1.2.txt \
  "https://spdx.org/licenses/EUPL-1.2.txt"
```

**Rules:**

- Filenames match the SPDX IDs exactly (case-sensitive).
- `LICENSES/` holds **only** `.txt` license files — nothing else.
- Never hand-edit a text; pull it from `reuse download` or the SPDX canonical source.

---

## Step 2 — REUSE.toml full

Repo root. Cover opens, overrides follow, then single-file entries.

```toml
version = 1

# COVER — project-level SPDX declaration
[[annotations]]
path = ["*", "**/*"]
SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
SPDX-License-Identifier = "AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2"

# OVERRIDES (uncomment as needed)

# [[annotations]]
# path = ["src/gpl-module/**"]
# SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
# SPDX-License-Identifier = "GPL-3.0-only"

# [[annotations]]
# path = ["src/eu-module/**"]
# SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
# SPDX-License-Identifier = "EUPL-1.2"

# [[annotations]]
# path = ["docs/**"]
# SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
# SPDX-License-Identifier = "CC0-1.0"

# FILES (headers impossible: JSON, binary, images, lock files)

# [[annotations]]
# path = ["package.json"]
# SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
# SPDX-License-Identifier = "AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2"

# [[annotations]]
# path = ["assets/logo.png"]
# SPDX-FileCopyrightText = "YEAR, OWNER_NAME <EMAIL>"
# SPDX-License-Identifier = "CC0-1.0"
```

**Precedence (3.3):** header > toml > sidecar; most-specific wins; `REUSE.toml`, `LICENSES/*`, `LICENSE`, `.git/`, gitignored fall outside Covered Files.

---

## Step 3 — Headers on every source file

Lead each commented file with these two lines:

```
// SPDX-FileCopyrightText: YEAR, OWNER_NAME <EMAIL>
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
```

| Language | Syntax |
| ---------- | -------- |
| C/C++/Rust/Go/Java/Kotlin/Swift | `// ...` or `/* ... */` |
| Python/Shell/YAML/TOML/Makefile | `# ...` |
| HTML/XML/SVG | `<!-- ... -->` |
| Markdown | `<!-- ... -->` (HTML comment) |
| SQL | `-- ...` |
| Assembly | `; ...` |

> A differing header overrules the catch-all (per-file granularity).

### Files that CANNOT carry a header

Reach for `REUSE.toml` (Step 2) or a `<file>.license` sidecar:

```text
# e.g. package.json → create package.json.license
SPDX-FileCopyrightText: YEAR, OWNER_NAME <EMAIL>
SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
```

---

## Step 4 — Full coverage sweep

Every tracked file accounted for. No gaps.

### 4a. List all tracked files

```bash
git ls-files > /tmp/all_files.txt
wc -l /tmp/all_files.txt
```

### 4b. Lint and clear every gap

```bash
reuse lint
```

- **Missing copyright** → add `SPDX-FileCopyrightText`
- **Missing license** → add `SPDX-License-Identifier`
- **Missing license file** → add to `LICENSES/`
- **Ignored files** → confirm they SHOULD stay ignored

### 4c. Sidecar the stragglers

Headerless leftovers get sidecars:

```bash
# For each uncovered file from `reuse lint` output:
for f in $(reuse lint --machine-readable | jq -r '.errors[].file'); do
  if ! grep -q "SPDX-License-Identifier" "$f" 2>/dev/null; then
    cat > "${f}.license" <<EOF
SPDX-FileCopyrightText: YEAR, OWNER_NAME <EMAIL>
SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
EOF
    echo "Created ${f}.license"
  fi
done
```

`REUSE.toml` entries serve the same turn.

### 4d. Confirm 100%

```bash
reuse lint
# Expected: "0 errors, 0 warnings"

# Cross-check: covered against total
total=$(git ls-files | wc -l)
covered=$(reuse lint --machine-readable | jq '.stats.total')
echo "Coverage: $covered / $total"
# Must match (minus auto-ignored files)
```

### 4e. Ignore what should never count

Keep build outputs out so they never read uncovered:

```gitignore
# Build artifacts
dist/
build/
*.pyc
__pycache__/
node_modules/
target/

# Environments
.venv/
.env
```

---

## Step 5 — Compliance check

```bash
uvx --from 'reuse[charset-normalizer]' reuse --version
uvx --from 'reuse[charset-normalizer]' reuse lint
```

No system python involved: `uvx` fetches an isolated `reuse 6.3.0`. Bare `uvx reuse` dies on `NoEncodingModuleError`; the bracketed extra is required.

**Pass criteria:**

- `0 errors, 0 warnings`
- Every tracked file shows both `SPDX-FileCopyrightText` and `SPDX-License-Identifier` (header, annotation, or sidecar)
- Every SPDX ID in use has its text in `LICENSES/`
- The distribution cover (`path = ["*"]`) sits present and first

---

## Step 6 — SBOM

```bash
reuse spdx -o sbom.spdx.json
```

One SBOM row per file, holder, and license; commit it or build it in CI. A toy tag-value SBOM splits the triple into three `LicenseInfoInFile` rows rather than the `AND` string.

---

## Step 7 — Badge run

### 7a. Badge snippet

```markdown
[![REUSE status](https://api.reuse.software/badge/github.com/<OWNER>/<REPO>)](https://api.reuse.software/info/github.com/<OWNER>/<REPO>)
```

### 7b. Registration (needs the user)

**STOP and collect:** full name, email, explicit go-ahead. Then:

> 1.  Open **<https://api.reuse.software/register>**
> 1.  Fill in:
>    - Name: `<USER_PROVIDED_NAME>`
>    - Email: `<USER_PROVIDED_EMAIL>`
>    - Project URL: `github.com/USER/REPO`
>      *(no `https://` prefix)*
> 1.  Submit → check email → click **confirmation link**
> 1.  Badge flips green after the first API check passes (< 1 min)

### 7c. Badge row in README

After the go-ahead, set the row (replacing <OWNER>/<REPO> with the
registered GitHub owner and repository — never paste the placeholder):

```markdown
[![REUSE status](https://api.reuse.software/badge/github.com/<OWNER>/<REPO>)](https://api.reuse.software/info/github.com/<OWNER>/<REPO>)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only%20AND%20GPL--3.0--only%20AND%20EUPL--1.2-blue)](LICENSE)
```

---

## Step 8 — CI gate

```yaml
# .github/workflows/reuse.yml
name: REUSE Compliance
on: [push, pull_request]
jobs:
  reuse:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install reuse-tool
      - name: Lint
        run: reuse lint
      - name: Generate SBOM
        run: reuse spdx -o sbom.spdx.json
      - name: Upload SBOM
        uses: actions/upload-artifact@v4
        with:
          name: sbom
          path: sbom.spdx.json
```

---

## Checklist — governance self-check

| # | Check | Done? |
| --- | ------- | ------- |
| 1 | `LICENSES/` has exactly 3 `.txt` files | ☐ |
| 2 | `REUSE.toml` exists, `version = 1` | ☐ |
| 3 | Distribution cover is **first** annotation | ☐ |
| 4 | SPDX expression uses `AND` (not `OR`) | ☐ |
| 5 | `LICENSE` file exists at root | ☐ |
| 6 | README has SPDX comment + licence block | ☐ |
| 7 | Every tracked file has copyright + license | ☐ |
| 8 | `reuse lint` exits 0 (0 errors, 0 warnings) | ☐ |
| 9 | Coverage count = total tracked files | ☐ |
| 10 | User confirmed name + email | ☐ |
| 11 | User confirmed registration at api.reuse.software | ☐ |
| 12 | Badge added to README | ☐ |
| 13 | Badge shows "compliant" (not "unregistered") | ☐ |
| 14 | CI workflow in place | ☐ |

---

## Notes

- Step 0 carries the legal weight for the whole tree; headers add per-file detail.
- Headers and toml complement each other; headers win ties; the catch-all is the default and overrides are the exceptions.
- The badge is live and re-checks on each load.
- "Not a Git repository": keep the repo public and the URL a bare `host/owner/repo`.
- A 4th licence means extending the `AND` cover plus dropping its text into `LICENSES/`.
