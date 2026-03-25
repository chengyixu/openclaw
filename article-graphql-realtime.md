# Real-Time GraphQL: Subscriptions, Live Queries, and Server-Sent Events

Real-time data is no longer a nice-to-have — it is the baseline expectation for modern web applications. Chat interfaces update without a page refresh. Dashboards stream live metrics. Collaborative editors reflect every keystroke from remote teammates. GraphQL, designed as a query language, has quietly become one of the most capable real-time transport layers available, and the ecosystem around it has matured to the point where choosing the right approach is genuinely nuanced.

This article cuts through that nuance. We will cover the three main real-time patterns available to GraphQL developers — subscriptions over WebSockets, live queries, and Server-Sent Events (SSE) — along with concrete setup examples for Apollo and urql, schema-first patterns using the Pothos builder, persisted queries for production deployments, and Redis pub/sub for horizontal scaling. By the end you will know not just how each mechanism works, but when to reach for which one.

---

## The Problem With Polling

Before exploring the alternatives, it is worth briefly understanding what everyone is trying to replace.

HTTP polling — periodically re-fetching a query — is the simplest real-time strategy and the worst one at scale. A client that polls every two seconds creates a constant stream of requests regardless of whether data has changed. With a hundred users this is acceptable; with fifty thousand concurrent users polling a leaderboard endpoint every two seconds, you have manufactured ten million requests per minute for data that might change a handful of times in that same window.

Long polling improves on this: the server holds the connection open until new data is available, then responds and immediately accepts the next held connection. It cuts unnecessary responses, but it still burns a server thread or worker per waiting client, and it provides no mechanism for the server to push multiple events over a single connection.

Both patterns treat HTTP as a request-response protocol, which is exactly what it was designed to be. Real-time data benefits from persistent, bidirectional or at least server-push connections. That is the space where WebSocket subscriptions, SSE, and live queries operate.

---

## GraphQL Subscriptions: The Standard Approach

The GraphQL specification defines subscriptions as a long-lived request that responds to events. The client sends a subscription operation; the server registers the client as a listener; when matching events occur, the server pushes incremental results over the open connection.

The canonical transport is WebSocket, specifically the `graphql-ws` protocol (which superseded the older `subscriptions-transport-ws`). WebSockets are bidirectional, which makes them a natural fit — the client can send new subscription operations over the same socket the server uses to push updates.

### Defining a Subscription in SDL

```graphql
type Subscription {
  messageAdded(channelId: ID!): Message!
  orderStatusChanged(orderId: ID!): OrderUpdate!
  metricsUpdated: SystemMetrics!
}

type Message {
  id: ID!
  body: String!
  author: User!
  createdAt: String!
}

type OrderUpdate {
  orderId: ID!
  status: OrderStatus!
  updatedAt: String!
}

enum OrderStatus {
  PENDING
  PROCESSING
  SHIPPED
  DELIVERED
  CANCELLED
}
```

### Server Implementation with graphql-ws and Node.js

```typescript
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { useServer } from 'graphql-ws/lib/use/ws';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { PubSub } from 'graphql-subscriptions';
import express from 'express';
import { createHandler } from 'graphql-http/lib/use/express';

const pubsub = new PubSub();

const typeDefs = `
  type Query { _health: String }
  type Subscription {
    messageAdded(channelId: ID!): Message!
  }
  type Message {
    id: ID!
    body: String!
    channelId: ID!
    author: String!
    createdAt: String!
  }
`;

const resolvers = {
  Query: {
    _health: () => 'ok',
  },
  Subscription: {
    messageAdded: {
      subscribe: (_: unknown, { channelId }: { channelId: string }) => {
        return pubsub.asyncIterator(`MESSAGE_ADDED:${channelId}`);
      },
      resolve: (payload: { messageAdded: unknown }) => payload.messageAdded,
    },
  },
};

const schema = makeExecutableSchema({ typeDefs, resolvers });

const app = express();
app.use('/graphql', createHandler({ schema }));

const httpServer = createServer(app);
const wsServer = new WebSocketServer({ server: httpServer, path: '/graphql' });

useServer({ schema }, wsServer);

httpServer.listen(4000, () => {
  console.log('Server running on http://localhost:4000/graphql');
});

// Publishing an event from elsewhere in your application:
export function publishMessage(channelId: string, message: object) {
  pubsub.publish(`MESSAGE_ADDED:${channelId}`, { messageAdded: message });
}
```

