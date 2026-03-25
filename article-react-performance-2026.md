# React Performance in 2026: useMemo, useCallback, and When NOT to Use Them

*By Wilson Xu — 2,750 words*

---

`useMemo` and `useCallback` are the most misused hooks in React. Not because developers don't understand what they do — most do — but because the instinct to add them "just in case" creates code that is harder to read, harder to maintain, and frequently *slower* than the un-memoized version.

In 2026, with the React Compiler (formerly React Forget) shipping in production via Next.js 15 and Expo, the calculus has changed again. This article covers when memoization actually helps, when it hurts, how to use the Profiler and DevTools to make data-driven decisions, and what the React Compiler changes about all of it.

---

## What useMemo and useCallback Actually Do

Before the "when not to," let's be precise about the cost model.

```tsx
// useMemo: memoizes a computed value
const sortedItems = useMemo(() => {
  return items.slice().sort((a, b) => a.price - b.price)
}, [items])

// useCallback: memoizes a function reference
const handleDelete = useCallback((id: string) => {
  setItems(prev => prev.filter(item => item.id !== id))
}, [setItems])
```

Both hooks:
1. **Allocate memory** to store the cached value/function
2. **Run a comparison** on every render (shallow equality check on deps)
3. **Return the cached value** if deps haven't changed

The costs are real but small. The benefit is only realized when:
- A memoized value is expensive to compute (>1ms)
- A memoized function is passed to a memoized child component (`React.memo`)
- A value is used as a dependency in another hook (preventing cascade re-renders)

If none of those conditions are true, you've added complexity for no gain.

---

## The Three Legitimate Use Cases

### Use Case 1: Genuinely Expensive Computations

```tsx
// Bad: trivial computation doesn't need memoization
const fullName = useMemo(() => `${firstName} ${lastName}`, [firstName, lastName])

// Good: expensive computation benefits from memoization
function DataGrid({ rows, filters }: Props) {
  // This runs on 10,000 rows with multiple filter operations
  const filteredRows = useMemo(() => {
    return rows
      .filter(row => filters.every(f => matchesFilter(row, f)))
      .sort((a, b) => compareRows(a, b, sortConfig))
  }, [rows, filters, sortConfig])

  return <VirtualizedGrid rows={filteredRows} />
}
```

The rule: **profile first, memoize second.** Don't assume something is expensive. Measure it.

### Use Case 2: Preventing Child Re-renders (with React.memo)

`useCallback` only matters when the function is passed to a component wrapped in `React.memo`:

```tsx
// Without React.memo, useCallback buys nothing
function Parent() {
  const [count, setCount] = useState(0)

  // useCallback here is pointless — Child always re-renders anyway
  const handleClick = useCallback(() => {
    console.log('clicked')
  }, [])

  return <Child onClick={handleClick} />  // Child is NOT React.memo'd
}

// With React.memo — now useCallback prevents unnecessary re-renders
const ExpensiveChild = React.memo(function ExpensiveChild({ onAction, data }) {
  // Only re-renders when onAction or data reference changes
  return <HeavyVisualization data={data} onAction={onAction} />
})

function Parent() {
  const [unrelatedState, setUnrelatedState] = useState(0)
  const [sharedData] = useSharedData()

  // Without useCallback: new function reference every render → ExpensiveChild re-renders
  // With useCallback: same reference → ExpensiveChild skips re-render
  const handleAction = useCallback((actionType: string) => {
    analytics.track(actionType, { data: sharedData })
  }, [sharedData])

  return (
    <div>
      <button onClick={() => setUnrelatedState(n => n + 1)}>
        Update count: {unrelatedState}
      </button>
      <ExpensiveChild
        onAction={handleAction}
        data={sharedData}
      />
    </div>
  )
}
```

The chain is: `React.memo` on child + `useCallback` on parent = skip re-render. Either alone is incomplete.

### Use Case 3: Stable Dependencies in Other Hooks

```tsx
// This causes an infinite loop: fetchData is new every render,
// useEffect re-runs, which calls setData, which re-renders, repeat.
function BadExample({ userId }) {
  const fetchData = () => fetch(`/api/users/${userId}`)

  useEffect(() => {
    fetchData().then(r => r.json()).then(setData)
  }, [fetchData])  // fetchData is new every render!
}

// useCallback breaks the cycle
function GoodExample({ userId }) {
  const fetchData = useCallback(
    () => fetch(`/api/users/${userId}`),
    [userId]  // only re-creates when userId changes
  )

  useEffect(() => {
    fetchData().then(r => r.json()).then(setData)
  }, [fetchData])
}
```

Though the better fix here is often to inline the fetch inside `useEffect`:

