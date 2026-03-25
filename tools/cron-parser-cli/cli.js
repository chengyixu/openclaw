#!/usr/bin/env node

'use strict';

// ─── Constants ───────────────────────────────────────────────────────────────

const MONTHS = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
];

const MONTH_ALIASES = {
  jan:1, feb:2, mar:3, apr:4, may:5, jun:6,
  jul:7, aug:8, sep:9, oct:10, nov:11, dec:12
};

const DOW_ALIASES = {
  sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6
};

const FIELD_RANGES = {
  minute:    { min: 0, max: 59 },
  hour:      { min: 0, max: 23 },
  dayOfMonth:{ min: 1, max: 31 },
  month:     { min: 1, max: 12 },
  dayOfWeek: { min: 0, max: 6  }
};

const COMMON_PATTERNS = [
  { expr: '* * * * *',     desc: 'Every minute' },
  { expr: '*/5 * * * *',   desc: 'Every 5 minutes' },
  { expr: '*/15 * * * *',  desc: 'Every 15 minutes' },
  { expr: '*/30 * * * *',  desc: 'Every 30 minutes' },
  { expr: '0 * * * *',     desc: 'Every hour (at :00)' },
  { expr: '0 */2 * * *',   desc: 'Every 2 hours' },
  { expr: '0 0 * * *',     desc: 'Daily at midnight' },
  { expr: '0 9 * * *',     desc: 'Daily at 9:00 AM' },
  { expr: '0 9 * * 1-5',   desc: 'Weekdays at 9:00 AM' },
  { expr: '0 9 * * 1',     desc: 'Every Monday at 9:00 AM' },
  { expr: '0 0 * * 0',     desc: 'Every Sunday at midnight' },
  { expr: '0 0 1 * *',     desc: 'First day of every month at midnight' },
  { expr: '0 0 1 1 *',     desc: 'First day of January at midnight (yearly)' },
  { expr: '0 0 * * 6,0',   desc: 'Every weekend at midnight' },
  { expr: '30 8 * * 1-5',  desc: 'Weekdays at 8:30 AM' },
  { expr: '0 0,12 * * *',  desc: 'Twice daily: midnight and noon' },
  { expr: '0 8-17 * * 1-5',desc: 'Business hours: 8 AM–5 PM on weekdays' },
];

// ─── Parser Utilities ─────────────────────────────────────────────────────────

function resolveAlias(value, aliasMap) {
  const lower = value.toLowerCase();
  return aliasMap[lower] !== undefined ? String(aliasMap[lower]) : value;
}

function parseSegment(segment, fieldName, aliasMap) {
  const { min, max } = FIELD_RANGES[fieldName];

  // Wildcard
  if (segment === '*') return { type: 'wildcard' };

  // Step over wildcard: */n
  const stepWild = segment.match(/^\*\/(\d+)$/);
  if (stepWild) {
    const step = parseInt(stepWild[1], 10);
    if (step < 1) throw new Error(`Step must be >= 1 in "${segment}"`);
    return { type: 'step', start: min, end: max, step };
  }

  // Range with optional step: a-b or a-b/n
  const rangeStep = segment.match(/^([^/]+)-([^/]+)(?:\/(\d+))?$/);
  if (rangeStep) {
    let start = resolveAlias(rangeStep[1], aliasMap || {});
    let end   = resolveAlias(rangeStep[2], aliasMap || {});
    start = parseInt(start, 10);
    end   = parseInt(end,   10);
    const step = rangeStep[3] ? parseInt(rangeStep[3], 10) : 1;
    if (isNaN(start) || isNaN(end)) throw new Error(`Invalid range: "${segment}"`);
    if (start < min || end > max) throw new Error(`Range ${start}-${end} out of bounds [${min}-${max}]`);
    if (start > end) throw new Error(`Range start > end in "${segment}"`);
    return { type: 'range', start, end, step };
  }

  // List: a,b,c
  if (segment.includes(',')) {
    const values = segment.split(',').map(v => {
      v = resolveAlias(v.trim(), aliasMap || {});
      const n = parseInt(v, 10);
      if (isNaN(n) || n < min || n > max) throw new Error(`Value ${v} out of bounds [${min}-${max}] in list`);
      return n;
    });
    return { type: 'list', values };
  }

  // Plain number
  const resolved = resolveAlias(segment, aliasMap || {});
  const num = parseInt(resolved, 10);
  if (isNaN(num) || num < min || num > max) {
    throw new Error(`Value "${segment}" out of bounds [${min}-${max}] for ${fieldName}`);
  }
  return { type: 'exact', value: num };
}

