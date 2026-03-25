# Node.js zlib: Compression in CLI Tools

Compression is one of those behind-the-scenes operations that makes modern software fast. Every time you download a web page, transfer a file, or bundle an application, compression algorithms are quietly shrinking data to save bandwidth and storage. Node.js ships with the `zlib` module built in, giving developers direct access to gzip, deflate, and Brotli compression without any third-party dependencies. For CLI tool authors, this is particularly valuable — you can compress output, archive files, and handle HTTP content-encoding all from a single standard library module.

## The zlib Module at a Glance

The `zlib` module wraps the zlib and Brotli compression libraries and exposes them through both synchronous convenience methods and streaming interfaces. Import it with a single line:

```js
const zlib = require('node:zlib');
```

No `npm install` required. The module supports three compression families: **gzip/gunzip** (RFC 1952), **deflate/inflate** (RFC 1951), and **Brotli compress/decompress** (RFC 7932). Each family includes a pair of transform streams and corresponding synchronous and callback-based functions.

## Gzip and Gunzip

Gzip is the most widely used compression format on the web and in Unix tooling. It wraps deflate with a header containing metadata like timestamps and the original filename.

```js
const { gzipSync, gunzipSync } = require('node:zlib');

const input = Buffer.from('Repeated data repeated data repeated data');
const compressed = gzipSync(input);
const decompressed = gunzipSync(compressed);

console.log(`Original: ${input.length} bytes`);
console.log(`Compressed: ${compressed.length} bytes`);
console.log(decompressed.toString()); // identical to input
```

For CLI tools that produce large output — think JSON dumps, log aggregations, or database exports — wrapping your output in gzip before writing to disk can cut file sizes by 60-90% depending on the data.

## Deflate and Inflate

Deflate is the raw compression algorithm underneath gzip. Without the gzip header overhead, deflate produces slightly smaller output, but you lose metadata. Use `deflate`/`inflate` when you control both the compression and decompression sides and don't need interoperability with tools like `gunzip`.

```js
const { deflateSync, inflateSync } = require('node:zlib');

const original = JSON.stringify({ users: Array(1000).fill({ name: 'test', role: 'admin' }) });
const deflated = deflateSync(Buffer.from(original));

console.log(`JSON size: ${original.length}, Deflated: ${deflated.length}`);
console.log(`Ratio: ${((1 - deflated.length / original.length) * 100).toFixed(1)}%`);
```

You will also encounter `deflateRaw`/`inflateRaw`, which skip the zlib header entirely. These are useful when integrating with protocols that manage their own framing.

## Brotli Compression

Brotli is the newer algorithm developed by Google, offering better compression ratios than gzip at comparable speeds. Node.js added Brotli support in version 11.7, and it has become the preferred algorithm for HTTP content-encoding in modern browsers.

```js
const { brotliCompressSync, brotliDecompressSync, constants } = require('node:zlib');

const data = Buffer.from('A long string of text that benefits from Brotli compression.');

const compressed = brotliCompressSync(data, {
  params: {
    [constants.BROTLI_PARAM_QUALITY]: 6, // 0-11, higher = better ratio, slower
  },
});

const restored = brotliDecompressSync(compressed);
console.log(restored.toString());
```

Brotli quality level 6 is a good default for CLI tools — it provides strong compression without the significant CPU cost of levels 10 and 11. For offline archiving where speed matters less, crank it up to 11.

## Stream-Based Compression

Synchronous methods work fine for small payloads, but CLI tools often process files that don't fit in memory. This is where zlib's transform streams shine. Every compression method has a streaming counterpart: `createGzip`, `createGunzip`, `createDeflate`, `createInflate`, `createBrotliCompress`, and `createBrotliDecompress`.

```js
const { createGzip } = require('node:zlib');
const { createReadStream, createWriteStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');

async function compressFile(input, output) {
  await pipeline(
    createReadStream(input),
    createGzip({ level: 9 }),
    createWriteStream(output)
  );
  console.log(`Compressed ${input} -> ${output}`);
}

compressFile('large-dataset.json', 'large-dataset.json.gz');
```

Using `stream.pipeline` (or its promise-based variant) is critical. It handles error propagation and cleanup automatically — if the read stream errors or the write stream closes, all streams in the pipeline are destroyed properly. Never pipe streams manually with `.pipe()` in production CLI tools; leaked file descriptors and unhandled errors will haunt you.

## Compressing CLI Output

A practical pattern for CLI tools is compressing stdout when the user requests it:

```js
const { createGzip } = require('node:zlib');

function getOutputStream(compress) {
  if (compress) {
    const gz = createGzip();
    gz.pipe(process.stdout);
    return gz;
  }
  return process.stdout;
}

// Usage: mytool --compress | gunzip
const out = getOutputStream(process.argv.includes('--compress'));
out.write('Massive output data here...\n');
out.end();
```

This lets users pipe compressed output through the network or into a file, decompressing on the other end. It is a standard Unix pattern that works well with tools like `curl`, `gunzip`, and `zcat`.

## File Archiving

While zlib handles compression, it does not handle archiving (bundling multiple files into one). For that, combine zlib with the `tar` package — or use the `node:fs` and `node:path` modules to build a simple concatenation format. The classic `.tar.gz` workflow looks like this:

```js
const tar = require('tar'); // npm package

await tar.c({ gzip: true, file: 'backup.tar.gz' }, ['src/', 'config/']);
```

Under the hood, `tar` uses Node's zlib streams. For CLI tools that need to bundle and compress directories, this two-layer approach (tar for archiving, gzip for compression) is the Unix-standard solution.

## HTTP Content-Encoding

When your CLI tool makes HTTP requests, servers often return compressed responses. Node's `http` module does not automatically decompress them, so you need to handle `content-encoding` headers yourself:

```js
const https = require('node:https');
const { createGunzip, createBrotliDecompress } = require('node:zlib');

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'accept-encoding': 'br, gzip' } }, (res) => {
      let stream = res;
      const encoding = res.headers['content-encoding'];

      if (encoding === 'gzip') stream = res.pipe(createGunzip());
      else if (encoding === 'br') stream = res.pipe(createBrotliDecompress());

      const chunks = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks).toString()));
      stream.on('error', reject);
    });
  });
}
```

By sending `accept-encoding: br, gzip`, you tell the server you can handle compressed responses. This can reduce download sizes dramatically — essential for CLI tools that fetch large API responses or download assets.

## Performance Considerations

Compression level is always a tradeoff between ratio and CPU time. For gzip and deflate, level 1 is fastest, level 9 produces the smallest output, and level 6 is the default sweet spot. Brotli's range extends to 11, with levels above 9 being significantly slower.

For CLI tools processing data in real time, prefer lower compression levels or skip compression entirely for small payloads. The overhead of compressing a 200-byte JSON response is not worth it. A reasonable threshold is 1 KB — compress anything larger, pass through anything smaller.

The `zlib` module also supports a `dictionary` option for deflate, letting you prime the compressor with expected patterns. If your CLI tool always compresses similar data (like structured logs), a custom dictionary can improve both speed and ratio on small payloads.

## Conclusion

Node.js gives CLI developers a complete compression toolkit out of the box. Gzip for compatibility, Brotli for superior ratios, streaming for memory efficiency, and simple APIs for quick one-off operations. Whether you are archiving files, shrinking HTTP payloads, or compressing tool output for piping, the `zlib` module handles it without any external dependencies. Build compression into your CLI tools from the start — your users and their disk space will thank you.
