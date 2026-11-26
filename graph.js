#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { calculateIndicators, parseCsvTable, rowsToBars } = require('./index');
const { buildDashboardHtml } = require('./dashboard');

function withIndicators(rows) {
  const required = ['rsi_14', 'vwap', 'macd', 'macd_signal', 'macd_histogram', 'atr_14', 'choppiness_14', 'adx_14', 'plus_di_14', 'minus_di_14', 'williams_r_14'];
  if (rows.length && required.every(key => Object.hasOwn(rows[0], key))) return rows;
  const calculated = calculateIndicators(rowsToBars(rows));
  return rows.map((row, index) => ({ ...row, rsi_14: calculated[index].rsi, vwap: calculated[index].vwap, macd: calculated[index].macd, macd_signal: calculated[index].macdSignal, macd_histogram: calculated[index].macdHistogram, atr_14: calculated[index].atr, choppiness_14: calculated[index].choppiness, adx_14: calculated[index].adx, plus_di_14: calculated[index].plusDI, minus_di_14: calculated[index].minusDI, williams_r_14: calculated[index].williamsR }));
}

function usage() {
  console.error('Usage: node graph.js <daily-ohlcv.csv> [dashboard.html]');
}

try {
  const [inputPath, requestedOutput] = process.argv.slice(2);
  if (!inputPath || inputPath === '--help' || inputPath === '-h') {
    usage();
    process.exitCode = inputPath ? 0 : 2;
  } else {
    const input = fs.readFileSync(inputPath, 'utf8');
    const { rows } = parseCsvTable(input);
    const data = withIndicators(rows);
    const title = path.basename(inputPath, path.extname(inputPath)).replace(/[-_]+/g, ' ');
    const output = path.resolve(requestedOutput || `${path.basename(inputPath, path.extname(inputPath))}-dashboard.html`);
    fs.writeFileSync(output, buildDashboardHtml(data, title), 'utf8');
    console.log(`Wrote an interactive dashboard for ${data.length} rows to ${output}`);
  }
} catch (error) {
  console.error(error.message);
  usage();
  process.exitCode = 1;
}
