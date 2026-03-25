# Prisma ORM: Advanced Patterns for Production Applications

Prisma has become the de facto ORM for TypeScript applications. Its type-safe query builder, intuitive schema language, and excellent developer experience make it a natural choice for new projects. But most tutorials stop at basic CRUD operations — `findMany`, `create`, `update`, `delete` — leaving production engineers to discover advanced patterns on their own, often at the worst possible time.

This article digs into the patterns that separate a hobby project from a production-grade application. We'll cover transactions, middleware, raw queries, pagination strategies, connection pooling, optimistic concurrency, full-text search, multi-tenancy, and testing. Every section includes working TypeScript examples you can adapt immediately.

## 1. Beyond Basic CRUD: Prisma in Production

A Prisma schema is a living document. As your application grows, so does the complexity of your data access layer. Before diving into specific patterns, let's establish a realistic schema we'll use throughout this article:

```prisma
// schema.prisma
model User {
  id        String   @id @default(cuid())
  email     String   @unique
  name      String?
  version   Int      @default(0)
  deletedAt DateTime?
  tenantId  String
  posts     Post[]
  tenant    Tenant   @relation(fields: [tenantId], references: [id])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Post {
  id        String   @id @default(cuid())
  title     String
  content   String
  published Boolean  @default(false)
  authorId  String
  tenantId  String
  version   Int      @default(0)
  deletedAt DateTime?
  searchVector Unsupported("tsvector")?
  author    User     @relation(fields: [authorId], references: [id])
  tenant    Tenant   @relation(fields: [tenantId], references: [id])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Tenant {
  id    String  @id @default(cuid())
  name  String
  users User[]
  posts Post[]
}
```

This schema introduces several fields we'll use later: `version` for optimistic concurrency, `deletedAt` for soft deletes, `tenantId` for multi-tenancy, and `searchVector` for full-text search.

## 2. Transactions: `$transaction` and Interactive Transactions

Database transactions are non-negotiable in production. When multiple writes must succeed or fail together, you need transactions. Prisma offers two approaches.

### Sequential Transactions

The simplest form passes an array of Prisma operations. All execute in a single transaction:

```typescript
const [user, post] = await prisma.$transaction([
  prisma.user.create({
    data: { email: 'alice@example.com', tenantId: 'tenant-1' },
  }),
  prisma.post.create({
    data: {
      title: 'Hello World',
      content: 'First post',
      authorId: 'user-id', // Note: this is known before transaction
      tenantId: 'tenant-1',
    },
  }),
]);
```

The limitation: you can't use the result of one operation as the input to another. For that, you need interactive transactions.

### Interactive Transactions

Interactive transactions pass a callback with a transaction client (`tx`). Inside the callback, you have full access to the Prisma API, and every operation uses the same underlying database transaction:

```typescript
const result = await prisma.$transaction(async (tx) => {
  // Create the user first
  const user = await tx.user.create({
    data: {
      email: 'bob@example.com',
      tenantId: 'tenant-1',
    },
  });

  // Use the new user's ID immediately
  const post = await tx.post.create({
    data: {
      title: 'Bob's First Post',
      content: 'Written right after account creation',
      authorId: user.id, // Use result from previous operation
      tenantId: 'tenant-1',
    },
  });

  return { user, post };
});
```

Interactive transactions also support rollback via thrown exceptions — if any awaited operation throws, Prisma rolls back the entire transaction automatically.

### Transaction Options

For long-running transactions, you can configure timeouts:

```typescript
await prisma.$transaction(
  async (tx) => {
    // Long-running operations
    await tx.post.updateMany({ data: { published: true }, where: {} });
  },
  {
    maxWait: 5000,  // Max time to wait for a connection (ms)
    timeout: 30000, // Max time for the transaction itself (ms)
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  }
);
```

Use `Serializable` isolation when correctness matters more than throughput. Use the default `ReadCommitted` for most OLTP workloads.

## 3. Middleware and Soft Deletes

Prisma middleware intercepts queries before they reach the database. This makes it ideal for cross-cutting concerns: soft deletes, audit logging, automatic timestamps, and query instrumentation.

### Implementing Soft Deletes

Rather than physically removing records, soft deletes set a `deletedAt` timestamp. Implementing this manually across every query is error-prone. Middleware centralizes the logic:

