export interface RawSetRecord {
  athlete: string;
  week: string;
  date: string;
  day: string;
  category: 'Main' | 'Accessory' | 'Rest' | string;
  exercise: string;
  setNumber: number | null;
  weightKg: number | null;
  rawWeight: string;
  reps: number;
  pct1rm: number | null;
  volumeKg: number;
  isBodyweight: boolean;
  isRest: boolean;
}

export interface GroupCount {
  name: string;
  count: number;
}

export interface MovementGroupShare {
  name: string;
  volumeKg: number;
  pct: number;
  color: string;
  text: string;
}

export interface AthleteSummaryRow {
  athlete: string;
  sets: number;
  mainSets: number;
  accSets: number;
  sharePct: number;
  totalVolKg: number;
  mainVolKg: number;
  accVolKg: number;
  peakWeightKg: number;
  peakPct1rm: number;
  sessions: number;
}

export interface WeekShiftItem {
  id: string;
  item: string;
  athlete: string;
  exercise: string;
  w1: number;
  w2: number;
  w1Vol: number;
  w2Vol: number;
}

export interface DailySessionPoint {
  index: number;
  date: string;
  shortDate: string;
  day: string;
  week: string;
  sets: number;
  volumeKg: number;
  mainVolKg: number;
  accVolKg: number;
  mainSquatKg: number;
  mainBenchKg: number;
  mainDeadliftKg: number;
  athletes: string[];
  isRestDay: boolean;
  isWeek2: boolean;
}

export interface SessionMilestone {
  id: string;
  pos: number;
  date: string;
  short: string;
  title: string;
  summary: string;
  why: string;
}

export interface HeatmapRow {
  exercise: string;
  category: string;
  totalVolKg: number;
  maxWeightKg: number;
  vals: [number, number, number, number, number];
}

export interface WaffleSplit {
  n: number;
  heavy: number;
  moderate: number;
  warm: number;
}

export interface IntensityCohortRow {
  id: string;
  text: string;
  n: number;
  vals: [number, number, number, number, number];
}

export interface ScatterSetPoint {
  id: number;
  athlete: string;
  exercise: string;
  week: string;
  date: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  pct1rm: number;
  volumeKg: number;
}

export interface ExerciseIndexRow {
  id: string;
  exercise: string;
  athlete: string;
  category: string;
  sets: number;
  reps: number;
  totalVolKg: number;
  peakWeightKg: number;
  avgPct1rm: number | null;
  w1PeakKg: number | null;
  w2PeakKg: number | null;
  deltaKg: number | null;
  setWeights: number[];
}

