# Migrating to Next.js 15: Breaking Changes, New Features, and Upgrade Guide

Next.js 15 landed as a significant milestone release, shipping stable Turbopack, overhauled caching defaults, async Request APIs, and deep React 19 integration. If your team is still running Next.js 14 — or even 13 — this guide covers every breaking change, every new API, and the exact steps to upgrade without breaking production.

We will work through the changes systematically: what changed and why, code examples for every new pattern, and a step-by-step upgrade checklist including the official codemods.

---

## 1. What's New in Next.js 15

Before diving into migrations, here is the headline feature list:

- **Async Request APIs** — `cookies()`, `headers()`, `params`, and `searchParams` are now asynchronous Promises.
- **Turbopack stable** — the Rust-based bundler is now production-ready for `next dev --turbopack`.
- **Caching overhaul** — `fetch` requests, `GET` route handlers, and client-side navigation are no longer cached by default.
- **React 19 support** — full compatibility with React 19's compiler, new hooks, and Actions model.
- **`unstable_after`** — run code after a response is sent without blocking the user.
- **`instrumentation.js`** — new lifecycle hooks for observability.
- **Enhanced `next/form`** — built-in prefetching and client-side navigation for HTML forms.
- **Static route indicators** — dev-mode overlays showing static vs dynamic route status.

---

## 2. Breaking Changes Overview