function parseCron(expr) {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Expected 5 fields, got ${parts.length}. Format: "minute hour day month weekday"`);
  }
  const [minuteStr, hourStr, domStr, monthStr, dowStr] = parts;
  return {
    minute:     parseSegment(minuteStr, 'minute',     null),
    hour:       parseSegment(hourStr,   'hour',       null),
    dayOfMonth: parseSegment(domStr,    'dayOfMonth', null),
    month:      parseSegment(monthStr,  'month',      MONTH_ALIASES),
    dayOfWeek:  parseSegment(dowStr,    'dayOfWeek',  DOW_ALIASES),
    raw: { minute: minuteStr, hour: hourStr, dayOfMonth: domStr, month: monthStr, dayOfWeek: dowStr }
  };
}

// ─── Human-Readable Explanation ───────────────────────────────────────────────

function explainSegment(seg, labels, fieldName) {
  switch (seg.type) {
    case 'wildcard':
      return null; // omit wildcards from narrative

    case 'exact':
      if (fieldName === 'month')      return labels[seg.value];
      if (fieldName === 'dayOfWeek')  return labels[seg.value];
      if (fieldName === 'hour') {
        const h = seg.value % 12 || 12;
        const ampm = seg.value < 12 ? 'AM' : 'PM';
        return `${h}:00 ${ampm}`;
      }
      if (fieldName === 'minute')     return `minute ${seg.value}`;
      return String(seg.value);

    case 'step': {
      const n = seg.step;
      if (fieldName === 'minute') {
        if (n === 1) return 'every minute';
        return `every ${n} minutes`;
      }
      if (fieldName === 'hour') {
        if (n === 1) return 'every hour';
        return `every ${n} hours`;
      }
      if (fieldName === 'dayOfMonth') return `every ${n} days`;
      if (fieldName === 'month')      return `every ${n} months`;
      if (fieldName === 'dayOfWeek')  return `every ${n} days of the week`;
      return `every ${n}`;
    }

    case 'range': {
      const s = seg.start, e = seg.end, step = seg.step;
      if (fieldName === 'dayOfWeek') {
        const start = labels[s], end = labels[e];
        const suffix = step > 1 ? ` (every ${step})` : '';
        return `${start} through ${end}${suffix}`;
      }
      if (fieldName === 'month') {
        return `${labels[s]} through ${labels[e]}`;
      }
      if (fieldName === 'hour') {
        const fmtH = h => {
          const hh = h % 12 || 12;
          const ap = h < 12 ? 'AM' : 'PM';
          return `${hh} ${ap}`;
        };
        return `${fmtH(s)}–${fmtH(e)}`;
      }
      const suffix = step > 1 ? ` (every ${step})` : '';
      return `${s}–${e}${suffix}`;
    }

    case 'list': {
      if (fieldName === 'dayOfWeek') return seg.values.map(v => labels[v]).join(', ');
      if (fieldName === 'month')     return seg.values.map(v => labels[v]).join(', ');
      if (fieldName === 'hour') {
        return seg.values.map(h => {
          const hh = h % 12 || 12;
          const ap = h < 12 ? 'AM' : 'PM';
          return `${hh}:00 ${ap}`;
        }).join(' and ');
      }
      return seg.values.join(', ');
    }
  }
}

function buildExplanation(parsed) {
  const { minute, hour, dayOfMonth, month, dayOfWeek } = parsed;

  const minuteDesc  = explainSegment(minute,     null,        'minute');
  const hourDesc    = explainSegment(hour,        null,        'hour');
  const domDesc     = explainSegment(dayOfMonth,  null,        'dayOfMonth');
  const monthDesc   = explainSegment(month,       MONTHS,      'month');
  const dowDesc     = explainSegment(dayOfWeek,   DAYS_OF_WEEK,'dayOfWeek');

  const parts = [];

  // Timing clause
  if (minute.type === 'wildcard' && hour.type === 'wildcard') {
    parts.push('Every minute');
  } else if (minute.type === 'step' && hour.type === 'wildcard') {
    parts.push(minuteDesc.charAt(0).toUpperCase() + minuteDesc.slice(1));
  } else if (hour.type === 'step' && minute.type === 'exact' && minute.value === 0) {
    parts.push(hourDesc.charAt(0).toUpperCase() + hourDesc.slice(1));
  } else if (minute.type === 'exact' && minute.value === 0 && hour.type === 'wildcard') {
    parts.push('Every hour (at :00)');
  } else if (minute.type === 'wildcard' && hour.type !== 'wildcard') {
    parts.push(`Every minute during ${hourDesc}`);
  } else {
    // Build time string
    const m = minute.type === 'exact' ? String(minute.value).padStart(2, '0') : null;
    const h = hour.type === 'exact' ? hour.value : null;
    if (m !== null && h !== null) {
      const hh = h % 12 || 12;
      const ampm = h < 12 ? 'AM' : 'PM';
      parts.push(`At ${hh}:${m} ${ampm}`);
    } else {
      const timing = [minuteDesc, hourDesc].filter(Boolean);
      if (timing.length) parts.push('At ' + timing.join(', '));
    }
  }

  // Day/period clause
  const dayParts = [];
  if (dowDesc) dayParts.push(dowDesc);
  if (domDesc) dayParts.push(`day ${domDesc} of the month`);
  if (monthDesc) dayParts.push(`in ${monthDesc}`);

  if (dayParts.length) {
    parts.push(dayParts.join(', '));
  }

  return parts.join(', ') || 'Every minute';
}

// ─── Next Execution Times ─────────────────────────────────────────────────────

function expandSegment(seg, fieldName) {
  const { min, max } = FIELD_RANGES[fieldName];
  const values = [];
  switch (seg.type) {
    case 'wildcard':
      for (let i = min; i <= max; i++) values.push(i);
      break;
    case 'exact':
      values.push(seg.value);
      break;
    case 'step':
      for (let i = seg.start; i <= seg.end; i += seg.step) values.push(i);
      break;
    case 'range':
      for (let i = seg.start; i <= seg.end; i += seg.step) values.push(i);
      break;
    case 'list':
      values.push(...seg.values);
      break;
  }
  return values;
}

function getNextExecutions(parsed, count = 5) {
  const minutes    = expandSegment(parsed.minute,     'minute');
  const hours      = expandSegment(parsed.hour,       'hour');
  const doms       = expandSegment(parsed.dayOfMonth, 'dayOfMonth');
  const months     = expandSegment(parsed.month,      'month');
  const dows       = expandSegment(parsed.dayOfWeek,  'dayOfWeek');

  const useDom = parsed.dayOfMonth.type !== 'wildcard';
  const useDow = parsed.dayOfWeek.type !== 'wildcard';

  const results = [];
  const now = new Date();
  now.setSeconds(0, 0);
  now.setMinutes(now.getMinutes() + 1); // start from next minute

  let candidate = new Date(now);
  let iterations = 0;
  const MAX_ITER = 500000;

  while (results.length < count && iterations < MAX_ITER) {
    iterations++;
    const m  = candidate.getMonth() + 1; // 1-12
    const d  = candidate.getDate();
    const dw = candidate.getDay();
    const h  = candidate.getHours();
    const mn = candidate.getMinutes();

    if (!months.includes(m)) {
      candidate.setMonth(candidate.getMonth() + 1);
      candidate.setDate(1);
      candidate.setHours(0, 0, 0, 0);
      continue;
    }

    const dayMatch = useDom && useDow
      ? (doms.includes(d) || dows.includes(dw))
      : useDom ? doms.includes(d) : useDow ? dows.includes(dw) : true;

    if (!dayMatch) {
      candidate.setDate(candidate.getDate() + 1);
      candidate.setHours(0, 0, 0, 0);
      continue;
    }

    if (!hours.includes(h)) {
      const nextH = hours.find(hh => hh > h);
      if (nextH === undefined) {
        candidate.setDate(candidate.getDate() + 1);
        candidate.setHours(0, 0, 0, 0);
      } else {
        candidate.setHours(nextH, minutes[0], 0, 0);
      }
      continue;
    }

    if (!minutes.includes(mn)) {
      const nextM = minutes.find(mm => mm > mn);
      if (nextM === undefined) {
        const nextH2 = hours.find(hh => hh > h);
        if (nextH2 === undefined) {
          candidate.setDate(candidate.getDate() + 1);
          candidate.setHours(0, 0, 0, 0);
        } else {
          candidate.setHours(nextH2, minutes[0], 0, 0);
        }
      } else {
        candidate.setMinutes(nextM, 0, 0);
      }
      continue;
    }

    results.push(new Date(candidate));
    candidate.setMinutes(candidate.getMinutes() + 1);
  }

  return results;
}

function formatDate(d) {
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dw  = days[d.getDay()];
  const mo  = months[d.getMonth()];
  const day = String(d.getDate()).padStart(2, '0');
  const yr  = d.getFullYear();
  const h   = String(d.getHours()).padStart(2, '0');
  const m   = String(d.getMinutes()).padStart(2, '0');
  return `${dw}, ${mo} ${day} ${yr}  ${h}:${m}`;
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateCron(expr) {
  try {
    parseCron(expr);
    return { valid: true };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
cron-parse — Parse and explain cron expressions

USAGE:
  cron-parse "<expression>"           Explain a cron expression
  cron-parse --next "<expression>"    Show next 5 execution times
  cron-parse --validate "<expression>"Validate a cron expression
  cron-parse --list                   List common cron patterns
  cron-parse --help                   Show this help

CRON FORMAT:
  ┌──────────── minute (0-59)
  │ ┌────────── hour (0-23)
  │ │ ┌──────── day of month (1-31)
  │ │ │ ┌────── month (1-12 or jan-dec)
  │ │ │ │ ┌──── day of week (0-6 or sun-sat)
  │ │ │ │ │
  * * * * *

SPECIAL SYNTAX:
  *       Any value (wildcard)
  */n     Every n units  (e.g. */5 = every 5 minutes)
  a-b     Range          (e.g. 1-5 = 1 through 5)
  a,b,c   List           (e.g. 1,3,5 = 1, 3, and 5)
  a-b/n   Range + step   (e.g. 0-12/2 = every 2 from 0 to 12)

EXAMPLES:
  cron-parse "*/5 * * * *"
  cron-parse "0 9 * * 1-5"
  cron-parse --next "0 * * * *"
  cron-parse --validate "99 * * * *"
`);
}

