# Where the work stands

The collyrida repo exists on `main` with two commits, made with git only:
`2987d21` holds the zip exactly as packed — `caliber-governor/` and
`caliber-fork/` — and `2a8e867` archives the witnessed baseline.
`core.autocrlf=false`; no remote yet; licence and push posture are my
partner's to call.

The baseline is witnessed green, so baseline-drift is archived: core
`src/caliber` hash-equal 11 of 11 across live, governor, and fork; `bun
test` in the live tree 78 llm tests across 10 files plus 13 opencode
tests across 4 files, both exit 0; `LAKE_JOBS=1 lake build` 18272 jobs,
exit 0, warnings only; dummy DUMMY-GREEN with the naive client at 400 of
400 overloads and the governed one at 10 of 400.

Live configuration is audit-complete and deliberately untouched. Both
governed entries — cpa-gui (EasyCLIProxyAPI) and refuseless — already
run the best posture there is today: tin interactive, every knob at its
default, no `OPENCODE_CALIBER_*` set. The knob-path is awake and shared
(one singleton, proved by identity tests), but the meter under every
knob is false: the governor charges the request only, 52 tokens against
a billed 604. Tuning numbers before the accounting fix lands would
calibrate a lying instrument, so live-config sits blocked on
lean-evolution A on purpose.

The author left a map. `caliber-probe/NEXT.md` names the evolution order
A through I, and A is the giant: charge what the provider actually
bills, request before the send and completion from the provider's own
usage block after it, forcing usage on the compatible path (F). That
cycle joins the pool alignment and CoDel hardening at the head of
lean-evolution; the rest of the map — prune, per-entry knobs, stream
status, passive loss history, cluster last — is now tracked as items
7 to 12.

Two defects stay witnessed and named: `pool.ts` demotes its last
endpoint while `state()` reports none healthy, and one NaN or negative
RTT poisons the CoDel minimum and silences pacing. My empty
caliber-status reading is an instrument finding about this host — its
meter sits behind the CPA marker — not a verdict on the live build.

The CRLF scare is retired too: an early reading claimed 138 of 207 files
carried CR bytes. Re-measured with a counter tripped on a deliberately
dirtied file, all 227 tracked text files hold 0 CR bytes, and the zip-raw
extract hashes equal to the committed tree. The normalization task closed
with nothing to convert, which unblocks Lean evolution's clean diffs.

Next in order: Lean evolution with port-back to all three trees — pool
alignment first, then CoDel, then the billed-token accounting. Unverified
still: full dist drift, the org README voice, live behavior after
accounting lands, and everything past a push that has not happened.
