# GraphQL Subscriptions with Node.js: Real-Time APIs Done Right

Real-time data is no longer a luxury — it's an expectation. Chat applications, live dashboards, collaborative editors, and stock tickers all demand that data flow from server to client the moment something changes. REST's request-response model isn't built for this. GraphQL subscriptions are.

Unlike REST webhooks or SSE bolt-ons, GraphQL subscriptions are a first-class part of the spec. They give clients a typed, schema-defined way to listen for events — the same introspection, the same tooling, the same validation you already get with queries and mutations. In this article you'll build a production-grade subscription API from scratch: WebSocket transport with `graphql-ws`, pub/sub with Redis for horizontal scalability, filtered event streams, and the monitoring hooks you need to keep it healthy in production.

All code is Node.js 20+, Apollo Server 4, and TypeScript-friendly (plain JS examples are shown; types are called out inline).

---

## How GraphQL Subscriptions Work

Before writing a line of code it's worth internalising the lifecycle:

1. A client sends a subscription document over a persistent connection (WebSocket).
2. The server registers the subscription and returns an `AsyncIterator`.
3. When a relevant event fires, the server pushes a GraphQL response — same shape as a query response — down the open socket.
4. The client unsubscribes (or disconnects) and the iterator is cleaned up.

The key abstraction is the `AsyncIterator`. Every subscription resolver returns one. Apollo Server doesn't care how you produce events — in-memory `EventEmitter`, Redis, Kafka, a database change stream — as long as you wrap it in an async iterable.

---

## Project Setup

```bash
mkdir graphql-subscriptions-demo && cd graphql-subscriptions-demo
npm init -y
npm install @apollo/server graphql graphql-ws graphql-subscriptions ws
npm install --save-dev nodemon
```

Create `src/index.js`:

```js
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { WebSocketServer } from 'ws';
import { useServer } from 'graphql-ws/lib/use/ws';
import express from 'express';
import http from 'http';
import { typeDefs } from './schema.js';
import { resolvers } from './resolvers.js';

const app = express();
const httpServer = http.createServer(app);

const schema = makeExecutableSchema({ typeDefs, resolvers });

// WebSocket server for subscriptions
const wsServer = new WebSocketServer({
  server: httpServer,
  path: '/graphql',
});

const serverCleanup = useServer({ schema }, wsServer);

const server = new ApolloServer({
  schema,
  plugins: [
    ApolloServerPluginDrainHttpServer({ httpServer }),
    {
      async serverWillStart() {
        return {
          async drainServer() {
            await serverCleanup.dispose();
          },
        };
      },
    },
  ],
});

await server.start();

app.use('/graphql', express.json(), expressMiddleware(server));

httpServer.listen(4000, () => {
  console.log('HTTP ready at http://localhost:4000/graphql');
  console.log('WS   ready at ws://localhost:4000/graphql');
});
```

This single file wires Apollo Server 4's HTTP middleware to an `express` app while attaching a `graphql-ws` WebSocket server to the same underlying `http.Server`. Both HTTP (queries/mutations) and WebSocket (subscriptions) share port 4000.

---

## Defining the Schema

```js
// src/schema.js
export const typeDefs = `#graphql
  type Message {
    id: ID!
    roomId: String!
    author: String!
    body: String!
    createdAt: String!
  }

  type Query {
    messages(roomId: String!): [Message!]!
  }

  type Mutation {
    postMessage(roomId: String!, author: String!, body: String!): Message!
  }

  type Subscription {
    messageSent(roomId: String!): Message!
  }
`;
```

The `Subscription` type looks identical to `Query`. The argument `roomId` is what makes this interesting — subscribers will only receive messages from the room they asked for. Filtering at the schema level keeps clients from over-fetching events.

---

## Writing Subscription Resolvers

Subscription resolvers have a different shape from query/mutation resolvers. They export a `subscribe` function that returns an `AsyncIterator`, and an optional `resolve` function that transforms each event before it's sent to the client.

