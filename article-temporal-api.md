# The Temporal API: Modern Date and Time Handling in JavaScript

JavaScript's `Date` object has been a source of frustration for developers since the language's earliest days. Introduced in 1995, it was modeled after Java's `java.util.Date` class — a class that Java itself later deprecated. Decades of workarounds, third-party libraries, and timezone nightmares have followed. The Temporal API, currently at Stage 3 in the TC39 proposal process, is the long-awaited fix. It brings a comprehensive, ergonomic, and immutable date/time system to JavaScript that handles time zones, calendar systems, and duration arithmetic with precision.

This article covers everything you need to know about Temporal: why the old `Date` API is broken beyond repair, the core Temporal types, practical code examples, and how to migrate your existing date-fns or Luxon code to the new API.

---

## Why `Date` Is Broken

Before diving into Temporal, it's worth understanding exactly what went wrong with `Date`. The problems are not superficial — they are architectural.

### 1. Month Indexing Starts at Zero

This is the classic gotcha. Months in `Date` are zero-indexed (0 = January, 11 = December), while days are one-indexed. This inconsistency has caused countless off-by-one bugs in production:

```js
// Trying to create July 4th, 2024
const d = new Date(2024, 7, 4); // WRONG — this is August 4th
const correct = new Date(2024, 6, 4); // July 4th — counterintuitive
```

### 2. Mutable by Default

`Date` objects are mutable, which means methods like `setMonth()` modify the object in place. This makes it dangerously easy to introduce bugs when passing dates around:

```js
function addOneMonth(date) {
  date.setMonth(date.getMonth() + 1); // mutates the original!
  return date;
}

const start = new Date(2024, 0, 15);
const next = addOneMonth(start);
console.log(start); // January 15 is now February 15 — surprise!
```

### 3. No First-Class Time Zone Support

`Date` stores a UTC timestamp internally. When you ask for the local time, it uses the system's local timezone. There's no built-in way to say "give me this date in the 'America/New_York' timezone" without hacks:

```js
// Want "2024-07-04 12:00 in Tokyo"?
// With Date, you're on your own. You'd need Intl.DateTimeFormat tricks
// or a library like Luxon.
```

### 4. Parsing is Unreliable

The behavior of `new Date(string)` varies between JavaScript engines. `new Date("2024-07-04")` returns midnight UTC in some environments and midnight local time in others. This is a spec ambiguity that has bit countless developers.

### 5. No Duration Type

Calculating the difference between two `Date` objects gives you milliseconds. Converting those milliseconds into "3 months, 2 days, and 4 hours" requires manual math that's full of edge cases (DST transitions, leap years, varying month lengths).

---

## Enter Temporal

The Temporal API is designed with lessons learned. It offers:

- **Immutability** — all Temporal objects are immutable; operations return new instances
- **Explicit time zone handling** — you always know whether you're working in UTC, local, or a named timezone
- **Multiple calendar system support** — ISO 8601, Hebrew, Islamic, Japanese, and more
- **Rich duration arithmetic** — add months, subtract weeks, round to the nearest hour
- **Unambiguous parsing** — strict ISO 8601 strings only

Temporal introduces several distinct types, each serving a precise purpose. Let's walk through the most important ones.

---

## `Temporal.PlainDate` — A Date Without Time

`Temporal.PlainDate` represents a calendar date with no time and no timezone. It's perfect for birthdays, holidays, or any scenario where "July 4th, 2024" means exactly that — regardless of what time zone the user is in.

```js
// Creating a PlainDate
const independence = Temporal.PlainDate.from('2024-07-04');
console.log(independence.year);  // 2024
console.log(independence.month); // 7 (one-indexed!)
console.log(independence.day);   // 4

// Arithmetic — always returns a new object
const weekLater = independence.add({ weeks: 1 });
console.log(weekLater.toString()); // "2024-07-11"

// Comparing dates
const earlier = Temporal.PlainDate.from('2024-06-01');
console.log(Temporal.PlainDate.compare(earlier, independence)); // -1 (earlier is before)

// Difference between dates
const diff = independence.since(earlier);
console.log(diff.toString()); // "P33D" (ISO 8601 duration: 33 days)
console.log(diff.days); // 33

// Check if a year is a leap year
const date2024 = Temporal.PlainDate.from('2024-01-01');
console.log(date2024.inLeapYear); // true
```

Notice that months are **one-indexed** in Temporal. July is 7, not 6. This alone eliminates an entire category of bugs.

---

## `Temporal.PlainDateTime` — Date and Time, No Zone

`Temporal.PlainDateTime` adds a time component to `PlainDate`. It's useful when you want to represent a "wall clock" moment — say, a meeting at 2:30 PM on July 4th — without caring about which timezone that is.

