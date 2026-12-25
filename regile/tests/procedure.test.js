// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Procedure checks: Slim steps, checklist, and the two licensing scripts.
// Launch with node --test. Each check names the Slim line it guards.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SKILL = path.join(ROOT, 'skills', 'regile', 'SKILL.md');
const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

test('skill holds steps 0 through 8 with substeps (Slim:16,94,123,170,202,276,294,304,336)', () => {
  const body = fs.readFileSync(SKILL, 'utf8');
  for (const s of ['Step 0', 'Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5', 'Step 6', 'Step 7', 'Step 8']) {
    assert.ok(body.includes(s), s);
  }
  for (const s of ['0a.', '0b.', '0c.', '0d.', '4a.', '4b.', '4c.', '4d.', '4e.', '7a.', '7b.', '7c.']) {
    assert.ok(body.includes(s), s);
  }
});

test('skill holds the 14-row checklist (Slim:364-381)', () => {
  const body = fs.readFileSync(SKILL, 'utf8');
  assert.ok(body.includes('LICENSES/` has exactly 3'), 'row 1');
  assert.ok(body.includes('CI workflow in place'), 'row 14');
  const marks = body.match(/\| ☐ \|/g) || [];
  assert.equal(marks.length, 14, 'fourteen open boxes');
});

test('cover builder emits the triple cover for toy owner and year (Slim:22-34, Slim:40-48, Slim:54-67)', () => {
  const { buildCover } = require('../scripts/build-cover.js');
  const out = buildCover({ copyright: '2026, Ada Tester <ada@test>', fingerprint: 'github.com/ada/demo', seed: 'abc123' });
  assert.ok(out.readme.includes(TRIPLE), 'readme triple');
  assert.ok(out.readme.includes('2026, Ada Tester <ada@test>'), 'readme owner');
  assert.ok(out.reuse.includes(TRIPLE), 'reuse triple');
  assert.ok(out.reuse.includes('"*"'), 'reuse catch-all');
  // REUSE-IgnoreStart
  assert.ok(out.license.startsWith('SPDX-License-Identifier: ' + TRIPLE), 'license identifier');
  // REUSE-IgnoreEnd
});

test('compliance probe passes a compliant toy dir and fails a bare one (Slim:285-290)', () => {
  const { checkDir } = require('../scripts/probe-compliance.js');
  const good = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-good-'));
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-bare-'));
  try {
    fs.mkdirSync(path.join(good, 'LICENSES'), { recursive: true });
    fs.writeFileSync(path.join(good, 'LICENSES', 'AGPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(good, 'LICENSES', 'GPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(good, 'LICENSES', 'EUPL-1.2.txt'), 'x');
    // REUSE-IgnoreStart
    fs.writeFileSync(path.join(good, 'REUSE.toml'), 'version = 1\n\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + '"\n');
    fs.writeFileSync(path.join(good, 'LICENSE'), 'SPDX-License-Identifier: ' + TRIPLE + '\n');
    // REUSE-IgnoreEnd
    const pass = checkDir(good);
    assert.equal(pass.ok, true, 'compliant dir passes');
    const fail = checkDir(bare);
    assert.equal(fail.ok, false, 'bare dir fails');
    assert.ok(fail.missing.length >= 3, 'missing lists the gaps');
  } finally {
    fs.rmSync(good, { recursive: true, force: true });
    fs.rmSync(bare, { recursive: true, force: true });
  }
});
