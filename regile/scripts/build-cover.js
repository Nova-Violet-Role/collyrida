// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Cover builder: renders the triple-license distribution cover.
//
// Input: owner line, remote fingerprint, and seed string. Output: the three
// cover artifacts — README block, REUSE.toml block, and LICENSE text —
// with the conjunctive expression and the NDATA egg baked in.

const TRIPLE = 'AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2';

function buildCover({ copyright, fingerprint, seed }) {
  const owner = String(copyright || 'YEAR, OWNER_NAME <EMAIL>');
  const fp = String(fingerprint || 'github.com/USER/REPO');
  const sd = String(seed || 'YEAR-OWNER');
  // REUSE-IgnoreStart
  const readme = [
    `<!-- NDATA-EGG NDATA-FINGERPRINT:${fp} NDATA-SEED:${sd} -->`,
    `<!-- SPDX-License-Identifier: ${TRIPLE} -->`,
    `<!-- SPDX-FileCopyrightText: ${owner} -->`,
    '',
    '# My Project',
    '',
    '> **Distribution licence:**',
    '> `' + TRIPLE + '`',
    '>',
    '> This entire repository, as distributed, is governed by the',
    '> conjunctive expression above. Recipients must comply with all',
    '> three licences simultaneously. See `LICENSES/` for full texts.',
    '',
  ].join('\n');
  const reuse = [
    `# NDATA-EGG NDATA-BINDER NDATA-DIFFERENTIATOR seed=${sd}`,
    'version = 1',
    '',
    '# COVER — project-level SPDX declaration',
    '[[annotations]]',
    'path = ["*", "**/*"]',
    `SPDX-FileCopyrightText = "${owner}"`,
    `SPDX-License-Identifier = "${TRIPLE}"`,
    '',
  ].join('\n');
  const license = [
    `SPDX-License-Identifier: ${TRIPLE}`,
    '',
    'This project is distributed under the conjunctive licence',
    'expression above. The full texts of each component licence',
    'are provided in the LICENSES/ directory:',
    '',
    '  - LICENSES/AGPL-3.0-only.txt',
    '  - LICENSES/GPL-3.0-only.txt',
    '  - LICENSES/EUPL-1.2.txt',
    '',
    'By using, modifying, or distributing this project, you agree',
    'to comply with ALL THREE licences simultaneously.',
    '',
  ].join('\n');
  // REUSE-IgnoreEnd
  return { readme, reuse, license };
}

module.exports = { buildCover, TRIPLE };
