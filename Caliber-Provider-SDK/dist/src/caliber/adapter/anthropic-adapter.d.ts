import type { LLMAdapter, LLMRequest, LLMStream } from "../llm/types.ts";
export interface AnthropicAdapterConfig {
    readonly apiKey: string;
    readonly baseURL?: string;
    readonly defaultHeaders?: Readonly<Record<string, string>>;
    /** API version header. Default: "2023-06-01" */
    readonly apiVersion?: string;
}
export declare class AnthropicAdapter implements LLMAdapter {
    private readonly config;
    private readonly parser;
    constructor(config: AnthropicAdapterConfig);
    stream(request: LLMRequest): Promise<LLMStream>;
    private buildBody;
    private foldSystem;
    private convertMessages;
    private convertTool;
}
//# sourceMappingURL=anthropic-adapter.d.ts.map