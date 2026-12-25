// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
import { DuplicateRegistrationError } from "../errors.js";
export class DefaultSkillRegistry {
    skills = new Map();
    register(skill) {
        if (this.skills.has(skill.name)) {
            throw new DuplicateRegistrationError("Skill", skill.name);
        }
        this.skills.set(skill.name, skill);
    }
    get(name) {
        return this.skills.get(name);
    }
    getAll() {
        return [...this.skills.values()];
    }
    getDescriptions() {
        return this.getAll().map((skill) => ({
            name: skill.name,
            description: skill.description,
            triggers: this.extractTriggerSummaries(skill),
        }));
    }
    extractTriggerSummaries(skill) {
        return skill.triggers.map((t) => {
            switch (t.type) {
                case "keyword":
                    return t.keyword;
                case "pattern":
                    return t.pattern;
                case "semantic":
                    return t.description;
            }
        });
    }
}
//# sourceMappingURL=registry.js.map