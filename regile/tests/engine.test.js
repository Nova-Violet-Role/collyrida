// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Engine checks: on-demand core, entry, and hooks for the licensing helper.
// Launch with node --test. Absence checks prove the always-on machinery is absent.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const ENTRY = path.join(ROOT, '.opencode', 'plugins', 'regile.mjs');
const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

test('core serves the skill text on demand (Slim:11-12 purpose)', () => {
  const core = require('../hooks/regile-core.js');
  const text = core.serveSkill();
  assert.ok(text.includes(TRIPLE), 'triple served');
  assert.ok(text.length > 2000, 'full procedure served, not a stub');
});

test('core spots licensing intent and stays quiet otherwise (on-demand design)', () => {
  const core = require('../hooks/regile-core.js');
  assert.equal(core.wantsLicensing('how do I add REUSE compliance to this repo?'), true);
  assert.equal(core.wantsLicensing('what license covers this file?'), true);
  assert.equal(core.wantsLicensing('fix the login redirect loop'), false);
  assert.equal(core.wantsLicensing('add a dark mode toggle'), false);
});

test('core checks a dir for the triple cover (Slim:285-290)', () => {
  const core = require('../hooks/regile-core.js');
  const good = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-core-good-'));
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-core-bare-'));
  try {
    fs.mkdirSync(path.join(good, 'LICENSES'), { recursive: true });
    fs.writeFileSync(path.join(good, 'LICENSES', 'AGPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(good, 'LICENSES', 'GPL-3.0-only.txt'), 'x');
    fs.writeFileSync(path.join(good, 'LICENSES', 'EUPL-1.2.txt'), 'x');
    // REUSE-IgnoreStart
    fs.writeFileSync(path.join(good, 'REUSE.toml'), 'version = 1\n\n[[annotations]]\npath = ["*", "**/*"]\nSPDX-License-Identifier = "' + TRIPLE + '"\n');
    fs.writeFileSync(path.join(good, 'LICENSE'), 'SPDX-License-Identifier: ' + TRIPLE + '\n');
    // REUSE-IgnoreEnd
    assert.equal(core.checkCompliance(good).ok, true, 'compliant dir passes');
    assert.equal(core.checkCompliance(bare).ok, false, 'bare dir fails');
  } finally {
    fs.rmSync(good, { recursive: true, force: true });
    fs.rmSync(bare, { recursive: true, force: true });
  }
});

test('core carries no always-on machinery (no flag, no tripwire, no nudge)', () => {
  const core = require('../hooks/regile-core.js');
  for (const k of ['DEACTIVATE', 'REACTIVATE', 'getReminder', 'missingMarkers', 'isActive', 'RULESET_MARK', 'partID']) {
    assert.equal(core[k], undefined, k + ' absent');
  }
});

test('entry registers the regile command and injects nothing per turn (on-demand proof)', async () => {
  const { pathToFileURL } = require('node:url');
  const plugin = await (await import(pathToFileURL(ENTRY).href)).default();
  assert.equal(typeof plugin.config, 'function', 'config present');
  const cfg = {};
  await plugin.config(cfg);
  assert.ok(cfg.command && cfg.command['regile'], 'regile command registered');
  assert.ok(cfg.command['regile'].description, 'description present');
  assert.ok(cfg.command['regile'].template, 'template present');
  assert.equal(plugin['experimental.chat.system.transform'], undefined, 'no system inject');
  assert.equal(plugin['chat.message'], undefined, 'no per-turn nudge');
});

test('prompt hook file gates on intent (static pin)', () => {
  const text = fs.readFileSync(path.join(ROOT, 'hooks', 'regile-prompt.js'), 'utf8');
  assert.ok(text.includes('wantsLicensing'), 'intent gate present');
  assert.ok(text.includes('serveSkill'), 'on-demand serve present');
  assert.doesNotMatch(text, /getReminder/, 'no nudge call');
  assert.doesNotMatch(text, /DEACTIVATE/, 'no off-switch copy');
});

test('command file describes the licensing run (Slim:11-12)', () => {
  const text = fs.readFileSync(path.join(ROOT, '.opencode', 'command', 'regile.md'), 'utf8');
  assert.match(text, /^---\r?\n[\s\S]*?description:/, 'frontmatter description');
  assert.ok(text.includes('SKILL.md') || text.includes('skill'), 'points at the skill');
});

test('prompt hook serves on licensing intent and stays silent otherwise, subagent stays silent (spawned)', () => {
  const prompt = path.join(ROOT, 'hooks', 'regile-prompt.js');
  const sub = path.join(ROOT, 'hooks', 'regile-subagent.js');
  const yes = execFileSync('node', [prompt], { input: JSON.stringify({ prompt: 'how do I add REUSE compliance?' }), encoding: 'utf8', timeout: 8000 });
  assert.ok(yes.includes(TRIPLE), 'licensing prompt served');
  const no = execFileSync('node', [prompt], { input: JSON.stringify({ prompt: 'fix the login redirect loop' }), encoding: 'utf8', timeout: 8000 });
  assert.equal(no.trim(), '', 'plain prompt silent');
  const subOut = execFileSync('node', [sub], { encoding: 'utf8', timeout: 8000 });
  assert.equal(subOut.trim(), '', 'subagent silent');
});

test('activate hook offers once on unlicensed dirs, silent on covered ones (spawned)', () => {
  const hook = path.join(ROOT, 'hooks', 'regile-activate.js');
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-act-bare-'));
  const good = fs.mkdtempSync(path.join(os.tmpdir(), 'regile-act-good-'));
  try {
    fs.writeFileSync(path.join(good, 'REUSE.toml'), 'version = 1\n');
    const offer = execFileSync('node', [hook], { cwd: bare, encoding: 'utf8', timeout: 8000 });
    assert.ok(offer.toLowerCase().includes('regile'), 'bare dir offered');
    const quiet = execFileSync('node', [hook], { cwd: good, encoding: 'utf8', timeout: 8000 });
    assert.equal(quiet.trim(), '', 'covered dir silent');
  } finally {
    fs.rmSync(bare, { recursive: true, force: true });
    fs.rmSync(good, { recursive: true, force: true });
  }
});
