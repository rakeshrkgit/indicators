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