The `useServer` call from `graphql-ws` handles the WebSocket protocol negotiation, the subscription lifecycle, and connection cleanup. Your resolver only needs to return an async iterator — a stream of values the server will push to the client as they arrive.

---

## Apollo Client Setup for Subscriptions

On the client side, Apollo's split link pattern routes subscription operations over WebSocket while keeping queries and mutations on HTTP:

```typescript
import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  split,
} from '@apollo/client';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { createClient } from 'graphql-ws';
import { getMainDefinition } from '@apollo/client/utilities';
import { gql, useSubscription } from '@apollo/client';

// HTTP link for queries and mutations
const httpLink = new HttpLink({ uri: 'http://localhost:4000/graphql' });

// WebSocket link for subscriptions
const wsLink = new GraphQLWsLink(
  createClient({ url: 'ws://localhost:4000/graphql' })
);

// Route operations to the correct transport
const splitLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    return (
      definition.kind === 'OperationDefinition' &&
      definition.operation === 'subscription'
    );
  },
  wsLink,
  httpLink
);

export const client = new ApolloClient({
  link: splitLink,
  cache: new InMemoryCache(),
});

// React component using the subscription
const MESSAGE_ADDED = gql`
  subscription MessageAdded($channelId: ID!) {
    messageAdded(channelId: $channelId) {
      id
      body
      author
      createdAt
    }
  }
`;

function MessageFeed({ channelId }: { channelId: string }) {
  const { data, loading, error } = useSubscription(MESSAGE_ADDED, {
    variables: { channelId },
  });

  if (loading) return <p>Connecting...</p>;
  if (error) return <p>Error: {error.message}</p>;

  return <div>{data?.messageAdded.body}</div>;
}
```

For `urql`, the setup is similarly clean using the `subscriptionExchange`:

```typescript
import { createClient, defaultExchanges, subscriptionExchange } from 'urql';
import { createClient as createWsClient } from 'graphql-ws';

const wsClient = createWsClient({ url: 'ws://localhost:4000/graphql' });

const urqlClient = createClient({
  url: 'http://localhost:4000/graphql',
  exchanges: [
    ...defaultExchanges,
    subscriptionExchange({
      forwardSubscription: (request) => ({
        subscribe: (sink) => ({
          unsubscribe: wsClient.subscribe(request, sink),
        }),
      }),
    }),
  ],
});
```

---

## Server-Sent Events: The Underrated Alternative

WebSockets are bidirectional. For most real-time use cases — pushing data from server to client — that bidirectionality is overhead you do not need. Server-Sent Events are a native browser API that gives you a persistent HTTP connection over which the server can push events. They are unidirectional, but for subscriptions that is often all you need.

SSE offers several advantages over WebSockets in certain contexts:

- **HTTP/2 multiplexing**: SSE connections ride on ordinary HTTP, so they benefit from HTTP/2's connection multiplexing and work transparently through HTTP proxies and load balancers that terminate WebSockets.
- **Automatic reconnection**: The browser's `EventSource` API handles reconnection with exponential backoff natively. WebSocket reconnection logic must be implemented manually or delegated to a library.
- **Simpler infrastructure**: No WebSocket upgrade handshake, no `wss://` protocol, no proxy configuration. Just an HTTP endpoint that keeps the connection alive.
- **Native browser support**: `EventSource` is available in every modern browser without a library.

