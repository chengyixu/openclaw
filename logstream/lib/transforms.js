import { Transform } from 'node:stream';

export function createLevelFilter(level) {
  const pattern = new RegExp(`\\b${level}\\b`, 'i');
  return new Transform({
    objectMode: true,
    transform(line, encoding, callback) {
      if (pattern.test(line)) {
        this.push(line);
      }
      callback();
    }
  });
}

export function createTimeRangeFilter(start, end) {
  const startTime = start ? new Date(start).getTime() : 0;
  const endTime = end ? new Date(end).getTime() : Infinity;

  // Common log timestamp patterns
  const patterns = [
    /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})/,  // ISO-ish
    /\[(\d{2}\/\w{3}\/\d{4}:\d{2}:\d{2}:\d{2})/,  // Apache
  ];

  return new Transform({
    objectMode: true,
    transform(line, encoding, callback) {
      for (const pattern of patterns) {
        const match = line.match(pattern);
        if (match) {
          const timestamp = new Date(match[1]).getTime();
          if (timestamp >= startTime && timestamp <= endTime) {
            this.push(line);
          }
          return callback();
        }
      }
      // No timestamp found — pass through
      this.push(line);
      callback();
    }
  });
}

export function createCounter() {
  let count = 0;
  const counter = new Transform({
    objectMode: true,
    transform(line, encoding, callback) {
      count++;
      this.push(line);
      callback();
    },
    flush(callback) {
      // Emit count when stream ends
      process.stderr.write(`\nProcessed ${count} matching lines\n`);
      callback();
    }
  });
  counter.getCount = () => count;
  return counter;
}

export function createJsonFormatter() {
  let first = true;
  return new Transform({
    objectMode: true,
    transform(line, encoding, callback) {
      const prefix = first ? '[\n' : ',\n';
      first = false;
      this.push(prefix + JSON.stringify(line));
      callback();
    },
    flush(callback) {
      this.push(first ? '[]' : '\n]');
      callback();
    }
  });
}
