# Building Offline-First Web Apps with Service Workers and IndexedDB

Modern users expect applications to work regardless of network conditions. Whether they're on a subway, in an airplane, or dealing with a spotty café connection, your app should remain functional. Offline-first architecture flips the traditional model: instead of treating offline as an error state, you treat it as the default and network connectivity as an enhancement.

In this article, we'll build a production-ready offline-first web app from the ground up. We'll cover service worker caching strategies, background sync for deferred mutations, IndexedDB for structured local storage, conflict resolution when data diverges, and Workbox to wire it all together cleanly.

---

## What "Offline-First" Actually Means

Offline-first doesn't mean "works without internet eventually." It means:

1. **Reads never fail.** Cached data is returned immediately, even if stale.
2. **Writes are queued.** Mutations are persisted locally and synced when connectivity returns.
3. **UI reflects local truth.** The app renders local state optimistically and reconciles with the server silently.

This is fundamentally different from "offline-capable," which typically means a fallback page when the network is gone. Offline-first means users can create, edit, and delete records — and those changes survive a browser restart before sync happens.

---

## The Architecture at a Glance

```
Browser
├── App Shell (HTML/CSS/JS) — cached on install
├── IndexedDB — structured local data store
│   ├── "notes" object store — synced records
│   └── "sync-queue" object store — pending mutations
└── Service Worker
    ├── Cache Storage — static assets + API responses
    ├── Fetch Handler — intercept and route requests
    └── Background Sync — flush queue when online
```

The service worker sits between the browser and the network. Every fetch goes through it. The sync queue in IndexedDB persists mutations across page reloads, and Background Sync fires them when connectivity returns — even if the page is closed.

---

## Setting Up the Project

We'll use Vite for fast development and Workbox for service worker tooling. Start with:

```bash
npm create vite@latest offline-notes -- --template vanilla
cd offline-notes
npm install idb workbox-window
npm install -D workbox-build
```

The `idb` library is a tiny (1.1 kB) promise-based wrapper around IndexedDB's callback-heavy API. `workbox-window` handles service worker registration and lifecycle events cleanly.

---

## Service Worker Caching Strategies

Workbox provides five named caching strategies. Choosing the right one per resource type is the first architectural decision.

### 1. Cache First (Static Assets)

App shell resources — HTML, CSS, JS, fonts, icons — never change between deployments. Serve them from cache instantly, only hitting the network if the cache misses.

```js
// src/sw.js
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

// App shell: HTML, CSS, JS bundles
registerRoute(
  ({ request }) =>
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'font',
  new CacheFirst({
    cacheName: 'static-assets-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxAgeSeconds: 30 * 24 * 60 * 60 }), // 30 days
    ],
  })
);
```

### 2. Stale While Revalidate (API Responses)

For data that changes but where stale values are acceptable (think: a list of notes, a user profile), serve from cache immediately while fetching a fresh copy in the background.

```js
import { StaleWhileRevalidate } from 'workbox-strategies';
import { BackgroundSyncPlugin } from 'workbox-background-sync';

// GET /api/notes — serve cached list instantly, refresh in background
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/notes') && request.method === 'GET',
  new StaleWhileRevalidate({
    cacheName: 'api-notes-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  })
);
```

### 3. Network First with Fallback (Critical Data)

For requests where freshness matters but offline fallback is still needed:

```js
import { NetworkFirst } from 'workbox-strategies';

// User-specific data — try network, fall back to cache
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/user'),
  new NetworkFirst({
    cacheName: 'user-data-v1',
    networkTimeoutSeconds: 5, // fail fast if network is slow
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
    ],
  })
);
```

The `networkTimeoutSeconds` option is critical in practice. Without it, a slow network can hold up your app for 30+ seconds before falling back to cache. 5 seconds is a reasonable threshold for user-facing data.

---

## IndexedDB with the `idb` Library

Cache Storage handles assets and API responses. IndexedDB handles your app's structured data — the records users create, edit, and delete.

### Initializing the Database

```js
// src/db.js
import { openDB } from 'idb';

const DB_NAME = 'offline-notes-db';
const DB_VERSION = 1;

export async function getDB() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Notes store — primary data
      if (!db.objectStoreNames.contains('notes')) {
        const notesStore = db.createObjectStore('notes', { keyPath: 'id' });
        notesStore.createIndex('updatedAt', 'updatedAt');
        notesStore.createIndex('syncStatus', 'syncStatus');
      }

      // Sync queue — pending mutations
      if (!db.objectStoreNames.contains('sync-queue')) {
        const queueStore = db.createObjectStore('sync-queue', {
          keyPath: 'id',
          autoIncrement: true,
        });
        queueStore.createIndex('timestamp', 'timestamp');
      }
    },
  });
}
```

