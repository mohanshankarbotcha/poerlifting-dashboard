import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDashboardData, computeOLS, parsePowerliftingCsv } from './powerlifting';

const csvPath = resolve(process.cwd(), 'public/assets/aistudio/Powerlifting_Session_Records_BMS_Sai_Sasi-v12_cff36540.csv');
const csvText = readFileSync(csvPath, 'utf-8');

test('parsePowerliftingCsv skips Excel summary formula rows and parses working + rest rows', () => {
  const records = parsePowerliftingCsv(csvText);
  const workSets = records.filter((r) => !r.isRest);
  const restRows = records.filter((r) => r.isRest);

  assert.equal(records.length, 248);
  assert.equal(workSets.length, 245);
  assert.equal(restRows.length, 3);

  const bwRow = workSets.find((r) => r.exercise === 'Calf Raises' && r.isBodyweight);
  assert.ok(bwRow);
  assert.equal(bwRow.weightKg, null);
  assert.equal(bwRow.volumeKg, 0);
});

test('buildDashboardData computes exact totals and athlete breakdowns from attached CSV', () => {
  const records = parsePowerliftingCsv(csvText);
  const data = buildDashboardData(records);

  assert.equal(data.summary.totalWorkingSets, 245);
  assert.equal(data.summary.totalVolumeKg, 78240);
  assert.equal(data.summary.totalReps, 2106);
  assert.equal(data.summary.peakWeightKg, 170);
  assert.equal(data.summary.peakPct1rm, 92.9);
  assert.equal(data.summary.activeDays, 8);
  assert.equal(data.summary.exerciseCount, 26);

  const bms = data.athleteTable.find((a) => a.athlete === 'BMS');
  const sai = data.athleteTable.find((a) => a.athlete === 'Sai');
  const sasi = data.athleteTable.find((a) => a.athlete === 'Sasi');

  assert.equal(bms?.sets, 202);
  assert.equal(bms?.totalVolKg, 64860);
  assert.equal(sai?.sets, 26);
  assert.equal(sai?.totalVolKg, 8940);
  assert.equal(sasi?.sets, 17);
  assert.equal(sasi?.totalVolKg, 4440);
});

test('repZoneBars, waffle, and intensityCohorts always sum to 100%', () => {
  const records = parsePowerliftingCsv(csvText);
  const data = buildDashboardData(records);

  for (const [, entry] of Object.entries(data.repZoneBars.athletes)) {
    const sum = entry.values.reduce((a, b) => a + b, 0);
    assert.equal(sum, 100);
  }
  for (const [, split] of Object.entries(data.waffle)) {
    assert.equal(split.heavy + split.moderate + split.warm, 100);
  }
  for (const row of data.intensityCohorts) {
    assert.equal(row.vals.reduce((a, b) => a + b, 0), 100);
  }
});

test('computeOLS calculates inverse correlation between % 1RM and Reps', () => {
  const records = parsePowerliftingCsv(csvText);
  const data = buildDashboardData(records);
  const ols = computeOLS(data.scatter.points.map((p) => ({ x: p.pct1rm, y: p.reps })));

  assert.ok(ols);
  assert.ok(ols.slope < -0.05 && ols.slope > -0.12);
  assert.ok(ols.r2 > 0.6 && ols.r2 <= 1);
});

test('parsePowerliftingCsv handles quoted formulas and throws on invalid headers', () => {
  assert.throws(() => parsePowerliftingCsv('Foo,Bar\n1,2'), /missing required columns/i);
  const sample = [
    'Athlete,Week,Date,Day,Category,Exercise,Set,Weight (kg),Reps,% 1RM,Volume (kg)',
    'BMS,Week-1,2026-12-07,Monday,Main,Squat (Main),1,60,5,63.2%,300.0',
    'BMS,TOTAL CUMULATIVE VOLUME & SETS (BMS),,,,,=COUNT(F5:F264),"=IFERROR(MAX(G5:G264),0)",=SUM(H5:H264),-,0.0',
  ].join('\n');
  const parsed = parsePowerliftingCsv(sample);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].volumeKg, 300);
});
