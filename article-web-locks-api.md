# Web Locks API: Coordinating Background Work in the Browser

Every web app hits this eventually. You've got a tab open, the user switches away, and now you have multiple tabs all polling, fetching, and hammering your server simultaneously. Or you're running a Service Worker that needs to coordinate with the main thread, and both are writing to IndexedDB at the same time. Without a coordination mechanism, you're left race conditions and duplicate work.

The Web Locks API is a W3C-standard browser API that solves exactly this problem. It gives you named locks that any browsing context — main thread, Web Worker, Service Worker — can request and release. It's the browser equivalent of a mutex or semaphore, and it's been available in Chrome and Edge since 2021, with Safari adding support in 2022.

This article shows you exactly how the Web Locks API works, when to use it, and the real patterns that make it useful.

---

## The Problem: No Coordination Between Contexts

Consider a few realistic scenarios:

**Multiple tabs polling the same resource.** User has two tabs open. Both start a `setInterval` polling every 30 seconds. Now your server gets double the requests.

**Service Worker and main thread both accessing the same cache.** Your main thread is writing a user profile to the Cache API while your Service Worker is trying to read it to serve an offline request. The data is inconsistent.

**Background sync while the page is still active.** A background sync handler in a Service Worker needs to push data to the server, but the main thread is also trying to push the same data. You get duplicate writes.

Without coordination, every one of these ends in tears. You could use `BroadcastChannel` to signal between tabs, but that's fire-and-forget — you have no way to acquire exclusive access. You could use `localStorage` as a crude semaphore by writing and checking a flag, but that's racy by design. What you actually need is a proper lock.

---

## The Web Locks API at a Glance

The API is refreshingly simple. Three methods, one class.

```javascript
// Request a lock
navigator.locks.request('my-resource', async (lock) => {
  // This runs while holding the lock
  await doSomething();
  return result;
});
```

```javascript
// Request a lock with options
navigator.locks.request('my-resource', { timeout: 5000 }, async (lock) => {
  // If the lock isn't available, we wait up to 5 seconds
  await doSomething();
});
```

```javascript
// Query held locks
const locks = await navigator.locks.query();
console.log(locks.held); // [{name: 'db-write', mode: 'exclusive', clientId: '...'}]
console.log(locks.pending); // [{name: 'db-write', mode: 'exclusive'}]
```

```javascript
// Check if a lock is held (without acquiring it)
const held = await navigator.locks.query();
const dbLockHeld = held.held.some(l => l.name === 'db-write');
```

---

## Exclusive vs Shared Locks

The Web Locks API supports two modes:

**Exclusive locks** block all other requests for the same name until released. Only one context can hold an exclusive lock at a time.

**Shared locks** allow multiple shared holders simultaneously, but block any exclusive request. Use shared locks when you have multiple readers that need to coordinate, but want to block writers.

```javascript
// Exclusive lock — only one holder at a time
await navigator.locks.request('database-write', async (lock) => {
  // Mutex: no other context can hold 'database-write' while this runs
  await writeToIndexedDB();
});

// Shared lock — multiple readers can hold simultaneously
await navigator.locks.request('database-read', { mode: 'shared' }, async (lock) => {
  // Multiple contexts can read at the same time
  const data = await readFromIndexedDB();
});
```

A practical example: imagine a notes app with offline sync. Multiple tabs can read the cache simultaneously (shared locks) but any write needs exclusive access. This prevents a tab from reading stale data while another tab is mid-write.

```javascript
async function readNotes() {
  return navigator.locks.request('notes-cache', { mode: 'shared' }, async () => {
    const cache = await openNotesCache();
    return cache.matchAll();
  });
}

async function writeNote(note) {
  return navigator.locks.request('notes-cache', async () => {
    // Exclusive: blocks all reads and writes until complete
    const cache = await openNotesCache();
    await cache.put(`/notes/${note.id}`, new Response(JSON.stringify(note)));
    await syncToServer(note);
  });
}
```

