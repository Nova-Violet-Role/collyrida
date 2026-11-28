# Tasks

- [waiting for owner] [lean-evolution](tasks/lean-evolution/) — The forward lane: proof first, code second, diff third — one fragment at a time from smallest risk first, keeping three trees and the proofs copy in lockstep.
  - after: [baseline-drift](archive/baseline-drift/) — No cycle starts before the baseline matrix is measured green.
  - after: [crlf-normalize](archive/crlf-normalize/) — CRLF-everywhere diffs would bury port-back reviews.
- [waiting for owner] [live-config](tasks/live-config/) — Configuration is the switch and the knobs: provider entries naming caliber, tin per entry, and env numbers derived from measurements already on disk.
  - after: [baseline-drift](archive/baseline-drift/) — The live adapter identity must be proven before its config is tuned.
- [waiting for owner] [docs-figures](tasks/docs-figures/) — The citation layer is framing, the numbers stay the proof: dual-side neutrality in prose, measured content untouched, and one Lean theorem that actually builds.
  - after: [baseline-drift](archive/baseline-drift/) — Measured claims in the README must be re-witnessed before new prose quotes them.
- [waiting for owner] [release-runner](tasks/release-runner/) — The artifacts are the two trees already here; the workflow only packages them, and local packaging proves it before GitHub ever runs it.
  - needs: [lean-evolution](tasks/lean-evolution/) — Zips ship the evolved, proved trees, not the pre-evolution snapshot.
  - needs: [docs-figures](tasks/docs-figures/) — Release docs and figures ride inside both artifacts.
