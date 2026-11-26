#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { calculateIndicators, volumeProfile, parseCsvTable, rowsToBars, serializeCsv } = require('./index');

function usage() {
  console.error('Usage: node cli.js <input.csv> <output.csv> [--bins <count>]');
  console.error('Writes an enriched daily CSV and <output.csv>.profile.csv.');
}

function main(args) {
  if (args.length < 2 || args[0] === '--help' || args[0] === '-h') {
    usage();
    return args[0] === '--help' || args[0] === '-h' ? 0 : 2;
  }
  const [inputPath, outputPath] = args;
  let binCount = 50;
  for (let index = 2; index < args.length; index++) {
    if (args[index] !== '--bins' || !args[index + 1]) throw new Error(`Unknown or incomplete option: ${args[index]}`);
    binCount = Number(args[++index]);
    if (!Number.isInteger(binCount) || binCount < 1) throw new RangeError('--bins must be a positive integer');
  }
  const input = fs.readFileSync(inputPath, 'utf8');
  const { headers, rows } = parseCsvTable(input);
  const bars = rowsToBars(rows);
  const indicators = calculateIndicators(bars);
  const enrichedHeaders = [...headers, 'RSI_14', 'VWAP', 'MACD', 'MACD_Signal', 'MACD_Histogram', 'ATR_14', 'Choppiness_14', 'ADX_14', 'Plus_DI_14', 'Minus_DI_14', 'Williams_R_14'];
  const indicatorKeys = ['rsi', 'vwap', 'macd', 'macdSignal', 'macdHistogram', 'atr', 'choppiness', 'adx', 'plusDI', 'minusDI', 'williamsR'];
  const enriched = rows.map((row, index) => {
    const output = Object.fromEntries(headers.map(header => [header, row[header.trim().toLowerCase()]]));
    indicatorKeys.forEach((key, column) => { output[enrichedHeaders[headers.length + column]] = indicators[index][key]; });
    return output;
  });
  const resolvedOutput = path.resolve(outputPath);
  const profilePath = `${resolvedOutput}.profile.csv`;
  fs.writeFileSync(resolvedOutput, serializeCsv(enrichedHeaders, enriched), 'utf8');
  fs.writeFileSync(profilePath, serializeCsv(['Lower', 'Upper', 'Volume'], volumeProfile(bars, binCount).map(bin => ({ Lower: bin.lower, Upper: bin.upper, Volume: bin.volume }))), 'utf8');
  console.log(`Wrote ${rows.length} rows to ${resolvedOutput}`);
  console.log(`Wrote ${volumeProfile(bars, binCount).length} volume profile bins to ${profilePath}`);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  usage();
  process.exitCode = 1;
}


