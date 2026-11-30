# PSG Design System 2.1 — Component Refinement

Baseline main 6104dabde60ca69ecb5d4377cd9b52a69b267e1c. Independent PR; no edits to PR #51, data, typesetting or print engines.

| ID | scope | current implementation |
|---|---|---|
| UI-R01 | tokens | semantic hover/active/focus/status/touch tokens, light/dark parity |
| UI-R02 | icons | shared toolbar icon 24-unit grid, rounded strokes, preserve existing navigation and artwork |
| UI-R03 | buttons/states | selected and disabled/hover behavior, gallery/mark/texture/chip |
| UI-R04 | form | color picker, select, page jump, range/checkbox, read-only |
| UI-R05 | panels | tab selection, folding and field highlight |
| UI-R06 | cards | quality/library radius and list review |
| UI-R07 | dialogs/status | shared DialogHeader for six native dialogs; status, toast and notice styling |
| UI-R08 | assets | single selected outline and category state |
| UI-R09 | themes/accessibility/mobile | common focus and coarse-pointer targets; verify actual layout |
| UI-R10 | evidence | existing all-workspace screenshot suite plus component-level checks and new screenshots |

Initial implementation, not a completed audit. Required: inspect real before/after screenshots for every workspace and subpanel, native dialog keyboard/cancel behavior, mobile narrow layout, WCAG contrast and control names, fix remaining inconsistencies, ensure existing print proof PDF and all CI tests pass. Preserve 48 editorial masters and all cover template artwork. Do not merge without approval. No claims of visual acceptance until actual artifacts are inspected.

## Follow-up fixes (pending CI and visual verification)

Scope the interior master grid to its dialog: the cover `grid` artwork independently uses `.tpl-grid`, and must retain its spread layout. Improve muted text in dark themes and keep selected category counts at full contrast. Fit the two actual filters at narrow widths, and allow touch-sized favorite/compare actions to wrap. Add regression coverage for cover layout, favorite filtering, comparison limits, empty search, Escape and 360px screenshots of every workspace subpanel in both themes. These are implementation changes, not a final visual acceptance.
