import type { ContextBuilder, SystemPromptConfig } from "./types.ts";
export declare class DefaultContextBuilder implements ContextBuilder {
    build(config: SystemPromptConfig): string;
}