```tsx
function BestExample({ userId }) {
  useEffect(() => {
    fetch(`/api/users/${userId}`)
      .then(r => r.json())
      .then(setData)
  }, [userId])  // No need for useCallback at all
}
```

---

## Using React Profiler to Find Real Performance Problems

Before adding any memoization, profile. The React DevTools Profiler shows you which components are re-rendering and why.

### Setting Up a Profiler Boundary

```tsx
// Wrap the section you're investigating
import { Profiler } from 'react'

function onRenderCallback(
  id: string,
  phase: 'mount' | 'update' | 'nested-update',
  actualDuration: number,
  baseDuration: number,
  startTime: number,
  commitTime: number
) {
  // Log renders over 16ms (1 frame at 60fps)
  if (actualDuration > 16) {
    console.warn(`[Profiler] ${id} took ${actualDuration.toFixed(2)}ms (${phase})`)
  }
}

export function AppWithProfiling() {
  return (
    <Profiler id="Dashboard" onRender={onRenderCallback}>
      <Dashboard />
    </Profiler>
  )
}
```

### Reading the Flame Graph

Open React DevTools → Profiler → Record → interact → Stop.

What to look for:
- **Gray bars**: component didn't re-render (skipped)
- **Yellow/orange bars**: re-rendered, with duration
- **"Why did this render?"**: hover to see which prop/state changed

The most common finding: a top-level state change causes a context provider to update, which causes every consumer to re-render, even consumers that don't use the changed value.

```tsx
// Bad: one context, all consumers re-render on any change
const AppContext = createContext({ user: null, cart: [], theme: 'light' })

// Good: split contexts by update frequency
const UserContext = createContext({ user: null })       // changes rarely
const CartContext = createContext({ cart: [] })          // changes often
const ThemeContext = createContext({ theme: 'light' })  // changes rarely
```

---

## Before/After: Real Performance Examples

### Example 1: The List Rendering Problem

```tsx
// BEFORE: Every item re-renders when parent state changes
function TodoList() {
  const [todos, setTodos] = useState(initialTodos)
  const [inputValue, setInputValue] = useState('')

  function toggleTodo(id: string) {
    setTodos(prev => prev.map(t =>
      t.id === id ? { ...t, done: !t.done } : t
    ))
  }

  return (
    <div>
      <input value={inputValue} onChange={e => setInputValue(e.target.value)} />
      {todos.map(todo => (
        // TodoItem re-renders when inputValue changes — even though it doesn't use it
        <TodoItem key={todo.id} todo={todo} onToggle={toggleTodo} />
      ))}
    </div>
  )
}
```

Profiler output: typing in the input triggers 100 `TodoItem` re-renders per keystroke.

```tsx
// AFTER: Correct memoization strategy
const TodoItem = React.memo(function TodoItem({
  todo,
  onToggle,
}: {
  todo: Todo
  onToggle: (id: string) => void
}) {
  return (
    <li>
      <input
        type="checkbox"
        checked={todo.done}
        onChange={() => onToggle(todo.id)}
      />
      {todo.text}
    </li>
  )
})

function TodoList() {
  const [todos, setTodos] = useState(initialTodos)
  const [inputValue, setInputValue] = useState('')

  // useCallback prevents new function reference when inputValue changes
  const toggleTodo = useCallback((id: string) => {
    setTodos(prev => prev.map(t =>
      t.id === id ? { ...t, done: !t.done } : t
    ))
  }, [])  // setTodos from useState is stable — empty deps is correct

  return (
    <div>
      <input value={inputValue} onChange={e => setInputValue(e.target.value)} />
      {todos.map(todo => (
        <TodoItem key={todo.id} todo={todo} onToggle={toggleTodo} />
      ))}
    </div>
  )
}
```

Profiler output after: input changes render only the input itself. `TodoItem` renders only when its `todo` prop changes.

### Example 2: The Expensive Filter (useMemo done right)

```tsx
// BEFORE: filter runs on every render
function ProductSearch({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [minPrice, setMinPrice] = useState(0)
  const [category, setCategory] = useState<string>('all')

  // This runs on EVERY render, including renders triggered by unrelated parent state
  const results = products
    .filter(p => p.name.toLowerCase().includes(query.toLowerCase()))
    .filter(p => p.price >= minPrice)
    .filter(p => category === 'all' || p.category === category)
    .sort((a, b) => a.name.localeCompare(b.name))

  return <ResultGrid results={results} />
}
```

For 5,000 products with complex filter logic, this runs in ~3–5ms per render. With a debounced input that still triggers multiple renders per second, this adds up.

