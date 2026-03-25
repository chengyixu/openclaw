# Zod in Practice: Runtime Type Validation for TypeScript APIs

TypeScript gives you compile-time safety, but that safety vanishes the moment data crosses a network boundary. When a user submits a form, an external API returns JSON, or environment variables are read at startup, TypeScript can't help you — because those values arrive as `unknown` or `any` at runtime. That gap is exactly where Zod lives.

Zod is a TypeScript-first schema declaration and validation library that validates data at runtime and infers static types automatically. In this guide, we'll walk through practical Zod patterns that production APIs actually need: request validation, env var validation, custom validators, transformation pipelines, and integration with Express, Fastify, and tRPC.

## Why Runtime Validation Matters

Consider this deceptively dangerous code:

```typescript
interface User {
  id: number;
  email: string;
  role: "admin" | "user";
}

app.post("/users", async (req, res) => {
  const body = req.body as User; // TypeScript is happy. Runtime is not.
  await db.createUser(body);
});
```

TypeScript happily accepts the cast, but `req.body` could contain `{ role: "superadmin", email: null }`. With Zod, you validate first:

```typescript
import { z } from "zod";

const CreateUserSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "user"]),
});

app.post("/users", async (req, res) => {
  const result = CreateUserSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ errors: result.error.flatten() });
  }
  await db.createUser(result.data); // result.data is fully typed
});
```

Now `result.data` is typed as `{ email: string; role: "admin" | "user" }` with no manual annotation needed.

## Schema Definition: The Building Blocks

Zod's primitives map directly to TypeScript types:

```typescript
import { z } from "zod";

// Primitives
const nameSchema = z.string().min(1).max(100);
const ageSchema = z.number().int().positive().max(120);
const activeSchema = z.boolean();
const createdAtSchema = z.date();

// Literals and enums
const statusSchema = z.enum(["pending", "active", "archived"]);
const roleSchema = z.literal("admin");

// Objects
const addressSchema = z.object({
  street: z.string(),
  city: z.string(),
  country: z.string().length(2), // ISO country code
  postalCode: z.string().regex(/^[A-Z0-9\s-]{3,10}$/),
});

// Arrays and records
const tagsSchema = z.array(z.string()).min(1).max(10);
const metadataSchema = z.record(z.string(), z.unknown());

// Optional, nullable, and default values
const bioSchema = z.string().optional();           // string | undefined
const avatarSchema = z.string().nullable();        // string | null
const limitSchema = z.number().default(20);        // number, defaults to 20
```

### Composing Schemas

Real-world schemas are composed from smaller ones:

```typescript
const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email().toLowerCase(), // transforms to lowercase
  name: z.string().min(1).trim(),
  age: z.number().int().min(0).max(120).optional(),
  address: addressSchema.optional(),
  tags: tagsSchema.default([]),
  role: statusSchema,
  createdAt: z.coerce.date(), // coerces string to Date
});

type User = z.infer<typeof UserSchema>; // TypeScript type derived from schema
```

`z.infer<typeof UserSchema>` is the key pattern: you define the schema once, and get both runtime validation and a TypeScript type automatically. No duplication.

## `parse` vs `safeParse`: Choosing Your Error Strategy

Zod provides two validation modes with different error-handling philosophies.

### `parse`: Throw on Failure

```typescript
try {
  const user = UserSchema.parse(unknownData);
  // user is typed as User
} catch (err) {
  if (err instanceof z.ZodError) {
    console.error(err.issues); // array of validation failures
  }
}
```

Use `parse` in contexts where validation failure is truly exceptional — like reading a config file that must be correct to start the application.

### `safeParse`: Return Result Object

```typescript
const result = UserSchema.safeParse(unknownData);

if (!result.success) {
  // result.error is a ZodError
  const formatted = result.error.format();
  const flat = result.error.flatten();
  return { error: flat };
}

// result.data is typed as User
const user = result.data;
```

`safeParse` follows the result pattern — it never throws. Use it everywhere you handle user input. The `.flatten()` method gives you a clean `{ fieldErrors, formErrors }` structure perfect for API responses.

