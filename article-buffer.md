# Node.js Buffer: Binary Data Handling in CLI Tools

Binary data is everywhere in CLI tools — reading image files, hashing passwords, parsing network packets, encoding configuration blobs. JavaScript strings are UTF-16 and cannot faithfully represent raw bytes. That is why Node.js ships with the `Buffer` class: a fixed-length sequence of bytes that sits outside the V8 heap and gives you direct, low-level control over binary data.

This article covers everything a CLI tool author needs to know about Buffers: creating them, converting encodings, reading binary files, comparing contents, and interoperating with the modern `Uint8Array` API.

## Creating Buffers

There are three primary factory methods. Each serves a distinct purpose.

**`Buffer.from`** creates a buffer from existing data — a string, an array of byte values, or another buffer.

```js
const fromString = Buffer.from('hello world', 'utf8');
const fromBytes = Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f]);
const copy = Buffer.from(fromString); // independent copy
```

The second argument to `Buffer.from` when passing a string is the encoding. It defaults to `'utf8'` but accepts `'base64'`, `'hex'`, `'ascii'`, `'latin1'`, `'base64url'`, and others.

**`Buffer.alloc`** creates a zero-filled buffer of a given size. Use this when you need a scratch buffer and want deterministic contents.

```js
const buf = Buffer.alloc(256); // 256 bytes, all 0x00
```

**`Buffer.allocUnsafe`** is faster because it skips zero-filling, but the memory may contain old data. Use it only when you will immediately overwrite every byte.

```js
const fast = Buffer.allocUnsafe(1024);
// MUST fill before reading — contents are unpredictable
fast.fill(0xff);
```

The deprecated `new Buffer()` constructor still works but should never appear in new code. It was removed from recommended usage because its overloaded signature made it easy to introduce security bugs.

## Encoding Conversions

Converting between encodings is one of the most common Buffer operations in CLI tools — reading a file as hex for checksums, encoding credentials as base64, or decoding URL-safe tokens.

```js
const raw = Buffer.from('user:password');

const base64 = raw.toString('base64');       // 'dXNlcjpwYXNzd29yZA=='
const hex = raw.toString('hex');             // '757365723a70617373776f7264'
const utf8 = raw.toString('utf8');           // 'user:password'
const b64url = raw.toString('base64url');    // 'dXNlcjpwYXNzd29yZA'
```

Going the other direction is equally straightforward:

```js
const decoded = Buffer.from('dXNlcjpwYXNzd29yZA==', 'base64');
console.log(decoded.toString('utf8')); // 'user:password'

const fromHex = Buffer.from('cafebabe', 'hex');
console.log(fromHex); // <Buffer ca fe ba be>
```

A practical CLI pattern is reading a binary config token from an environment variable:

```js
const token = Buffer.from(process.env.API_TOKEN_B64, 'base64');
```

## Reading Binary Files

Node's `fs` module returns Buffers by default when no encoding is specified. This is exactly what you want for binary files.

```js
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const data = readFileSync('/path/to/image.png'); // returns Buffer
const sha256 = createHash('sha256').update(data).digest('hex');
console.log(`SHA-256: ${sha256}`);
```

For large files, streaming is better. The `data` event on a readable stream emits Buffer chunks:

```js
import { createReadStream } from 'node:fs';

const hash = createHash('sha256');
const stream = createReadStream('/path/to/large.bin');

stream.on('data', (chunk) => {
  // chunk is a Buffer
  hash.update(chunk);
});

stream.on('end', () => {
  console.log(hash.digest('hex'));
});
```

## Comparing Buffers

Never use `===` to compare Buffers. Two distinct Buffer objects holding identical bytes will fail a reference check. Use `Buffer.compare` or `buf.equals` instead.

```js
const a = Buffer.from('abc');
const b = Buffer.from('abc');
const c = Buffer.from('xyz');

console.log(a === b);          // false (different objects)
console.log(a.equals(b));      // true  (same bytes)

console.log(Buffer.compare(a, c)); // -1 (a sorts before c)
```

`Buffer.compare` returns `-1`, `0`, or `1`, which makes it suitable as a sort comparator:

```js
const sorted = [c, a, b].sort(Buffer.compare);
// sorted byte order: abc, abc, xyz
```

For security-sensitive comparisons (like verifying HMAC signatures), use `crypto.timingSafeEqual` to prevent timing attacks:

```js
import { timingSafeEqual } from 'node:crypto';

const expected = Buffer.from(process.env.WEBHOOK_SECRET, 'hex');
const received = Buffer.from(incomingSignature, 'hex');

if (expected.length === received.length && timingSafeEqual(expected, received)) {
  console.log('Signature valid');
}
```

## Uint8Array Interop

`Buffer` is a subclass of `Uint8Array`. Every Buffer is a valid `Uint8Array`, which means you can pass Buffers directly to any API that accepts typed arrays — `WebAssembly.instantiate`, `TextEncoder`, `crypto.subtle`, and more.

```js
const buf = Buffer.from([1, 2, 3, 4]);

console.log(buf instanceof Uint8Array); // true
console.log(buf.buffer);               // underlying ArrayBuffer
console.log(buf.byteOffset);           // offset into the ArrayBuffer
console.log(buf.byteLength);           // 4
```

Going from `Uint8Array` to `Buffer` is zero-copy when they share the same backing memory:

```js
const uint8 = new Uint8Array([10, 20, 30]);
const bufView = Buffer.from(uint8.buffer, uint8.byteOffset, uint8.byteLength);
```

Be careful: `Buffer.from(uint8)` without specifying offset and length creates a copy, not a view. If performance matters, use the three-argument form.

In modern Node.js (v18+), many built-in APIs accept `Uint8Array` directly, so you may not need Buffer at all for new code. However, Buffer remains the default return type for `fs.readFileSync`, `crypto.randomBytes`, and stream chunks, so understanding it is unavoidable.

## Slicing and Manipulation

Buffers support slice operations, but with an important caveat: `buf.slice()` (deprecated) and `buf.subarray()` return views into the same memory, not copies.

```js
const original = Buffer.from('Hello, World!');
const slice = original.subarray(0, 5);

slice[0] = 0x4a; // modifying slice changes original
console.log(original.toString()); // 'Jello, World!'
```

If you need an independent copy, use `Buffer.from(buf.subarray(0, 5))`.

You can also write integers directly into buffers at specific offsets, which is essential for building binary protocols:

```js
const packet = Buffer.alloc(8);
packet.writeUInt16BE(0x0001, 0); // message type
packet.writeUInt32BE(12345, 2);  // payload length
packet.writeUInt16BE(0xffff, 6); // checksum
```

## Practical Tips for CLI Authors

1. **Always use `Buffer.alloc`** unless you have measured a performance bottleneck and can prove `allocUnsafe` is safe in your context.
2. **Prefer streams** for files over 50 MB. Loading a 2 GB file into a single Buffer will crash with an out-of-memory error.
3. **Use `buf.toString('hex')` for debugging** binary data instead of logging raw buffers. Hex is readable and unambiguous.
4. **Validate encoding names.** Passing an invalid encoding to `Buffer.from` throws a `TypeError` — handle it gracefully in CLI input parsing.
5. **Concatenate with `Buffer.concat`**, not string addition. `Buffer.concat([buf1, buf2])` is both correct and efficient.

Buffers remain the workhorse of binary data in Node.js. Whether you are building a file hasher, a binary protocol parser, or a CLI that encodes tokens, a solid grasp of Buffer operations will save you hours of debugging and keep your tools fast and correct.
