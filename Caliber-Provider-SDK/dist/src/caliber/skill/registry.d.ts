import type { Skill, SkillRegistry, SkillDescription } from "./types.ts";
export declare class DefaultSkillRegistry implements SkillRegistry {
    private readonly skills;
    register(skill: Skill): void;
    get(name: string): Skill | undefined;
    getAll(): readonly Skill[];
    getDescriptions(): readonly SkillDescription[];
    private extractTriggerSummaries;
}
//# sourceMappingURL=registry.d.ts.map