// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

/**
 * Regile entry: registers the /regile command, nothing else.
 *
 * On-demand by construction: the only hook is `config`, which reads the
 * command files and hands them to the host. No system-prompt injection,
 * no per-turn output; licensing help appears when called.
 *
 * @module
 */

/** One slash command as the host registers it: its description and prompt template. */
export interface RegileCommand {
  /** The one line the host shows for the command. */
  description?: string;
  /** The prompt body the command expands to. */
  template: string;
}

/** The slice of host configuration the plugin writes: its command table. */
export interface RegileConfig {
  /** Command name to command definition. Created when absent. */
  command?: Record<string, RegileCommand>;
}

/** The hooks the plugin returns: exactly one, `config`. */
export interface RegilePluginHooks {
  /** Register every command file's command into the host config. */
  config: (config: RegileConfig) => Promise<void>;
}

/** The plugin factory the host calls once at load. */
declare const plugin: () => Promise<RegilePluginHooks>;
export default plugin;