### Async Validation

For validations that require database lookups:

```typescript
const UniqueEmailSchema = z.string().email().refine(
  async (email) => {
    const existing = await db.users.findByEmail(email);
    return !existing;
  },
  { message: "Email already registered" }
);

const result = await UniqueEmailSchema.safeParseAsync(email);
```

## Custom Validators with `.refine` and `.superRefine`

### `.refine`: Single Field Validation

```typescript
const PasswordSchema = z.string()
  .min(8)
  .refine(
    (val) => /[A-Z]/.test(val),
    { message: "Must contain at least one uppercase letter" }
  )
  .refine(
    (val) => /[0-9]/.test(val),
    { message: "Must contain at least one number" }
  );
```

### `.superRefine`: Cross-Field Validation

When validation depends on multiple fields, `.superRefine` gives you access to the whole object and lets you attach errors to specific paths:

```typescript
const PasswordChangeSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string().min(8),
  confirmPassword: z.string(),
}).superRefine((data, ctx) => {
  if (data.newPassword !== data.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["confirmPassword"],
      message: "Passwords don't match",
    });
  }
  if (data.currentPassword === data.newPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["newPassword"],
      message: "New password must differ from current password",
    });
  }
});
```

### Discriminated Unions

For request bodies that vary by type:

```typescript
const PaymentSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("card"),
    cardNumber: z.string().length(16),
    expiry: z.string().regex(/^\d{2}\/\d{2}$/),
    cvv: z.string().length(3),
  }),
  z.object({
    method: z.literal("paypal"),
    email: z.string().email(),
  }),
  z.object({
    method: z.literal("crypto"),
    walletAddress: z.string().min(26),
    currency: z.enum(["BTC", "ETH", "USDC"]),
  }),
]);

type Payment = z.infer<typeof PaymentSchema>;
// TypeScript knows exactly which fields exist based on `method`
```

## Transformations: Parse, Don't Validate

Zod schemas are transformation pipelines, not just validators. This enables "parse, don't validate" — your application code works with clean, shaped data rather than raw input.

```typescript
const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(["asc", "desc"]).default("desc"),
  q: z.string().trim().toLowerCase().optional(),
}).transform((data) => ({
  ...data,
  offset: (data.page - 1) * data.limit,
}));

// Input: { page: "2", limit: "10" } (query strings are strings)
// Output: { page: 2, limit: 10, sort: "desc", offset: 10 }
```

The `z.coerce` namespace handles the common case of query parameters arriving as strings.

### Date and ID Transformations

```typescript
const DateRangeSchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
}).refine(
  (data) => data.endDate > data.startDate,
  { message: "End date must be after start date", path: ["endDate"] }
);

const MongoIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

const UuidSchema = z.string().uuid();

// Transform string IDs to typed brand
const BrandedId = z.string().uuid().brand<"UserId">();
type UserId = z.infer<typeof BrandedId>;
```

## Environment Variable Validation

Validating `process.env` at startup is one of the highest-value uses of Zod. Without it, missing variables fail silently at runtime — often in production.

```typescript
import { z } from "zod";

const EnvSchema = z.object({
  // Server
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("0.0.0.0"),

  // Database
  DATABASE_URL: z.string().url(),
  DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),

  // Auth
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),

  // Optional integrations
  REDIS_URL: z.string().url().optional(),
  SENTRY_DSN: z.string().url().optional(),
  AWS_REGION: z.string().optional(),
  AWS_S3_BUCKET: z.string().optional(),
}).refine(
  (env) => env.NODE_ENV !== "production" || env.SENTRY_DSN !== undefined,
  { message: "SENTRY_DSN is required in production", path: ["SENTRY_DSN"] }
);

// Validate once at startup — fail fast with a clear error
const parseResult = EnvSchema.safeParse(process.env);
if (!parseResult.success) {
  console.error("Invalid environment variables:");
  console.error(parseResult.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parseResult.data;
// env.PORT is number, env.DATABASE_URL is string — fully typed
```

