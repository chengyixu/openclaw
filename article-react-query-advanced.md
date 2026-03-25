# Mastering React Query: Advanced Data Fetching Patterns

If you've ever wrestled with a sprawling `useEffect` that fetches data, updates loading state, catches errors, and somehow also handles cache invalidation — all while your component re-renders at exactly the wrong moment — you already know the pain that React Query was built to solve. But most developers stop at the basics: `useQuery` to fetch, `useMutation` to write, done. The real power lives deeper: background refetching that keeps data fresh without flickering UIs, optimistic updates that make your app feel instant, infinite scroll that doesn't leak memory, and prefetching that loads data before the user even asks for it. This guide takes you there.

## Setting Up for Advanced Usage

Before diving into patterns, make sure you have a well-configured `QueryClient`. Your client-level defaults shape everything downstream.

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,      // 5 minutes before data is considered stale
      gcTime: 1000 * 60 * 10,         // 10 minutes before unused cache is garbage collected
      retry: 2,                        // retry failed requests twice
      refetchOnWindowFocus: true,      // re-fetch when user returns to tab
      refetchOnReconnect: true,        // re-fetch after network reconnect
    },
  },
});
```

`staleTime` is the single most important tuning knob. At `0` (the default), every mount triggers a background fetch. For user profile data that changes rarely, set it to `Infinity`. For a live stock price, keep it at `0`. Getting this right is how you eliminate unnecessary network chatter without sacrificing freshness.

## Background Refetching: Freshness Without Flicker

Background refetching is React Query's party trick. When a query's data is stale and the component mounts again, React Query immediately serves the cached value while fetching fresh data in the background. The UI never goes blank.

```tsx
function UserProfile({ userId }: { userId: string }) {
  const { data, isFetching, isStale } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => fetchUser(userId),
    staleTime: 1000 * 60 * 2, // stale after 2 minutes
  });

  return (
    <div>
      {isFetching && <span className="badge">Refreshing...</span>}
      <h1>{data?.name}</h1>
      <p>{data?.email}</p>
    </div>
  );
}
```

Notice `isFetching` — not `isLoading`. `isLoading` is true only on the very first fetch when there's no cached data. `isFetching` is true any time a request is in flight, including background updates. Use `isFetching` for that subtle spinner; use `isLoading` for skeleton screens.

### Polling with `refetchInterval`

For dashboards that need near-real-time data, polling is often simpler than WebSockets:

```tsx
function SystemStatus() {
  const { data } = useQuery({
    queryKey: ['system-status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 5000,                        // poll every 5 seconds
    refetchIntervalInBackground: false,            // pause polling when tab is hidden
  });

  return <StatusDashboard data={data} />;
}
```

Setting `refetchIntervalInBackground: false` is a small but important courtesy — your users' laptops will thank you.

## Optimistic Updates: Making Your App Feel Instant

Network latency is the enemy of a good UX. Optimistic updates let you update the UI immediately, before the server confirms the change. If the server rejects it, you roll back.

Here's a classic "toggle favorite" example:

```tsx
function ArticleCard({ article }: { article: Article }) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => toggleFavorite(id),

    onMutate: async (articleId) => {
      // Cancel any in-flight queries for this data
      await queryClient.cancelQueries({ queryKey: ['articles'] });

      // Snapshot the current value (for rollback)
      const previousArticles = queryClient.getQueryData<Article[]>(['articles']);

      // Optimistically update the cache
      queryClient.setQueryData<Article[]>(['articles'], (old) =>
        old?.map((a) =>
          a.id === articleId ? { ...a, isFavorited: !a.isFavorited } : a
        )
      );

      return { previousArticles };
    },

    onError: (err, articleId, context) => {
      // Roll back on error
      if (context?.previousArticles) {
        queryClient.setQueryData(['articles'], context.previousArticles);
      }
    },

    onSettled: () => {
      // Always re-fetch after mutation to ensure sync with server
      queryClient.invalidateQueries({ queryKey: ['articles'] });
    },
  });

  return (
    <button onClick={() => mutation.mutate(article.id)}>
      {article.isFavorited ? '★ Saved' : '☆ Save'}
    </button>
  );
}
```

The three callbacks form a safety net: `onMutate` applies the optimistic change and saves a snapshot, `onError` restores the snapshot, and `onSettled` reconciles with the server regardless of outcome. The call to `cancelQueries` is critical — without it, an in-flight background refetch could overwrite your optimistic update before the mutation completes.

### Optimistic Updates for Lists with Server-Generated IDs

When adding an item that will receive a server-generated ID, use a temporary ID:

```tsx
onMutate: async (newTodo) => {
  await queryClient.cancelQueries({ queryKey: ['todos'] });
  const previous = queryClient.getQueryData<Todo[]>(['todos']);

  queryClient.setQueryData<Todo[]>(['todos'], (old) => [
    ...(old ?? []),
    { ...newTodo, id: `temp-${Date.now()}`, isPending: true },
  ]);

  return { previous };
},
```

The `isPending: true` flag lets you style the temporary item differently (grayed out, spinner) while the real item is being created.

## Infinite Scroll: Beyond Pagination

Paginated lists are fine for tables, but infinite scroll is the expected pattern for feeds and search results. React Query's `useInfiniteQuery` handles the complexity cleanly.

```tsx
interface PostsPage {
  posts: Post[];
  nextCursor: string | null;
}