```typescript
prisma.$use(async (params, next) => {
  // Intercept delete operations and convert to updates
  if (params.action === 'delete') {
    params.action = 'update';
    params.args.data = { deletedAt: new Date() };
  }

  if (params.action === 'deleteMany') {
    params.action = 'updateMany';
    params.args.data = { deletedAt: new Date() };
  }

  return next(params);
});

// Intercept read operations to exclude soft-deleted records
prisma.$use(async (params, next) => {
  const readActions = ['findUnique', 'findFirst', 'findMany', 'count', 'aggregate'];

  if (readActions.includes(params.action)) {
    if (!params.args) params.args = {};
    if (!params.args.where) params.args.where = {};

    // Exclude soft-deleted records unless explicitly requested
    if (params.args.where.deletedAt === undefined) {
      params.args.where.deletedAt = null;
    }
  }

  return next(params);
});
```

Now `prisma.user.delete({ where: { id } })` sets `deletedAt` instead of running `DELETE FROM`. And every `findMany` automatically excludes deleted records.

### Audit Logging Middleware

```typescript
prisma.$use(async (params, next) => {
  const before = Date.now();
  const result = await next(params);
  const after = Date.now();

  if (process.env.NODE_ENV === 'production') {
    auditLogger.log({
      model: params.model,
      action: params.action,
      duration: after - before,
      timestamp: new Date().toISOString(),
    });
  }

  return result;
});
```

### Caution: Middleware Order Matters

Middleware runs in registration order. If your soft-delete write middleware runs after your soft-delete read middleware, a `deleteMany` might not get filtered properly. Register write interception before read filtering.

Also note: `$use` is deprecated in Prisma 5 in favor of Prisma Client extensions. The extension API is more composable and type-safe:

```typescript
const softDeleteExtension = Prisma.defineExtension({
  query: {
    user: {
      async delete({ args, query }) {
        return query({ ...args, data: { deletedAt: new Date() } });
      },
    },
  },
});

const extendedPrisma = prisma.$extends(softDeleteExtension);
```

## 4. Raw Queries with `$queryRaw` and `$executeRaw`

Sometimes Prisma's query builder can't express what you need. Raw SQL escapes the abstraction layer — but only when you need it.

### `$queryRaw` for SELECT

Use `$queryRaw` to return rows. Always use tagged template literals (not string interpolation) to prevent SQL injection:

```typescript
// SAFE: Tagged template literal - Prisma parameterizes automatically
const users = await prisma.$queryRaw<User[]>`
  SELECT * FROM "User"
  WHERE "tenantId" = ${tenantId}
    AND "createdAt" > ${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)}
  ORDER BY "createdAt" DESC
  LIMIT 100
`;

// DANGEROUS: Never do this
const tenantIdInput = req.params.tenantId; // Could be malicious
const unsafe = await prisma.$queryRawUnsafe(
  `SELECT * FROM "User" WHERE "tenantId" = '${tenantIdInput}'` // SQL injection!
);
```

Note that `$queryRaw` returns `unknown[]` by default. Providing the generic type parameter gives you TypeScript types, but Prisma doesn't validate them at runtime — you're asserting the shape.

### `$executeRaw` for Mutations

For `INSERT`, `UPDATE`, `DELETE` statements that don't return rows:

```typescript
const affectedRows = await prisma.$executeRaw`
  UPDATE "Post"
  SET "searchVector" = to_tsvector('english', title || ' ' || content)
  WHERE "tenantId" = ${tenantId}
    AND "searchVector" IS NULL
`;

console.log(`Updated search vectors for ${affectedRows} posts`);
```

### Combining Raw with Prisma

Raw queries integrate naturally with transactions:

```typescript
await prisma.$transaction(async (tx) => {
  // Complex analytics query via raw SQL
  const stats = await tx.$queryRaw<{ count: bigint; avgLength: number }[]>`
    SELECT COUNT(*) as count, AVG(LENGTH(content)) as "avgLength"
    FROM "Post"
    WHERE "tenantId" = ${tenantId}
      AND "published" = true
  `;

  // Standard Prisma operation
  await tx.tenant.update({
    where: { id: tenantId },
    data: { lastAnalyzedAt: new Date() },
  });

  return stats[0];
});
```

One gotcha: `COUNT(*)` in PostgreSQL returns a `BigInt`, not a `number`. Use `Number(stats[0].count)` to convert.

## 5. Pagination Patterns: Cursor vs Offset