Now your entire codebase imports `env` instead of `process.env`, and every access is type-safe.

## Integration with Express

The most common integration pattern is a validation middleware factory:

```typescript
import express, { Request, Response, NextFunction } from "express";
import { z, ZodSchema } from "zod";

type ValidationTarget = "body" | "query" | "params";

function validate<T extends ZodSchema>(
  schema: T,
  target: ValidationTarget = "body"
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors: result.error.flatten().fieldErrors,
      });
    }
    req[target] = result.data; // replace with parsed/transformed data
    next();
  };
}

// Schema definitions
const CreatePostSchema = z.object({
  title: z.string().min(3).max(200),
  content: z.string().min(10),
  tags: z.array(z.string()).max(5).default([]),
  published: z.boolean().default(false),
});

const PostParamsSchema = z.object({
  id: z.string().uuid(),
});

const router = express.Router();

router.post(
  "/posts",
  validate(CreatePostSchema, "body"),
  async (req: Request, res: Response) => {
    const post = req.body as z.infer<typeof CreatePostSchema>;
    // post.title, post.content, post.tags are all typed
    const created = await db.posts.create(post);
    res.status(201).json(created);
  }
);

router.get(
  "/posts/:id",
  validate(PostParamsSchema, "params"),
  async (req: Request, res: Response) => {
    const { id } = req.params as z.infer<typeof PostParamsSchema>;
    const post = await db.posts.findById(id);
    if (!post) return res.status(404).json({ error: "Not found" });
    res.json(post);
  }
);
```

## Integration with Fastify

Fastify has a built-in JSON Schema validation system, but you can swap in Zod using `fastify-type-provider-zod`:

```typescript
import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";

const app = Fastify().withTypeProvider<ZodTypeProvider>();
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

const CreateUserBody = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(8),
});

const UserResponse = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  createdAt: z.date(),
});

app.post(
  "/users",
  {
    schema: {
      body: CreateUserBody,
      response: { 201: UserResponse },
    },
  },
  async (request, reply) => {
    // request.body is fully typed as z.infer<typeof CreateUserBody>
    const user = await db.users.create(request.body);
    return reply.status(201).send(user);
  }
);
```

Fastify with Zod validates both the request body and the response shape — invalid responses are caught before they reach the client.

## Integration with tRPC

tRPC uses Zod natively as its input/output validator. The combination eliminates the API contract entirely — the same schema validates the backend and types the frontend client:

```typescript
import { initTRPC } from "@trpc/server";
import { z } from "zod";

const t = initTRPC.create();

const UserInputSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
});

const UserOutputSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  name: z.string(),
  createdAt: z.date(),
});

export const appRouter = t.router({
  users: t.router({
    create: t.procedure
      .input(UserInputSchema)
      .output(UserOutputSchema)
      .mutation(async ({ input }) => {
        // input is typed as { email: string; name: string }
        return db.users.create(input);
      }),

    getById: t.procedure
      .input(z.object({ id: z.string().uuid() }))
      .query(async ({ input }) => {
        const user = await db.users.findById(input.id);
        if (!user) throw new TRPCError({ code: "NOT_FOUND" });
        return user;
      }),
  }),
});

export type AppRouter = typeof appRouter;
// On the client:
// const user = await trpc.users.create.mutate({ email, name });
// user.id, user.createdAt — fully typed, no manual annotation
```

## Error Handling Patterns

### Structured Error Responses

```typescript
function formatZodError(error: z.ZodError): Record<string, string[]> {
  return error.flatten().fieldErrors as Record<string, string[]>;
}

// HTTP 400 response shape
interface ValidationErrorResponse {
  status: "validation_error";
  message: string;
  fields: Record<string, string[]>;
}

function toValidationError(error: z.ZodError): ValidationErrorResponse {
  return {
    status: "validation_error",
    message: "Request validation failed",
    fields: formatZodError(error),
  };
}
```

### Global Error Handler (Express)

