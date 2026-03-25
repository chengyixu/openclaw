# Building Beautiful CLI Interfaces with Ink and React

Command-line tools don't have to be ugly. While most developers associate React with web browsers and mobile apps, a library called Ink brings the same component model, hooks, and JSX syntax to the terminal. If you've ever wished you could build a CLI dashboard the same way you build a web UI, Ink is exactly what you need.

In this guide, we'll explore what Ink is, how it works, and build a fully interactive todo app that runs entirely in the terminal.

## What Is Ink?

Ink is a React renderer for the terminal. Just as React DOM renders components to the browser and React Native renders them to mobile screens, Ink renders React components to terminal output. You write JSX, use `useState`, `useEffect`, and all the hooks you already know, and Ink handles translating that into ANSI escape codes that paint your terminal.

Under the hood, Ink uses Yoga (the same flexbox layout engine React Native uses) to calculate layouts. This means you get real flexbox support in the terminal — `flexDirection`, `justifyContent`, `alignItems`, padding, margin, and more.

Install it alongside React:

```bash
npm install ink react
```

You'll also want the Babel or TypeScript setup to handle JSX. The fastest way to get started is with TypeScript:

```bash
npm install --save-dev typescript @types/react tsx
```

## JSX Components That Render to the Terminal

Ink provides a small set of primitive components that map to terminal concepts:

- **`<Text>`** — renders text with optional styling (color, bold, italic, underline, strikethrough)
- **`<Box>`** — a flexbox container, analogous to `<div>` on the web
- **`<Newline>`** — inserts a blank line
- **`<Spacer>`** — a flex spacer that pushes elements apart
- **`<Static>`** — renders items that should not re-render (useful for log-style output)
- **`<Transform>`** — applies a string transformation to its children

Here's a minimal Ink app:

```tsx
import React from 'react';
import { render, Text, Box } from 'ink';

function App() {
  return (
    <Box flexDirection="column" padding={1}>
      <Text bold color="green">Welcome to my CLI tool</Text>
      <Text dimColor>Built with Ink and React</Text>
    </Box>
  );
}

render(<App />);
```

Run this with `npx tsx app.tsx` and you'll see styled, padded text in your terminal. The `<Box>` component handles layout with flexbox properties. The `<Text>` component handles styling with props like `color`, `bold`, `dimColor`, `italic`, and `underline`. Colors accept standard terminal color names, hex codes, and RGB values.

## State Management with useState and useEffect

Because Ink is just React, all standard hooks work exactly as expected. When state changes, Ink re-renders the terminal output efficiently, only updating the parts that changed.

```tsx
import React, { useState, useEffect } from 'react';
import { render, Text, Box } from 'ink';

function Timer() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Box>
      <Text>Elapsed: </Text>
      <Text bold color="cyan">{seconds}s</Text>
    </Box>
  );
}

render(<Timer />);
```

This renders a live-updating timer in the terminal. Every second, the state updates, Ink re-renders, and the terminal display changes in place. No flickering, no clearing the screen manually, no cursor manipulation. React's reconciliation handles it all.

## Building a Dashboard with Box, Text, and Spinner

Ink's flexbox support makes it straightforward to build multi-panel dashboards. Combined with `ink-spinner` for loading indicators, you can create informative CLI interfaces:

```bash
npm install ink-spinner
```

```tsx
import React, { useState, useEffect } from 'react';
import { render, Text, Box, Spacer } from 'ink';
import Spinner from 'ink-spinner';

function Dashboard() {
  const [status, setStatus] = useState('loading');
  const [count, setCount] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setStatus('ready'), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setCount(c => c + 1), 500);
    return () => clearInterval(interval);
  }, []);

  return (
    <Box flexDirection="column" padding={1} borderStyle="round" borderColor="blue">
      <Box justifyContent="space-between">
        <Text bold>System Dashboard</Text>
        <Text dimColor>v1.0.0</Text>
      </Box>

      <Box marginTop={1}>
        <Box flexDirection="column" width="50%">
          <Text underline>Status</Text>
          {status === 'loading' ? (
            <Text><Spinner type="dots" /> Loading...</Text>
          ) : (
            <Text color="green">Ready</Text>
          )}
        </Box>

        <Box flexDirection="column" width="50%">
          <Text underline>Metrics</Text>
          <Text>Events processed: <Text bold color="yellow">{count}</Text></Text>
        </Box>
      </Box>
    </Box>
  );
}

render(<Dashboard />);
```