Pagination is where many applications silently break under load. Understanding the tradeoffs between cursor and offset pagination is essential.

### Offset Pagination

Classic `LIMIT / OFFSET` is intuitive and supports random access (jump to page 5), but it degrades at scale:

```typescript
async function getPostsOffset(page: number, pageSize: number = 20) {
  const [posts, total] = await prisma.$transaction([
    prisma.post.findMany({
      skip: page * pageSize,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
      where: { published: true, deletedAt: null },
    }),
    prisma.post.count({
      where: { published: true, deletedAt: null },
    }),
  ]);

  return {
    posts,
    total,
    pages: Math.ceil(total / pageSize),
    page,
  };
}
```

The problem: `OFFSET 10000` forces the database to scan and discard 10,000 rows before returning results. On a table with millions of rows, this causes noticeable latency.

### Cursor Pagination

Cursor-based pagination uses a pointer to the last seen record. The database can use an index to jump directly to the right position:

```typescript
async function getPostsCursor(cursor?: string, pageSize: number = 20) {
  const posts = await prisma.post.findMany({
    take: pageSize + 1, // Take one extra to determine if there's a next page
    cursor: cursor ? { id: cursor } : undefined,
    skip: cursor ? 1 : 0, // Skip the cursor record itself
    orderBy: { createdAt: 'desc' },
    where: { published: true, deletedAt: null },
  });

  const hasNextPage = posts.length > pageSize;
  const items = hasNextPage ? posts.slice(0, -1) : posts;
  const nextCursor = hasNextPage ? items[items.length - 1].id : undefined;

  return { items, nextCursor, hasNextPage };
}

// Usage
const page1 = await getPostsCursor();
const page2 = await getPostsCursor(page1.nextCursor);
```

Cursor pagination is consistent under concurrent inserts (no "missing" or "duplicate" records as pages shift) and performs uniformly regardless of how deep into the dataset you are.

**When to use which:**
- Use offset for admin dashboards, reporting, or anywhere users need random page access
- Use cursor for infinite scroll, feeds, or any high-traffic list endpoint

## 6. Prisma with Connection Pooling (PgBouncer and Prisma Accelerate)

Serverless functions create a new database connection on every invocation. PostgreSQL has a hard limit on concurrent connections (typically 100 for a managed instance). Without pooling, you'll exhaust connections under moderate load.

### PgBouncer Configuration

When using PgBouncer in transaction mode, Prisma needs to know not to rely on server-side prepared statements (they don't persist across PgBouncer's connection reuse):

```
# .env
DATABASE_URL="postgresql://user:password@pgbouncer-host:6432/mydb?pgbouncer=true&connection_limit=1&pool_timeout=20"
```

The `pgbouncer=true` flag tells Prisma to disable prepared statements. `connection_limit=1` ensures each Prisma instance holds only one connection — PgBouncer handles the pooling.

### Prisma Accelerate

Prisma Accelerate is a managed connection pooler with an edge cache layer. Configuration is minimal — swap your `DATABASE_URL` for an Accelerate URL:

```typescript
import { PrismaClient } from '@prisma/client';
import { withAccelerate } from '@prisma/extension-accelerate';

const prisma = new PrismaClient().$extends(withAccelerate());

// Cache query results for 60 seconds
const posts = await prisma.post.findMany({
  where: { published: true },
  cacheStrategy: {
    ttl: 60,
    swr: 30, // Stale-while-revalidate
  },
});
```

The `swr` (stale-while-revalidate) option returns cached data immediately while refreshing in the background — great for feeds where slight staleness is acceptable.

### Connection Management in Serverless

In Next.js or Vercel Functions, instantiate Prisma at module level with a global guard to prevent connection exhaustion during hot reloads:

```typescript
// lib/prisma.ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
```

## 7. Optimistic Concurrency and Version Fields

Lost updates are a subtle production bug: two users read the same record, both modify it, and the second write silently overwrites the first. Optimistic concurrency control detects this conflict without locking.

The pattern uses a `version` field. Every update increments the version and checks that the version hasn't changed since the record was read:

```typescript
async function updatePostOptimistic(
  postId: string,
  expectedVersion: number,
  data: Partial<Post>
) {
  try {
    const updated = await prisma.post.update({
      where: {
        id: postId,
        version: expectedVersion, // Conflict detection
      },
      data: {
        ...data,
        version: { increment: 1 }, // Atomically increment
      },
    });
    return { success: true, post: updated };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025' // Record not found (version mismatch)
    ) {
      return { success: false, reason: 'conflict' };
    }
    throw error;
  }
}

// Usage at the API layer
app.put('/posts/:id', async (req, res) => {
  const { version, ...data } = req.body;
  const result = await updatePostOptimistic(req.params.id, version, data);

  if (!result.success) {
    return res.status(409).json({
      error: 'Conflict: the record was modified by another request. Please refresh and retry.',
    });
  }

  res.json(result.post);
});
```

When `version` doesn't match, Prisma's `update` finds zero rows and throws `P2025`. The caller receives a 409 Conflict and can re-fetch the current state before retrying.

## 8. Full-Text Search with Prisma

Prisma has native full-text search support for PostgreSQL and MySQL, plus the ability to use raw SQL for advanced search features.

### Prisma's Native Search (Preview Feature)

Enable it in your schema:

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["fullTextSearch"]
}
```

Then use the `search` filter:

```typescript
const posts = await prisma.post.findMany({
  where: {
    content: { search: 'typescript & orm' },
  },
  orderBy: {
    _relevance: {
      fields: ['title', 'content'],
      search: 'typescript orm',
      sort: 'desc',
    },
  },
});
```

### PostgreSQL tsvector for Production Search

For more control, maintain a `tsvector` column with a trigger and query it via raw SQL:

```sql
-- Migration: add search vector and trigger
ALTER TABLE "Post" ADD COLUMN "searchVector" tsvector;

CREATE INDEX post_search_idx ON "Post" USING GIN ("searchVector");

CREATE OR REPLACE FUNCTION update_post_search_vector()
RETURNS TRIGGER AS $$
BEGIN
  NEW."searchVector" := to_tsvector('english',
    coalesce(NEW.title, '') || ' ' ||
    coalesce(NEW.content, '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER post_search_vector_update
BEFORE INSERT OR UPDATE ON "Post"
FOR EACH ROW EXECUTE FUNCTION update_post_search_vector();
```

Query it from Prisma:

```typescript
async function searchPosts(query: string, tenantId: string) {
  // Sanitize and format as tsquery
  const tsQuery = query
    .trim()
    .split(/\s+/)
    .map(term => term.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean)
    .join(' & ');

  return prisma.$queryRaw<Post[]>`
    SELECT *, ts_rank("searchVector", to_tsquery('english', ${tsQuery})) as rank
    FROM "Post"
    WHERE "tenantId" = ${tenantId}
      AND "searchVector" @@ to_tsquery('english', ${tsQuery})
      AND "deletedAt" IS NULL
    ORDER BY rank DESC
    LIMIT 20
  `;
}
```

This approach gives you ranked results, phrase search, and language stemming — things the ORM layer can't abstract cleanly.

## 9. Multi-Tenancy Patterns

Multi-tenant applications serve multiple customers from a single deployment. Prisma supports several isolation models.

### Row-Level Tenancy (Shared Tables)

The simplest approach: every table has a `tenantId` column, and every query filters by it. The risk is forgetting the filter on a single query and leaking data across tenants.

Create a tenant-scoped Prisma client using extensions:

```typescript
function getTenantClient(tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query, model, operation }) {
          // Inject tenantId into write operations
          if (['create', 'createMany'].includes(operation)) {
            args.data = Array.isArray(args.data)
              ? args.data.map((d: any) => ({ ...d, tenantId }))
              : { ...args.data, tenantId };
          }

          // Inject tenantId filter into read/update/delete operations
          if (args.where !== undefined || ['findMany', 'findFirst', 'count', 'updateMany', 'deleteMany'].includes(operation)) {
            args.where = { ...args.where, tenantId };
          }

          return query(args);
        },
      },
    },
  });
}

// Usage — tenantId is injected automatically
const tenantPrisma = getTenantClient(req.user.tenantId);
const posts = await tenantPrisma.post.findMany(); // Always filtered to tenant
```

### Schema-Level Tenancy (PostgreSQL)

For stronger isolation, give each tenant their own PostgreSQL schema. This requires dynamic schema switching per request:

```typescript
async function withTenantSchema<T>(
  tenantSlug: string,
  fn: (client: PrismaClient) => Promise<T>
): Promise<T> {
  const schemaName = `tenant_${tenantSlug}`;

  // Set search_path for this connection
  await prisma.$executeRawUnsafe(`SET search_path TO "${schemaName}", public`);

  try {
    return await fn(prisma);
  } finally {
    await prisma.$executeRaw`SET search_path TO public`;
  }
}

