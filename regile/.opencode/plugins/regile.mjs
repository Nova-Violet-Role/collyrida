// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// @ts-self-types="./regile.d.ts"
// Regile entry: registers the /regile command, nothing else.
//
// On-demand by construction: the only hook below is `config`, which reads
// the command files and hands them to the host. No system-prompt injection,
// no per-turn output, no session flag, licensing help appears when called.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readCommand(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return null;
  const description = m[1].match(/description:\s*(.+)/)?.[1]?.trim();
  return { description, template: m[2].trim() };
}

export default async () => {
  return {
    config: async (config) => {
      if (!config.command) config.command = {};
      const commandDir = path.join(__dirname, '..', 'command');
      try {
        for (const file of fs.readdirSync(commandDir).filter((f) => f.endsWith('.md'))) {
          const name = path.basename(file, '.md');
          const parsed = readCommand(path.join(commandDir, file));
          if (parsed) config.command[name] = parsed;
        }
      } catch (e) {}
    },
  };
};