```js
// src/resolvers.js
import { PubSub } from 'graphql-subscriptions';
import { v4 as uuidv4 } from 'uuid';

const pubsub = new PubSub();
const MESSAGE_SENT = 'MESSAGE_SENT';

// In-memory store (replace with a DB in production)
const messages = {};

export const resolvers = {
  Query: {
    messages: (_, { roomId }) => messages[roomId] ?? [],
  },

  Mutation: {
    postMessage: (_, { roomId, author, body }) => {
      const message = {
        id: uuidv4(),
        roomId,
        author,
        body,
        createdAt: new Date().toISOString(),
      };

      messages[roomId] = [...(messages[roomId] ?? []), message];

      // Publish event — ALL subscribers get this
      pubsub.publish(MESSAGE_SENT, { messageSent: message });

      return message;
    },
  },

  Subscription: {
    messageSent: {
      // subscribe returns the AsyncIterator
      subscribe: (_, { roomId }) =>
        pubsub.asyncIterator([MESSAGE_SENT]),

      // resolve filters — only deliver if roomId matches
      resolve: (payload, { roomId }) => {
        if (payload.messageSent.roomId !== roomId) return undefined;
        return payload.messageSent;
      },
    },
  },
};
```

There's a subtle bug in the code above — `resolve` returning `undefined` won't prevent the event from being delivered; it just sends `null`. For proper filtering you need `withFilter`.

---

## Filtering Events with `withFilter`

The `graphql-subscriptions` package ships `withFilter`, a higher-order function that wraps an iterator and drops events that don't match a predicate. This is the right tool for room-scoped, user-scoped, or any conditional delivery.

```js
import { PubSub, withFilter } from 'graphql-subscriptions';

// ...

Subscription: {
  messageSent: {
    subscribe: withFilter(
      // First arg: factory that returns the raw iterator
      () => pubsub.asyncIterator([MESSAGE_SENT]),

      // Second arg: predicate — return true to deliver, false to skip
      (payload, variables) => {
        return payload.messageSent.roomId === variables.roomId;
      }
    ),
  },
},
```

`withFilter` wraps the iterator and evaluates the predicate for every published event. Events that fail the predicate are silently dropped before they ever reach the resolver — no wasted serialisation, no spurious client messages.

You can make the predicate async, which is useful when you need to check permissions in a database before delivering an event:

```js
async (payload, variables, context) => {
  const isMember = await db.rooms.isMember(variables.roomId, context.userId);
  return isMember && payload.messageSent.roomId === variables.roomId;
},
```

---

## Adding Context and Authentication

Passing an authenticated user into subscriptions requires extra work because subscriptions connect over WebSocket — there's no HTTP request per event. You get one connection handshake. Put auth there.

```js
const serverCleanup = useServer(
  {
    schema,
    context: async (ctx) => {
      // ctx.connectionParams comes from the client's connectionInitPayload
      const token = ctx.connectionParams?.authorization;
      if (!token) throw new Error('Unauthorized');

      const user = await verifyJwt(token);
      return { userId: user.id, db };
    },
  },
  wsServer
);
```

On the client side (Apollo Client):

```js
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { createClient } from 'graphql-ws';

const wsLink = new GraphQLWsLink(
  createClient({
    url: 'ws://localhost:4000/graphql',
    connectionParams: {
      authorization: `Bearer ${localStorage.getItem('token')}`,
    },
  })
);
```

The `connectionParams` are sent once during the WebSocket handshake. Every subscription on that connection shares the same context. If a token expires mid-session, the client should reconnect — `graphql-ws`'s `retryAttempts` and `shouldRetry` options handle this automatically.

---

## Scaling with Redis Pub/Sub

`graphql-subscriptions`'s in-memory `PubSub` is single-process only. If you run two Node.js instances behind a load balancer, a message published on instance A never reaches subscribers connected to instance B.

Redis solves this with the pub/sub protocol. Every instance subscribes to the Redis channel; when any instance publishes, Redis fans the event out to all subscribers.

```bash
npm install graphql-redis-subscriptions ioredis
```

```js
// src/pubsub.js
import { RedisPubSub } from 'graphql-redis-subscriptions';
import Redis from 'ioredis';

const options = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379'),
  retryStrategy: (times) => Math.min(times * 50, 2000),
};

export const pubsub = new RedisPubSub({
  publisher: new Redis(options),
  subscriber: new Redis(options),
});
```

Note the two separate Redis connections — one for publishing, one for subscribing. This is required by the Redis protocol: a connection in subscriber mode can only run `SUBSCRIBE`/`UNSUBSCRIBE` commands.

Drop this `pubsub` into your resolvers in place of the in-memory version. The `asyncIterator` and `publish` API is identical. Now you can run `pm2 start src/index.js -i max` and every CPU core handles subscriptions independently, with Redis as the message bus.