The `graphql-sse` library implements the [GraphQL over SSE specification](https://github.com/enisdenjo/graphql-sse) and integrates with existing Express or Fastify setups:

```typescript
import express from 'express';
import { createHandler } from 'graphql-sse/lib/use/express';
import { schema } from './schema';

const app = express();

// SSE endpoint for subscriptions
app.use(
  '/graphql/stream',
  createHandler({ schema })
);

// Standard HTTP endpoint for queries/mutations
app.use('/graphql', expressMiddleware(/* ... */));

app.listen(4000);
```

On the client, connect using the `graphql-sse` client library or wire it into Apollo/urql as an SSE transport:

```typescript
import { createClient } from 'graphql-sse';

const sseClient = createClient({
  url: 'http://localhost:4000/graphql/stream',
});

// Use directly
const unsubscribe = sseClient.subscribe(
  {
    query: `subscription MessageAdded($channelId: ID!) {
      messageAdded(channelId: $channelId) {
        id body author createdAt
      }
    }`,
    variables: { channelId: 'general' },
  },
  {
    next: (data) => console.log('New message:', data),
    error: (err) => console.error('Error:', err),
    complete: () => console.log('Subscription complete'),
  }
);

// Later, to unsubscribe:
unsubscribe();
```

### When to Choose SSE Over WebSockets

Prefer SSE when: your subscriptions are server-to-client only, you deploy behind infrastructure that does not support WebSocket upgrades (some corporate proxies, CDNs with strict HTTP-only policies), or you want the browser's built-in reconnection behavior without extra library code.

Prefer WebSockets when: you need bidirectional communication on the same connection, you are building collaborative editing or gaming features where clients send frequent messages, or your infrastructure fully supports WebSocket upgrades and you want a single connection type.

---

## Pothos Schema Builder for Subscription Types

Code-first schema building with Pothos (formerly GiraphQL) produces cleaner, more maintainable subscription definitions compared to writing SDL by hand. Pothos generates the SDL from TypeScript types, which means your subscriptions are type-safe end to end:

```typescript
import SchemaBuilder from '@pothos/core';
import { PubSub } from 'graphql-subscriptions';

const pubsub = new PubSub();

interface Message {
  id: string;
  body: string;
  channelId: string;
  author: string;
  createdAt: string;
}

interface SubscriptionEvents {
  messageAdded: { channelId: string; message: Message };
  metricsUpdated: { cpu: number; memory: number; timestamp: string };
}

const builder = new SchemaBuilder<{
  Subscription: SubscriptionEvents;
}>({});

const MessageType = builder.objectType('Message', {
  fields: (t) => ({
    id: t.exposeID('id'),
    body: t.exposeString('body'),
    channelId: t.exposeString('channelId'),
    author: t.exposeString('author'),
    createdAt: t.exposeString('createdAt'),
  }),
});

const MetricsType = builder.objectType('SystemMetrics', {
  fields: (t) => ({
    cpu: t.exposeFloat('cpu'),
    memory: t.exposeFloat('memory'),
    timestamp: t.exposeString('timestamp'),
  }),
});

builder.subscriptionType({
  fields: (t) => ({
    messageAdded: t.field({
      type: MessageType,
      args: {
        channelId: t.arg.id({ required: true }),
      },
      subscribe: (_root, args) =>
        pubsub.asyncIterator(`MESSAGE_ADDED:${args.channelId}`),
      resolve: (payload) => (payload as { messageAdded: Message }).messageAdded,
    }),

    metricsUpdated: t.field({
      type: MetricsType,
      subscribe: () => pubsub.asyncIterator('METRICS_UPDATED'),
      resolve: (payload) =>
        (payload as { metricsUpdated: SubscriptionEvents['metricsUpdated'] })
          .metricsUpdated,
    }),
  }),
});

export const schema = builder.toSchema();
```

Pothos's type inference catches mismatches between what your subscribe function produces and what your resolve function returns at compile time, eliminating an entire class of runtime errors that SDL-first development makes easy to introduce.

---

## Persisted Queries in Production

Persisted queries (also called automatic persisted queries, or APQ) store query strings on the server and let clients reference them by hash. Instead of sending the full subscription document on every WebSocket connection, the client sends a short SHA-256 hash. If the server has not seen that hash, the client sends the full document once; afterward, the hash alone suffices.

For subscriptions specifically, persisted queries reduce the handshake payload for new connections and prevent clients from executing arbitrary subscription operations — a meaningful security boundary in public APIs.

Apollo Server supports APQ out of the box:

```typescript
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginCachingPersisted Queries } from '@apollo/server/plugin/cachingPersistedQueries';
import { KeyvAdapter } from '@apollo/utils.keyvadapter';
import Keyv from 'keyv';
import KeyvRedis from '@keyv/redis';

const store = new KeyvAdapter(
  new Keyv({ store: new KeyvRedis('redis://localhost:6379') })
);

const server = new ApolloServer({
  schema,
  plugins: [
    ApolloServerPluginCachingPersistedQueries({ cache: store }),
  ],
});
```

On the Apollo Client side, enable APQ in the HTTP link (it does not apply to the WebSocket link, which already maintains a persistent connection):

```typescript
import { createPersistedQueryLink } from '@apollo/client/link/persisted-queries';
import { sha256 } from 'crypto-hash';

const persistedQueriesLink = createPersistedQueryLink({ sha256 });
const httpLink = new HttpLink({ uri: '/graphql' });

// Only apply to the HTTP portion; subscriptions go through wsLink directly
const authenticatedHttpLink = persistedQueriesLink.concat(httpLink);
```

For WebSocket subscriptions, you can implement a similar pattern by pre-registering subscription documents on server startup and having clients reference them by ID rather than sending SDL on each connection.

---

## Scaling With Redis Pub/Sub

The in-memory `PubSub` from `graphql-subscriptions` works perfectly for a single server process. The moment you deploy two or more instances — a common scenario with horizontal scaling, rolling deployments, or serverless architectures — in-memory pub/sub breaks: a message published on instance A never reaches subscribers connected to instance B.

Redis pub/sub solves this. Every server instance subscribes to the same Redis channel. When any instance publishes an event, Redis fans it out to all other instances, each of which delivers it to their locally connected WebSocket clients.

The `graphql-redis-subscriptions` library is a drop-in replacement for `graphql-subscriptions`:

```typescript
import { RedisPubSub } from 'graphql-redis-subscriptions';
import Redis, { type RedisOptions } from 'ioredis';

const redisOptions: RedisOptions = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379'),
  password: process.env.REDIS_PASSWORD,
  retryStrategy: (times: number) => Math.min(times * 50, 2000),
};

export const pubsub = new RedisPubSub({
  publisher: new Redis(redisOptions),
  subscriber: new Redis(redisOptions),
});

// Usage is identical to the in-memory PubSub
export async function publishMessage(channelId: string, message: object) {
  await pubsub.publish(`MESSAGE_ADDED:${channelId}`, {
    messageAdded: message,
  });
}

// In your resolver — no changes needed
const resolvers = {
  Subscription: {
    messageAdded: {
      subscribe: (_: unknown, { channelId }: { channelId: string }) =>
        pubsub.asyncIterator(`MESSAGE_ADDED:${channelId}`),
      resolve: (payload: { messageAdded: unknown }) => payload.messageAdded,
    },
  },
};
```

Note that `RedisPubSub` requires two separate Redis connections — one for publishing and one for subscribing — because the Redis pub/sub protocol does not allow a connection in subscriber mode to issue publish commands.

### Channel Namespacing Strategy

In production, namespace your Redis channels carefully. A flat `MESSAGE_ADDED` channel that receives all messages from all channels will fan out every message to every connected subscriber, wasting bandwidth and CPU on the filtering that should have happened at the Redis level.

A two-level namespace like `app:subscriptions:messages:{channelId}` scopes fan-out appropriately and lets you use Redis key patterns for monitoring:

```typescript
const CHANNEL = (channelId: string) =>
  `app:subscriptions:messages:${channelId}`;

// Publish
await pubsub.publish(CHANNEL(channelId), { messageAdded: message });

// Subscribe
pubsub.asyncIterator(CHANNEL(channelId));
```

---

## Live Queries: A Different Mental Model

Live queries are a proposed (not yet standardized) alternative to subscriptions. The key conceptual difference: a subscription is event-driven — you define what event triggers an update. A live query is data-driven — you execute a normal query, and the server re-executes it whenever the result would change.

Libraries like `@n1ru4l/socket-io-graphql-server` and `@graphql-yoga/plugin-live-query` implement live queries using the `@live` directive:

```graphql
query LiveLeaderboard @live {
  leaderboard(limit: 10) {
    rank
    player {
      id
      username
      score
    }
  }
}
```

The server executes this query, pushes the initial result, monitors for invalidating changes, and re-executes automatically. The client receives a full fresh result each time, not a delta.

Live queries simplify the client: there is no subscription document separate from the query, no manual cache merging, no event-driven resolver to write. The tradeoff is server-side: you need an efficient invalidation mechanism, and re-executing the full query on every change is more expensive than publishing a targeted event.

For most production use cases with high-frequency updates, subscriptions remain the right choice. Live queries shine for lower-frequency data where query complexity makes subscription delta logic expensive to maintain.

---

## Connection Management and Error Handling

Production subscription implementations require careful attention to connection lifecycle events that tutorial examples typically omit.

```typescript
import { useServer } from 'graphql-ws/lib/use/ws';

useServer(
  {
    schema,
    onConnect: async (ctx) => {
      // Authenticate the connection
      const token = ctx.connectionParams?.authorization as string;
      if (!token) {
        throw new Error('Unauthorized');
      }
      const user = await verifyToken(token);
      return { user }; // stored on ctx.extra
    },
    onSubscribe: async (ctx, msg) => {
      // Per-subscription authorization
      const user = (ctx.extra as { user: User }).user;
      if (!user.canSubscribeTo(msg.payload.operationName)) {
        return [{ message: 'Forbidden' }]; // returning errors cancels the subscription
      }
    },
    onComplete: (ctx, msg) => {
      console.log(`Subscription ${msg.id} completed for user ${
        (ctx.extra as { user: User }).user?.id
      }`);
    },
    onError: (ctx, msg, errors) => {
      console.error('Subscription error:', errors);
    },
  },
  wsServer
);
```

On the client, implement reconnection with backoff for the WebSocket connection, and handle the case where a subscription ends unexpectedly:

```typescript
import { createClient } from 'graphql-ws';

const client = createClient({
  url: 'ws://localhost:4000/graphql',
  connectionParams: async () => ({
    authorization: `Bearer ${await getAccessToken()}`,
  }),
  retryAttempts: Infinity,
  retryWait: async (retries) => {
    // Exponential backoff capped at 30 seconds
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(1000 * 2 ** retries, 30000))
    );
  },
  on: {
    connected: () => console.log('WebSocket connected'),
    closed: (event) => console.log('WebSocket closed:', event),
    error: (err) => console.error('WebSocket error:', err),
  },
});
```

---

## Choosing Between the Three Approaches

A practical decision matrix:

| Scenario | Recommended Approach |
|---|---|
| Chat, notifications, live feeds | WebSocket subscriptions |
| Dashboard metrics behind corporate proxies | SSE subscriptions |
| Collaborative editing, gaming | WebSocket subscriptions |
| Low-frequency polling replacement | SSE or live queries |
| Multi-tenant SaaS, row-level auth | WebSocket subscriptions with per-subscription auth |
| Serverless (Vercel, Cloudflare Workers) | SSE (no WebSocket upgrade support) |
| Public API with arbitrary clients | WebSocket + persisted queries |

The transport choice matters less than the pub/sub architecture behind it. Whether you are using WebSockets or SSE, Redis pub/sub is the mechanism that makes your subscriptions scale horizontally. Get that right and you can swap transports with a library change.

---

## Performance Considerations

A few patterns that consistently separate production-grade subscription implementations from demo code:

**Filter at the subscriber level, not in the resolver.** If you subscribe to a broad channel and filter in JavaScript, you are deserializing every event. Use channel namespacing to limit Redis fan-out to events each subscriber actually cares about.

**Debounce high-frequency events.** A metrics dashboard that receives 1000 events per second does not need to push 1000 updates per second to each client. Implement server-side debouncing or batching before publishing to the subscription channel.

**Set meaningful subscription timeouts.** An idle WebSocket held open for hours consumes a file descriptor and a Redis subscriber slot. Implement server-side idle timeouts and require clients to re-authenticate on reconnect rather than maintaining eternal connections.

**Use connection-level batching for Apollo.** The `@apollo/server` `batchHttpLink` does not apply to subscriptions, but you can batch multiple subscription payloads into a single WebSocket frame using the `graphql-ws` `complete` callback with a small buffer window.

---

## Conclusion

GraphQL's subscription model, once considered experimental plumbing bolted onto a query language, has matured into a first-class real-time primitive with multiple well-supported transport options. WebSocket subscriptions via `graphql-ws` remain the standard for most use cases. SSE via `graphql-sse` offers compelling advantages for specific infrastructure contexts — particularly serverless deployments and environments with WebSocket-hostile proxies. Live queries, while not yet standardized, provide an ergonomic alternative for data-centric rather than event-centric real-time use cases.

The Pothos schema builder brings TypeScript safety to subscription resolver contracts. Persisted queries reduce handshake overhead and lock down your subscription surface area in production. And Redis pub/sub is the non-negotiable foundation for any deployment where more than one server process is handling connections.

The performance ceiling for GraphQL subscriptions is high. Slack, GitHub, and Linear all use GraphQL for real-time features at scale. The tools are there; the patterns are proven. The question is whether you are applying the right transport and the right pub/sub architecture to the problem you actually have.