```js
const meeting = Temporal.PlainDateTime.from('2024-07-04T14:30:00');
console.log(meeting.hour);   // 14
console.log(meeting.minute); // 30

// Add 90 minutes
const endTime = meeting.add({ minutes: 90 });
console.log(endTime.toString()); // "2024-07-04T16:00:00"

// Round to the nearest hour
const rounded = meeting.round({ smallestUnit: 'hour', roundingMode: 'halfExpand' });
console.log(rounded.toString()); // "2024-07-04T15:00:00"

// Convert to PlainDate (drops the time)
const dateOnly = meeting.toPlainDate();
console.log(dateOnly.toString()); // "2024-07-04"

// Convert to PlainTime (drops the date)
const timeOnly = meeting.toPlainTime();
console.log(timeOnly.toString()); // "14:30:00"
```

---

## `Temporal.ZonedDateTime` — The Full Package

When you need to represent an exact moment in time in a specific timezone — the kind of date you'd put in a calendar invite, send in a notification, or log in a database — `Temporal.ZonedDateTime` is the right type.

```js
// Create a ZonedDateTime in Tokyo
const tokyoLaunch = Temporal.ZonedDateTime.from({
  year: 2024,
  month: 7,
  day: 4,
  hour: 9,
  minute: 0,
  timeZone: 'Asia/Tokyo',
});

console.log(tokyoLaunch.toString());
// "2024-07-04T09:00:00+09:00[Asia/Tokyo]"

// Convert to New York time
const nyLaunch = tokyoLaunch.withTimeZone('America/New_York');
console.log(nyLaunch.toString());
// "2024-07-03T20:00:00-04:00[America/New_York]"
// Note: it's July 3rd in New York when it's July 4th morning in Tokyo!

// Get the UTC equivalent
const utcInstant = tokyoLaunch.toInstant();
console.log(utcInstant.toString()); // "2024-07-04T00:00:00Z"

// DST-aware arithmetic
const nyNov = Temporal.ZonedDateTime.from({
  year: 2024,
  month: 11,
  day: 2,
  hour: 23,
  minute: 0,
  timeZone: 'America/New_York',
});
// Adding 3 hours crosses the DST fall-back (clocks go back at 2 AM)
const afterDST = nyNov.add({ hours: 3 });
console.log(afterDST.hour); // 1 (not 2, because 2 AM happened twice)
console.log(afterDST.offset); // "-05:00" (EST, not EDT)
```

The `[Asia/Tokyo]` annotation in the string representation is not decoration — it's essential data. Without the named timezone, you cannot correctly handle DST transitions or future timezone rule changes. `ZonedDateTime` always keeps this information.

---

## `Temporal.Duration` — First-Class Duration Arithmetic

One of Temporal's most practical additions is a proper `Duration` type. No more converting milliseconds by hand.

```js
// Creating durations
const twoWeeks = Temporal.Duration.from({ weeks: 2 });
const complex = Temporal.Duration.from('P1Y2M3DT4H5M6S');
// 1 year, 2 months, 3 days, 4 hours, 5 minutes, 6 seconds

console.log(complex.years);   // 1
console.log(complex.months);  // 2
console.log(complex.hours);   // 4

// Adding durations to dates
const start = Temporal.PlainDate.from('2024-01-31');
const result = start.add({ months: 1 });
console.log(result.toString()); // "2024-02-29" (2024 is a leap year)

// What about February 29 + 1 month?
const leap = Temporal.PlainDate.from('2024-02-29');
const nextMonth = leap.add({ months: 1 });
console.log(nextMonth.toString()); // "2024-03-29" (clamped to valid date)

// Duration between two dates
const projectStart = Temporal.PlainDate.from('2024-01-15');
const projectEnd = Temporal.PlainDate.from('2024-09-30');
const duration = projectStart.until(projectEnd, { largestUnit: 'month' });
console.log(duration.toString()); // "P8M15D" (8 months and 15 days)
console.log(`${duration.months} months and ${duration.days} days`);
// "8 months and 15 days"

// Negating and absolute values
const neg = Temporal.Duration.from({ days: -5 });
const positive = neg.negated();
console.log(positive.days); // 5
```

The `largestUnit` option is critical. Without it, Temporal defaults to the smallest unit it can use, giving you a raw day count. With `largestUnit: 'month'`, it decomposes the duration into months and days — which is what humans expect.

---

## Calendar Systems

One of Temporal's most forward-thinking features is first-class support for non-Gregorian calendar systems. The ISO 8601 (Gregorian) calendar is the default, but you can work with Hebrew, Islamic, Persian, Japanese, and others.

