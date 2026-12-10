# FOGRA48 generation retry

Initial local matrix run 48399331243 job 148644371955 generated the profile but failed the relative ink test. At generation TAC 250%, the measured relative peak was 261.960784%, with one raw TAC violation and one pure-K postprocessed TAC violation. Perceptual peak 252.549020%, raw Max K limits passed. The old SHA-256 and evidence are retained in expansion-digital-fogra48-48399331243.json.

Retry with generation TAC 240% (20 percentage points below the unchanged provisional acceptance cap of 260%), same GCR, Max K 100%, reference and verified Argyll toolchain. This is an engineering trial, not a revised press limit. Do not clip output ink or relax the proof threshold. The old candidate is not admitted. All new results must be bound to the new exact ICC digest.

The full-sheet preflight #48403037665 passed production build, test discovery and exact nine baseline standalone ICC digests; no new candidate was bundled. It is not a full-sheet rendering result. The FOGRA54 integrated pilot #48401738789 is still pending at the time of this checkpoint.

An independent retry regenerates FOGRA48 only and runs digital separation, A2B, Custom PDF output and first/repeated full-sheet proof sequentially against the same temporary candidate. Later steps are skipped on failure; only metadata summaries are logged. No raw measurement data, ICC, or PDF binaries are published. Existing trial admission remains nine, no runtime or production CI change.
