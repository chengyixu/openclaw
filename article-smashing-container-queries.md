# The Complete Guide to CSS Container Queries in Production

*Published target: Smashing Magazine | Category: CSS, Frontend, Responsive Design*

---

Responsive design has a problem we've quietly accepted for years: components don't know where they live. A card component inside a sidebar behaves identically to the same card in a full-width hero — unless you override styles at the page level, outside the component itself.

Container queries fix this. After years of being "the most requested CSS feature," they shipped in all major browsers in late 2022. In 2026, browser support stands at 94%+. The question is no longer "can I use this?" It's "how do I use this well in production?"

This guide is that answer. We'll go from fundamentals to real production patterns, including the sharp edges that documentation rarely covers.

---

## The Core Concept

Media queries ask: "How wide is the viewport?"
Container queries ask: "How wide is my container?"

```css
/* Media query — depends on viewport */
@media (min-width: 768px) {
  .card { flex-direction: row; }
}

/* Container query — depends on parent element */
@container (min-width: 400px) {
  .card { flex-direction: row; }
}
```

For that second rule to work, the parent element needs to be a **containment context**:

```css
.card-wrapper {
  container-type: inline-size;
}
```

That's the whole mental model. A container establishes a size context. Children can query that context. Components become genuinely portable.

---

## Container Types: Choosing the Right One

There are three `container-type` values:

### `inline-size`

The most common. Creates containment based on the inline axis (horizontal in English/left-to-right languages).

```css
.sidebar {
  container-type: inline-size;
}
```

Use this for almost everything. Most layout decisions are width-based.

### `size`

Creates containment on both axes — inline (width) and block (height).

```css
.modal {
  container-type: size;
}
```

This enables queries like `@container (min-height: 300px)`, but it comes with a significant constraint: **you can't use percentage-based heights inside a `size` container without explicitly setting the container's height**. This trips up many developers in production.

### `normal`

The default. Does not create a size containment context — only style containment. Useful when you want to use `container-name` for style queries without affecting layout.

---

## Named Containers: Precise Targeting

When containers are nested, you need to specify which container you're querying:

```css
.page-layout {
  container-type: inline-size;
  container-name: page;
}

.sidebar {
  container-type: inline-size;
  container-name: sidebar;
}

/* This queries the nearest container named "sidebar" */
@container sidebar (min-width: 300px) {
  .widget { padding: 1.5rem; }
}

/* This queries the nearest container named "page" */
@container page (min-width: 900px) {
  .widget { font-size: 1.25rem; }
}
```

The shorthand for both properties:

```css
.sidebar {
  container: sidebar / inline-size;
}
```

Named containers are especially important in component libraries where nesting is deep and unpredictable. Name your containers. It prevents hard-to-debug style inheritance issues.

---

## Container Query Units

Container queries come with their own set of units — arguably the most underused feature:

| Unit  | Meaning                             |
|-------|-------------------------------------|
| `cqw` | 1% of container's inline size (width) |
| `cqh` | 1% of container's block size (height) |
| `cqi` | 1% of container's inline size       |
| `cqb` | 1% of container's block size        |
| `cqmin` | Smaller of `cqi` or `cqb`         |
| `cqmax` | Larger of `cqi` or `cqb`          |

This unlocks fluid typography that's relative to the component, not the viewport:

```css
.card {
  container-type: inline-size;
}

.card__title {
  /* Font size scales with card width, not viewport width */
  font-size: clamp(1rem, 4cqw, 1.5rem);
}
```

Compare this to viewport units (`vw`): a heading inside a narrow sidebar wouldn't scale down — it would just be too large. Container units solve this.

---

## A Real Card Component

Let's build a card that adapts to its context — the most common use case:

```html
<div class="card-container">
  <article class="card">
    <img class="card__image" src="..." alt="...">
    <div class="card__body">
      <span class="card__category">Tutorial</span>
      <h2 class="card__title">Building Zero-Config Tools</h2>
      <p class="card__excerpt">...</p>
      <a class="card__link" href="#">Read more</a>
    </div>
  </article>
</div>
```