```js
// Today's date in the Hebrew calendar
const today = Temporal.Now.plainDateISO();
const hebrewDate = today.withCalendar('hebrew');
console.log(hebrewDate.toString());
// e.g., "5784-10-14[u-ca=hebrew]"
console.log(`Hebrew year: ${hebrewDate.year}`);

// Japanese imperial calendar
const japaneseDate = today.withCalendar('japanese');
console.log(japaneseDate.era);     // e.g., "reiwa"
console.log(japaneseDate.eraYear); // e.g., 6

// Islamic calendar
const islamicDate = today.withCalendar('islamic');
console.log(islamicDate.toString());

// Arithmetic still works correctly across calendar systems
const ramadanStart = Temporal.PlainDate.from({
  year: 1445,
  month: 9,
  day: 1,
  calendar: 'islamic',
});
const isoEquivalent = ramadanStart.withCalendar('iso8601');
console.log(isoEquivalent.toString()); // The Gregorian equivalent
```

This capability is essential for applications targeting global markets, particularly in the Middle East and East Asia.

---

## `Temporal.Now` — Getting the Current Moment

Temporal replaces `new Date()` with `Temporal.Now`, a namespace with several methods depending on what you need:

```js
// Current instant (like Date.now(), but returns a Temporal.Instant)
const now = Temporal.Now.instant();
console.log(now.toString()); // "2024-07-04T12:34:56.789Z"

// Current date in the system's local timezone
const localDate = Temporal.Now.plainDateISO();
console.log(localDate.toString()); // "2024-07-04"

// Current date+time in a specific timezone
const tokyoNow = Temporal.Now.zonedDateTimeISO('Asia/Tokyo');
console.log(tokyoNow.toString());
// "2024-07-04T21:34:56.789+09:00[Asia/Tokyo]"

// Current date+time without timezone info
const localDT = Temporal.Now.plainDateTimeISO();
console.log(localDT.toString()); // "2024-07-04T12:34:56.789"
```

---

## Migrating from date-fns and Luxon

If your codebase uses date-fns or Luxon, migrating to Temporal is straightforward conceptually, though it requires updating every date operation. Here's a practical side-by-side comparison.

### From date-fns

```js
// date-fns
import { addMonths, differenceInDays, format, parseISO } from 'date-fns';

const date = parseISO('2024-07-04');
const nextMonth = addMonths(date, 1);
const diff = differenceInDays(nextMonth, date);
const formatted = format(nextMonth, 'MMMM d, yyyy');

// Temporal equivalent
const date = Temporal.PlainDate.from('2024-07-04');
const nextMonth = date.add({ months: 1 });
const diff = date.until(nextMonth).days; // Note: for months, use largestUnit
const formatted = nextMonth.toLocaleString('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
```

### From Luxon

```js
// Luxon
import { DateTime } from 'luxon';

const dt = DateTime.fromISO('2024-07-04T14:30:00', { zone: 'America/New_York' });
const inTokyo = dt.setZone('Asia/Tokyo');
const formatted = dt.toFormat('yyyy-MM-dd HH:mm');

// Temporal equivalent
const dt = Temporal.ZonedDateTime.from('2024-07-04T14:30:00[America/New_York]');
const inTokyo = dt.withTimeZone('Asia/Tokyo');
const formatted = dt.toLocaleString('en-US', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
```

### Key Migration Differences

| Concern | date-fns / Luxon | Temporal |
|---|---|---|
| Mutability | date-fns: immutable; Luxon: immutable | Always immutable |
| Month indexing | 0-indexed (Date) or 1-indexed (Luxon) | Always 1-indexed |
| Timezone | Via `setZone` (Luxon) or `zonedTimeToUtc` (date-fns-tz) | Native `ZonedDateTime` |
| Duration | `differenceIn*` functions | `Duration` type + `until`/`since` |
| Parsing | Flexible (sometimes too flexible) | Strict ISO 8601 only |
| Bundle size | Tree-shakable (date-fns) | Zero — native |

The biggest long-term win is bundle size. date-fns adds 12-20KB gzipped for typical usage; Luxon adds about 23KB. Temporal is native — zero bytes added.

---

## Using the Polyfill Today

Temporal is Stage 3 as of 2024, which means it's complete and stable but not yet shipped in all browsers. For production use, you need the official polyfill maintained by the TC39 proposal champions.

```bash
npm install @js-temporal/polyfill
```

```js
// In your entry point (e.g., index.js or app.ts)
import { Temporal, Intl, toTemporalInstant } from '@js-temporal/polyfill';

// Patch Date.prototype so existing Date objects get toTemporalInstant()
Date.prototype.toTemporalInstant = toTemporalInstant;

// Now use Temporal anywhere in your app
const today = Temporal.Now.plainDateISO();
console.log(today.toString());
```

For TypeScript projects, the polyfill ships with full type definitions — no `@types` package needed.

If you'd rather not polyfill globally, you can import only what you need:

