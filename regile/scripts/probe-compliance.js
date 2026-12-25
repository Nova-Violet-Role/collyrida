// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Compliance probe: checks one directory for the triple-license cover.
//
// Reports { ok, missing }: ok is true only when the LICENSES trio, a
// REUSE.toml whose first identifier value equals the triple exactly, and a
// LICENSE whose first line equals the triple identifier line exactly, are
// all present. Anything short lands in missing. Exact equality refuses a
// widened value such as the triple plus " OR MIT"; substring and prefix
// checks admit it (RegileExact toml_strict, license_strict).

const fs = require('fs');
const path = require('path');

const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';
const TRIO = ['LICENSES/AGPL-3.0-only.txt', 'LICENSES/GPL-3.0-only.txt', 'LICENSES/EUPL-1.2.txt'];
// REUSE-IgnoreStart
const LICENSE_LINE = 'SPDX-License-Identifier: ' + TRIPLE;

function firstTomlIdentifier(toml) {
  // Comment lines must not count: a commented exact identifier may not
  // mask a widened live cover (seed R3a), and a commented widened line
  // may not fail an exact live cover (seed R3b). A comment line is one
  // whose first non-space character is '#'.
  const live = String(toml)
    .split(/\r?\n/)
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
  const m = live.match(/SPDX-License-Identifier\s*=\s*"([^"]*)"/);
  return m ? m[1] : null;
}

function firstLine(text) {
  return String(text).split(/\r?\n/, 1)[0];
}

function checkDir(dir) {
  const missing = [];
  for (const rel of TRIO) {
    try {
      fs.accessSync(path.join(dir, rel));
    } catch (e) {
      missing.push(rel);
    }
  }
  try {
    const toml = fs.readFileSync(path.join(dir, 'REUSE.toml'), 'utf8');
    if (firstTomlIdentifier(toml) !== TRIPLE) missing.push('REUSE.toml (triple identifier not exact)');
  } catch (e) {
    missing.push('REUSE.toml');
  }
  try {
    const lic = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8');
    if (firstLine(lic) !== LICENSE_LINE) missing.push('LICENSE (triple identifier line not exact)');
  } catch (e) {
    missing.push('LICENSE');
  }
  // REUSE-IgnoreEnd
  return { ok: missing.length === 0, missing };
}

module.exports = { checkDir, TRIPLE };
