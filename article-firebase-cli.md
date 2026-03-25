# Building a Firebase Admin CLI with TypeScript

Firebase is a powerhouse for backend services, but managing it through the web console gets tedious fast. Clicking through menus to check a user's auth status, manually exporting Firestore collections, or toggling Cloud Functions one at a time — none of that scales. What if you could do all of it from your terminal in seconds?

In this article, we'll build a fully-featured Firebase Admin CLI using TypeScript. It covers Firestore CRUD, Auth management, Cloud Storage operations, Cloud Functions control, multi-project switching, and batch data export. By the end, you'll have a tool that replaces most of your Firebase Console usage.

## Project Setup

Start by scaffolding a TypeScript CLI project:

```bash
mkdir firebase-admin-cli && cd firebase-admin-cli
npm init -y
npm install firebase-admin commander chalk ora inquirer
npm install -D typescript @types/node tsx
npx tsc --init
```

We use `commander` for command parsing, `chalk` for colored output, `ora` for spinners, and `inquirer` for interactive prompts. The `firebase-admin` SDK gives us full server-side access to every Firebase service without browser auth — we authenticate using a service account key.

Set up a minimal `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

## Initializing Firebase Admin

The core of the CLI is a configuration manager that handles service account credentials and project switching.

```typescript
// src/config.ts
import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import os from 'os';

const CONFIG_DIR = path.join(os.homedir(), '.firebase-cli');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

interface CLIConfig {
  activeProject: string;
  projects: Record<string, { serviceAccountPath: string }>;
}

export function loadConfig(): CLIConfig {
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    const defaultConfig: CLIConfig = { activeProject: '', projects: {} };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(defaultConfig, null, 2));
    return defaultConfig;
  }
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
}

export function saveConfig(config: CLIConfig): void {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

export function getApp(): admin.app.App {
  const config = loadConfig();
  const project = config.projects[config.activeProject];
  if (!project) {
    throw new Error(`No active project. Run: firebase-cli project add <name> <path-to-key>`);
  }
  const serviceAccount = JSON.parse(
    fs.readFileSync(project.serviceAccountPath, 'utf-8')
  );
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: `${serviceAccount.project_id}.appspot.com`,
  });
}
```

This stores configuration in `~/.firebase-cli/config.json`, keeping service account paths for each project. The `getApp()` function lazily initializes the Admin SDK and reuses the app instance.

## Firestore: Query, Add, Update, Delete

Firestore operations are the bread and butter of any Firebase admin workflow. Here is a module that covers the full CRUD lifecycle:

```typescript
// src/firestore.ts
import { getApp } from './config.js';
import admin from 'firebase-admin';

const db = () => getApp().firestore();

export async function queryDocuments(
  collection: string,
  field?: string,
  operator?: FirebaseFirestore.WhereFilterOp,
  value?: string
) {
  let ref: FirebaseFirestore.Query = db().collection(collection);

  if (field && operator && value !== undefined) {
    const parsed = isNaN(Number(value)) ? value : Number(value);
    ref = ref.where(field, operator, parsed);
  }

  const snapshot = await ref.limit(50).get();
  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));
}

export async function addDocument(collection: string, data: Record<string, unknown>) {
  const ref = await db().collection(collection).add(data);
  return ref.id;
}

export async function updateDocument(
  collection: string,
  docId: string,
  data: Record<string, unknown>
) {
  await db().collection(collection).doc(docId).update(data);
}

export async function deleteDocument(collection: string, docId: string) {
  await db().collection(collection).doc(docId).delete();
}

export async function getDocument(collection: string, docId: string) {
  const doc = await db().collection(collection).doc(docId).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}
```

The CLI commands wire into these functions directly:

```bash
# Query all documents in a collection
firebase-cli firestore query users

# Query with a filter
firebase-cli firestore query orders --where "status == pending"

# Add a document
firebase-cli firestore add users '{"name": "Alice", "role": "admin"}'

# Update a document
firebase-cli firestore update users abc123 '{"role": "editor"}'

# Delete a document
firebase-cli firestore delete users abc123
```

Each command parses the JSON argument, calls the corresponding function, and prints the result as a formatted table using `chalk`.

## Auth: User Management from the Terminal

Managing Firebase Auth users through the console is painful when you have thousands of accounts. The CLI makes it instant:

```typescript
// src/auth.ts
import { getApp } from './config.js';

