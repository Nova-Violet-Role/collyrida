import type { Skill, SkillMatch, SkillDetector, DetectorContext } from "./types.js";
export interface DetectorConfig {
    readonly keywordExactScore?: number;
    readonly keywordPartialScore?: number;
    readonly patternScore?: number;
    readonly childSkillWeight?: number;
}
export declare const DEFAULT_KEYWORD_EXACT_SCORE = 0.8;
export declare const DEFAULT_KEYWORD_PARTIAL_SCORE = 0.5;
export declare const DEFAULT_PATTERN_SCORE = 0.9;
export declare const DEFAULT_CHILD_SKILL_WEIGHT = 0.5;
export declare class DefaultSkillDetector implements SkillDetector {
    private readonly keywordExactScore;
    private readonly keywordPartialScore;
    private readonly patternScore;
    private readonly childSkillWeight;
    constructor(config?: DetectorConfig);
    detect(input: string, skills: readonly Skill[], context?: DetectorContext): Promise<SkillMatch | null>;
    private scoreSkill;
    private scoreTrigger;
    private hasExactOccurrence;
    private findBestChild;
    private getPrimaryMethod;
}
//# sourceMappingURL=detector.d.ts.map