```js
import { Temporal } from '@js-temporal/polyfill';

// Use it locally without touching globals
function getNextBusinessDay(date) {
  const plain = Temporal.PlainDate.from(date.toISOString().split('T')[0]);
  let next = plain.add({ days: 1 });
  // Skip weekends
  while (next.dayOfWeek >= 6) {
    next = next.add({ days: 1 });
  }
  return next;
}
```

### Browser Support (as of mid-2024)

- **Chrome/Edge**: Behind a flag (`--enable-features=Temporal`)
- **Firefox**: Behind a flag
- **Safari**: Not yet implemented
- **Node.js**: Not yet in stable; available behind `--harmony-temporal`

The polyfill handles all environments safely — it detects native support and defers to it when available.

---

## Real-World Example: Event Scheduling Across Timezones

Here's a complete example combining several Temporal features to solve a real problem: scheduling a recurring event across multiple timezones.

```js
import { Temporal } from '@js-temporal/polyfill';

/**
 * Given a meeting time in one timezone, returns the
 * local time for attendees in multiple other timezones.
 */
function getMeetingTimes(isoString, homeZone, attendeeZones) {
  const homeDT = Temporal.ZonedDateTime.from(`${isoString}[${homeZone}]`);

  return attendeeZones.map((zone) => {
    const localDT = homeDT.withTimeZone(zone);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
    return {
      zone,
      display: formatter.format(new Date(localDT.epochMilliseconds)),
      isNextDay: localDT.day !== homeDT.withTimeZone(homeZone).day,
    };
  });
}

const results = getMeetingTimes(
  '2024-11-07T10:00:00',
  'America/New_York',
  ['Europe/London', 'Asia/Tokyo', 'Australia/Sydney', 'America/Los_Angeles']
);

results.forEach(({ zone, display, isNextDay }) => {
  const dayNote = isNextDay ? ' (next day)' : '';
  console.log(`${zone}: ${display}${dayNote}`);
});

/*
  Europe/London: Thursday, November 7, 3:00 PM GMT
  Asia/Tokyo: Friday, November 8, 12:00 AM JST (next day)
  Australia/Sydney: Friday, November 8, 2:00 AM AEDT (next day)
  America/Los_Angeles: Thursday, November 7, 7:00 AM PST
*/
```

Note that November 7th, 2024 is when the US falls back from EDT to EST — Temporal handles this transition automatically and correctly.

---

## Common Pitfalls and Best Practices

**Use the right type for the job.** If you only need a date (no time), use `PlainDate`. Using `ZonedDateTime` when you don't need timezone info introduces unnecessary complexity and potential for confusion.

**Prefer named timezones over offsets.** `America/New_York` is better than `-05:00` because the offset changes with DST, but the named zone never does.

**Always specify `largestUnit` for human-readable durations.** Without it, `until()` returns everything in the smallest unit (days), which is rarely what you want for display purposes.

**Use `Temporal.Instant` for storage.** When persisting to a database or sending over an API, convert to `Instant` (a UTC timestamp) to avoid ambiguity. Re-construct `ZonedDateTime` when you need to display it.

```js
// Storing
const event = Temporal.ZonedDateTime.from('2024-07-04T14:30:00[America/New_York]');
const stored = {
  instant: event.toInstant().toString(), // "2024-07-04T18:30:00Z"
  timezone: event.timeZoneId,           // "America/New_York"
};

// Retrieving
const restored = Temporal.Instant.from(stored.instant)
  .toZonedDateTimeISO(stored.timezone);
```

---

## The Road to Native Support

The Temporal proposal has been at Stage 3 since May 2021 — unusually long, but for good reason. The proposal authors have been working closely with browser vendors to ensure the implementation is correct across all edge cases, particularly around calendar systems and DST handling. Firefox has a largely complete implementation behind a flag, and Chrome is close behind.

The expectation within the TC39 community is Stage 4 (finalization) sometime in 2025, with native browser shipping to follow. In the meantime, the polyfill is production-ready — it powers real applications today with a modest ~35KB overhead.

---

## Conclusion

The Temporal API is not just an upgrade to `Date` — it's a complete rethinking of how JavaScript handles time. By making dates immutable, time zones explicit, durations first-class, and calendar systems a core concept, Temporal eliminates an entire category of bugs that have plagued JavaScript developers for 30 years.

The API surface is large, but the design is consistent and logical. Once you understand that `PlainDate` has no time, `PlainDateTime` has no timezone, and `ZonedDateTime` has both, the rest follows naturally. The migration from date-fns or Luxon is mechanical — find your date operations, swap in the Temporal equivalent, and enjoy smaller bundles and better correctness.

Start using the polyfill today in new projects. Your future self — the one who doesn't have to debug a DST bug at 3 AM — will thank you.

---

*The `@js-temporal/polyfill` package is available on npm. The TC39 Temporal proposal repository at [github.com/tc39/proposal-temporal](https://github.com/tc39/proposal-temporal) includes exhaustive documentation, a cookbook, and a live playground.*
