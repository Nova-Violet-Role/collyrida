// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: the report and the scrape.
//
// One question, one instrument: can an operator trust the view? A scripted
// episode — healthy, one demoted, last held — runs through a real Cluster and
// a real EndpointPool while `snapshot()` and `renderPrometheus()` read the
// live state at each checkpoint. A final empty snapshot proves omission: no
// input renders no lines, never zeros. Virtual clock throughout.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Cluster } from "../src/caliber/cluster.ts"
import { EndpointPool } from "../src/caliber/pool.ts"
import { snapshot } from "../src/caliber/report.ts"
import { renderPrometheus } from "../src/caliber/metrics.ts"
import { DEFAULT_CALIBER_CONFIG } from "../src/caliber/types.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_REPORT_JSON ?? join(HERE, "prov-report.json")

const SUSTAINABLE = Number(process.env.PROV_SUSTAINABLE_TPM ?? 60_000)
const BURST = Number(process.env.PROV_BURST_TOKENS ?? 20_000)
const SCOPES = ["https://fleet-ep-0.example/v1", "https://fleet-ep-1.example/v1", "https://fleet-ep-2.example/v1"]
const COST = Number(process.env.PROV_COST_TOKENS ?? 1_200)

const CFG = {
  ...DEFAULT_CALIBER_CONFIG,
  sustainableTokensPerMin: SUSTAINABLE,
  burstAllowanceTokens: BURST,
  interactiveNeverPaced: false,
}

let now = 0
const clock = { now: () => now, advance: (ms) => (now += Math.max(0, ms)) }
const cluster = new Cluster(CFG, () => clock.now())
const pool = new EndpointPool(SCOPES, { failuresToDemote: 3, cooldownMs: 30_000, now: () => clock.now() })

const send = (scope, flow) => {
  const pace = cluster.delayMs(scope, "bulk", COST, flow)
  clock.advance(Math.max(pace, 1))
  cluster.observe(scope, 400)
}

const lose = (scope) => {
  pool.reportLoss(scope)
  cluster.onLoss(scope, "rate-limit")
  clock.advance(1)
}

const familiesOf = (scrape) => [...scrape.matchAll(/^# TYPE (\S+) /gm)].map((m) => m[1])

const checkpoints = []
const checkpoint = async (name) => {
  const report = await snapshot({ cluster, pool })
  const scrape = renderPrometheus(report)
  const families = familiesOf(scrape)
  checkpoints.push({
    name,
    report,
    scrapeLines: scrape.split("\n").filter((l) => l.length > 0).length,
    scrapeFamilies: families,
    scrapeFamilyCount: families.length,
    scrape,
  })
}

for (let i = 0; i < 10; i++) for (const [n, scope] of SCOPES.entries()) send(scope, `p${n}`)
await checkpoint("healthy")
for (let i = 0; i < 3; i++) lose(SCOPES[0])
for (let i = 0; i < 5; i++) for (const [n, scope] of SCOPES.entries()) send(scope, `p${n}`)
await checkpoint("one demoted")
for (let i = 0; i < 3; i++) lose(SCOPES[1])
for (let i = 0; i < 3; i++) lose(SCOPES[2])
await checkpoint("last held")

const emptyReport = await snapshot({})
const emptyScrape = renderPrometheus(emptyReport)

const doc = {
  generatedAt: new Date().toISOString(),
  config: { sustainableTokensPerMin: SUSTAINABLE, burstAllowanceTokens: BURST, scopes: SCOPES, costTokens: COST },
  checkpoints: checkpoints.map(({ scrape, ...rest }) => rest),
  scrapes: Object.fromEntries(checkpoints.map((c) => [c.name, c.scrape])),
  omission: {
    emptyReport,
    emptyScrape,
    emptyLines: emptyScrape.split("\n").filter((l) => l.length > 0).length,
    rendersZero: / 0(\n|$)/.test(emptyScrape),
  },
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(
  `PROV-REPORT-OK checkpoints=${checkpoints.length} emptyLines=${doc.omission.emptyLines} rendersZero=${doc.omission.rendersZero} path=${OUT_PATH}`,
)
