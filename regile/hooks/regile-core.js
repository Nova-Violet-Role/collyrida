// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Regile core: on-demand licensing help for one tree.
//
// Nothing here runs on its own. The command, the prompt gate, and the
// session opener below call in only when licensing work is actually wanted:
// serving the procedure text, spotting licensing intent, and checking a
// directory for the triple cover. No always-on state, no per-turn output.

const fs = require('fs');
const path = require('path');

const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';
const SKILL_PATH = path.join(__dirname, '..', 'skills', 'regile', 'SKILL.md');

// Words that signal a licensing question. Word-boundary matching keeps
// lookalikes like "login" from tripping the gate.
const LICENSING_WORDS = /\b(licen[sc]e|licensing|reuse|spdx|copyright|sbom)\b/i;

function wantsLicensing(prompt) {
  return LICENSING_WORDS.test(String(prompt || ''));
}

function serveSkill() {
  const raw = fs.readFileSync(SKILL_PATH, 'utf8');
  const body = raw.replace(/^---[\s\S]*?\n---\s*/, '').trim();
  return 'REGILE LICENSING HELPER\n\n' + body + '\n';
}

function checkCompliance(dir) {
  const { checkDir } = require('../scripts/probe-compliance.js');
  return checkDir(dir);
}

module.exports = { serveSkill, wantsLicensing, checkCompliance, TRIPLE };