const auth = () => getApp().auth();

export async function listUsers(maxResults = 100) {
  const result = await auth().listUsers(maxResults);
  return result.users.map(user => ({
    uid: user.uid,
    email: user.email || '—',
    displayName: user.displayName || '—',
    disabled: user.disabled,
    createdAt: new Date(user.metadata.creationTime).toLocaleDateString(),
    lastSignIn: user.metadata.lastSignInTime
      ? new Date(user.metadata.lastSignInTime).toLocaleDateString()
      : 'never',
  }));
}

export async function createUser(email: string, password: string, displayName?: string) {
  const user = await auth().createUser({
    email,
    password,
    displayName,
    emailVerified: false,
  });
  return user.uid;
}

export async function disableUser(uid: string) {
  await auth().updateUser(uid, { disabled: true });
}

export async function enableUser(uid: string) {
  await auth().updateUser(uid, { disabled: false });
}

export async function deleteUser(uid: string) {
  await auth().deleteUser(uid);
}

export async function getUserByEmail(email: string) {
  const user = await auth().getUserByEmail(email);
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    disabled: user.disabled,
    providers: user.providerData.map(p => p.providerId),
    customClaims: user.customClaims || {},
  };
}

export async function setCustomClaims(uid: string, claims: Record<string, unknown>) {
  await auth().setCustomClaims(uid, claims);
}
```

Usage is straightforward:

```bash
firebase-cli auth list
firebase-cli auth create --email user@test.com --password s3cret --name "Test User"
firebase-cli auth disable <uid>
firebase-cli auth lookup --email admin@company.com
firebase-cli auth claims <uid> '{"admin": true}'
```

The `setCustomClaims` command is particularly useful — it lets you promote users to admin roles without writing any application code or deploying anything.

## Storage: Upload, Download, List

Cloud Storage operations round out the file management side:

```typescript
// src/storage.ts
import { getApp } from './config.js';
import fs from 'fs';
import path from 'path';

const bucket = () => getApp().storage().bucket();

export async function listFiles(prefix?: string) {
  const [files] = await bucket().getFiles({ prefix, maxResults: 100 });
  return files.map(file => ({
    name: file.name,
    size: formatBytes(parseInt(file.metadata.size as string, 10)),
    updated: new Date(file.metadata.updated as string).toLocaleDateString(),
    contentType: file.metadata.contentType || 'unknown',
  }));
}

export async function uploadFile(localPath: string, destination: string) {
  await bucket().upload(localPath, {
    destination,
    metadata: {
      contentType: getMimeType(localPath),
    },
  });
}

export async function downloadFile(remotePath: string, localPath: string) {
  const dir = path.dirname(localPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  await bucket().file(remotePath).download({ destination: localPath });
}

export async function deleteFile(remotePath: string) {
  await bucket().file(remotePath).delete();
}

export async function getSignedUrl(remotePath: string, expiresInMinutes = 60) {
  const [url] = await bucket().file(remotePath).getSignedUrl({
    action: 'read',
    expires: Date.now() + expiresInMinutes * 60 * 1000,
  });
  return url;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const types: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
    '.gif': 'image/gif', '.pdf': 'application/pdf', '.json': 'application/json',
    '.csv': 'text/csv', '.txt': 'text/plain', '.html': 'text/html',
  };
  return types[ext] || 'application/octet-stream';
}
```

Example commands:

```bash
firebase-cli storage list uploads/
firebase-cli storage upload ./report.pdf reports/2026/march.pdf
firebase-cli storage download reports/2026/march.pdf ./local-report.pdf
firebase-cli storage url reports/2026/march.pdf --expires 120
firebase-cli storage delete uploads/temp-file.txt
```

The signed URL command is a lifesaver during debugging — you can quickly generate a temporary public link to any file without touching IAM rules.

## Cloud Functions: Deploy and Manage

For Cloud Functions, we use the Firebase CLI under the hood (since the Admin SDK does not cover deployment), but we wrap it with status checks using the Admin SDK's access to the underlying Google Cloud APIs:

```typescript
// src/functions.ts
import { execSync } from 'child_process';
import { getApp } from './config.js';

