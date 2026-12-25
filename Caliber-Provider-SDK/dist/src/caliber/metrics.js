// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
/**
 * Render a report as OpenMetrics text, for a Prometheus scrape.
 *
 * The rule that shapes this whole file: an absent measurement is OMITTED, never
 * rendered as a zero. A `caliber_root_tokens 0` line tells an operator the fleet
 * is empty; a missing line tells them nothing measured it. Proved in
 * proofs/CaliberReport.lean (`absent_is_not_zero`), and the reason a scrape is
 * trustworthy at all.
 *
 * Counters end in `_total` only when they are monotonic; the pace and loss counts
 * here are per-process and reset on restart, so they are declared `counter` with
 * the caveat stated in the README rather than silently mislabelled.
 */
const HELP = {
    caliber_root_tokens: "Fleet token bucket balance; negative is backpressure",
    caliber_root_burst: "Fleet burst allowance in tokens",
    caliber_root_rate_per_min: "Fleet sustainable rate in tokens per minute",
    caliber_endpoint_window: "Congestion window per endpoint, 1..16",
    caliber_endpoint_rtt_ms: "Last measured round-trip per endpoint in milliseconds",
    caliber_endpoint_paced: "Sends delayed per endpoint since process start",
    caliber_endpoint_losses: "Loss signals per endpoint since process start",
    caliber_endpoint_healthy: "1 when the pool still routes to the endpoint, 0 when demoted",
    caliber_endpoint_failures: "Consecutive failures per endpoint",
};
const TYPE = {
    caliber_root_tokens: "gauge",
    caliber_root_burst: "gauge",
    caliber_root_rate_per_min: "gauge",
    caliber_endpoint_window: "gauge",
    caliber_endpoint_rtt_ms: "gauge",
    caliber_endpoint_paced: "counter",
    caliber_endpoint_losses: "counter",
    caliber_endpoint_healthy: "gauge",
    caliber_endpoint_failures: "gauge",
};
/** Escape a label value per the OpenMetrics text format. */
const esc = (value) => value.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll('"', '\\"');
/**
 * Render the report. Families are emitted only when they have at least one
 * sample, so an absent measurement leaves no line at all.
 */
export function renderPrometheus(report) {
    const lines = [];
    // Root metrics: present only when a cluster contributed them.
    if (report.root.tokens !== null) {
        lines.push({ name: "caliber_root_tokens", labels: "", value: report.root.tokens });
    }
    if (report.root.burst !== null) {
        lines.push({ name: "caliber_root_burst", labels: "", value: report.root.burst });
    }
    if (report.root.ratePerMin !== null) {
        lines.push({ name: "caliber_root_rate_per_min", labels: "", value: report.root.ratePerMin });
    }
    for (const endpoint of report.endpoints) {
        const labels = `{scope="${esc(endpoint.scope)}"}`;
        if (endpoint.window !== null)
            lines.push({ name: "caliber_endpoint_window", labels, value: endpoint.window });
        if (endpoint.lastRttMs !== null)
            lines.push({ name: "caliber_endpoint_rtt_ms", labels, value: endpoint.lastRttMs });
        if (endpoint.paced !== null)
            lines.push({ name: "caliber_endpoint_paced", labels, value: endpoint.paced });
        if (endpoint.losses !== null)
            lines.push({ name: "caliber_endpoint_losses", labels, value: endpoint.losses });
        lines.push({ name: "caliber_endpoint_healthy", labels, value: endpoint.healthy ? 1 : 0 });
        lines.push({ name: "caliber_endpoint_failures", labels, value: endpoint.failures });
    }
    // Group by family so each name appears once with its HELP and TYPE.
    const families = new Map();
    for (const line of lines) {
        const family = families.get(line.name);
        if (family)
            family.push(line);
        else
            families.set(line.name, [line]);
    }
    const out = [];
    for (const [name, samples] of families) {
        out.push(`# HELP ${name} ${HELP[name] ?? name}`);
        out.push(`# TYPE ${name} ${TYPE[name] ?? "gauge"}`);
        for (const sample of samples)
            out.push(`${sample.name}${sample.labels} ${sample.value}`);
    }
    out.push("# EOF");
    return out.join("\n") + "\n";
}
//# sourceMappingURL=metrics.js.map