Two stores: `notes` for the actual data, `sync-queue` for pending mutations. The `syncStatus` index on notes lets you query `"pending"` records efficiently without scanning the whole store.

### CRUD Operations

```js
// src/db.js (continued)

export async function getNotes() {
  const db = await getDB();
  return db.getAll('notes');
}

export async function upsertNote(note) {
  const db = await getDB();
  const tx = db.transaction(['notes', 'sync-queue'], 'readwrite');

  const record = {
    ...note,
    updatedAt: Date.now(),
    syncStatus: 'pending', // mark as unsynced
  };

  await tx.objectStore('notes').put(record);

  // Enqueue the mutation for background sync
  await tx.objectStore('sync-queue').add({
    type: note.id ? 'update' : 'create',
    payload: record,
    timestamp: Date.now(),
    retries: 0,
  });

  await tx.done;
  return record;
}

export async function deleteNote(id) {
  const db = await getDB();
  const tx = db.transaction(['notes', 'sync-queue'], 'readwrite');

  // Soft delete — mark in IndexedDB, queue tombstone for sync
  await tx.objectStore('notes').delete(id);
  await tx.objectStore('sync-queue').add({
    type: 'delete',
    payload: { id },
    timestamp: Date.now(),
    retries: 0,
  });

  await tx.done;
}
```

The key insight is wrapping the local write and the queue insertion in a single IndexedDB transaction. Either both succeed or neither does. You'll never have a queued sync entry with no corresponding local record — or vice versa.

---

## Background Sync

Background Sync is the mechanism that flushes your queue when the network returns. The service worker registers a sync tag, and the browser fires the `sync` event when connectivity is available — even if the originating page has since been closed.

### Registering a Sync in the App

```js
// src/main.js
import { Workbox } from 'workbox-window';
import { upsertNote } from './db.js';

const wb = new Workbox('/sw.js');
wb.register();

export async function saveNote(noteData) {
  // 1. Write to IndexedDB immediately (optimistic)
  const savedNote = await upsertNote(noteData);

  // 2. Request a background sync
  if ('serviceWorker' in navigator && 'SyncManager' in window) {
    const registration = await navigator.serviceWorker.ready;
    await registration.sync.register('sync-notes');
  } else {
    // Fallback: attempt sync inline for browsers without Background Sync
    await flushSyncQueue();
  }

  return savedNote;
}
```

### Handling the Sync Event in the Service Worker

```js
// src/sw.js (continued)
import { openDB } from 'idb';

const DB_NAME = 'offline-notes-db';

self.addEventListener('sync', async (event) => {
  if (event.tag === 'sync-notes') {
    event.waitUntil(flushSyncQueue());
  }
});

async function flushSyncQueue() {
  const db = await openDB(DB_NAME, 1);
  const queue = await db.getAll('sync-queue');

  for (const item of queue) {
    try {
      await processQueueItem(item);

      // Remove from queue on success
      await db.delete('sync-queue', item.id);

      // Mark note as synced
      if (item.payload?.id) {
        const tx = db.transaction('notes', 'readwrite');
        const note = await tx.store.get(item.payload.id);
        if (note) {
          note.syncStatus = 'synced';
          await tx.store.put(note);
        }
        await tx.done;
      }
    } catch (err) {
      console.error('Sync failed for item', item.id, err);

      // Increment retry count; give up after 5 attempts
      const tx = db.transaction('sync-queue', 'readwrite');
      const record = await tx.store.get(item.id);
      if (record) {
        record.retries = (record.retries || 0) + 1;
        if (record.retries >= 5) {
          await tx.store.delete(item.id); // abandon after max retries
        } else {
          await tx.store.put(record);
        }
      }
      await tx.done;
    }
  }
}

async function processQueueItem(item) {
  const { type, payload } = item;

  const endpoints = {
    create: { method: 'POST', url: '/api/notes' },
    update: { method: 'PUT', url: `/api/notes/${payload.id}` },
    delete: { method: 'DELETE', url: `/api/notes/${payload.id}` },
  };

  const { method, url } = endpoints[type];

  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: type !== 'delete' ? JSON.stringify(payload) : undefined,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  return response.json();
}
```

