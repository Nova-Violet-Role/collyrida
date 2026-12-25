// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Lean seed R3 (RED): the toml check must ignore commented identifiers.
// Launch with node --test. R3a and R3b fail until the comment-aware port-back lands; R3c guards kept behavior.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

function mkDir(tomlBody) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-seed-cmt-'));
  fs.mkdirSync(path.join(dir, 'LICENSES'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'LICENSES', 'AGPL-3.0-only.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'LICENSES', 'GPL-3.0-only.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'LICENSES', 'EUPL-1.2.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'REUSE.toml'), tomlBody);
  // REUSE-IgnoreStart
  fs.writeFileSync(path.join(dir, 'LICENSE'), 'SPDX-License-Identifier: ' + TRIPLE + '\n');
  // REUSE-IgnoreEnd
  return dir;
}

test('cover check ignores a commented exact identifier above a widened live cover (seed R3a)', () => {
  const { checkDir } = require('../scripts/probe-compliance.js');
  // REUSE-IgnoreStart
  const toml = 'version = 1\n\n# SPDX-License-Identifier = "' + TRIPLE + '"\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + ' OR MIT"\n';
  // REUSE-IgnoreEnd
  const dir = mkDir(toml);
  try {
    const res = checkDir(dir);
    assert.equal(res.ok, false, 'commented exact must not mask a widened live cover');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cover check ignores a commented widened line above an exact live cover (seed R3b)', () => {
  const { checkDir } = require('../scripts/probe-compliance.js');
  // REUSE-IgnoreStart
  const toml = 'version = 1\n\n# SPDX-License-Identifier = "' + TRIPLE + ' OR MIT"\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + '"\n';
  // REUSE-IgnoreEnd
  const dir = mkDir(toml);
  try {
    const res = checkDir(dir);
    assert.equal(res.ok, true, 'commented widened must not fail an exact live cover');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cover check passes an exact live cover with no comments (seed R3c guard)', () => {
  const { checkDir } = require('../scripts/probe-compliance.js');
  // REUSE-IgnoreStart
  const toml = 'version = 1\n\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + '"\n';
  // REUSE-IgnoreEnd
  const dir = mkDir(toml);
  try {
    const res = checkDir(dir);
    assert.equal(res.ok, true, 'exact live cover passes');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
