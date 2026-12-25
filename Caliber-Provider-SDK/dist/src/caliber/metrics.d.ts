import type { Report } from "./report.ts";
/**
 * Render the report. Families are emitted only when they have at least one
 * sample, so an absent measurement leaves no line at all.
 */
export declare function renderPrometheus(report: Report): string;
//# sourceMappingURL=metrics.d.ts.map