The retry logic deserves attention. We track `retries` per queue item. A 400 Bad Request (malformed payload) will never succeed no matter how many times you retry, so we cap at 5 attempts and abandon the item. A 503 Service Unavailable might succeed on the next try — but we let Background Sync handle the timing, not a manual setTimeout.

---

## Conflict Resolution

Conflicts happen when the same record is modified both locally (while offline) and remotely (by another client or the server). You need a strategy.

### Strategy 1: Last Write Wins

The simplest approach: the record with the higher `updatedAt` timestamp wins. Implement this in your API endpoint:

```js
// Server-side (Node.js/Express example)
app.put('/api/notes/:id', async (req, res) => {
  const { id } = req.params;
  const incoming = req.body;

  const existing = await db.notes.findById(id);

  if (existing && existing.updatedAt > incoming.updatedAt) {
    // Server version is newer — reject the update and return server state
    return res.status(409).json({
      conflict: true,
      serverVersion: existing,
    });
  }

  const updated = await db.notes.upsert({ id, ...incoming });
  res.json(updated);
});
```

Handle the 409 in your sync flush:

```js
async function processQueueItem(item) {
  const response = await fetch(/* ... */);

  if (response.status === 409) {
    const { serverVersion } = await response.json();

    // Server wins: overwrite local with server state
    const db = await openDB(DB_NAME, 1);
    await db.put('notes', { ...serverVersion, syncStatus: 'synced' });
    return; // don't throw — this is a resolved conflict, not an error
  }

  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}
```

### Strategy 2: Three-Way Merge (Field-Level)

For richer conflict resolution, store the last-known server state alongside the local record. When a conflict occurs, merge field by field:

```js
// src/conflict.js
export function mergeNotes(base, local, remote) {
  const merged = { ...base };

  for (const key of Object.keys({ ...local, ...remote })) {
    const localChanged = local[key] !== base[key];
    const remoteChanged = remote[key] !== base[key];

    if (localChanged && !remoteChanged) {
      merged[key] = local[key]; // only local changed
    } else if (!localChanged && remoteChanged) {
      merged[key] = remote[key]; // only remote changed
    } else if (localChanged && remoteChanged) {
      // Both changed — this is the true conflict
      // For text fields, you might use a diff3 merge or flag for user review
      merged[key] = remote[key]; // fallback: remote wins on true conflicts
      merged._conflicts = merged._conflicts || {};
      merged._conflicts[key] = { local: local[key], remote: remote[key] };
    }
  }

  return merged;
}
```

When `_conflicts` is populated, surface a UI prompt: "This note was edited on another device. Review changes?" Real-world apps like Notion and Linear use variants of this pattern.

---

## Workbox Setup with Vite

Manually injecting precache manifests is tedious. Workbox's build tools automate it. For Vite, use the community `vite-plugin-pwa` package which wraps Workbox:

```bash
npm install -D vite-plugin-pwa
```

```js
// vite.config.js
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.yourapp\.com\/notes/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'api-notes-v1',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 7 * 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      manifest: {
        name: 'Offline Notes',
        short_name: 'Notes',
        theme_color: '#1a1a2e',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
```

Workbox generates a precache manifest at build time, containing content hashes for every static asset. On service worker install, all assets are pre-fetched and stored. On subsequent loads, they're served from cache instantly — no network round trip.

---

## Handling Service Worker Updates

One of the trickiest parts of PWA development: when you ship a new version, users who have the app open might run the old service worker for hours. `workbox-window` gives you clean hooks:

```js
// src/main.js
import { Workbox } from 'workbox-window';

const wb = new Workbox('/sw.js');

wb.addEventListener('waiting', () => {
  // A new SW is installed but waiting — show update prompt
  const updateBanner = document.getElementById('update-banner');
  updateBanner.hidden = false;

  document.getElementById('update-btn').addEventListener('click', () => {
    wb.addEventListener('controlling', () => {
      window.location.reload();
    });
    wb.messageSkipWaiting();
  });
});

wb.register();
```

```html
<!-- index.html -->
<div id="update-banner" hidden>
  A new version is available.
  <button id="update-btn">Update now</button>
</div>
```

Never call `skipWaiting()` automatically without a user prompt. If two tabs are open, an automatic skip can cause the old tab to receive responses from the new service worker — which may have an incompatible cache structure. User-initiated updates avoid this class of bug entirely.

---

## Sync Status UI

Users need feedback. Show them which records are pending sync:

