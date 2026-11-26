# Daily Market Indicators

Dependency-free Node.js indicators for daily OHLCV bars, with a CSV command-line tool.

## Requirements

See [REQUIREMENTS.md](./REQUIREMENTS.md) for the EARS requirements, assumptions, design, and validation plan. Durable calculation and data assumptions are in [memory/decisions.md](./memory/decisions.md).

## Install and run

Requires Node.js 18 or later. There are no runtime dependencies.

```sh
node cli.js input.csv output.csv [--bins 50]
```

The command writes the enriched daily data to `output.csv` and a close-price-binned profile to `output.csv.profile.csv`. It preserves source columns, appends the default indicators, and leaves warmup values blank. For the supplied NIFTY 50 CSV:

```sh
node cli.js "C:\Users\rakes\Downloads\Trading_CSV_diles\NIFTY 50-01-10-2024-to-01-10-2025.csv" nifty50-indicators.csv
```

## Library API

```js
const { calculateIndicators, volumeProfile } = require('./');

const bars = [
  { date: '2024-10-01', open: 100, high: 104, low: 99, close: 103, volume: 1200 },
  // ...strictly chronological bars
];

const indicators = calculateIndicators(bars);
const profile = volumeProfile(bars, 50);
```

`calculateIndicators` returns one result per input bar with `rsi`, `vwap`, `macd`, `macdSignal`, `macdHistogram`, `atr`, `choppiness`, `adx`, `plusDI`, `minusDI`, and `williamsR`. Periods can be overridden by passing an options object with `rsiPeriod`, `macdFast`, `macdSlow`, `macdSignal`, `atrPeriod`, `chopPeriod`, `adxPeriod`, or `williamsPeriod`.

`volumeProfile` returns `{ lower, upper, volume }` bins. `parseCsv`, `parseCsvTable`, `rowsToBars`, and `serializeCsv` are also exported for composing CSV workflows.

## Calculation notes

- Defaults: RSI 14, MACD 12/26/9, ATR 14, Choppiness 14, ADX 14, Williams %R 14, and 50 profile bins.
- EMA initializes from the first period's simple average. Wilder averages use an arithmetic seed and Wilder recurrence.
- Daily VWAP uses typical price `(high + low + close) / 3` weighted by shares traded and accumulates from the first supplied bar. It is not an intraday/session VWAP.
- A daily OHLCV file has no volume-at-price. The profile places all of each bar's shares traded in the bin containing that bar's close; it is an approximation.
- Rolling indicators return `null` during warmup. Flat RSI returns 50; RSI with gains and no losses returns 100. Williams %R and Choppiness are null when their price range is zero.
- Input bars must have valid dates, finite prices, nonnegative volume, valid high/low relationships, and strictly increasing dates.

## Development

```sh
node --test
```

## Generate the interactive graph dashboard

Use the graph command with either the original OHLCV CSV or an enriched CSV produced by `cli.js`:

```sh
node graph.js "C:\Users\rakes\Downloads\Trading_CSV_diles\NIFTY 50-01-10-2024-to-01-10-2025.csv" nifty50-dashboard.html
```

The output is a single self-contained HTML file. It includes price candles with VWAP, MACD, RSI, ATR, Choppiness, ADX with +DI/-DI, Williams %R, and volume profile. The 1M/3M/6M/1Y/All controls update every graph together, and hovering a graph shows the date and values. The dashboard runs offline.

The graph renderer and browser assets are in [dashboard.js](./dashboard.js), [dashboard-client.js](./dashboard-client.js), [dashboard-template.html](./dashboard-template.html), and [dashboard.css](./dashboard.css). Data is recalculated through the indicator library when the input CSV has no complete indicator columns.

The dashboard now has an accessible light/dark toggle. It follows the system preference on first open and persists a manual choice across reloads. The toggle redraws all canvas charts without resetting the current time range.
