# Project memory

## Data and indicator semantics

- The supported source is daily OHLCV, including NIFTY 50's `Shares Traded` column.
- Daily data cannot provide true trade-level VWAP or volume-at-price. VWAP is cumulative from dataset start using typical price; profile assigns each bar's volume to its close bin.
- Preserve these semantics in API names, CLI help, and documentation so approximate calculations are not mistaken for intraday analytics.
- Defaults: RSI/ATR/Choppiness/ADX/Williams %R = 14; MACD = 12/26/9; profile = 50 bins.
- Use explicit null warmups and reject malformed or nonchronological input.

## Implementation learnings

- When creating an executable JavaScript file from Windows PowerShell, write UTF-8 without a BOM; a BOM before `#!/usr/bin/env node` prevents Node from recognizing the shebang.
- Keep source header labels intact for output; normalize a separate copy for column matching.
- Validate end-to-end output with Node's UTF-8 reader when the shell's console encoding might misrender non-ASCII source headers.

## Visualization decisions

- Deliver one self-contained HTML file. It needs no network access or runtime package dependencies.
- Display price candles and cumulative VWAP, then separate panes for MACD, RSI, ATR, Choppiness, ADX with +DI/-DI, Williams %R, and close-binned volume profile.
- Use shared selectable windows (1M, 3M, 6M, 1Y, All) so time series and profile summarize the same rows. Missing warmup values remain gaps.
- Keep charts in vanilla canvas/HTML with a reusable drawing helper and hover readout; no charting dependency or backend.
- Chart data comes from the enriched CSV, preserving the indicator library as the single calculation source.
- When reviewing output, report objective metrics only if the selected local tools can measure them consistently; do not invent coverage or complexity scores.

## Graph quality review

- The dashboard client, CSS, HTML shell, and CSV-to-HTML adapter are separate small assets; the generated dashboard embeds them into one offline file.
- Coverage is measured with Node's built-in test coverage reporter. Syntax is checked with `node --check` for every JavaScript source, including the browser client.
- This repository has no installed MI, Cognitive Complexity, or duplication analyzer. Do not claim those scores from a home-grown heuristic; report them as unavailable unless a standard analyzer is added.

## Theme behavior

- User confirmed an in-dashboard light/dark theme toggle.
- On first visit, follow `prefers-color-scheme`; after a manual choice, persist it in local storage and restore it on the next visit.
- Theme changes update CSS token values and canvas series/axis colors, then redraw the currently selected time range.
- Keep one palette source in CSS custom properties so DOM controls, tooltips, legends, and canvas share the same theme.

- A BOM at the start of an inline `<style>` block invalidates its first CSS rule in the browser; strip BOMs from template, CSS, and JavaScript assets before embedding them.
- Theme colors need one source of truth: CSS custom properties feed page chrome and canvas drawing colors, then chart redraw occurs after changing `data-theme`.
- Verify light/dark theme computed styles in the browser, including hover tooltip and selected date-range state; source-text tests alone cannot prove canvas colors updated.