```css
/* The container wrapper */
.card-container {
  container-type: inline-size;
  container-name: card;
}

/* Base styles — mobile-first, single column */
.card {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--surface);
}

.card__image {
  aspect-ratio: 16/9;
  object-fit: cover;
  width: 100%;
}

.card__body {
  padding: 1.25rem;
}

.card__title {
  font-size: clamp(1.1rem, 5cqw, 1.4rem);
  line-height: 1.3;
  margin: 0.5rem 0;
}

/* Medium card: side-by-side layout */
@container card (min-width: 420px) {
  .card {
    grid-template-columns: 200px 1fr;
  }

  .card__image {
    aspect-ratio: 1;
    height: 100%;
  }

  .card__body {
    padding: 1.5rem;
  }
}

/* Large card: more generous spacing, bigger type */
@container card (min-width: 640px) {
  .card {
    grid-template-columns: 280px 1fr;
  }

  .card__body {
    padding: 2rem;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .card__title {
    font-size: clamp(1.4rem, 4cqw, 1.8rem);
  }

  .card__excerpt {
    display: block; /* hidden on smaller sizes */
  }
}

/* Compact: hide non-essential content */
@container card (max-width: 200px) {
  .card__category,
  .card__excerpt {
    display: none;
  }

  .card__image {
    aspect-ratio: 2/1;
  }
}
```

Now drop this card anywhere: a three-column grid, a sidebar, a full-width hero — it adapts to its actual space, not the viewport.

---

## Style Queries: The Hidden Superpower

Size queries get all the attention, but **style queries** are worth knowing:

```css
/* Query a CSS custom property on the container */
@container style(--variant: featured) {
  .card {
    border: 2px solid var(--accent);
    background: var(--surface-featured);
  }
}
```

Usage in HTML:

```html
<div class="card-container" style="--variant: featured">
  <article class="card">...</article>
</div>
```

This is a fundamentally different way to think about component variants. Instead of applying modifier classes to the component itself, you set a custom property on the *container* and let the component respond. The component doesn't need to know anything about context — the context tells it.

Style queries are still flagged as experimental in some implementations, but the pattern is powerful and worth watching.

---

## Production Pattern: The Layout Shell

One common mistake is wrapping every component in a `container-type` element. This adds DOM nodes and can cause confusion. A better pattern is the **layout shell**:

```css
/* The grid system creates all containment contexts */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1.5rem;
}

/* Every grid cell is a container */
.grid > * {
  container-type: inline-size;
}

/* Two-column layout */
.layout-main-sidebar {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 2rem;
}

.layout-main-sidebar > * {
  container-type: inline-size;
}
```

Components placed in these grids automatically get a containment context. No extra wrapper divs needed — the layout system handles it.

---

## Debugging Container Queries

Chrome DevTools has good support for container queries (since Chrome 106). In the Elements panel, hover over a container element and you'll see:

- A "container" badge next to elements with `container-type` set
- A ruler showing the current container size

Firefox DevTools also highlights containers. Look for the "container" badge in the HTML inspector.

For situations where the DevTools visualization isn't enough, a debug utility:

```css
/* Add this to a debug stylesheet — remove before production */
[style*="container-type"],
[class*="container"] {
  outline: 2px dashed hotpink;
  outline-offset: -2px;
}

[style*="container-type"]::before {
  content: " container (" attr(class) ")";
  position: absolute;
  top: 0;
  left: 0;
  background: hotpink;
  color: white;
  font-size: 10px;
  padding: 2px 4px;
  z-index: 9999;
  pointer-events: none;
}
```

---

## The "No Size" Problem

Container queries based on `inline-size` fail silently if the container has no size. This can happen when:

- The container uses `display: contents`
- The container is `position: absolute` or `fixed` with no explicit dimensions
- The container is inside a flex or grid item with `overflow: hidden`

