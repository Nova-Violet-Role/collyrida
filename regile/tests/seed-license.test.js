// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Lean seed R2 (RED): the cover check must reject a widened LICENSE line.
// Launch with node --test. Fails until the exactness port-back lands.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

test('cover check rejects a LICENSE line widened with OR MIT (Lean seed R2)', () => {
  const { checkDir } = require('../scripts/probe-compliance.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-seed-lic-'));
  try {
    fs.mkdirSync(path.join(dir, 'LICENSES'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'LICENSES', 'AGPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(dir, 'LICENSES', 'GPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(dir, 'LICENSES', 'EUPL-1.2.txt'), 'x');
    // REUSE-IgnoreStart
    fs.writeFileSync(path.join(dir, 'REUSE.toml'), 'version = 1\n\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + '"\n');
    fs.writeFileSync(path.join(dir, 'LICENSE'), 'SPDX-License-Identifier: ' + TRIPLE + ' OR MIT\n');
    // REUSE-IgnoreEnd
    const res = checkDir(dir);
    assert.equal(res.ok, false, 'widened LICENSE line must fail');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