This creates a bordered dashboard with two columns, a spinner that transitions to a "Ready" status, and a live counter. The `borderStyle` prop on `<Box>` supports several styles: `single`, `double`, `round`, `bold`, `singleDouble`, `doubleSingle`, `classic`, and `arrow`.

## User Input Handling with useInput

Ink provides a `useInput` hook for capturing keyboard input. It receives the input character and a key object that tells you about modifier keys and special keys:

```tsx
import React, { useState } from 'react';
import { render, Text, Box, useInput } from 'ink';

function NavigableList() {
  const items = ['Build project', 'Run tests', 'Deploy', 'Exit'];
  const [cursor, setCursor] = useState(0);

  useInput((input, key) => {
    if (key.upArrow) {
      setCursor(prev => Math.max(0, prev - 1));
    }
    if (key.downArrow) {
      setCursor(prev => Math.min(items.length - 1, prev + 1));
    }
    if (key.return) {
      // Handle selection
    }
  });

  return (
    <Box flexDirection="column" padding={1}>
      <Text bold marginBottom={1}>Select an action:</Text>
      {items.map((item, i) => (
        <Text key={item}>
          <Text color={i === cursor ? 'blue' : undefined}>
            {i === cursor ? '>' : ' '} {item}
          </Text>
        </Text>
      ))}
    </Box>
  );
}

render(<NavigableList />);
```

The `key` object exposes properties like `upArrow`, `downArrow`, `leftArrow`, `rightArrow`, `return`, `escape`, `tab`, `backspace`, `delete`, and `meta` (for Alt), `ctrl`, and `shift` modifiers. This gives you everything you need to build interactive navigation.

## Full-Screen Apps with useApp

The `useApp` hook provides the `exit` function to gracefully terminate your Ink application. Combined with `useStdout` for terminal dimensions and careful layout, you can build full-screen terminal applications:

```tsx
import React from 'react';
import { render, Text, Box, useApp, useInput, useStdout } from 'ink';

function FullScreenApp() {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const width = stdout.columns;
  const height = stdout.rows;

  useInput((input, key) => {
    if (input === 'q' || key.escape) {
      exit();
    }
  });

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor="gray"
    >
      <Box justifyContent="center" paddingY={1}>
        <Text bold color="magenta">Full Screen App</Text>
      </Box>
      <Box flexGrow={1} justifyContent="center" alignItems="center">
        <Text>Press 'q' or Escape to quit</Text>
      </Box>
      <Box justifyContent="center" paddingY={1}>
        <Text dimColor>Terminal size: {width}x{height}</Text>
      </Box>
    </Box>
  );
}

render(<FullScreenApp />);
```

The `exit` function cleans up Ink's rendering and restores the terminal to its normal state. Always provide a way for users to exit your app cleanly.

## When to Use Ink vs Blessed vs Plain Chalk

Each tool occupies a different niche:

**Ink** is the right choice when you want a modern, component-based architecture for your CLI. It excels at interactive tools with multiple updating sections, dashboards, form wizards, and any CLI that benefits from React's state management. Its flexbox layout makes complex layouts manageable. The downside is bundle size and startup time — Ink pulls in React, Yoga, and the reconciler.

**Blessed** (and its maintained fork blessed-contrib) is a lower-level terminal UI library that gives you raw control over the terminal. It supports mouse events, scrollable lists, and complex widgets like charts and tables out of the box. Choose blessed when you need pixel-level control or heavy widget sets that Ink doesn't provide. However, blessed is largely unmaintained and has a steeper learning curve.

**Plain Chalk** (with ora, inquirer, listr2, etc.) is best for simple, linear CLI tools. If your tool runs a sequence of tasks and prints output, you don't need Ink's reactivity. Chalk for colors, ora for spinners, inquirer for prompts — this combination is lightweight, fast to start, and sufficient for most CLI tools.

The rule of thumb: if your CLI output changes over time in multiple places, use Ink. If it runs linearly and prints results, use Chalk and friends.

## Complete Example: Interactive Todo App in the Terminal

Let's tie everything together with a fully functional todo app:

