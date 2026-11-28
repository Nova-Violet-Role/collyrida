# Tasks

- [in progress] [baseline-drift](tasks/baseline-drift/) — Prove the published trees and the live adapter are the same code before anything is evolved, and write down every place a Lean model and its TS diverge in mechanism.
- [waiting for owner] [crlf-normalize](tasks/crlf-normalize/) — The zip's 138 CRLF text files enter git only as one measured lossless conversion; the proof is byte equality after stripping CRs, never a diff eyeball.
  - needs: [baseline-drift](tasks/baseline-drift/) — The baseline must be green before touching every byte, or a red test cannot be attributed.
- [waiting for owner] [lean-evolution](tasks/lean-evolution/) — The forward lane: proof first, code second, diff third — one fragment at a time from smallest risk first, keeping three trees and the proofs copy in lockstep.
  - needs: [baseline-drift](tasks/baseline-drift/) — No cycle starts before the baseline matrix is measured green.
  - needs: [crlf-normalize](tasks/crlf-normalize/) — CRLF-everywhere diffs would bury port-back reviews.
- [waiting for owner] [live-config](tasks/live-config/) — Configuration is the switch and the knobs: provider entries naming caliber, tin per entry, and env numbers derived from measurements already on disk.
  - needs: [baseline-drift](tasks/baseline-drift/) — The live adapter identity must be proven before its config is tuned.
- [waiting for owner] [docs-figures](tasks/docs-figures/) — The citation layer is framing, the numbers stay the proof: dual-side neutrality in prose, measured content untouched, and one Lean theorem that actually builds.
  - needs: [baseline-drift](tasks/baseline-drift/) — Measured claims in the README must be re-witnessed before new prose quotes them.
- [waiting for owner] [release-runner](tasks/release-runner/) — The artifacts are the two trees already here; the workflow only packages them, and local packaging proves it before GitHub ever runs it.
  - needs: [lean-evolution](tasks/lean-evolution/) — Zips ship the evolved, proved trees, not the pre-evolution snapshot.
  - needs: [docs-figures](tasks/docs-figures/) — Release docs and figures ride inside both artifacts.
