// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Governance checks for the regile licensing helper.
// Launch with node --test. Each check names the Slim line it guards.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SKILL = path.join(ROOT, 'skills', 'regile', 'SKILL.md');
const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

test('skill frontmatter names regile with the triple license (Slim:2-5)', () => {
  const text = fs.readFileSync(SKILL, 'utf8');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.ok(m, 'frontmatter block present');
  assert.match(m[1], /name:\s*regile/, 'name regile');
  assert.ok(m[1].includes('AGPL-3.0-only') && m[1].includes('GPL-3.0-only') && m[1].includes('EUPL-1.2'), 'licenses triple');
  assert.match(m[1], /version:\s*0\.1\.0/, 'version 0.1.0');
});

test('skill body carries the triple AND expression, never OR (Slim:9, Slim:55)', () => {
  const body = fs.readFileSync(SKILL, 'utf8').replace(/^---[\s\S]*?\n---\s*/, '');
  assert.ok(body.includes(TRIPLE), 'triple AND present');
  assert.doesNotMatch(body, /AGPL-3\.0-only\s+OR/, 'no OR after AGPL');
  assert.doesNotMatch(body, /GPL-3\.0-only\s+OR/, 'no OR after GPL');
});

test('own REUSE.toml puts the catch-all first with the triple (Slim:44-47, Slim:370)', () => {
  const toml = fs.readFileSync(path.join(ROOT, 'REUSE.toml'), 'utf8');
  const blocks = toml.split('[[annotations]]');
  assert.ok(blocks.length >= 2, 'at least one annotation block');
  const first = blocks[1];
  assert.ok(first.includes('"*"'), 'star path in first block');
  assert.ok(first.includes('"**/*"'), 'recursive path in first block');
  assert.ok(first.includes(TRIPLE), 'triple in first block');
});

test('own LICENSE matches the triple cover (Slim:54-67)', () => {
  const lic = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  // REUSE-IgnoreStart
  assert.ok(lic.startsWith('SPDX-License-Identifier: ' + TRIPLE), 'identifier on first line');
  // REUSE-IgnoreEnd
  assert.ok(lic.includes('ALL THREE'), 'conjunctive note');
  for (const f of ['LICENSES/AGPL-3.0-only.txt', 'LICENSES/GPL-3.0-only.txt', 'LICENSES/EUPL-1.2.txt']) {
    assert.ok(lic.includes(f), f);
  }
});

test('package manifest declares the triple license (Slim:54-55)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'regile');
  assert.equal(pkg.version, '0.1.2');
  assert.equal(pkg.license, TRIPLE);
});

test('plugin manifest names regile 0.1.2 (fresh helper lineage)', () => {
  const plug = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin.json'), 'utf8'));
  assert.equal(plug.name, 'regile');
  assert.equal(plug.version, '0.1.2');
  assert.ok(plug.description && plug.description.length > 20, 'description present');
});