// Usage
const result = await withTenantSchema('acme', async (client) => {
  return client.post.findMany({ where: { published: true } });
});
```

Schema-level isolation has a higher operational overhead (separate migrations per tenant) but prevents any possibility of row-level data leakage.

## 10. Testing with Prisma: Test Databases and Seeding

Testing database code is non-negotiable. Untested data access logic is where subtle bugs live the longest.

### Test Database Setup

Use a separate database per test suite, or use transactions to roll back after each test:

```typescript
// tests/setup.ts
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';

let prisma: PrismaClient;

beforeAll(async () => {
  // Use a test-specific database URL
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

  // Run migrations on the test database
  execSync('npx prisma migrate deploy', { env: process.env });

  prisma = new PrismaClient();
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Roll back each test using a transaction
beforeEach(async () => {
  // Begin a transaction that we'll never commit
  await prisma.$executeRaw`BEGIN`;
});

afterEach(async () => {
  // Roll back all changes from this test
  await prisma.$executeRaw`ROLLBACK`;
});
```

### Seeding Test Data

Create a typed seed factory for consistent test data:

```typescript
// tests/factories.ts
import { PrismaClient, Prisma } from '@prisma/client';
import { faker } from '@faker-js/faker';

export function createUserFactory(prisma: PrismaClient) {
  return {
    async build(overrides: Partial<Prisma.UserCreateInput> = {}) {
      return prisma.user.create({
        data: {
          email: faker.internet.email(),
          name: faker.person.fullName(),
          tenantId: 'test-tenant',
          ...overrides,
        },
      });
    },
    async buildMany(count: number, overrides: Partial<Prisma.UserCreateInput> = {}) {
      return Promise.all(
        Array.from({ length: count }, () => this.build(overrides))
      );
    },
  };
}

export function createPostFactory(prisma: PrismaClient) {
  return {
    async build(authorId: string, overrides: Partial<Prisma.PostCreateInput> = {}) {
      return prisma.post.create({
        data: {
          title: faker.lorem.sentence(),
          content: faker.lorem.paragraphs(3),
          authorId,
          tenantId: 'test-tenant',
          ...overrides,
        },
      });
    },
  };
}
```

### Testing Transactions

Test that your transactions actually roll back on failure:

```typescript
describe('createUserWithPost', () => {
  const userFactory = createUserFactory(prisma);

  it('rolls back user creation if post creation fails', async () => {
    const invalidPostData = { title: null }; // This will fail validation

    await expect(
      prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: 'test@example.com', tenantId: 'test-tenant' },
        });
        // Force a failure
        await tx.post.create({
          data: { ...invalidPostData, authorId: user.id, tenantId: 'test-tenant' } as any,
        });
      })
    ).rejects.toThrow();

    // Verify the user was NOT created
    const user = await prisma.user.findUnique({
      where: { email: 'test@example.com' },
    });
    expect(user).toBeNull();
  });
});
```

### Using `prisma-test-environment`

For Jest, the `jest-environment-prisma` package (or a custom environment) can manage database setup/teardown automatically, including running migrations and seeding before each test file and dropping the schema afterward. This gives true test isolation without sacrificing speed.

## Putting It All Together

These patterns don't exist in isolation. A production application might use:

- **Connection pooling** to survive serverless scale
- **Soft deletes via middleware** (or extensions) for data retention compliance
- **Cursor pagination** on all high-traffic list endpoints
- **Optimistic concurrency** on any resource edited by multiple users simultaneously
- **Row-level tenancy** enforced by an extended Prisma client
- **tsvector full-text search** for user-facing search boxes
- **Transaction-isolated test databases** for reliable CI

The key insight: Prisma's abstraction layer is a starting point, not a ceiling. The query builder handles 80% of use cases elegantly. For the remaining 20% — raw SQL, complex transactions, cross-cutting concerns — Prisma provides escape hatches that integrate cleanly rather than forcing you to abandon the ORM entirely.

Mastering these patterns lets you keep the type safety and developer experience Prisma provides while meeting the correctness, performance, and isolation requirements that production demands.

---

*Wilson Xu is a full-stack engineer who writes about TypeScript, databases, and production engineering. You can find him on GitHub at @chengyixu.*
