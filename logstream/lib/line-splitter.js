import { Transform } from 'node:stream';

export function createLineSplitter() {
  let buffer = '';

  return new Transform({
    objectMode: true,
    transform(chunk, encoding, callback) {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop(); // Keep incomplete last line in buffer

      for (const line of lines) {
        if (line.trim()) {
          this.push(line);
        }
      }
      callback();
    },
    flush(callback) {
      if (buffer.trim()) {
        this.push(buffer);
      }
      callback();
    }
  });
}