export function deployFunctions(functionNames?: string[]) {
  const target = functionNames?.length
    ? `--only functions:${functionNames.join(',functions:')}`
    : '--only functions';

  execSync(`firebase deploy ${target}`, {
    stdio: 'inherit',
    cwd: process.cwd(),
  });
}

export function listFunctions() {
  const output = execSync('firebase functions:list', { encoding: 'utf-8' });
  return output;
}

export function viewLogs(functionName?: string, limit = 50) {
  const nameFilter = functionName ? `--only ${functionName}` : '';
  execSync(`firebase functions:log ${nameFilter} --limit ${limit}`, {
    stdio: 'inherit',
  });
}

export function deleteFunctions(functionNames: string[]) {
  const names = functionNames.join(' ');
  execSync(`firebase functions:delete ${names} --force`, {
    stdio: 'inherit',
  });
}
```

Usage:

```bash
firebase-cli functions deploy                    # deploy all
firebase-cli functions deploy --only sendEmail   # deploy one
firebase-cli functions logs --name sendEmail     # tail logs
firebase-cli functions delete oldFunction        # remove
firebase-cli functions list                      # show all deployed
```

## Multi-Project Switching

Real-world teams run multiple Firebase projects — dev, staging, production. The CLI handles this with a simple project registry:

```typescript
// src/projects.ts
import { loadConfig, saveConfig } from './config.js';
import chalk from 'chalk';

export function addProject(name: string, serviceAccountPath: string) {
  const config = loadConfig();
  config.projects[name] = { serviceAccountPath };
  if (!config.activeProject) {
    config.activeProject = name;
  }
  saveConfig(config);
}

export function switchProject(name: string) {
  const config = loadConfig();
  if (!config.projects[name]) {
    throw new Error(`Project "${name}" not found. Add it first.`);
  }
  config.activeProject = name;
  saveConfig(config);
}

export function listProjects() {
  const config = loadConfig();
  return Object.keys(config.projects).map(name => ({
    name,
    active: name === config.activeProject ? chalk.green('*') : '',
    keyPath: config.projects[name].serviceAccountPath,
  }));
}

export function removeProject(name: string) {
  const config = loadConfig();
  delete config.projects[name];
  if (config.activeProject === name) {
    config.activeProject = Object.keys(config.projects)[0] || '';
  }
  saveConfig(config);
}
```

This gives you:

```bash
firebase-cli project add dev ./keys/dev-service-account.json
firebase-cli project add staging ./keys/staging-service-account.json
firebase-cli project add prod ./keys/prod-service-account.json

firebase-cli project use staging    # switch context
firebase-cli project list           # see all projects, active marked with *
firebase-cli project remove dev     # clean up
```

Every subsequent command automatically uses the active project's credentials. No environment variables to juggle, no `.env` files to swap.

## Batch Operations and Data Export

Batch operations are where a CLI really shines over the web console. Exporting an entire Firestore collection to JSON or CSV, bulk-disabling users, or mass-deleting documents — all things that are either impossible or agonizingly slow in the console.

```typescript
// src/batch.ts
import { getApp } from './config.js';
import fs from 'fs';

const db = () => getApp().firestore();
const auth = () => getApp().auth();

export async function exportCollection(
  collection: string,
  outputPath: string,
  format: 'json' | 'csv' = 'json'
) {
  const snapshot = await db().collection(collection).get();
  const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

  if (format === 'json') {
    fs.writeFileSync(outputPath, JSON.stringify(docs, null, 2));
  } else {
    const headers = Object.keys(docs[0] || {});
    const csv = [
      headers.join(','),
      ...docs.map(doc =>
        headers.map(h => JSON.stringify((doc as any)[h] ?? '')).join(',')
      ),
    ].join('\n');
    fs.writeFileSync(outputPath, csv);
  }

  return docs.length;
}

export async function batchDelete(collection: string, field: string, value: string) {
  const snapshot = await db()
    .collection(collection)
    .where(field, '==', value)
    .get();

  const batch = db().batch();
  snapshot.docs.forEach(doc => batch.delete(doc.ref));
  await batch.commit();
  return snapshot.size;
}

