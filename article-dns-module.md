# Node.js dns Module: DNS Lookups in CLI Network Tools

The Domain Name System is the backbone of the internet, translating human-readable hostnames into IP addresses. Node.js ships with a built-in `dns` module that gives developers full programmatic access to DNS resolution — no third-party packages required. Whether you are building network diagnostic tools, monitoring infrastructure, or validating domain configurations, the `dns` module provides everything you need. In this article, we will explore its core APIs and build a practical DNS checker CLI tool from scratch.

## Two Resolution Approaches: dns.lookup vs dns.resolve

The `dns` module offers two fundamentally different ways to resolve hostnames, and understanding the distinction matters.

`dns.lookup` uses the operating system's built-in resolver. It consults `/etc/hosts`, respects system-level DNS configuration, and behaves identically to how other programs on the machine resolve names. It runs on the libuv thread pool, which means it can block other operations if the pool is saturated.

```javascript
const dns = require('node:dns');

dns.lookup('example.com', (err, address, family) => {
  if (err) throw err;
  console.log(`Address: ${address}, Family: IPv${family}`);
});
```

`dns.resolve`, on the other hand, bypasses the OS resolver entirely. It performs network DNS queries directly, hitting DNS servers over UDP or TCP. This approach is non-blocking, faster under load, and gives you access to all DNS record types — not just IP addresses.

```javascript
dns.resolve('example.com', 'A', (err, records) => {
  if (err) throw err;
  console.log('A records:', records);
});
```

For CLI tools and network utilities, `dns.resolve` is almost always the better choice. It is faster, does not consume thread pool resources, and supports the full range of DNS record types.

## Querying Every Record Type

DNS stores far more than IP addresses. The `dns` module provides dedicated methods for each record type, and a generic `dns.resolve` that accepts a type parameter.

**A and AAAA records** map hostnames to IPv4 and IPv6 addresses respectively:

```javascript
const { promises: dnsPromises } = require('node:dns');

const ipv4 = await dnsPromises.resolve4('example.com');
const ipv6 = await dnsPromises.resolve6('example.com');
```

**MX records** reveal mail server configuration, returning priority-weighted entries:

```javascript
const mx = await dnsPromises.resolveMx('example.com');
// [{ exchange: 'mail.example.com', priority: 10 }]
```

**TXT records** contain SPF policies, DKIM keys, domain verification tokens, and other metadata:

```javascript
const txt = await dnsPromises.resolveTxt('example.com');
// [['v=spf1 include:_spf.google.com ~all']]
```

**CNAME records** indicate that a hostname is an alias for another:

```javascript
const cname = await dnsPromises.resolveCname('www.example.com');
```

**NS records** identify the authoritative nameservers, and **SOA records** provide zone authority information:

```javascript
const ns = await dnsPromises.resolveNs('example.com');
const soa = await dnsPromises.resolveSoa('example.com');
```

## Reverse Lookups

Given an IP address, `dns.reverse` returns the hostnames associated with it via PTR records. This is essential for network forensics, log analysis, and verifying that forward and reverse DNS entries match:

```javascript
const hostnames = await dnsPromises.reverse('8.8.8.8');
console.log(hostnames); // ['dns.google']
```

Reverse lookups frequently fail or return empty results because many IP addresses lack PTR records. Robust CLI tools should handle this gracefully.

## DNS-over-HTTPS with the Resolver Class

Node.js 15+ introduced the `dns.promises.Resolver` class, which supports DNS-over-HTTPS (DoH). This encrypts DNS queries, preventing eavesdropping and manipulation by intermediaries:

```javascript
const { Resolver } = require('node:dns').promises;

const resolver = new Resolver();
resolver.setServers(['https://cloudflare-dns.com/dns-query']);

const records = await resolver.resolve4('example.com');
```

You can also point the resolver at custom DNS servers for testing or using alternative providers:

```javascript
resolver.setServers(['8.8.8.8', '1.1.1.1']);
```

This is particularly useful in CLI tools where users may want to compare results across different DNS providers.

## Building a DNS Checker CLI

Let us combine everything into a practical CLI tool. This utility accepts a domain and queries all common record types, presenting a comprehensive DNS report:

```javascript
#!/usr/bin/env node
const dns = require('node:dns').promises;

const domain = process.argv[2];
if (!domain) {
  console.error('Usage: dns-check <domain>');
  process.exit(1);
}

const queries = [
  { type: 'A',     fn: () => dns.resolve4(domain) },
  { type: 'AAAA',  fn: () => dns.resolve6(domain) },
  { type: 'MX',    fn: () => dns.resolveMx(domain) },
  { type: 'TXT',   fn: () => dns.resolveTxt(domain) },
  { type: 'NS',    fn: () => dns.resolveNs(domain) },
  { type: 'CNAME', fn: () => dns.resolveCname(domain) },
  { type: 'SOA',   fn: () => dns.resolveSoa(domain) },
];

async function run() {
  console.log(`\nDNS Report for: ${domain}\n${'='.repeat(40)}`);

  const results = await Promise.allSettled(queries.map(q => q.fn()));

  queries.forEach((q, i) => {
    const result = results[i];
    console.log(`\n${q.type} Records:`);
    if (result.status === 'fulfilled') {
      const data = result.value;
      if (q.type === 'MX') {
        data.sort((a, b) => a.priority - b.priority)
            .forEach(r => console.log(`  ${r.priority} ${r.exchange}`));
      } else if (q.type === 'SOA') {
        console.log(`  Primary NS: ${data.nsname}`);
        console.log(`  Admin: ${data.hostmaster}`);
        console.log(`  Serial: ${data.serial}`);
      } else if (q.type === 'TXT') {
        data.forEach(entry => console.log(`  ${entry.join('')}`));
      } else if (Array.isArray(data)) {
        data.forEach(r => console.log(`  ${r}`));
      } else {
        console.log(`  ${JSON.stringify(data)}`);
      }
    } else {
      console.log(`  (none)`);
    }
  });

  // Reverse lookup on first A record
  try {
    const ips = await dns.resolve4(domain);
    if (ips.length > 0) {
      const hosts = await dns.reverse(ips[0]);
      console.log(`\nReverse DNS for ${ips[0]}:`);
      hosts.forEach(h => console.log(`  ${h}`));
    }
  } catch {
    console.log('\nReverse DNS: (not available)');
  }
}

run().catch(console.error);
```

Run it with `node dns-check.js google.com` and you get a full diagnostic overview in milliseconds. To distribute it, add a `bin` field in `package.json` and publish to npm.

## Performance and Error Handling Tips

DNS queries can fail for many reasons: non-existent domains, network timeouts, record types that simply do not exist for a given domain. Always use `Promise.allSettled` rather than `Promise.all` so that one failed query does not abort the entire report.

Set custom timeouts using the `Resolver` class and its `setLocalAddress` method to bind queries to specific network interfaces — useful in multi-homed server environments.

Cache results when appropriate. DNS responses include TTL values, and the `dns.resolve` methods with the `ttl` option enabled will return them:

```javascript
const records = await dns.resolve4(domain, { ttl: true });
// [{ address: '93.184.216.34', ttl: 3600 }]
```

## Conclusion

The Node.js `dns` module is a powerful, zero-dependency foundation for building network tools. From simple hostname resolution to comprehensive DNS auditing CLIs, it provides direct access to every standard record type, supports modern DNS-over-HTTPS, and integrates cleanly with Node.js promises and async patterns. For developers building CLI utilities, monitoring systems, or DevOps tooling, mastering this module eliminates the need for external DNS libraries entirely.
