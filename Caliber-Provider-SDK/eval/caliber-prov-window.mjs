// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// Provider evaluation: the window episode under a provider-set rate.
//
// One question, one instrument: what does the provider's own number do to
// latency when the link turns? A scripted episode — clean link, congestion
// ramp, loss burst, recovery — runs through the real `YeahLaw` at the
// provider's sustainable rate, recording the window, the mode, and the mapped
// rate after every sample. No clock: the law answers samples, not time.
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { YeahLaw } from "../src/caliber/yeah.ts"

const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))
const OUT_PATH = process.env.PROV_WINDOW_JSON ?? join(HERE, "prov-window.json")

const SUSTAINABLE = Number(process.env.PROV_SUSTAINABLE_TPM ?? 60_000)
const MAX_WINDOW = Number(process.env.PROV_WINDOW_MAX ?? 16)
const BASE_RTT = Number(process.env.PROV_BASE_RTT_MS ?? 400)
const PEAK_RTT = Number(process.env.PROV_PEAK_RTT_MS ?? 1_400)
const CLEAN_N = 20
const RAMP_N = 20
const LOSS_N = 3
const RECOVER_N = 20

const law = new YeahLaw(MAX_WINDOW)
const samples = []
const record = (phase, rttMs, loss) => {
  if (loss) law.onLoss("rate-limit")
  else law.onSample(rttMs)
  samples.push({
    step: samples.length,
    phase,
    rttMs,
    loss: loss === true,
    cwnd: law.cwnd,
    mode: law.mode,
    rate: law.rateFor(SUSTAINABLE),
  })
}

for (let i = 0; i < CLEAN_N; i++) record("clean", BASE_RTT, false)
for (let i = 1; i <= RAMP_N; i++) record("ramp", Math.round(BASE_RTT + ((PEAK_RTT - BASE_RTT) * i) / RAMP_N), false)
for (let i = 0; i < LOSS_N; i++) record("loss", PEAK_RTT, true)
for (let i = 0; i < RECOVER_N; i++) record("recovery", BASE_RTT, false)

const cwnds = samples.map((s) => s.cwnd)
const afterLoss = samples.filter((s) => s.phase === "loss" || s.phase === "recovery").map((s) => s.cwnd)
const doc = {
  generatedAt: new Date().toISOString(),
  config: { sustainableTokensPerMin: SUSTAINABLE, maxWindow: MAX_WINDOW, baseRttMs: BASE_RTT, peakRttMs: PEAK_RTT },
  phases: { clean: CLEAN_N, ramp: RAMP_N, loss: LOSS_N, recovery: RECOVER_N },
  samples,
  episode: {
    startWindow: cwnds[0],
    peakWindow: Math.max(...cwnds),
    postLossWindow: Math.min(...afterLoss),
    lossCount: LOSS_N,
    endWindow: cwnds[cwnds.length - 1],
    endMode: samples[samples.length - 1].mode,
  },
}

await writeFile(OUT_PATH, JSON.stringify(doc, null, 2) + "\n")
console.log(`PROV-WINDOW-OK samples=${samples.length} peak=${doc.episode.peakWindow} postLoss=${doc.episode.postLossWindow} path=${OUT_PATH}`)
