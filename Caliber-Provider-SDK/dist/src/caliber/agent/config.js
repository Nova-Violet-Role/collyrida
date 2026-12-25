// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { ConfigError } from "../errors.js";
const DEFAULTS = {
    temperature: 0.7,
    maxIterations: 50,
};
export class AgentConfigBuilder {
    partial = {};
    id(id) {
        this.partial.id = id;
        return this;
    }
    name(name) {
        this.partial.name = name;
        return this;
    }
    prompt(prompt) {
        this.partial.prompt = prompt;
        return this;
    }
    model(model) {
        this.partial.model = model;
        return this;
    }
    temperature(temp) {
        this.partial.temperature = temp;
        return this;
    }
    maxIterations(max) {
        this.partial.maxIterations = max;
        return this;
    }
    maxSteps(max) {
        this.partial.maxSteps = max;
        return this;
    }
    tools(tools) {
        this.partial.tools = tools;
        return this;
    }
    skills(skills) {
        this.partial.skills = skills;
        return this;
    }
    permissions(rules) {
        this.partial.permissions = rules;
        return this;
    }
    build() {
        if (!this.partial.id)
            throw new ConfigError("AgentConfig requires id");
        if (!this.partial.name)
            throw new ConfigError("AgentConfig requires name");
        if (!this.partial.prompt)
            throw new ConfigError("AgentConfig requires prompt");
        return {
            id: this.partial.id,
            name: this.partial.name,
            prompt: this.partial.prompt,
            model: this.partial.model,
            temperature: this.partial.temperature ?? DEFAULTS.temperature,
            maxIterations: this.partial.maxIterations ?? DEFAULTS.maxIterations,
            maxSteps: this.partial.maxSteps,
            tools: this.partial.tools,
            skills: this.partial.skills,
            permissions: this.partial.permissions,
        };
    }
}
//# sourceMappingURL=config.js.map