function FeedPage() {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status,
  } = useInfiniteQuery({
    queryKey: ['posts'],
    queryFn: ({ pageParam }) => fetchPosts({ cursor: pageParam, limit: 20 }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  // Intersection Observer to trigger load-more
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (isFetchingNextPage) return;
      if (observerRef.current) observerRef.current.disconnect();

      observerRef.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasNextPage) {
          fetchNextPage();
        }
      });

      if (node) observerRef.current.observe(node);
    },
    [isFetchingNextPage, hasNextPage, fetchNextPage]
  );

  if (status === 'pending') return <FeedSkeleton />;
  if (status === 'error') return <ErrorMessage />;

  return (
    <div>
      {data.pages.map((page, i) => (
        <Fragment key={i}>
          {page.posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </Fragment>
      ))}

      <div ref={loadMoreRef} style={{ height: 1 }} />

      {isFetchingNextPage && <LoadingSpinner />}
      {!hasNextPage && <p>You've reached the end.</p>}
    </div>
  );
}
```

`data.pages` is an array of page results, and React Query appends to it as you fetch more. The Intersection Observer pattern fires `fetchNextPage` as soon as the sentinel div (1px tall, invisible) enters the viewport — no scroll event listeners, no manual calculations.

### Bidirectional Infinite Scroll

Chat interfaces need to scroll backward as well. `useInfiniteQuery` supports this with `getPreviousPageParam` and `fetchPreviousPage`:

```tsx
useInfiniteQuery({
  queryKey: ['messages', channelId],
  queryFn: ({ pageParam }) => fetchMessages({ before: pageParam }),
  initialPageParam: undefined,
  getNextPageParam: (lastPage) => lastPage.oldestMessageId,
  getPreviousPageParam: (firstPage) => firstPage.newestMessageId,
});
```

## Cache Invalidation: The Hard Problem, Made Easy

Phil Karlton's famous quip — "There are only two hard things in computer science: cache invalidation and naming things" — was made before React Query. Cache invalidation here is explicit and surgical.

### Invalidate by Query Key

```tsx
// Invalidate all article queries
queryClient.invalidateQueries({ queryKey: ['articles'] });

// Invalidate a specific article
queryClient.invalidateQueries({ queryKey: ['articles', articleId] });

// Invalidate everything (nuclear option)
queryClient.invalidateQueries();
```

When you invalidate a query, React Query marks it stale and, if the query has active subscribers, immediately refetches it in the background.

### Hierarchical Invalidation

React Query's key matching is hierarchical. `['articles']` matches `['articles', '123']`, `['articles', '123', 'comments']`, and so on. This makes it trivial to invalidate a whole slice of your cache after a mutation:

```tsx
const deleteArticle = useMutation({
  mutationFn: (id: string) => api.deleteArticle(id),
  onSuccess: () => {
    // Invalidates the list AND any individual article caches
    queryClient.invalidateQueries({ queryKey: ['articles'] });
  },
});
```

### `removeQueries` vs `invalidateQueries`

Invalidation refetches; removal evicts. After a user logs out, you want to remove all user-scoped data from the cache entirely:

```tsx
function handleLogout() {
  queryClient.removeQueries({ queryKey: ['user'] });
  queryClient.removeQueries({ queryKey: ['orders'] });
  queryClient.removeQueries({ queryKey: ['cart'] });
  auth.logout();
}
```

## Prefetching: Load Data Before the User Asks

Prefetching puts data in the cache before a component that needs it ever mounts, eliminating loading states entirely.

### Hover-Based Prefetching

Prefetch on hover — users almost always pause before clicking a link:

```tsx
function ArticleLink({ article }: { article: Article }) {
  const queryClient = useQueryClient();

  const prefetch = () => {
    queryClient.prefetchQuery({
      queryKey: ['article', article.id],
      queryFn: () => fetchArticle(article.id),
      staleTime: 1000 * 60 * 5,
    });
  };

  return (
    <Link to={`/articles/${article.id}`} onMouseEnter={prefetch}>
      {article.title}
    </Link>
  );
}
```

When the user clicks through, the data is already in cache — the detail page renders instantly.

### Route-Level Prefetching

With React Router's loader API, you can prefetch before the route even renders:

```tsx
// router.tsx
{
  path: '/articles/:id',
  loader: ({ params }) => {
    queryClient.prefetchQuery({
      queryKey: ['article', params.id],
      queryFn: () => fetchArticle(params.id!),
    });
    return null; // don't block navigation
  },
  element: <ArticleDetail />,
}
```

### Server-Side Prefetching with `dehydrate`

For SSR with Next.js or Remix, prefetch on the server and ship the cache to the client:

```tsx
// app/articles/[id]/page.tsx (Next.js App Router)
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';

export default async function ArticlePage({ params }: { params: { id: string } }) {
  const queryClient = new QueryClient();

  await queryClient.prefetchQuery({
    queryKey: ['article', params.id],
    queryFn: () => fetchArticle(params.id),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ArticleDetail id={params.id} />
    </HydrationBoundary>
  );
}
```

The client receives the pre-populated cache via `HydrationBoundary`, so `useQuery` in `ArticleDetail` finds its data immediately — no loading state, no extra round-trip.

## Query Cancellation

Long-running queries should be cancelled when the component unmounts or the key changes. React Query passes an `AbortSignal` to your `queryFn`:

```tsx
useQuery({
  queryKey: ['search', searchTerm],
  queryFn: ({ signal }) =>
    fetch(`/api/search?q=${searchTerm}`, { signal }).then((r) => r.json()),
  enabled: searchTerm.length > 2,
});
```

Pass `signal` to `fetch` (or your HTTP client's equivalent), and React Query will automatically abort in-flight requests when a new search term arrives. No more race conditions on type-ahead search.

## Dependent Queries and Parallel Fetching

Some queries depend on the result of others. Use the `enabled` flag to gate them:

```tsx
function UserDashboard({ userId }: { userId: string }) {
  const userQuery = useQuery({
    queryKey: ['user', userId],
    queryFn: () => fetchUser(userId),
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', userQuery.data?.accountId],
    queryFn: () => fetchOrders(userQuery.data!.accountId),
    enabled: !!userQuery.data?.accountId,  // only runs when accountId is available
  });

  // ...
}
```

For independent parallel queries, just call `useQuery` multiple times — React Query fires them concurrently. For a dynamic number of parallel queries, use `useQueries`:

```tsx
const userQueries = useQueries({
  queries: userIds.map((id) => ({
    queryKey: ['user', id],
    queryFn: () => fetchUser(id),
  })),
});
```

## Practical Takeaways

After working with these patterns at scale, here's the distilled advice:

**Tune `staleTime` per query type.** A global default is a starting point, not a final answer. User preferences: `Infinity`. Feed data: `0`. Reference data (countries, categories): `Infinity`.

**Use query key factories.** Centralize your key definitions to avoid typos causing cache misses:

```tsx
export const articleKeys = {
  all: ['articles'] as const,
  lists: () => [...articleKeys.all, 'list'] as const,
  detail: (id: string) => [...articleKeys.all, 'detail', id] as const,
};
```

**Always cancel in-flight requests.** Pass `signal` to every `fetch` call — it costs nothing and prevents a whole class of bugs.

**Prefer `invalidateQueries` over manual `setQueryData` for post-mutation sync.** Optimistic updates use `setQueryData` to feel fast, but always follow up with `invalidateQueries` in `onSettled` so the cache stays honest.

**Profile before tuning.** The React Query Devtools (`@tanstack/react-query-devtools`) shows you exactly what's in cache, what's stale, what's fetching. Install it in development. It will save you hours of head-scratching.

React Query's real value isn't just eliminating boilerplate — it's giving you a principled model for thinking about server state: where it lives, how fresh it needs to be, and how the UI responds to its transitions. Master these patterns, and you'll write data-fetching code you're actually proud of.
