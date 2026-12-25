import type { LLMAdapter, LLMRequest, LLMStream } from "../llm/types.ts";
export interface OpenAIAdapterConfig {
    readonly baseURL: string;
    readonly apiKey?: string;
    readonly defaultHeaders?: Readonly<Record<string, string>>;
    /**
     * Extra fields merged into every request body (OpenRouter-style provider
     * options, reasoning toggles, response_format, etc.). Values in `extraBody`
     * override adapter-generated fields of the same name.
     */
    readonly extraBody?: Readonly<Record<string, unknown>>;
}
export declare class OpenAIAdapter implements LLMAdapter {
    private readonly config;
    private readonly parser;
    constructor(config: OpenAIAdapterConfig);
    stream(request: LLMRequest): Promise<LLMStream>;
    private buildBody;
    private convertMessages;
    private convertTool;
}
//# sourceMappingURL=openai-adapter.d.ts.map