---

## Connection Lifecycle and Cleanup

WebSocket connections are stateful. Clients disconnect, networks drop, processes restart. You must handle cleanup or you'll accumulate memory leaks (dangling iterators, orphaned Redis subscriptions).

`graphql-ws` fires lifecycle hooks you can use:

```js
const serverCleanup = useServer(
  {
    schema,
    context: async (ctx) => { /* ... */ },

    onConnect: async (ctx) => {
      console.log(`Client connected: ${ctx.connectionParams?.clientId}`);
    },

    onDisconnect: async (ctx, code, reason) => {
      console.log(`Client disconnected: code=${code} reason=${reason}`);
      // Any cleanup beyond iterator disposal goes here
    },

    onSubscribe: async (ctx, message) => {
      // Validate the subscription before it starts
      // Return an array of GraphQLErrors to reject it
    },

    onComplete: async (ctx, message) => {
      console.log(`Subscription ${message.id} completed`);
    },
  },
  wsServer
);
```

`graphql-ws` automatically disposes the `AsyncIterator` when a client disconnects or explicitly unsubscribes. If you're using Redis, `graphql-redis-subscriptions` listens for the iterator's return signal and calls `UNSUBSCRIBE` on the Redis subscriber connection. No leaks.

---

## Monitoring Subscriptions in Production

Blind subscriptions are dangerous — a thundering herd of reconnecting clients after a deploy can saturate your Redis connections. Instrument these metrics:

**Active connection count:**

```js
let activeConnections = 0;

useServer({
  schema,
  onConnect: () => {
    activeConnections++;
    metrics.gauge('ws.connections.active', activeConnections);
  },
  onDisconnect: () => {
    activeConnections--;
    metrics.gauge('ws.connections.active', activeConnections);
  },
}, wsServer);
```

**Event delivery latency** — stamp events with a server timestamp and compare on receipt:

```js
pubsub.publish(MESSAGE_SENT, {
  messageSent: { ...message, _publishedAt: Date.now() },
});
```

**Redis pub/sub lag** — use `INFO stats` from `ioredis` to track `total_commands_processed` and `instantaneous_ops_per_sec`.

Set alerts on:
- Active WebSocket connections > 80% of your configured `maxPayload` limit
- Subscription delivery P99 > 500ms
- Redis connection errors (which drop ALL subscriptions on that instance)

---

## Testing Subscriptions

Unit-testing async iterators is awkward. The most practical approach is an integration test with a real WebSocket client:

```js
// tests/subscriptions.test.js
import { createClient } from 'graphql-ws';
import WebSocket from 'ws';

test('delivers message to correct room subscriber', async () => {
  const client = createClient({
    url: 'ws://localhost:4000/graphql',
    webSocketImpl: WebSocket,
  });

  const received = [];

  await new Promise((resolve, reject) => {
    const unsub = client.subscribe(
      {
        query: `subscription { messageSent(roomId: "room-1") {
          id author body roomId
        }}`,
      },
      {
        next: (data) => {
          received.push(data.data.messageSent);
          if (received.length === 1) { unsub(); resolve(); }
        },
        error: reject,
        complete: () => {},
      }
    );

    // Give the subscription a tick to register, then mutate
    setTimeout(() => {
      fetch('http://localhost:4000/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `mutation {
            postMessage(roomId: "room-1", author: "Alice", body: "Hello")
            { id }
          }`,
        }),
      });
    }, 50);
  });

  expect(received[0].roomId).toBe('room-1');
  expect(received[0].author).toBe('Alice');

  await client.dispose();
});
```

For the filtering test, send a message to `room-2` and assert that a `room-1` subscriber receives nothing within a timeout.

---

## Key Takeaways

GraphQL subscriptions give you a typed, introspectable real-time channel that fits cleanly into the same schema your queries and mutations use. The critical production choices are:

- Use `graphql-ws` over the deprecated `subscriptions-transport-ws` — it handles connection acknowledgement, pings, and clean shutdown correctly.
- Use `withFilter` for every subscription that has arguments — never let event flooding reach the resolver.
- Replace in-memory `PubSub` with Redis as soon as you run more than one process.
- Authenticate at connection time, not per-event.
- Instrument active connections, delivery latency, and Redis health from day one.

The full code for this article is available as a runnable example — clone it, `docker compose up`, and you have a working multi-room chat backed by Redis in under two minutes.