```tsx
// AFTER: memoized, only recomputes when filters change
function ProductSearch({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [minPrice, setMinPrice] = useState(0)
  const [category, setCategory] = useState<string>('all')

  const results = useMemo(() => {
    const queryLower = query.toLowerCase()
    return products
      .filter(p => p.name.toLowerCase().includes(queryLower))
      .filter(p => p.price >= minPrice)
      .filter(p => category === 'all' || p.category === category)
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [products, query, minPrice, category])

  return <ResultGrid results={results} />
}
```

### Example 3: The Context Update Cascade

```tsx
// BEFORE: auth context update re-renders entire app
const AuthContext = createContext<AuthState | null>(null)

function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [permissions, setPermissions] = useState<string[]>([])

  // New object on every render → all consumers re-render
  return (
    <AuthContext.Provider value={{ user, isLoading, permissions, setUser }}>
      {children}
    </AuthContext.Provider>
  )
}

// AFTER: stable context value
function AuthProvider({ children }) {
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    isLoading: true,
    permissions: [],
  })

  // Memoize the context value — only changes when authState changes
  const contextValue = useMemo(() => ({
    ...authState,
    login: async (credentials) => { /* ... */ },
    logout: () => setAuthState(prev => ({ ...prev, user: null })),
  }), [authState])

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  )
}
```

---

## The React Compiler: Automatic Memoization

The React Compiler (stable in Next.js 15 via `next.config.js`) automatically inserts `useMemo` and `useCallback` where beneficial. It analyzes your component and adds memoization at the correct granularity — more precise than what most developers do manually.

```js
// next.config.js
/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    reactCompiler: true,
  },
}

module.exports = nextConfig
```

What the compiler does to your code (conceptually):

```tsx
// Your code:
function Greeting({ name, onClick }) {
  const message = `Hello, ${name}!`
  return <button onClick={onClick}>{message}</button>
}

// What the compiler emits (approximately):
function Greeting({ name, onClick }) {
  const $ = _cache(4)

  let message
  if ($[0] !== name) {
    message = `Hello, ${name}!`
    $[0] = name
    $[1] = message
  } else {
    message = $[1]
  }

  let t0
  if ($[2] !== onClick || $[3] !== message) {
    t0 = <button onClick={onClick}>{message}</button>
    $[2] = onClick
    $[3] = t0
  } else {
    t0 = $[3]
  }

  return t0
}
```

The compiler memoizes at the JSX level, not just values. This is more granular and more correct than manual `useMemo`.

### What This Means for Your Code

If you're using Next.js 15 with `reactCompiler: true`, you can remove most manual `useMemo` and `useCallback` calls. The compiler handles them:

```tsx
// With the React Compiler enabled, this is fine:
function TodoList({ todos, onToggle }) {
  // No useMemo needed — compiler memoizes filtered
  const pending = todos.filter(t => !t.done)

  // No useCallback needed — compiler handles stable references
  const handleToggle = (id) => onToggle(id)

  return pending.map(t => <TodoItem key={t.id} todo={t} onToggle={handleToggle} />)
}
```

**What the compiler doesn't fix:**
- External side effects in render (accessing `Date.now()`, random values)
- Non-pure components (mutations during render)
- Context consumer re-renders — still need to split contexts

---

## Common Mistakes Reference

| Mistake | Why It's Wrong | Fix |
|---|---|---|
| `useCallback` without `React.memo` on child | Child always re-renders anyway | Remove `useCallback` or add `React.memo` |
| `useMemo` for primitive computation | Comparison overhead > computation | Remove `useMemo` |
| `useMemo` with all parent props in deps | Defeats the purpose — any change invalidates | Split into smaller components |
| `useCallback` with empty deps but using closure vars | Stale closure — reads old values | Add the values to deps |
| `React.memo` with inline object props | New object reference every render → always re-renders | useMemo the object in parent |
| Memoizing before profiling | May be solving the wrong problem | Profile first, optimize second |

---

## The Decision Flowchart

Before adding `useMemo` or `useCallback`, ask:

1. **Have I profiled this?** If not, stop. Profile first.
2. **Is this computation >1ms?** If no, `useMemo` adds overhead for no benefit.
3. **Is this function passed to a `React.memo`'d child?** If no, `useCallback` buys nothing.
4. **Is this value used as a dep in another hook?** If no, see if you can restructure to avoid the dep.
5. **Am I on Next.js 15 with React Compiler?** If yes, the compiler probably handles it.

The default should be: **no memoization**. Add it when profiling shows a specific, measurable problem.

Performance work that isn't driven by data is just speculation dressed up as optimization. React is fast. Your users will thank you more for a feature than for a 2ms render improvement they can't perceive.

---

*Wilson Xu writes about React, TypeScript, and frontend performance. GitHub: [chengyixu](https://github.com/chengyixu).*
