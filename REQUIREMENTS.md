# Indicator toolkit requirements and plan

## OKF document metadata

- **Title:** Daily OHLCV Indicator Toolkit
- **Status:** Implemented and validated
- **Audience:** Node.js developers and NIFTY 50 CSV users
- **Source data:** `NIFTY 50-01-10-2024-to-01-10-2025.csv`
- **Scope:** Dependency-free Node.js library and command-line CSV transformer

## Context

The input contains daily date, open, high, low, close, shares traded, and turnover. It has no intraday trades or per-price volume. Calculations therefore use daily bars and explicitly documented approximations.

## Requirements (EARS)

- **When** a caller supplies valid chronological OHLCV bars, **the system shall** calculate RSI(14), cumulative VWAP, MACD(12,26,9), ATR(14), Choppiness Index(14), ADX(14), Williams %R(14), and a binned volume profile.
- **When** a rolling indicator lacks enough preceding bars, **the system shall** return `null` for that indicator until its defined warmup is complete.
- **When** an input row is invalid or dates are not chronological, **the system shall** reject the input with a useful error identifying the row or field.
- **When** a volume profile is requested, **the system shall** group each daily bar's full volume into the bin containing its close and return each bin's price bounds and accumulated volume.
- **When** the CLI receives an input CSV path, **the system shall** write an enriched CSV and a volume-profile CSV to the requested output location.
- **When** the CLI receives no bin count, **the system shall** use 50 bins.
- **When** output is written, **the system shall** preserve the original columns and append indicator columns without modifying the input file.
- **If** every bar has the same close, **then** the system shall return one populated profile bin rather than divide by zero.

## Assumptions and decisions

- Input is daily and chronological; date parsing accepts ISO dates and the provided `DD-MMM-YYYY` form.
- VWAP is cumulative typical-price-times-volume divided by cumulative volume from the beginning of the supplied dataset. It is not session-reset VWAP.
- The volume profile assigns each bar's entire share volume to the close-price bin. It is a daily OHLCV proxy, not a trade-level profile.
- Defaults are RSI 14, MACD 12/26/9, ATR 14, Choppiness 14, ADX 14, and Williams %R 14; profile bins default to 50.
- EMA uses the first period's simple average as its seed. Wilder-smoothed indicators use the arithmetic average seed and Wilder recurrence.
- Invalid OHLC relationships, negative volume, duplicate/out-of-order dates, and non-finite prices are errors.

## Design

- Keep one source of truth for bar validation, indicator formulas, and CSV parsing.
- Export pure functions from a small CommonJS module; the CLI composes those functions and performs file I/O.
- Use Node's built-in `node:test`; no runtime dependencies.
- Preserve null warmup values as empty CSV cells.

## Implementation plan

1. Add package metadata, this OKF requirements/plan, and a memory folder with durable formula and data assumptions.
2. Write unit tests for indicator seeds, warmups, known values, malformed bars, CSV headers, and volume-profile edge cases.
3. Implement input validation and pure indicator calculations; run the focused test suite.
4. Implement CSV parsing/serialization and CLI output; run tests and process the supplied sample CSV.
5. Review the public API, output schemas, and documentation for consistency.

## Validation plan

- Run `npm test` using Node's built-in test runner.
- Run the CLI against the provided sample and verify row count, headers, no input mutation, and 50-bin profile output.
- Use hand-calculable short series in unit tests to check seed, warmup, and edge behavior.


## Interactive graph requirements (EARS)

- **When** the user runs the graph command with an enriched indicator CSV, **the system shall** generate one standalone HTML dashboard containing price with VWAP, MACD, RSI, ATR, Choppiness, ADX with +DI/-DI, Williams %R, and the close-binned volume profile.
- **When** the dashboard is opened without network access, **the system shall** render all charts without external scripts, stylesheets, fonts, or services.
- **When** the user changes the selected period, **the system shall** update every time-series chart and the volume profile to the same date window.
- **When** the user hovers a point on a time-series chart, **the system shall** show its date and available series values.
- **When** a field is blank during indicator warmup, **the system shall** leave that point out of the graph without shifting the remaining dates.
- **When** the input CSV is invalid or missing a required field, **the system shall** stop with a useful error and shall not emit a misleading dashboard.

## Graph implementation plan

1. Add dashboard requirements, assumptions, and rendering plan to this OKF document; record UI and data choices in `memory/decisions.md`.
2. Write tests for standalone HTML output, required chart panels/series, date controls, warmup nulls, and safe embedded CSV text.
3. Implement a dependency-free HTML renderer using canvas and inline JavaScript, with a shared chart scale/tooltip layer.
4. Add a CLI command for enriched CSV to HTML output; generate the supplied dataset dashboard.
5. Completed: tests, syntax checks, light/dark browser inspection, and measured coverage; MI, Cognitive Complexity, and semantic duplication remain unmeasured because no standard analyzer is configured.

## Graph implementation results

- The graph command accepts raw OHLCV CSV and enriched indicator CSV; it generated an offline dashboard for 249 rows from the provided source.
- Browser review confirmed all eight chart panels render, the 3M control updates the shared window to 63 sessions, and candle hover displays date/OHLC/VWAP values.
- `node --test --experimental-test-coverage`: 15 tests passed; reported line coverage 90.86%, branch coverage 74.69%, and function coverage 93.18% across instrumented modules (`dashboard.js` and `index.js`). This does not instrument the generated browser script or CLI entry points.
- `node --check` passed for `index.js`, `cli.js`, `dashboard.js`, `dashboard-client.js`, and `graph.js`.
- Maintainability Index, Cognitive Complexity, and semantic duplication scores are not reported: no standard analyzer is installed/configured, and hand-built scores would not be reliable.


## Theme toggle requirements (EARS)

- **When** a dashboard opens and the user has not selected a theme, **the system shall** use the browser's light/dark preference.
- **When** the user activates the theme control, **the system shall** switch the entire dashboard, including controls, hover tooltips, chart axes, and legends, to the other theme and redraw all canvases.
- **When** the user selects a theme, **the system shall** persist that choice and restore it on the next dashboard visit.
- **When** the theme control is rendered, **the system shall** expose its current state accessibly and describe the action the control will perform.
- **When** the operating system theme changes and the user has no saved override, **the system shall** follow the new system preference.

## Theme implementation plan

1. Record the user-confirmed toggle requirement, default system theme, persisted override, and EARS rules here and in `memory/decisions.md`.
2. Add tests for the accessible toggle, saved-theme behavior hook, system preference fallback, and theme styles before changing implementation.
3. Add light/dark CSS tokens and derive canvas colors from those tokens; toggle theme then redraw the current date window.
4. Regenerate the sample dashboard and verify light/dark computed colors, active time-window state, and hover readout in the browser.
5. Completed: tests, static syntax checks, browser theme inspection, and coverage reporting.

## Theme validation results

- Browser checks confirmed OS preference fallback, accessible toggle state, theme persistence after reload, updated page/control/tooltip/canvas colors, and retention of the selected 3M window (63 sessions).
- Regression review found and fixed a UTF-8 BOM embedded before the first CSS rule, which had caused the default dark theme palette to be ignored. The renderer strips BOMs from embedded assets and tests this.