```tsx
import React, { useState } from 'react';
import { render, Text, Box, useInput, useApp } from 'ink';

interface Todo {
  id: number;
  text: string;
  done: boolean;
}

function TodoApp() {
  const { exit } = useApp();
  const [todos, setTodos] = useState<Todo[]>([
    { id: 1, text: 'Learn Ink', done: false },
    { id: 2, text: 'Build a CLI tool', done: false },
    { id: 3, text: 'Publish to npm', done: false },
  ]);
  const [cursor, setCursor] = useState(0);
  const [inputMode, setInputMode] = useState(false);
  const [inputValue, setInputValue] = useState('');

  useInput((input, key) => {
    if (inputMode) {
      if (key.return) {
        if (inputValue.trim()) {
          setTodos(prev => [
            ...prev,
            { id: Date.now(), text: inputValue.trim(), done: false },
          ]);
        }
        setInputValue('');
        setInputMode(false);
      } else if (key.escape) {
        setInputValue('');
        setInputMode(false);
      } else if (key.backspace || key.delete) {
        setInputValue(prev => prev.slice(0, -1));
      } else if (!key.ctrl && !key.meta && input) {
        setInputValue(prev => prev + input);
      }
      return;
    }

    if (key.upArrow) {
      setCursor(prev => Math.max(0, prev - 1));
    } else if (key.downArrow) {
      setCursor(prev => Math.min(todos.length - 1, prev + 1));
    } else if (input === ' ' || key.return) {
      setTodos(prev =>
        prev.map((t, i) => (i === cursor ? { ...t, done: !t.done } : t))
      );
    } else if (input === 'a') {
      setInputMode(true);
    } else if (input === 'd') {
      setTodos(prev => {
        const next = prev.filter((_, i) => i !== cursor);
        if (cursor >= next.length && next.length > 0) {
          setCursor(next.length - 1);
        }
        return next;
      });
    } else if (input === 'q') {
      exit();
    }
  });

  const doneCount = todos.filter(t => t.done).length;

  return (
    <Box flexDirection="column" padding={1} borderStyle="round" borderColor="cyan">
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color="cyan">Todo App</Text>
        <Text dimColor>{doneCount}/{todos.length} completed</Text>
      </Box>

      {todos.length === 0 ? (
        <Text italic dimColor>No todos yet. Press 'a' to add one.</Text>
      ) : (
        todos.map((todo, i) => (
          <Text key={todo.id}>
            <Text color={i === cursor ? 'cyan' : undefined}>
              {i === cursor ? '>' : ' '}{' '}
            </Text>
            <Text color={todo.done ? 'green' : 'white'} strikethrough={todo.done}>
              {todo.done ? '[x]' : '[ ]'} {todo.text}
            </Text>
          </Text>
        ))
      )}

      {inputMode && (
        <Box marginTop={1}>
          <Text color="yellow">New todo: </Text>
          <Text>{inputValue}<Text dimColor>|</Text></Text>
        </Box>
      )}

      <Box marginTop={1} flexDirection="column">
        <Text dimColor>
          {inputMode
            ? 'Enter to save / Escape to cancel'
            : 'Space: toggle / a: add / d: delete / q: quit'}
        </Text>
      </Box>
    </Box>
  );
}

render(<TodoApp />);
```

Save this as `todo.tsx`, run it with `npx tsx todo.tsx`, and you have a fully interactive todo app in your terminal. Arrow keys navigate, space toggles completion, `a` enters add mode with inline text input, `d` deletes the selected item, and `q` exits cleanly.

## Going Further

The Ink ecosystem includes several useful companion packages:

- **ink-text-input** — a proper text input component with cursor support
- **ink-select-input** — a select/dropdown component
- **ink-table** — render tabular data
- **ink-gradient** — gradient-colored text
- **ink-big-text** — large figlet-style text
- **ink-link** — clickable terminal hyperlinks (in supported terminals)
- **pastel** — a framework for building CLI apps with Ink, providing routing, commands, and argument parsing

Ink has matured into a genuinely practical tool for building CLIs. If you're already comfortable with React, there's almost no learning curve. You get reactive rendering, composable components, and a familiar mental model — all running in the terminal. The next time you're building a CLI that needs more than plain text output, give Ink a try.
