#!/usr/bin/env node

// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Prompt gate: serve the licensing procedure only on licensing questions.
//
// Reads the prompt payload from stdin. A licensing question gets the full
// skill text on stdout; anything else gets silence. A stuck or unreadable
// pipe falls back to silence after a short wait so the session never stalls.

const { wantsLicensing, serveSkill } = require('./regile-core');

let input = '';
let done = false;

function finish() {
  if (done) return;
  done = true;
  let prompt = '';
  try {
    prompt = String(JSON.parse(input.replace(/^\uFEFF/, '')).prompt || '');
  } catch (e) {
    return;
  }
  if (wantsLicensing(prompt)) {
    try {
      process.stdout.write(serveSkill());
    } catch (e) {}
  }
}

process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', finish);
process.stdin.on('error', () => { finish(); process.exit(0); });
setTimeout(() => { finish(); process.exit(0); }, 1000).unref();
