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