---

## Handling Lock Timeouts

By default, `navigator.locks.request()` waits indefinitely for a lock. That's often fine, but sometimes you want to give up rather than queue forever. The `timeout` option lets you bail out if the lock isn't available within a deadline.

```javascript
const lock = await navigator.locks.request(
  'heavy-computation',
  { timeout: 3000 },
  async (lock) => {
    // If we get here, we have the lock within 3 seconds
    return await doHeavyComputation();
  }
);

// If the lock wasn't available within 3 seconds, lock is null
if (!lock) {
  console.warn('Could not acquire lock, skipping this round');
}
```

This is particularly useful in Service Workers, where you don't want a queued lock request to keep a Worker alive indefinitely.

```javascript
// In a Service Worker
self.addEventListener('fetch', (event) => {
  event.respondWith(
    navigator.locks.request('network-fetch', { timeout: 1000 }, async (lock) => {
      if (!lock) {
        // Couldn't get the lock — return a cached response or network error
        return caches.match(event.request) || new Response('Service Unavailable', { status: 503 });
      }
      return fetch(event.request);
    })
  );
});
```

---

## The `Lock` Object and `LockHeld` Symbol

The callback passed to `request()` receives a `Lock` object. This object has two useful properties:

```javascript
await navigator.locks.request('my-lock', (lock) => {
  console.log(lock.name);      // 'my-lock'
  console.log(lock.mode);      // 'exclusive' or 'shared'

  // The lock is automatically released when the callback returns.
  // But you can hold it across an await:
  await doSomething();

  // Or explicitly release early:
  lock.release();
});
```

The `Lock` object also has a `held` symbol that lets you check if the lock is still held:

```javascript
await navigator.locks.request('my-lock', async (lock) => {
  // Check if the lock is still held at this point
  const stillHeld = await navigator.locks.query();
  const isOurs = stillHeld.held.some(l => l.name === 'my-lock');
  console.log('Lock still held:', isHephaestus);
});
```

Most of the time you don't need these — the lock is automatically released when your async callback resolves or throws. But they become useful when you want to hand off a lock to another context or check lock state mid-execution.

---

## Real Pattern: Preventing Duplicate Network Requests Across Tabs

Here's the most practical use case. When a user opens multiple tabs of your app, each tab might independently fetch the same data on load. With Web Locks, you can coordinate so only one tab fetches and the others wait and reuse the result.

```javascript
// Shared data fetcher — only one tab fetches, others reuse
async function fetchWithDeduplication(url) {
  const cache = await caches.open('api-cache');

  // First, check if we already have a recent response cached
  const cached = await cache.match(url);
  if (cached && Date.now() - new Date(cached.headers.get('date')).getTime() < 60000) {
    return cached;
  }

  // Request the lock to deduplicate across tabs
  return navigator.locks.request(`fetch:${url}`, { timeout: 5000 }, async (lock) => {
    if (!lock) {
      // Another tab is fetching — wait and use the cache
      const response = await waitForCache(url, cache);
      return response || fetch(url);
    }

    // We got the lock — check cache one more time (another tab may have finished)
    const fresh = await cache.match(url);
    if (fresh) return fresh;

    // Fetch and cache
    const response = await fetch(url);
    if (response.ok) {
      cache.put(url, response.clone());
    }
    return response;
  });
}

async function waitForCache(url, cache, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const cached = await cache.match(url);
    if (cached) return cached;
    await new Promise(r => setTimeout(r, 100));
  }
  return null;
}
```

This pattern reduces your API calls dramatically when users open multiple tabs — a common behavior in productivity apps and dashboards.

---

## Real Pattern: Coordinating IndexedDB Access

IndexedDB transactions are self-contained — you open a transaction, do your work, and it commits automatically. But if you have a Service Worker intercepting requests and the main thread also making IndexedDB calls, you can get into situations where you're writing to an object store while a transaction on another context is trying to read a consistent snapshot.