Next.js 15 ships two types of breaking changes: **behavioral** (things that silently change at runtime) and **API** (things that throw errors if you don't update your code).

### Behavioral Changes

| Area | Next.js 14 Default | Next.js 15 Default |
|---|---|---|
| `fetch` caching | Cached (`force-cache`) | Not cached (`no-store`) |
| `GET` route handlers | Cached | Not cached |
| Client-side navigation | Cached for 30 seconds | Not cached by default |
| `params` and `searchParams` in layouts/pages | Synchronous | Asynchronous (Promise) |
| `cookies()` and `headers()` | Synchronous | Asynchronous (Promise) |

### API Changes

- `cookies()`, `headers()`, `draftMode()` must be `await`-ed
- `params` and `searchParams` props in pages and layouts must be `await`-ed
- `ReactDOM.preload`, `ReactDOM.preinit` type signatures updated
- Minimum React version bumped to 19 (RC or stable)
- Minimum Node.js version bumped to 18.18.0

---

## 3. Async/Await in Layouts, Pages, and Route Handlers

This is the most pervasive change. In Next.js 14, `cookies()` and `headers()` were synchronous:

```typescript
// Next.js 14 — synchronous, works fine
import { cookies, headers } from 'next/headers';

export default function Page() {
  const cookieStore = cookies();
  const token = cookieStore.get('token');
  const host = headers().get('host');

  return <div>Token: {token?.value}</div>;
}
```

In Next.js 15, these functions return Promises. The component must be `async`:

```typescript
// Next.js 15 — async required
import { cookies, headers } from 'next/headers';

export default async function Page() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token');

  const headersList = await headers();
  const host = headersList.get('host');

  return <div>Token: {token?.value}</div>;
}
```

### Dynamic Params Are Also Async

In Next.js 14, `params` and `searchParams` arrived as plain objects:

```typescript
// Next.js 14
interface Props {
  params: { slug: string };
  searchParams: { page: string };
}

export default function BlogPost({ params, searchParams }: Props) {
  const { slug } = params;           // synchronous
  const page = searchParams.page;    // synchronous
  return <Article slug={slug} page={Number(page)} />;
}
```

In Next.js 15, both are Promises:

```typescript
// Next.js 15
interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

export default async function BlogPost({ params, searchParams }: Props) {
  const { slug } = await params;
  const { page = '1' } = await searchParams;
  return <Article slug={slug} page={Number(page)} />;
}
```

### Route Handlers

The same pattern applies to route handlers:

```typescript
// app/api/user/[id]/route.ts — Next.js 15
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const session = cookieStore.get('session');

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = await fetchUser(id);
  return NextResponse.json(user);
}
```

### The Codemod

The Next.js team ships a codemod that handles most of these conversions automatically:

```bash
npx @next/codemod@canary next-async-request-api .
```

Run it against your entire project before manually reviewing edge cases.

---

## 4. Caching Changes: Fetch No Longer Cached by Default

This is the behavioral change most likely to surprise teams on upgrade. In Next.js 14, a bare `fetch` call inside a Server Component was implicitly cached:

```typescript
// Next.js 14 — this response was cached indefinitely
async function ProductList() {
  const res = await fetch('https://api.example.com/products');
  const products = await res.json();
  return <ul>{products.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}
```

In Next.js 15, the same call fetches fresh data on every request (equivalent to `cache: 'no-store'`).

**To restore the old behavior explicitly:**

```typescript
// Opt into caching — Next.js 15
async function ProductList() {
  const res = await fetch('https://api.example.com/products', {
    cache: 'force-cache',       // explicit opt-in
  });
  const products = await res.json();
  return <ul>{products.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}
```

**For time-based revalidation:**

```typescript
async function ProductList() {
  const res = await fetch('https://api.example.com/products', {
    next: { revalidate: 3600 }, // revalidate every hour
  });
  const products = await res.json();
  return <ul>{products.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}
```

### GET Route Handlers Also Changed

```typescript
// app/api/products/route.ts

// Next.js 14 — GET was cached by default, required force-dynamic to opt out
// Next.js 15 — GET is dynamic by default, requires explicit opting into caching

export const dynamic = 'force-static'; // opt into static/cached behavior

export async function GET() {
  const products = await db.product.findMany();
  return Response.json(products);
}
```

### Client-Side Router Cache

The default client-side router cache TTL changed:

- **Next.js 14**: Page segments were cached for 30 seconds (dynamic) or 5 minutes (static)
- **Next.js 15**: Dynamic page cache duration drops to 0 by default

To restore the old behavior, set it in `next.config.ts`:

```typescript
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    staleTimes: {
      dynamic: 30,   // seconds — restore old 30s TTL
      static: 180,   // seconds
    },
  },
};

export default nextConfig;
```

---

## 5. React 19 Compatibility

Next.js 15 requires React 19 (stable or RC). This brings several improvements directly into your app:

### The `use` Hook

`use(promise)` lets you consume a Promise inside a Client Component, suspending while it resolves:

```typescript
'use client';

import { use, Suspense } from 'react';

interface User {
  id: string;
  name: string;
  email: string;
}

function UserProfile({ userPromise }: { userPromise: Promise<User> }) {
  const user = use(userPromise); // suspends until resolved
  return <div>{user.name} — {user.email}</div>;
}

export default function Page() {
  const userPromise = fetchCurrentUser(); // starts immediately

  return (
    <Suspense fallback={<div>Loading...</div>}>
      <UserProfile userPromise={userPromise} />
    </Suspense>
  );
}
```

### Actions and `useActionState`

React 19 formalizes Server Actions into a full Actions model. The new `useActionState` hook replaces `useFormState`:

```typescript
'use client';

import { useActionState } from 'react';
import { submitContact } from '@/app/actions';

interface FormState {
  success: boolean;
  message: string;
}

const initialState: FormState = { success: false, message: '' };

export function ContactForm() {
  const [state, formAction, isPending] = useActionState(
    submitContact,
    initialState
  );

  return (
    <form action={formAction}>
      <input name="email" type="email" required />
      <textarea name="message" required />
      <button type="submit" disabled={isPending}>
        {isPending ? 'Sending...' : 'Send'}
      </button>
      {state.message && (
        <p className={state.success ? 'text-green-600' : 'text-red-600'}>
          {state.message}
        </p>
      )}
    </form>
  );
}
```

### `useOptimistic` for Instant UI Updates

```typescript
'use client';

import { useOptimistic, useTransition } from 'react';
import { toggleLike } from '@/app/actions';

export function LikeButton({ postId, initialLikes }: { postId: string; initialLikes: number }) {
  const [optimisticLikes, addOptimisticLike] = useOptimistic(
    initialLikes,
    (current: number, delta: number) => current + delta
  );
  const [isPending, startTransition] = useTransition();

  const handleLike = () => {
    startTransition(async () => {
      addOptimisticLike(1);       // instant UI update
      await toggleLike(postId);   // async server action
    });
  };

  return (
    <button onClick={handleLike} disabled={isPending}>
      {optimisticLikes} likes
    </button>
  );
}
```

---

## 6. Turbopack in Development

Turbopack is now stable for local development. The build time improvements are significant: Vercel reports 76.7% faster cold starts and 96.3% faster HMR updates compared to webpack.

```bash
# Enable Turbopack for local dev
next dev --turbopack
```

Or set it as the default in `package.json`:

```json
{
  "scripts": {
    "dev": "next dev --turbopack",
    "build": "next build",
    "start": "next start"
  }
}
```

Note: `next build` still uses webpack in Next.js 15. Turbopack for production builds is not yet stable. If you use custom webpack plugins or loaders, check compatibility at [nextjs.org/docs/app/api-reference/turbopack](https://nextjs.org/docs/app/api-reference/turbopack).

### Turbopack Configuration

```typescript
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    turbo: {
      resolveAlias: {
        // Map CommonJS modules to ESM equivalents
        'lodash': 'lodash-es',
      },
      resolveExtensions: ['.mdx', '.tsx', '.ts', '.jsx', '.js'],
    },
  },
};

export default nextConfig;
```

---

## 7. The `unstable_after` API

`unstable_after` lets you schedule work to run after the response has been sent to the client. This is ideal for logging, analytics, and cache warming — work that should not make the user wait.

```typescript
// app/api/checkout/route.ts
import { unstable_after as after } from 'next/server';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const order = await createOrder(body);

  // Response is sent immediately
  // The after() callback runs after the response streams to the client
  after(async () => {
    await Promise.all([
      sendOrderConfirmationEmail(order),
      updateInventory(order.items),
      logAnalyticsEvent('order_created', { orderId: order.id }),
    ]);
  });

  return NextResponse.json({ orderId: order.id }, { status: 201 });
}
```

You can also use `after` in Server Components:

```typescript
// app/dashboard/page.tsx
import { unstable_after as after } from 'next/server';

export default async function Dashboard() {
  const data = await fetchDashboardData();

  after(() => {
    logPageView('/dashboard', { userId: data.userId });
  });

  return <DashboardUI data={data} />;
}
```

Enable it in `next.config.ts`:

```typescript
const nextConfig: NextConfig = {
  experimental: {
    after: true,
  },
};
```

---

## 8. `instrumentation.js` for Observability

The `instrumentation.js` (or `.ts`) file at the project root provides lifecycle hooks for integrating observability tools — OpenTelemetry, Datadog, Sentry — at the framework level.

```typescript
// instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Only runs in Node.js runtime (not Edge)
    const { NodeSDK } = await import('@opentelemetry/sdk-node');
    const { getNodeAutoInstrumentations } = await import(
      '@opentelemetry/auto-instrumentations-node'
    );
    const { OTLPTraceExporter } = await import(
      '@opentelemetry/exporter-trace-otlp-http'
    );

    const sdk = new NodeSDK({
      traceExporter: new OTLPTraceExporter({
        url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
      }),
      instrumentations: [getNodeAutoInstrumentations()],
    });

    sdk.start();
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    // Edge-compatible instrumentation
    await import('./lib/edge-monitoring');
  }
}

// New in Next.js 15: onRequestError hook
export async function onRequestError(
  error: Error,
  request: { path: string; method: string },
  context: { routeType: string }
) {
  await captureException(error, {
    extra: {
      path: request.path,
      method: request.method,
      routeType: context.routeType,
    },
  });
}
```

The `onRequestError` hook is new in Next.js 15. It fires for every unhandled server-side error, making it straightforward to capture errors in Sentry or any custom error tracking service without wrapping every handler individually.

Enable instrumentation in `next.config.ts`:

```typescript
const nextConfig: NextConfig = {
  experimental: {
    instrumentationHook: true,
  },
};
```

---

## 9. Enhanced Forms with `next/form`

The new `<Form>` component from `next/form` wraps a native HTML `<form>` and adds:

- **Prefetching** of the target page's loading UI when the form scrolls into view
- **Client-side navigation** on submit (no full page reload for same-origin actions)
- **Progressive enhancement** (falls back to native form submission without JavaScript)

```typescript
// app/search/page.tsx
import Form from 'next/form';

export default function SearchPage() {
  return (
    <div>
      <h1>Search Products</h1>
      {/*
        next/form prefetches /search-results loading UI.
        On submit, navigates client-side and updates URL.
        Falls back to full form submit without JS.
      */}
      <Form action="/search-results">
        <input
          name="q"
          type="search"
          placeholder="Search..."
          autoComplete="off"
        />
        <select name="category">
          <option value="">All Categories</option>
          <option value="electronics">Electronics</option>
          <option value="clothing">Clothing</option>
        </select>
        <button type="submit">Search</button>
      </Form>
    </div>
  );
}

// app/search-results/page.tsx
interface Props {
  searchParams: Promise<{ q?: string; category?: string }>;
}

export default async function SearchResultsPage({ searchParams }: Props) {
  const { q = '', category = '' } = await searchParams;
  const results = await searchProducts({ query: q, category });

  return (
    <div>
      <h1>Results for "{q}"</h1>
      <ul>
        {results.map(item => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
    </div>
  );
}
```

For Server Action-based forms, `next/form` pairs naturally with `useActionState`:

```typescript
// app/newsletter/page.tsx
import Form from 'next/form';
import { subscribeAction } from './actions';

export default function NewsletterPage() {
  return (
    <Form action={subscribeAction}>
      <input name="email" type="email" placeholder="your@email.com" required />
      <button type="submit">Subscribe</button>
    </Form>
  );
}
```

---

## 10. Step-by-Step Upgrade Guide

### Step 1: Check Prerequisites

```bash
node --version   # must be >= 18.18.0
```

If you are on Node 16 or 17, upgrade first. Next.js 15 will refuse to start on unsupported versions.

### Step 2: Update Dependencies

```bash
npm install next@15 react@19 react-dom@19
npm install --save-dev @types/react@19 @types/react-dom@19
```

Or with pnpm/yarn:

```bash
pnpm add next@15 react@19 react-dom@19
pnpm add -D @types/react@19 @types/react-dom@19
```

### Step 3: Run the Official Codemods

Next.js ships three codemods that handle the bulk of mechanical changes:

```bash
# 1. Convert async Request APIs (cookies, headers, params, searchParams)
npx @next/codemod@canary next-async-request-api .

# 2. Upgrade React 19 patterns (useFormState → useActionState, etc.)
npx @next/codemod@canary react-19-upgrade .

# 3. Run all codemods at once (recommended)
npx @next/codemod@canary upgrade latest
```

Review every file the codemod touches. It handles about 80% of cases; complex patterns with conditional `await` may need manual attention.

### Step 4: Audit Your Fetch Cache Strategy

After upgrading, search your codebase for bare `fetch` calls in Server Components:

```bash
# Find fetch calls that may need cache: 'force-cache' added
grep -rn "await fetch(" app/ --include="*.ts" --include="*.tsx"
```

For each one, decide explicitly:

```typescript
// Dynamic data — no cache (new default, no change needed)
const res = await fetch('/api/live-prices');

// Static data — opt into caching
const res = await fetch('/api/config', { cache: 'force-cache' });

// Time-based revalidation
const res = await fetch('/api/products', { next: { revalidate: 60 } });
```

### Step 5: Update `next.config.ts`

Next.js 15 prefers `.ts` for the config file, though `.js` still works:

```typescript
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // New in 15: experimental features you may want
  experimental: {
    after: true,
    instrumentationHook: true,
    turbo: {},
  },

  // If you need to restore old router cache behavior
  // experimental: {
  //   staleTimes: { dynamic: 30, static: 180 },
  // },
};

export default nextConfig;
```

### Step 6: Update TypeScript Types for Params

The codemod handles most cases, but double-check layout and page files that pass params down to child components:

```typescript
// Before (Next.js 14)
interface LayoutProps {
  children: React.ReactNode;
  params: { locale: string };
}

export default function LocaleLayout({ children, params }: LayoutProps) {
  return <html lang={params.locale}>{children}</html>;
}

// After (Next.js 15)
interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function LocaleLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  return <html lang={locale}>{children}</html>;
}
```

### Step 7: Enable Turbopack for Dev (Optional)

```bash
# Test Turbopack in dev before committing
npx next dev --turbopack

# If stable for your project, update package.json
```

Turbopack does not support all webpack loaders yet. If you use YAML, SVG, or other custom loaders, check the compatibility list before switching the whole team.

### Step 8: Test Critical Paths

After upgrading, run through this checklist manually or with E2E tests:

- [ ] Server Components that call `cookies()` or `headers()`
- [ ] Dynamic route segments that read `params`
- [ ] Search/filter pages that read `searchParams`
- [ ] API routes that use `cookies()`, `headers()`, or route segment `params`
- [ ] Forms using Server Actions
- [ ] Pages that rely on fetch caching (these will now hit the network every render)
- [ ] Authentication middleware that reads cookies

### Handling Peer Dependency Conflicts

Some packages have not updated their peer dependency declarations for React 19 yet. Use the `--legacy-peer-deps` flag as a temporary workaround:

```bash
npm install --legacy-peer-deps
```

Or pin individual packages:

```bash
npm install react-some-package@latest --legacy-peer-deps
```

---

## Common Upgrade Pitfalls

**1. Missing `await` on `cookies()` inside Client Components**

`cookies()` can only be used in Server Components. If you find yourself wanting it in a Client Component, pass the value down as a prop from a parent Server Component instead.

**2. Forgetting `async` on a layout that uses `params`**

TypeScript will catch this at compile time once you update the types. Make sure `tsc --noEmit` passes before deploying.

**3. Stale Data After Caching Audit**

After removing implicit caching, some teams notice API call volume spikes. Use `revalidate` or `force-cache` surgically rather than restoring old defaults globally.

**4. Turbopack Breaks CSS Modules or PostCSS**

Turbopack has its own PostCSS pipeline. If your `postcss.config.js` uses plugins not yet supported by Turbopack, fall back to webpack for dev:

```bash
next dev  # webpack (fallback)
```

---

## Summary

Next.js 15 is a framework reset in the right direction. The async Request APIs eliminate subtle timing bugs. The caching overhaul makes data freshness explicit and predictable. Stable Turbopack meaningfully improves the daily developer experience. React 19 integration brings Actions, `use()`, and optimistic updates into first-class territory.

The migration surface is real but manageable. The codemods cover most of the mechanical work. The areas that require careful human review — cache strategy, `params` typing, instrumentation hooks — are also the areas where the new APIs give you more control than you had before.

Start with a feature branch, run `npx @next/codemod@canary upgrade latest`, audit your fetch calls, and run your E2E suite. Most applications can complete the upgrade in a day.

---

*Wilson Xu is a full-stack engineer specializing in React and Node.js infrastructure. He writes about performance, developer tooling, and modern web architecture.*