function printList() {
  console.log('\nCommon Cron Patterns:\n');
  const maxExpr = Math.max(...COMMON_PATTERNS.map(p => p.expr.length));
  for (const { expr, desc } of COMMON_PATTERNS) {
    console.log(`  ${expr.padEnd(maxExpr + 2)} ${desc}`);
  }
  console.log();
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  if (args[0] === '--list') {
    printList();
    process.exit(0);
  }

  if (args[0] === '--validate') {
    const expr = args[1];
    if (!expr) {
      console.error('Error: --validate requires a cron expression.');
      process.exit(1);
    }
    const result = validateCron(expr);
    if (result.valid) {
      console.log(`\n  Valid cron expression: "${expr}"\n`);
    } else {
      console.log(`\n  Invalid cron expression: "${expr}"`);
      console.log(`  Reason: ${result.error}\n`);
      process.exit(1);
    }
    process.exit(0);
  }

  if (args[0] === '--next') {
    const expr = args[1];
    if (!expr) {
      console.error('Error: --next requires a cron expression.');
      process.exit(1);
    }
    let parsed;
    try {
      parsed = parseCron(expr);
    } catch (e) {
      console.error(`Parse error: ${e.message}`);
      process.exit(1);
    }
    const explanation = buildExplanation(parsed);
    console.log(`\n  Expression : ${expr}`);
    console.log(`  Meaning    : ${explanation}`);
    console.log('\n  Next 5 executions:');
    const nexts = getNextExecutions(parsed, 5);
    if (nexts.length === 0) {
      console.log('    (No upcoming executions found within search window)');
    } else {
      nexts.forEach((d, i) => console.log(`    ${i + 1}. ${formatDate(d)}`));
    }
    console.log();
    process.exit(0);
  }

  // Default: explain
  const expr = args[0];
  let parsed;
  try {
    parsed = parseCron(expr);
  } catch (e) {
    console.error(`\n  Parse error: ${e.message}\n`);
    process.exit(1);
  }

  const explanation = buildExplanation(parsed);
  console.log(`\n  Expression : ${expr}`);
  console.log(`  Meaning    : ${explanation}`);

  const { raw } = parsed;
  console.log('\n  Field breakdown:');
  console.log(`    minute      : ${raw.minute}`);
  console.log(`    hour        : ${raw.hour}`);
  console.log(`    day-of-month: ${raw.dayOfMonth}`);
  console.log(`    month       : ${raw.month}`);
  console.log(`    day-of-week : ${raw.dayOfWeek}`);
  console.log();
}

main();
