import type { ChatState, LoopEvent, UIMessage, PartResolver } from "./types.js";
export type ChatAction = {
    readonly type: "send";
    readonly userMessage: UIMessage;
} | {
    readonly type: "event";
    readonly event: LoopEvent;
    readonly resolvers: readonly PartResolver[];
} | {
    readonly type: "reset";
} | {
    readonly type: "set_error";
    readonly error: string;
};
export declare const INITIAL_CHAT_STATE: ChatState;
export declare function chatReducer(state: ChatState, action: ChatAction): ChatState;
//# sourceMappingURL=reducer.d.ts.map