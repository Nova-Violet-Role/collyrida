#!/usr/bin/env node
// Session opener: one quiet offer on trees without a license cover.
//
// Runs once at session start. When the working tree already carries a
// REUSE.toml, a LICENSE, or a LICENSES directory, it prints nothing.
// Otherwise it prints a single line pointing at /regile, then steps aside.

const fs = require('fs');
const path = require('path');

const cwd = process.cwd();
const covered = ['REUSE.toml', 'LICENSE', 'LICENSES'].some((n) => {
  try {
    fs.accessSync(path.join(cwd, n));
    return true;
  } catch (e) {
    return false;
  }
});

if (!covered) {
  process.stdout.write('regile: no license cover found here — run /regile to govern this tree.\n');
}