export interface DashboardData {
  summary: {
    totalWorkingSets: number;
    totalRestEntries: number;
    totalVolumeKg: number;
    totalReps: number;
    avgRepsPerSet: number;
    peakWeightKg: number;
    peakWeightLabel: string;
    peakPct1rm: number;
    peakPctLabel: string;
    activeDays: number;
    exerciseCount: number;
    athletes: string[];
    dateRangeLabel: string;
  };
  heroMatrix: {
    total: number;
    athlete: GroupCount[];
    category: GroupCount[];
    week: GroupCount[];
  };
  movementGroups: MovementGroupShare[];
  athleteTable: AthleteSummaryRow[];
  weekComparison: WeekShiftItem[];
  repZoneBars: {
    maxAll: number;
    labels: [string, string, string];
    colors: [string, string, string];
    athletes: Record<string, { n: number; values: [number, number, number] }>;
  };
  dailyTrajectory: DailySessionPoint[];
  timelineEvents: SessionMilestone[];
  volumeColumns: {
    series: Array<{ key: 'mainDeadliftKg' | 'mainSquatKg' | 'mainBenchKg' | 'accVolKg'; label: string; color: string }>;
    days: DailySessionPoint[];
  };
  heatmap: {
    cols: [string, string, string, string, string];
    rows: HeatmapRow[];
  };
  waffle: Record<string, WaffleSplit>;
  intensityCohorts: IntensityCohortRow[];
  scatter: {
    lifts: Array<{ name: string; color: string; shape: 'circle' | 'square' | 'triangle' }>;
    points: ScatterSetPoint[];
  };
  athleteShareBars: {
    maxAll: number;
    labels: string[];
    colors: string[];
    values: number[];
    tonnages: number[];
  };
  exerciseIndex: ExerciseIndexRow[];
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parsePowerliftingCsv(csvText: string): RawSetRecord[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one session row.');
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = {
    athlete: header.findIndex((h) => h.includes('athlete')),
    week: header.findIndex((h) => h.includes('week')),
    date: header.findIndex((h) => h.includes('date')),
    day: header.findIndex((h) => h.includes('day')),
    category: header.findIndex((h) => h.includes('category')),
    exercise: header.findIndex((h) => h.includes('exercise')),
    set: header.findIndex((h) => h === 'set' || h.includes('set')),
    weight: header.findIndex((h) => h.includes('weight')),
    reps: header.findIndex((h) => h.includes('reps')),
    pct1rm: header.findIndex((h) => h.includes('1rm')),
    volume: header.findIndex((h) => h.includes('volume')),
  };

  if (idx.athlete === -1 || idx.exercise === -1 || idx.date === -1) {
    throw new Error('CSV header is missing required columns (Athlete, Date, Exercise).');
  }

  const records: RawSetRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const athlete = cols[idx.athlete] ?? '';
    const week = cols[idx.week] ?? '';
    const date = cols[idx.date] ?? '';
    const day = cols[idx.day] ?? '';
    const category = cols[idx.category] ?? '';
    const exercise = cols[idx.exercise] ?? '';
    const rawSet = cols[idx.set] ?? '';
    const rawWeight = cols[idx.weight] ?? '';
    const rawReps = cols[idx.reps] ?? '';
    const rawPct = cols[idx.pct1rm] ?? '';
    const rawVol = cols[idx.volume] ?? '';

    // Skip Excel summary formula rows
    if (!athlete || week.toUpperCase().startsWith('TOTAL') || rawSet.startsWith('=')) {
      continue;
    }

    const isRest = category.toLowerCase() === 'rest' || exercise.toLowerCase().includes('rest day');
    const isBodyweight = rawWeight.toLowerCase() === 'bodyweight';
    const parsedWeight = Number.parseFloat(rawWeight);
    const weightKg = Number.isFinite(parsedWeight) ? parsedWeight : null;
    const parsedSet = Number.parseInt(rawSet, 10);
    const setNumber = Number.isFinite(parsedSet) ? parsedSet : null;
    const parsedReps = Number.parseInt(rawReps, 10);
    const reps = Number.isFinite(parsedReps) ? parsedReps : 0;
    const parsedPct = Number.parseFloat(rawPct.replace('%', ''));
    const pct1rm = Number.isFinite(parsedPct) ? parsedPct : null;
    const parsedVol = Number.parseFloat(rawVol);
    const volumeKg = Number.isFinite(parsedVol) ? parsedVol : 0;

    records.push({
      athlete,
      week,
      date,
      day,
      category: isRest ? 'Rest' : category === 'Main' ? 'Main' : 'Accessory',
      exercise,
      setNumber,
      weightKg,
      rawWeight,
      reps,
      pct1rm,
      volumeKg,
      isBodyweight,
      isRest,
    });
  }

  return records;
}

export function classifyMovementGroup(record: RawSetRecord): string {
  if (record.category === 'Main') return 'Main SBD Compounds';
  const ex = record.exercise.toLowerCase();
  if (ex.includes('leg') || ex.includes('squat') || ex.includes('calf') || ex.includes('rdl')) {
    return 'Lower Body & Posterior';
  }
  if (ex.includes('row') || ex.includes('lat') || ex.includes('hyper') || ex.includes('face pull')) {
    return 'Back & Rear Chain';
  }
  if (ex.includes('fly') || ex.includes('incline') || ex.includes('shoulder') || ex.includes('lateral')) {
    return 'Chest & Shoulders';
  }
  return 'Arms (Biceps & Triceps)';
}

