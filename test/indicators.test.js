const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateIndicators, volumeProfile, parseCsv, parseCsvTable } = require('../index');

function bars(closes, volumes = closes.map(() => 100)) {
  return closes.map((close, i) => ({
    date: new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10),
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: volumes[i],
  }));
}

test('returns null during warmup and computes RSI for monotonic gains', () => {
  const result = calculateIndicators(bars(Array.from({ length: 16 }, (_, i) => 10 + i)));
  assert.equal(result[13].rsi, null);
  assert.equal(result[14].rsi, 100);
  assert.equal(result[15].rsi, 100);
});

test('calculates ATR and Williams %R with expected warmups', () => {
  const result = calculateIndicators(bars(Array.from({ length: 16 }, (_, i) => 10 + i)));
  assert.equal(result[12].atr, null);
  assert.ok(Math.abs(result[13].atr - 2) < 1e-12);
  assert.equal(result[12].williamsR, null);
  assert.ok(Math.abs(result[13].williamsR - (-6.6666666667)) < 1e-9);
});

test('calculates cumulative typical-price VWAP', () => {
  const result = calculateIndicators(bars([10, 12], [100, 300]));
  assert.equal(result[0].vwap, 10);
  assert.equal(result[1].vwap, 11.5);
});

test('MACD uses an EMA seed and signal appears after its warmup', () => {
  const result = calculateIndicators(bars(Array.from({ length: 35 }, (_, i) => 100 + i)), {
    macdFast: 2, macdSlow: 3, macdSignal: 2,
  });
  assert.equal(result[2].macd, 0.5);
  assert.equal(result[2].macdSignal, null);
  assert.notEqual(result[3].macdSignal, null);
});

test('validates chronology and OHLC relationships', () => {
  assert.throws(() => calculateIndicators([bars([10, 11])[1], bars([10, 11])[0]]), /chronological/i);
  const invalid = bars([10]);
  invalid[0].high = 8;
  assert.throws(() => calculateIndicators(invalid), /high/i);
});

test('volume profile assigns each bar volume to its close bin', () => {
  const profile = volumeProfile(bars([10, 12, 10], [2, 3, 5]), 2);
  assert.equal(profile.reduce((sum, bin) => sum + bin.volume, 0), 10);
  assert.equal(profile.length, 2);
  assert.equal(profile[0].volume, 7);
  assert.equal(profile[1].volume, 3);
});

test('volume profile handles a constant-price market', () => {
  assert.deepEqual(volumeProfile(bars([10, 10], [2, 3]), 50), [
    { lower: 10, upper: 10, volume: 5 },
  ]);
});

test('parses quoted CSV fields and normalized headers', () => {
  const rows = parseCsv('Date ,Close ,Shares Traded\n01-OCT-2024,25,"1,234"\n');
  assert.equal(rows[0].date, '01-OCT-2024');
  assert.equal(rows[0].close, '25');
  assert.equal(rows[0]['shares traded'], '1,234');
});



test('preserves source header labels while normalizing keys', () => {
  const table = parseCsvTable('Date ,Close ,Shares Traded\n01-OCT-2024,25,100\n');
  assert.deepEqual(table.headers, ['Date ', 'Close ', 'Shares Traded']);
  assert.equal(table.rows[0].date, '01-OCT-2024');
});

test('calculates Choppiness and Wilder ADX after their separate warmups', () => {
  const result = calculateIndicators(bars(Array.from({ length: 30 }, (_, i) => 100 + i)));
  assert.equal(result[12].choppiness, null);
  assert.ok(result[13].choppiness > 0 && result[13].choppiness < 100);
  assert.equal(result[25].adx, null);
  assert.equal(result[26].adx, 100);
  assert.ok(result[26].plusDI > 0);
  assert.equal(result[26].minusDI, 0);
});