```javascript
// In the main thread
async function saveUserProfile(profile) {
  return navigator.locks.request('user-profile', async () => {
    const db = await openDB('app', 1);
    const tx = db.transaction('profiles', 'readwrite');
    await tx.objectStore('profiles').put(profile);
    await tx.done;
  });
}

// In the Service Worker — waits for the main thread to finish writing
async function getUserProfile() {
  return navigator.locks.request('user-profile', { mode: 'shared' }, async () => {
    const db = await openDB('app', 1);
    return new Promise((resolve, reject) => {
      const tx = db.transaction('profiles', 'readonly');
      const request = tx.objectStore('profiles').get(userId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
}
```

The Service Worker's `getUserProfile()` will block until any exclusive lock on 'user-profile' is released, guaranteeing it always reads a consistent state.

---

## Detecting Lock Availability Without Acquiring

Sometimes you want to check whether a resource is currently in use without blocking. `navigator.locks.query()` gives you this:

```javascript
async function isResourceBusy(resourceName) {
  const { held, pending } = await navigator.locks.query();
  const busy = held.some(l => l.name === resourceName)
    || pending.some(l => l.name === resourceName);
  return busy;
}

// Use case: UI feedback
async function startBackgroundSync() {
  const busy = await isResourceBusy('sync');
  if (busy) {
    updateUI('Sync already in progress in another tab');
    return;
  }
  // ...
}
```

This is useful for UI — you can show users that a resource is currently locked before they take an action that would have to wait anyway.

---

## Limitations and Gotchas

The Web Locks API is not a silver bullet. A few things to know:

**Locks are not persisted across page reloads.** If a tab crashes while holding a lock, the lock is released automatically when the browsing context is destroyed. But if you need durable coordination across restarts, use IndexedDB or the File System Access API instead.

**Safari's implementation is more conservative.** Safari releases locks when a tab is backgrounded (to prevent deadlocks if the user never returns). Chrome and Edge hold locks in background tabs. Code that relies on lock persistence across backgrounding needs to account for this difference.

**No lock stealing.** Once a request is queued, it waits its turn. You can't promote a shared lock to exclusive, or preempt a waiting request.

**Debugging is not intuitive.** Lock state is invisible in DevTools (as of 2026, Chrome still has no dedicated Locks panel). Use `navigator.locks.query()` to introspect.

---

## Browser Support

Chrome/Edge: 86+ (full support since 2021)
Safari: 15.4+ (exclusive locks only initially; shared mode added later)
Firefox: Behind a flag as of early 2026; not yet stable
Node.js: Not available (no browser API), but there are polyfills for testing

For production use, always feature-detect:

```javascript
if ('locks' in navigator) {
  // Use Web Locks API
} else {
  // Fallback: BroadcastChannel + localStorage semaphore
  console.warn('Web Locks not supported — falling back');
}
```

---

## When to Use Web Locks vs Alternatives

| Scenario | Web Locks | BroadcastChannel | localStorage |
|---|---|---|---|
| Mutually exclusive access to a resource | Yes | No | Craky |
| Sharing data across tabs | No | Yes | Yes |
| Notifying other contexts of events | No | Yes | No |
| Persistent coordination | No | No | Yes |
| Coordinating IndexedDB access | Yes | Partial | No |

In practice, Web Locks and BroadcastChannel complement each other. Use Web Locks for the "who can write" problem, and BroadcastChannel for the "let me know when you're done" problem.

---

## Conclusion

The Web Locks API is a small, clean, and genuinely useful browser API that fills a gap that JavaScript developers have been working around for years. Whether you're deduplicating fetch requests across tabs, coordinating IndexedDB writes between a Service Worker and the main thread, or just making sure only one context runs a background sync at a time, the Web Locks API gives you the primitives to do it properly.

The API is minimal by design — named locks, exclusive and shared modes, and a query interface. That's it. And that's the right level of complexity for this problem.