export function computeOLS(points: Array<{ x: number; y: number }>): { slope: number; intercept: number; r2: number } | null {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sxx += p.x * p.x;
    sxy += p.x * p.y;
  }
  const mx = sx / n;
  const my = sy / n;
  const den = sxx - n * mx * mx;
  if (Math.abs(den) < 1e-9) return null;
  const slope = (sxy - n * mx * my) / den;
  const intercept = my - slope * mx;
  let ssRes = 0;
  let ssTot = 0;
  for (const p of points) {
    const pred = slope * p.x + intercept;
    ssRes += (p.y - pred) ** 2;
    ssTot += (p.y - my) ** 2;
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
  return { slope, intercept, r2 };
}

function roundTo100(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);
  const raw = counts.map((c) => (c / total) * 100);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ frac: v - floored[i], i }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder; k++) {
    floored[order[k % order.length].i]++;
  }
  return floored;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  return `${months[mIdx] ?? parts[1]} ${day}`;
}

export function buildDashboardData(records: RawSetRecord[]): DashboardData {
  const workSets = records.filter((r) => !r.isRest);
  const restEntries = records.filter((r) => r.isRest);

  const athletesSet = new Set<string>();
  const exercisesSet = new Set<string>();
  const activeDatesSet = new Set<string>();
  let totalVolumeKg = 0;
  let totalReps = 0;
  let peakWeightKg = 0;
  let peakWeightLabel = '';
  let peakPct1rm = 0;
  let peakPctLabel = '';

  for (const r of workSets) {
    athletesSet.add(r.athlete);
    exercisesSet.add(r.exercise);
    activeDatesSet.add(r.date);
    totalVolumeKg += r.volumeKg;
    totalReps += r.reps;
    if (r.weightKg !== null && r.weightKg > peakWeightKg) {
      peakWeightKg = r.weightKg;
      peakWeightLabel = `${r.athlete} · ${r.exercise}`;
    }
    if (r.pct1rm !== null && r.pct1rm > peakPct1rm) {
      peakPct1rm = r.pct1rm;
      peakPctLabel = `${r.athlete} · ${r.exercise} (${r.weightKg ?? 0} kg)`;
    }
  }

  const athletes = Array.from(athletesSet);
  const sortedDates = Array.from(new Set(records.map((r) => r.date))).sort();
  const dateRangeLabel = sortedDates.length > 0
    ? `${formatShortDate(sortedDates[0])} – ${formatShortDate(sortedDates[sortedDates.length - 1])}`
    : 'Session Block';

  // 01. Hero matrix
  const countBy = (getter: (r: RawSetRecord) => string): GroupCount[] => {
    const map = new Map<string, number>();
    for (const r of workSets) {
      const k = getter(r);
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  };

  const heroMatrix = {
    total: workSets.length,
    athlete: countBy((r) => r.athlete),
    category: countBy((r) => r.category),
    week: countBy((r) => r.week),
  };

  // 02A. Movement group volume breakdown
  const groupColors: Record<string, { color: string; text: string }> = {
    'Main SBD Compounds': { color: 'var(--violet)', text: 'var(--on-violet)' },
    'Lower Body & Posterior': { color: 'var(--vermilion)', text: 'var(--on-vermilion)' },
    'Back & Rear Chain': { color: 'var(--magenta)', text: 'var(--on-magenta)' },
    'Arms (Biceps & Triceps)': { color: 'var(--ink)', text: 'var(--paper)' },
    'Chest & Shoulders': { color: 'var(--neutral-data)', text: 'var(--ink)' },
  };
  const groupOrder = [
    'Main SBD Compounds',
    'Lower Body & Posterior',
    'Back & Rear Chain',
    'Arms (Biceps & Triceps)',
    'Chest & Shoulders',
  ];
  const groupMap = new Map<string, number>();
  for (const r of workSets) {
    const g = classifyMovementGroup(r);
    groupMap.set(g, (groupMap.get(g) ?? 0) + r.volumeKg);
  }
  const movementGroups: MovementGroupShare[] = groupOrder
    .map((name) => {
      const vol = groupMap.get(name) ?? 0;
      const pct = totalVolumeKg > 0 ? Number(((vol / totalVolumeKg) * 100).toFixed(1)) : 0;
      return {
        name,
        volumeKg: vol,
        pct,
        color: groupColors[name].color,
        text: groupColors[name].text,
      };
    })
    .filter((g) => g.volumeKg > 0);

  // 02B. Athlete table
  const athleteTable: AthleteSummaryRow[] = athletes.map((athlete) => {
    const sub = workSets.filter((r) => r.athlete === athlete);
    const mainSub = sub.filter((r) => r.category === 'Main');
    const accSub = sub.filter((r) => r.category === 'Accessory');
    const totalVolKg = sub.reduce((s, r) => s + r.volumeKg, 0);
    const mainVolKg = mainSub.reduce((s, r) => s + r.volumeKg, 0);
    const accVolKg = accSub.reduce((s, r) => s + r.volumeKg, 0);
    const peakW = sub.reduce((m, r) => Math.max(m, r.weightKg ?? 0), 0);
    const peakPct = sub.reduce((m, r) => Math.max(m, r.pct1rm ?? 0), 0);
    const sessCount = new Set(sub.map((r) => r.date)).size;
    return {
      athlete,
      sets: sub.length,
      mainSets: mainSub.length,
      accSets: accSub.length,
      sharePct: workSets.length > 0 ? Number(((sub.length / workSets.length) * 100).toFixed(1)) : 0,
      totalVolKg,
      mainVolKg,
      accVolKg,
      peakWeightKg: peakW,
      peakPct1rm: peakPct,
      sessions: sessCount,
    };
  });

  // 03. Week-1 vs Week-2 dumbbell shifts
  const wkPairMap = new Map<string, { athlete: string; exercise: string; w1Max: number; w2Max: number; w1Vol: number; w2Vol: number }>();
  for (const r of workSets) {
    if (r.weightKg === null) continue;
    const key = `${r.athlete} · ${r.exercise}`;
    const entry = wkPairMap.get(key) ?? {
      athlete: r.athlete,
      exercise: r.exercise,
      w1Max: 0,
      w2Max: 0,
      w1Vol: 0,
      w2Vol: 0,
    };
    if (r.week === 'Week-1') {
      entry.w1Max = Math.max(entry.w1Max, r.weightKg);
      entry.w1Vol += r.volumeKg;
    } else {
      entry.w2Max = Math.max(entry.w2Max, r.weightKg);
      entry.w2Vol += r.volumeKg;
    }
    wkPairMap.set(key, entry);
  }
  const priorityOrder = [
    'BMS · Leg Press',
    'BMS · Squat (Main)',
    'BMS · Bench (Main)',
    'BMS · Face Pull (Cable)',
    'BMS · Cable Flys (Down)',
    'BMS · Tricep Push Down',
    'BMS · Peck Flys',
    'Sasi · Deadlift (Main)',
  ];
  const allBothWeeks = Array.from(wkPairMap.entries())
    .filter(([, v]) => v.w1Max > 0 && v.w2Max > 0)
    .map(([id, v]) => ({
      id,
      item: id.replace(' (Main)', '').replace(' (Cable)', '').replace(' (Down)', ''),
      athlete: v.athlete,
      exercise: v.exercise,
      w1: v.w1Max,
      w2: v.w2Max,
      w1Vol: v.w1Vol,
      w2Vol: v.w2Vol,
    }));

  const curated = priorityOrder
    .map((id) => allBothWeeks.find((x) => x.id === id))
    .filter((x): x is WeekShiftItem => Boolean(x));

  const weekComparison = curated.length >= 6
    ? curated
    : allBothWeeks
        .sort((a, b) => Math.abs(b.w2 - b.w1) - Math.abs(a.w2 - a.w1))
        .slice(0, 8);

  // 04. Rep zone KPI bars
  const repBracketsFor = (sub: RawSetRecord[]): { n: number; values: [number, number, number] } => {
    const c1 = sub.filter((r) => r.reps >= 1 && r.reps <= 5).length;
    const c2 = sub.filter((r) => r.reps >= 6 && r.reps <= 10).length;
    const c3 = sub.filter((r) => r.reps >= 11 || r.reps === 0).length;
    const [p1, p2, p3] = roundTo100([c1, c2, c3]);
    return { n: sub.length, values: [p1, p2, p3] };
  };
  const repAthletes: Record<string, { n: number; values: [number, number, number] }> = {
    All: repBracketsFor(workSets),
  };
  for (const a of athletes) {
    repAthletes[a] = repBracketsFor(workSets.filter((r) => r.athlete === a));
  }
  const maxRepPct = Math.max(
    65,
    ...Object.values(repAthletes).flatMap((x) => x.values)
  );

  // 05 & 06. Daily trajectory & stacked volume columns
  const dailyTrajectory: DailySessionPoint[] = sortedDates.map((date, idx) => {
    const dayRows = records.filter((r) => r.date === date);
    const active = dayRows.filter((r) => !r.isRest);
    const dayName = dayRows[0]?.day ?? '';
    const weekName = dayRows[0]?.week ?? '';
    const mainSquatKg = active.filter((r) => r.exercise === 'Squat (Main)').reduce((s, r) => s + r.volumeKg, 0);
    const mainBenchKg = active.filter((r) => r.exercise === 'Bench (Main)').reduce((s, r) => s + r.volumeKg, 0);
    const mainDeadliftKg = active.filter((r) => r.exercise === 'Deadlift (Main)').reduce((s, r) => s + r.volumeKg, 0);
    const mainVolKg = mainSquatKg + mainBenchKg + mainDeadliftKg;
    const accVolKg = active.filter((r) => r.category === 'Accessory').reduce((s, r) => s + r.volumeKg, 0);
    return {
      index: idx,
      date,
      shortDate: formatShortDate(date),
      day: dayName,
      week: weekName,
      sets: active.length,
      volumeKg: mainVolKg + accVolKg,
      mainVolKg,
      accVolKg,
      mainSquatKg,
      mainBenchKg,
      mainDeadliftKg,
      athletes: Array.from(new Set(dayRows.map((r) => r.athlete))),
      isRestDay: active.length === 0,
      isWeek2: weekName === 'Week-2',
    };
  });

  const findDatePos = (d: string) => {
    const idx = sortedDates.indexOf(d);
    return idx >= 0 ? idx : 0;
  };

  const timelineEvents: SessionMilestone[] = dailyTrajectory.length >= 9
    ? [
        {
          id: 'wk1-squat-open',
          pos: findDatePos('2026-12-07'),
          date: 'Dec 7 · Mon',
          short: 'Wk-1 Squat Opener',
          title: 'BMS opens Week-1 with 5,645 kg lower-body volume',
          summary: '18 working sets across Squat (Main) up to 65 kg × 5 (68.4% 1RM) followed by Leg Press up to 145 kg × 5.',
          why: 'Establishes the Week-1 lower-body baseline before progressive accessory jumps in Week-2.',
        },
        {
          id: 'wk1-deadlift-peak',
          pos: findDatePos('2026-12-09'),
          date: 'Dec 9 · Wed',
          short: 'Tri-Athlete Pull Day',
          title: 'Highest single-day block tonnage at 14,520 kg across 43 sets',
          summary: 'BMS (92.9% 1RM · 130 kg × 4), Sai (170 kg × 2), and Sasi (165 kg × 1 · 91.7% 1RM) all pull on the same Wednesday session.',
          why: 'Shared main-lift days drive 50%+ of daily volume through compound deadlift work alongside BMS back & bicep accessories.',
        },
        {
          id: 'wk1-recovery',
          pos: findDatePos('2026-12-10'),
          date: 'Dec 10 · Thu',
          short: 'Recovery Day',
          title: 'Scheduled mid-week rest across all three athletes',
          summary: 'Zero working sets logged on Thursday between peak Wednesday deadlifts and heavy Friday squat sessions.',
          why: 'Preserves central nervous system readiness ahead of back-to-back weekend compound sessions.',
        },
        {
          id: 'wk1-fri-squat',
          pos: findDatePos('2026-12-11'),
          date: 'Dec 11 · Fri',
          short: 'Squat & RDL Surge',
          title: '13,145 kg session led by BMS 80 kg Squat & 90 kg RDLs',
          summary: 'BMS hits 84.2% 1RM on Squat while Sai adds 2,440 kg of Squat volume (up to 125 kg × 6) plus 2,690 kg of Romanian Deadlifts.',
          why: 'Demonstrates high posterior-chain synergy pairing heavy squats with 6 ramp sets of RDLs.',
        },
        {
          id: 'wk2-legpress-pr',
          pos: findDatePos('2026-12-14'),
          date: 'Dec 14 · Mon',
          short: 'Wk-2 Squat 85 kg',
          title: 'Week-2 Squat rises to 89.5% 1RM and Leg Press hits 170 kg × 11',
          summary: 'BMS increases Squat top weight from 80 kg to 85 kg and pushes Leg Press +25 kg over Week-1 for 7,480 kg total.',
          why: 'Clear Week-over-Week progressive overload on both primary squat strength and quad accessory capacity.',
        },
        {
          id: 'wk2-bench-peak',
          pos: findDatePos('2026-12-15'),
          date: 'Dec 15 · Tue',
          short: 'Bench 92.3% Peak',
          title: 'BMS hits 60 kg Bench single (+10 kg over Week-1)',
          summary: '33 upper-body working sets totaling 8,732.5 kg, including Shoulder Press (+5 kg) and Face Pulls (+10 kg).',
          why: 'Marks the sharpest relative intensity jump (+15.4 pp on Bench 1RM) of the two-week block.',
        },
        {
          id: 'wk2-wed-wrap',
          pos: findDatePos('2026-12-16'),
          date: 'Dec 16 · Wed',
          short: 'Wk-2 Deadlift Wrap',
          title: 'Sai matches 170 kg pull while Sasi deloads to 110 kg',
          summary: '32 closing sets across all three lifters (9,205 kg): BMS matches 130 kg × 2 (92.9% 1RM) and adds a rowing superset.',
          why: 'Illustrates individualized autoregulation—Sai and BMS hold peak intensity while Sasi reduces volume to 4 sets.',
        },
      ]
    : dailyTrajectory.slice(0, 6).map((d, i) => ({
        id: `day-${d.date}`,
        pos: i,
        date: d.shortDate,
        short: d.day,
        title: `${d.day} session (${d.sets} sets · ${Math.round(d.volumeKg)} kg)`,
        summary: `Logged across ${d.athletes.join(', ')}.`,
        why: `Week ${d.week} training entry.`,
      }));

  // 07. Heatmap (Top 10 exercises by total volume × 5 set-progression % columns)
  const exGroups = new Map<string, { category: string; vol: number; maxW: number; sets: RawSetRecord[] }>();
  for (const r of workSets) {
    const g = exGroups.get(r.exercise) ?? { category: r.category, vol: 0, maxW: 0, sets: [] };
    g.vol += r.volumeKg;
    if (r.weightKg !== null && r.weightKg > g.maxW) g.maxW = r.weightKg;
    g.sets.push(r);
    exGroups.set(r.exercise, g);
  }
  const heatmapRows: HeatmapRow[] = Array.from(exGroups.entries())
    .filter(([, g]) => g.maxW > 0)
    .sort((a, b) => b[1].vol - a[1].vol)
    .slice(0, 10)
    .map(([exercise, g]) => {
      const avgSetPct = (setNum: number) => {
        const sub = g.sets.filter((s) => s.setNumber === setNum && s.weightKg !== null);
        if (sub.length === 0) return 0;
        return Math.round(sub.reduce((acc, s) => acc + ((s.weightKg ?? 0) / g.maxW) * 100, 0) / sub.length);
      };
      const sessPeaks = new Map<string, number>();
      for (const s of g.sets) {
        if (s.weightKg === null) continue;
        const sk = `${s.athlete}|${s.date}`;
        sessPeaks.set(sk, Math.max(sessPeaks.get(sk) ?? 0, s.weightKg));
      }
      const peakList = Array.from(sessPeaks.values());
      const sessPeakAvg = peakList.length > 0
        ? Math.round((peakList.reduce((a, b) => a + b, 0) / peakList.length / g.maxW) * 100)
        : 0;
      const weightedSets = g.sets.filter((s) => s.weightKg !== null);
      const allAvg = weightedSets.length > 0
        ? Math.round(weightedSets.reduce((acc, s) => acc + ((s.weightKg ?? 0) / g.maxW) * 100, 0) / weightedSets.length)
        : 0;
      return {
        exercise,
        category: g.category,
        totalVolKg: g.vol,
        maxWeightKg: g.maxW,
        vals: [avgSetPct(1), avgSetPct(2), avgSetPct(3), sessPeakAvg, allAvg],
      };
    });

  // 08A. Waffle (Main lift intensity split per 100 sets)
  const mainWithPct = workSets.filter((r) => r.category === 'Main' && r.pct1rm !== null);
  const waffleFor = (sub: RawSetRecord[]): WaffleSplit => {
    const heavyRaw = sub.filter((r) => (r.pct1rm ?? 0) >= 70).length;
    const modRaw = sub.filter((r) => (r.pct1rm ?? 0) >= 50 && (r.pct1rm ?? 0) < 70).length;
    const warmRaw = sub.filter((r) => (r.pct1rm ?? 0) < 50).length;
    const [heavy, moderate, warm] = roundTo100([heavyRaw, modRaw, warmRaw]);
    return { n: sub.length, heavy, moderate, warm };
  };
  const waffle: Record<string, WaffleSplit> = {
    All: waffleFor(mainWithPct),
  };
  for (const a of athletes) {
    waffle[a] = waffleFor(mainWithPct.filter((r) => r.athlete === a));
  }

  // 08B. Diverging 5-tier intensity cohorts
  const cohortDefs: Array<{ id: string; text: string; filter: (r: RawSetRecord) => boolean }> = [
    { id: 'bms-squat', text: 'BMS · Squat (Main)', filter: (r) => r.athlete === 'BMS' && r.exercise === 'Squat (Main)' },
    { id: 'bms-bench', text: 'BMS · Bench (Main)', filter: (r) => r.athlete === 'BMS' && r.exercise === 'Bench (Main)' },
    { id: 'bms-deadlift', text: 'BMS · Deadlift (Main)', filter: (r) => r.athlete === 'BMS' && r.exercise === 'Deadlift (Main)' },
    { id: 'sai-main', text: 'Sai · All Main Lifts', filter: (r) => r.athlete === 'Sai' },
    { id: 'sasi-main', text: 'Sasi · All Main Lifts', filter: (r) => r.athlete === 'Sasi' },
  ];
  const intensityCohorts: IntensityCohortRow[] = cohortDefs
    .map((c) => {
      const sub = mainWithPct.filter(c.filter);
      if (sub.length === 0) return null;
      const b0 = sub.filter((r) => (r.pct1rm ?? 0) < 30).length;
      const b1 = sub.filter((r) => (r.pct1rm ?? 0) >= 30 && (r.pct1rm ?? 0) < 50).length;
      const b2 = sub.filter((r) => (r.pct1rm ?? 0) >= 50 && (r.pct1rm ?? 0) < 70).length;
      const b3 = sub.filter((r) => (r.pct1rm ?? 0) >= 70 && (r.pct1rm ?? 0) < 85).length;
      const b4 = sub.filter((r) => (r.pct1rm ?? 0) >= 85).length;
      const [p0, p1, p2, p3, p4] = roundTo100([b0, b1, b2, b3, b4]);
      return { id: c.id, text: c.text, n: sub.length, vals: [p0, p1, p2, p3, p4] as [number, number, number, number, number] };
    })
    .filter((x): x is IntensityCohortRow => x !== null);

  // 09. Scatter (% 1RM vs Reps on Main Lifts)
  const scatterPoints: ScatterSetPoint[] = mainWithPct.map((r, i) => ({
    id: i + 1,
    athlete: r.athlete,
    exercise: r.exercise,
    week: r.week,
    date: r.date,
    setNumber: r.setNumber ?? 1,
    weightKg: r.weightKg ?? 0,
    reps: r.reps,
    pct1rm: r.pct1rm ?? 0,
    volumeKg: r.volumeKg,
  }));

  // 10A. Athlete tonnage share compact bars
  const athTonnages = athleteTable.map((a) => a.totalVolKg);
  const athSharePcts = roundTo100(athTonnages);

  // 10B. Exercise & Athlete Index
  const idxMap = new Map<string, RawSetRecord[]>();
  for (const r of workSets) {
    const key = `${r.athlete}::${r.exercise}`;
    const list = idxMap.get(key) ?? [];
    list.push(r);
    idxMap.set(key, list);
  }
  const exerciseIndex: ExerciseIndexRow[] = Array.from(idxMap.entries()).map(([id, list]) => {
    const first = list[0];
    const totalVol = list.reduce((s, r) => s + r.volumeKg, 0);
    const totalR = list.reduce((s, r) => s + r.reps, 0);
    const peakW = list.reduce((m, r) => Math.max(m, r.weightKg ?? 0), 0);
    const pctRows = list.filter((r) => r.pct1rm !== null);
    const avgPct = pctRows.length > 0
      ? Number((pctRows.reduce((s, r) => s + (r.pct1rm ?? 0), 0) / pctRows.length).toFixed(1))
      : null;
    const w1Rows = list.filter((r) => r.week === 'Week-1' && r.weightKg !== null);
    const w2Rows = list.filter((r) => r.week === 'Week-2' && r.weightKg !== null);
    const w1Peak = w1Rows.length > 0 ? Math.max(...w1Rows.map((r) => r.weightKg ?? 0)) : null;
    const w2Peak = w2Rows.length > 0 ? Math.max(...w2Rows.map((r) => r.weightKg ?? 0)) : null;
    const deltaKg = w1Peak !== null && w2Peak !== null ? Number((w2Peak - w1Peak).toFixed(1)) : null;
    const setWeights = list
      .filter((r) => r.weightKg !== null)
      .map((r) => r.weightKg as number);
    return {
      id,
      exercise: first.exercise,
      athlete: first.athlete,
      category: first.category,
      sets: list.length,
      reps: totalR,
      totalVolKg: totalVol,
      peakWeightKg: peakW,
      avgPct1rm: avgPct,
      w1PeakKg: w1Peak,
      w2PeakKg: w2Peak,
      deltaKg,
      setWeights: setWeights.length > 0 ? setWeights : [0],
    };
  });

  return {
    summary: {
      totalWorkingSets: workSets.length,
      totalRestEntries: restEntries.length,
      totalVolumeKg,
      totalReps,
      avgRepsPerSet: workSets.length > 0 ? Number((totalReps / workSets.length).toFixed(1)) : 0,
      peakWeightKg,
      peakWeightLabel,
      peakPct1rm,
      peakPctLabel,
      activeDays: activeDatesSet.size,
      exerciseCount: exercisesSet.size,
      athletes,
      dateRangeLabel,
    },
    heroMatrix,
    movementGroups,
    athleteTable,
    weekComparison,
    repZoneBars: {
      maxAll: maxRepPct,
      labels: ['Heavy (1–5 reps)', 'Moderate (6–10 reps)', 'High-rep (11+ reps)'],
      colors: ['var(--violet)', 'var(--vermilion)', 'var(--magenta)'],
      athletes: repAthletes,
    },
    dailyTrajectory,
    timelineEvents,
    volumeColumns: {
      series: [
        { key: 'mainDeadliftKg', label: 'Deadlift (Main)', color: 'var(--violet)' },
        { key: 'mainSquatKg', label: 'Squat (Main)', color: 'var(--vermilion)' },
        { key: 'mainBenchKg', label: 'Bench (Main)', color: 'var(--magenta)' },
        { key: 'accVolKg', label: 'Accessory work', color: 'var(--ink)' },
      ],
      days: dailyTrajectory.filter((d) => !d.isRestDay),
    },
    heatmap: {
      cols: ['Set 1 (%)', 'Set 2 (%)', 'Set 3 (%)', 'Session Peak (%)', 'All-Set Avg (%)'],
      rows: heatmapRows,
    },
    waffle,
    intensityCohorts,
    scatter: {
      lifts: [
        { name: 'Deadlift (Main)', color: 'var(--violet)', shape: 'circle' },
        { name: 'Squat (Main)', color: 'var(--vermilion)', shape: 'square' },
        { name: 'Bench (Main)', color: 'var(--magenta)', shape: 'triangle' },
      ],
      points: scatterPoints,
    },
    athleteShareBars: {
      maxAll: Math.max(85, ...athSharePcts),
      labels: athleteTable.map((a) => a.athlete),
      colors: ['var(--violet)', 'var(--vermilion)', 'var(--magenta)'],
      values: athSharePcts,
      tonnages: athTonnages,
    },
    exerciseIndex,
  };
}