```typescript
import { ZodError } from "zod";

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof ZodError) {
    return res.status(400).json(toValidationError(err));
  }
  // other error types...
  next(err);
});
```

### Error Messages with Context

```typescript
const ProductSchema = z.object({
  price: z.number({ invalid_type_error: "Price must be a number" })
    .positive({ message: "Price must be greater than 0" })
    .max(999999, { message: "Price cannot exceed $999,999" }),
  sku: z.string()
    .min(3, { message: "SKU must be at least 3 characters" })
    .regex(/^[A-Z0-9-]+$/, { message: "SKU must be uppercase letters, numbers, and hyphens only" }),
});
```

## Performance Considerations

Zod schema parsing has a cost. Here's how to keep it manageable in production:

**Cache compiled schemas.** Zod schemas are created once and reused — never define schemas inside request handlers:

```typescript
// Good: defined once at module load
const BodySchema = z.object({ ... });
app.post("/", (req, res) => {
  const result = BodySchema.safeParse(req.body);
});

// Bad: new schema object on every request
app.post("/", (req, res) => {
  const result = z.object({ ... }).safeParse(req.body); // overhead per request
});
```

**Use `.strip()` to remove unknown fields (default behavior).** This is faster than `.passthrough()` which preserves extra keys. Stripping also prevents mass assignment vulnerabilities.

**Prefer `safeParse` over `parse` in hot paths.** Exception handling has overhead; `safeParse` returns a plain object.

**Benchmark with realistic payloads.** Zod 3.x parses a typical 10-field object in under 1ms. For high-throughput APIs (>10k rps), consider validating only at edge (API gateway) and trusting internal service data — or benchmarking [Typia](https://typia.io) which uses code generation for near-zero-cost validation.

```typescript
// Measure your actual overhead
const start = performance.now();
for (let i = 0; i < 10000; i++) {
  BodySchema.safeParse(samplePayload);
}
console.log(`10k parses in ${performance.now() - start}ms`);
```

On a modern machine, 10,000 parses of a 10-field schema takes ~15-30ms — 1.5-3 microseconds per parse, negligible for most APIs.

## Real-World Pattern: Form Validation Shared Between Client and Server

One of Zod's most powerful capabilities is sharing validation logic across the stack. Define schemas in a shared package that both your React frontend and Express backend import:

```typescript
// packages/shared/schemas/auth.ts
import { z } from "zod";

export const LoginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().default(false),
});

export const RegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must include an uppercase letter")
    .regex(/[0-9]/, "Must include a number"),
  confirmPassword: z.string(),
}).refine(
  (data) => data.password === data.confirmPassword,
  { message: "Passwords don't match", path: ["confirmPassword"] }
);

export type LoginInput = z.infer<typeof LoginSchema>;
export type RegisterInput = z.infer<typeof RegisterSchema>;
```

On the frontend with React Hook Form:

```typescript
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { RegisterSchema, RegisterInput } from "@shared/schemas/auth";

function RegisterForm() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(RegisterSchema),
  });

  const onSubmit = async (data: RegisterInput) => {
    await fetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} />
      {errors.email && <span>{errors.email.message}</span>}
      {/* ... */}
    </form>
  );
}
```

The same `RegisterSchema` validates on the server. Validation rules are defined exactly once.

## Conclusion

Zod brings the rigor of TypeScript's type system to runtime data, closing the gap that every TypeScript API has at its edges. The patterns covered here — from basic schema composition and `safeParse` to cross-field validation, transformation pipelines, and full Express/Fastify/tRPC integration — cover the vast majority of what production APIs need.

Start with env var validation (immediately catches misconfiguration at startup), add request body validation to your most important endpoints, and share schemas between client and server. Each step eliminates a class of runtime errors that TypeScript alone cannot catch.

The result is APIs that fail loudly with structured, actionable errors at the boundary — rather than silently corrupting data deeper in your stack.

---

*Wilson Xu is a software engineer focused on TypeScript, Node.js, and developer tooling. He writes about practical backend patterns at chengyixu@gmail.com.*