export async function batchDisableUsers(uids: string[]) {
  const results = await Promise.allSettled(
    uids.map(uid => auth().updateUser(uid, { disabled: true }))
  );
  const succeeded = results.filter(r => r.status === 'fulfilled').length;
  const failed = results.filter(r => r.status === 'rejected').length;
  return { succeeded, failed };
}

export async function importCollection(
  collection: string,
  inputPath: string
) {
  const data = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
  const batch = db().batch();

  for (const item of data) {
    const { id, ...fields } = item;
    const ref = id
      ? db().collection(collection).doc(id)
      : db().collection(collection).doc();
    batch.set(ref, fields);
  }

  await batch.commit();
  return data.length;
}
```

Note that Firestore batches are limited to 500 operations. For larger datasets, chunk the array and commit multiple batches:

```typescript
export async function batchDeleteAll(collection: string) {
  const collRef = db().collection(collection);
  let totalDeleted = 0;

  while (true) {
    const snapshot = await collRef.limit(500).get();
    if (snapshot.empty) break;

    const batch = db().batch();
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    totalDeleted += snapshot.size;
  }

  return totalDeleted;
}
```

Usage:

```bash
firebase-cli export users ./backups/users.json
firebase-cli export orders ./backups/orders.csv --format csv
firebase-cli import products ./seed-data/products.json
firebase-cli batch-delete orders "status" "cancelled"
```

## Wiring It All Together

The entry point uses `commander` to register every command group:

```typescript
// src/index.ts
#!/usr/bin/env node
import { Command } from 'commander';
import { queryDocuments, addDocument, updateDocument, deleteDocument } from './firestore.js';
import { listUsers, createUser, disableUser, getUserByEmail } from './auth.js';
import { listFiles, uploadFile, downloadFile } from './storage.js';
import { deployFunctions, viewLogs } from './functions.js';
import { addProject, switchProject, listProjects } from './projects.js';
import { exportCollection, importCollection, batchDelete } from './batch.js';

const program = new Command();
program.name('firebase-cli').version('1.0.0');

const firestore = program.command('firestore');
firestore.command('query <collection>').action(async (col) => {
  console.table(await queryDocuments(col));
});

const authCmd = program.command('auth');
authCmd.command('list').action(async () => {
  console.table(await listUsers());
});

const storage = program.command('storage');
storage.command('list [prefix]').action(async (prefix) => {
  console.table(await listFiles(prefix));
});

const project = program.command('project');
project.command('add <name> <keyPath>').action(addProject);
project.command('use <name>').action(switchProject);
project.command('list').action(() => console.table(listProjects()));

program.command('export <collection> <output>').action(async (col, out) => {
  const count = await exportCollection(col, out);
  console.log(`Exported ${count} documents`);
});

program.parse();
```

Add the bin field to `package.json`:

```json
{
  "bin": {
    "firebase-cli": "./dist/index.js"
  }
}
```

Build and link:

```bash
npm run build
npm link
```

Now `firebase-cli` is available globally on your machine.

## Practical Tips

**Error handling.** Wrap every command action in a try/catch that prints a human-readable message and exits with code 1. Firebase Admin errors include a `code` property (e.g., `auth/user-not-found`) — surface that directly.

**Output formatting.** Use `console.table` for lists, `JSON.stringify` with `--json` flag for piping into `jq`, and `chalk` for status messages. Supporting both human and machine-readable output makes the tool composable in shell scripts.

**Security.** Never commit service account keys. The CLI stores only the file path in its config, so keys can live in a secure directory with restricted permissions. Add a `firebase-cli project validate` command that checks key file permissions and warns if they are world-readable.

**Performance.** Firestore queries without limits will pull every document. Always default to a sensible limit (we used 50) and let the user override with `--limit`. For exports, stream documents in pages of 500 rather than loading everything into memory at once.

## Conclusion

A Firebase Admin CLI eliminates context-switching between your terminal and the web console. You can query Firestore, manage users, handle storage, control Cloud Functions, switch between projects, and run batch operations — all without leaving your editor. The TypeScript implementation gives you type safety across every Firebase service, and the modular architecture makes it easy to extend with new commands as your needs grow.

The full source for this CLI fits comfortably in under 500 lines of code. For a tool that replaces hours of console clicking per week, that is an excellent return on investment.
