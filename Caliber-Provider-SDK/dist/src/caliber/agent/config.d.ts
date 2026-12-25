import type { AgentConfig, PermissionRule } from "./types.ts";
export declare class AgentConfigBuilder {
    private partial;
    id(id: string): this;
    name(name: string): this;
    prompt(prompt: string): this;
    model(model: string): this;
    temperature(temp: number): this;
    maxIterations(max: number): this;
    maxSteps(max: number): this;
    tools(tools: readonly string[]): this;
    skills(skills: readonly string[]): this;
    permissions(rules: readonly PermissionRule[]): this;
    build(): AgentConfig;
}
//# sourceMappingURL=config.d.ts.map