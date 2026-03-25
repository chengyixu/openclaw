# Node.js crypto for CLI Tools: Hashing, Encryption, and Random Values

Node.js ships with a built-in `crypto` module that provides cryptographic functionality covering hashing, encryption, decryption, and random value generation. For CLI tool developers, this module eliminates the need for external dependencies when handling sensitive data, generating tokens, or verifying file integrity. This article walks through the most useful `crypto` APIs with practical CLI examples you can use immediately.

## Hashing with createHash

Hashing produces a fixed-length digest from arbitrary input. It is a one-way operation — you cannot reverse the hash to recover the original data. The most common use case in CLI tools is verifying file integrity.

```js
const { createHash } = require('node:crypto');
const fs = require('node:fs');

function hashFile(filePath, algorithm = 'sha256') {
  const content = fs.readFileSync(filePath);
  return createHash(algorithm).update(content).digest('hex');
}

// Usage in a CLI tool
const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: filehash <path>');
  process.exit(1);
}

console.log(`${hashFile(filePath)}  ${filePath}`);
```

For large files, streaming is more memory-efficient:

```js
function hashFileStream(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}
```

Supported algorithms include `sha256`, `sha512`, `sha3-256`, and `md5`. Avoid MD5 and SHA-1 for security purposes — they are considered broken. Use SHA-256 or higher for anything that matters.

## Generating Random Values

CLI tools frequently need random tokens, session IDs, or temporary passwords. The `crypto` module provides two primary methods for this.

### randomUUID

When you need a standard UUID v4, `randomUUID` is the simplest option:

```js
const { randomUUID } = require('node:crypto');

// Generate a unique identifier
const sessionId = randomUUID();
console.log(sessionId); // e.g., '3b241101-e2bb-4d7a-8702-9e15a47830f2'
```

This is cryptographically secure and produces RFC 4122 compliant UUIDs. No external `uuid` package needed.

### randomBytes

For custom-length tokens or when you need raw entropy:

```js
const { randomBytes } = require('node:crypto');

// Generate a 32-byte hex token
const token = randomBytes(32).toString('hex');
console.log(token); // 64-character hex string

// URL-safe base64 token
const urlToken = randomBytes(24).toString('base64url');
console.log(urlToken); // 32-character URL-safe string

// Numeric PIN
function generatePin(digits) {
  const max = Math.pow(10, digits);
  const bytes = randomBytes(4);
  const num = bytes.readUInt32BE(0) % max;
  return num.toString().padStart(digits, '0');
}

console.log(generatePin(6)); // e.g., '074821'
```

Never use `Math.random()` for security-sensitive values. It is not cryptographically secure. Always use `randomBytes` or `randomUUID` instead.

## Symmetric Encryption with createCipheriv and createDecipheriv

When your CLI tool needs to encrypt configuration files, API keys, or other sensitive data at rest, AES-256-GCM is the recommended choice. It provides both confidentiality and authenticity.

```js
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');

function encrypt(plaintext, key) {
  const iv = randomBytes(12); // 96-bit IV for GCM
  const cipher = createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  // Combine IV + authTag + ciphertext for storage
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

function decrypt(encryptedData, key) {
  const [ivHex, authTagHex, ciphertext] = encryptedData.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}
```

A practical CLI wrapper for encrypting config files:

```js
const key = randomBytes(32); // Store this key securely

const config = JSON.stringify({ apiKey: 'sk-abc123', dbPassword: 's3cret' });
const encrypted = encrypt(config, key);
fs.writeFileSync('.config.enc', encrypted);

// Later, to read the config
const stored = fs.readFileSync('.config.enc', 'utf8');
const decrypted = JSON.parse(decrypt(stored, key));
```

Always use a fresh random IV for every encryption operation. Reusing an IV with the same key in GCM mode completely breaks the security guarantees.

## Deriving Keys with PBKDF2 and scrypt

Hardcoded encryption keys are impractical for CLI tools that need user-supplied passwords. Key derivation functions stretch a password into a cryptographically strong key.

### PBKDF2

```js
const { pbkdf2Sync, randomBytes } = require('node:crypto');

function deriveKeyPBKDF2(password) {
  const salt = randomBytes(16);
  const key = pbkdf2Sync(password, salt, 310000, 32, 'sha256');
  return { key, salt };
}

// To re-derive later, you need the same salt and iteration count
function rederiveKey(password, salt) {
  return pbkdf2Sync(password, salt, 310000, 32, 'sha256');
}
```

The iteration count of 310,000 follows OWASP's 2023 recommendation for SHA-256. Higher is slower but more resistant to brute-force attacks.

### scrypt

scrypt is generally preferred over PBKDF2 because it is memory-hard, making GPU-based attacks significantly more expensive:

```js
const { scryptSync, randomBytes } = require('node:crypto');

function deriveKeyScrypt(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  return { key, salt };
}
```

Both functions also have asynchronous versions (`pbkdf2` and `scrypt` without the `Sync` suffix) that accept callbacks, which are better for non-blocking CLI tools that handle concurrent operations.

## Practical Example: A Config Encryption CLI

Here is a complete CLI tool that ties everything together — it encrypts and decrypts a JSON config file using a user-supplied password:

```js
#!/usr/bin/env node
const { scryptSync, createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const fs = require('node:fs');

const [,, command, filePath, password] = process.argv;

if (!command || !filePath || !password) {
  console.error('Usage: config-crypt <encrypt|decrypt> <file> <password>');
  process.exit(1);
}

function deriveKey(password, salt) {
  return scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
}

if (command === 'encrypt') {
  const plaintext = fs.readFileSync(filePath, 'utf8');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(password, salt);

  const cipher = createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  const output = JSON.stringify({
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    data: encrypted,
  });

  fs.writeFileSync(filePath + '.enc', output);
  console.log(`Encrypted: ${filePath}.enc`);

} else if (command === 'decrypt') {
  const { salt, iv, authTag, data } = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const key = deriveKey(password, Buffer.from(salt, 'hex'));

  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));

  let decrypted = decipher.update(data, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  console.log(decrypted);
}
```

This tool stores the salt, IV, and auth tag alongside the encrypted data. The password never touches disk. Run it as `node config-crypt.js encrypt settings.json mypassword` and the encrypted output lands in `settings.json.enc`.

## Security Checklist for CLI Crypto

Before shipping a CLI tool that uses cryptography, verify these points:

- **Use AES-256-GCM** over CBC. GCM provides authenticated encryption, preventing tampering.
- **Never reuse an IV** with the same key. Generate a fresh one with `randomBytes` for every encrypt call.
- **Use scrypt or PBKDF2** to derive keys from passwords. Never use a password directly as a key.
- **Store salts and IVs** with the ciphertext. They are not secret — only the key must remain confidential.
- **Avoid MD5 and SHA-1** for any security-related hashing. Use SHA-256 at minimum.
- **Use randomBytes, not Math.random**, for anything security-sensitive.
- **Handle errors** around `decipher.final()` — a wrong password or tampered ciphertext will throw an authentication error. Catch it and provide a clear message.

## Conclusion

The Node.js `crypto` module is comprehensive enough that most CLI tools never need an external cryptography package. `createHash` handles file integrity checks and content fingerprinting. `randomUUID` and `randomBytes` cover token and identifier generation. `createCipheriv` paired with `scrypt` key derivation provides production-grade encryption for sensitive configuration data. These primitives compose naturally into CLI tools that handle secrets responsibly without adding a single dependency to your `package.json`.