The symptom: your container query styles simply don't apply. The check:

```css
/* This will cause issues */
.wrapper {
  container-type: inline-size;
  display: contents; /* container has no size! */
}

/* This works */
.wrapper {
  container-type: inline-size;
  display: block; /* or flex, grid, etc. */
}
```

If you must use `display: contents`, move the container-type to a different element.

---

## Combining Media Queries and Container Queries

They're not mutually exclusive. The pattern is:

- **Media queries** for layout changes at the page level (sidebar collapses on mobile)
- **Container queries** for component adaptation within a given layout

```css
/* Page-level layout: media query */
@media (max-width: 768px) {
  .page-layout {
    grid-template-columns: 1fr; /* sidebar collapses */
  }
}

/* Component adaptation: container query */
@container (min-width: 400px) {
  .card {
    grid-template-columns: 200px 1fr; /* card goes horizontal */
  }
}
```

The card doesn't need to know if it's in a collapsed sidebar or a full-width grid. The container query handles both cases automatically.

---

## Performance Considerations

Container queries are fast — they're resolved during layout, not paint. But a few patterns are worth knowing:

**Avoid query thrashing.** If every component has its own container, and all containers resize on a single viewport change, you're doing a lot of layout work. Group containment contexts at logical levels.

**`contain: layout style`** gives the browser hints to limit layout recalculation scope. Container queries implicitly add style containment, but adding explicit containment can further optimize rendering:

```css
.isolated-component {
  container-type: inline-size;
  contain: layout style paint;
}
```

**Avoid `@container (max-width: ...)` where possible.** Min-width queries (mobile-first) are generally more performant than max-width queries because the browser can exit earlier when conditions aren't met.

---

## Browser Support and Fallback Strategy

As of 2026, container queries work in:
- Chrome/Edge 105+
- Firefox 110+
- Safari 16+

Global usage coverage: ~94%.

For the remaining 6%, the best fallback is usually to just serve the "base" (smallest) styles. Since container queries are additive, the unstyled state is still functional:

```css
/* Base styles work for everyone */
.card {
  display: block;
  padding: 1rem;
}

/* Enhanced styles for container query support */
@supports (container-type: inline-size) {
  .card-wrapper {
    container-type: inline-size;
  }

  @container (min-width: 400px) {
    .card {
      display: grid;
      grid-template-columns: 200px 1fr;
    }
  }
}
```

The `@supports` block isn't strictly necessary — unsupported `@container` rules are simply ignored. But wrapping related styles together makes the intent clear.

---

## Migrating an Existing Component Library

If you're retrofitting container queries into an existing codebase:

1. **Audit your current media query breakpoints** that target component classes. These are candidates for conversion.

2. **Start with leaf components** (cards, buttons, badges) that appear in multiple contexts. These give you the most return.

3. **Don't remove media queries immediately.** Run both in parallel. Container queries will take precedence in supported browsers; media queries remain the fallback.

4. **Use `container-name`** to avoid accidental inheritance. Every new container should be named.

5. **Test in Chrome DevTools' device simulation** — resize the sidebar, not just the viewport, to test container query behavior.

---

## What's Coming: `@container` for Animations

A feature landing in browsers now: the ability to drive CSS animations and transitions using container query conditions. This means a card can animate its layout change when it crosses a container breakpoint — not just instantly swap styles.

Watch the `@keyframes` in container context spec. It's the final piece that makes container-driven responsive design complete.

---

## The Mindset Shift

Container queries aren't just a new syntax. They represent a different way of thinking about components: **components should be self-contained, context-aware units that don't require external knowledge to render correctly**.

A card shouldn't need a `.card--wide` class added from the outside. A widget shouldn't need a `.sidebar-context` override. The component should look at its space and decide for itself.

That's the promise. After three years of broad browser support, 2026 is the year to fully embrace it.

---

*Wilson Xu writes about CSS architecture, design systems, and the craft of building components that scale. He maintains several open-source frontend tools.*