```js
// src/ui.js
import { getDB } from './db.js';

export async function renderNoteList() {
  const db = await getDB();
  const notes = await db.getAll('notes');

  const list = document.getElementById('notes-list');
  list.innerHTML = '';

  for (const note of notes.sort((a, b) => b.updatedAt - a.updatedAt)) {
    const li = document.createElement('li');
    li.className = `note ${note.syncStatus}`;
    li.innerHTML = `
      <span class="note-title">${escapeHtml(note.title)}</span>
      ${note.syncStatus === 'pending'
        ? '<span class="sync-badge" title="Waiting to sync">⏳</span>'
        : '<span class="sync-badge synced" title="Synced">✓</span>'
      }
    `;
    list.appendChild(li);
  }
}

// Listen for sync completion from service worker
navigator.serviceWorker?.addEventListener('message', (event) => {
  if (event.data?.type === 'SYNC_COMPLETE') {
    renderNoteList(); // re-render to clear pending badges
  }
});
```

Post a message from the service worker after a successful flush:

```js
// sw.js — after successful sync
self.clients.matchAll().then((clients) => {
  clients.forEach((client) =>
    client.postMessage({ type: 'SYNC_COMPLETE' })
  );
});
```

---

## Testing Offline Behavior

DevTools is your lab. In Chrome:

1. **Application tab > Service Workers** — test "Offline" mode and observe which fetches hit the cache.
2. **Application tab > Cache Storage** — inspect cached entries and their response bodies.
3. **Application tab > IndexedDB** — browse your stores directly, verify pending queue entries.
4. **Network tab > Throttling** — use "Slow 3G" to test the network-first timeout fallback.

For automated testing, use `jest` with `fake-indexeddb`:

```bash
npm install -D fake-indexeddb jest
```

```js
// tests/db.test.js
import 'fake-indexeddb/auto';
import { upsertNote, getNotes } from '../src/db.js';

test('upsertNote stores note and enqueues sync item', async () => {
  const note = { id: 'note-1', title: 'Test', body: 'Hello' };
  const saved = await upsertNote(note);

  expect(saved.syncStatus).toBe('pending');

  const notes = await getNotes();
  expect(notes).toHaveLength(1);
  expect(notes[0].title).toBe('Test');
});
```

---

## Common Pitfalls

**1. Caching POST responses.** Cache Storage only caches GET responses by default. Never attempt to cache mutations — route them through IndexedDB and Background Sync instead.

**2. Unbounded cache growth.** Always configure `ExpirationPlugin` with `maxEntries` and `maxAgeSeconds`. A cache that grows without limit will eventually hit browser storage quotas, causing LRU eviction of your most important assets.

**3. Forgetting the `waitUntil` contract.** In `sync` event handlers, everything async must be wrapped in `event.waitUntil()`. The browser may terminate the service worker as soon as the event handler returns — before your async work completes.

**4. Stale cache after schema migrations.** When you rename a cache (`api-notes-v1` → `api-notes-v2`), delete the old one in the `activate` event:

```js
self.addEventListener('activate', (event) => {
  const CURRENT_CACHES = ['static-assets-v1', 'api-notes-v1'];
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => !CURRENT_CACHES.includes(name))
          .map((name) => caches.delete(name))
      )
    )
  );
});
```

**5. IndexedDB version mismatches.** The `upgrade` callback only fires when the version number increases. If you add a new object store without bumping `DB_VERSION`, existing users will never see it.

---

## Browser Support

Background Sync is available in Chrome, Edge, and Samsung Internet — but not Safari. Safari 17.4+ added partial Background Sync support, but the reliable fallback remains: detect availability with `'SyncManager' in window` and fall back to an online event listener:

```js
window.addEventListener('online', async () => {
  await flushSyncQueue(); // inline flush for Safari
});
```

IndexedDB is fully supported across all modern browsers. The `idb` library smooths over the few remaining quirks.

---

## Wrapping Up

Offline-first is an architecture decision, not a feature toggle. The patterns in this article — cache-first for static assets, stale-while-revalidate for API reads, IndexedDB as the local source of truth, Background Sync for write flushing, and field-level conflict resolution — compose into a system that keeps users productive regardless of network conditions.

The full source is available at [github.com/chengyixu/offline-notes-demo](https://github.com/chengyixu/offline-notes-demo). Start with the Workbox + Vite setup, add the IndexedDB layer, and instrument your sync queue before you ship. Users who encounter your app in a tunnel will thank you.

---

*Wilson Xu is a software engineer focused on progressive web apps and developer tooling. He writes about frontend architecture and distributed systems.*
