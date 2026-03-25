# CSS Cascade Layers: Taking Back Control of Specificity

CSS has always had a specificity problem. The cascade — the algorithm that determines which CSS rule wins when multiple rules target the same element — is weighted by selector type. An ID selector beats a class selector. A class selector beats an element selector. This works fine until your project grows, you add third-party stylesheets, and you're importing component libraries with their own naming conventions. At that point, you're managing specificity conflicts with `!important`, increasingly specific selectors, and inline styles — none of which are maintainable.

CSS Cascade Layers (`@layer`) solve this. They're a first-class part of the CSS Cascade — a layer of abstraction over specificity — that lets you explicitly declare which CSS has priority without fighting specificity. Styles in a higher-priority layer win over styles in a lower layer, regardless of selector specificity within each layer. And third-party CSS can be isolated into its own layer, so it can never override your application's styles regardless of how many IDs or `!important` flags it uses.

This article covers how `@layer` works, how it changes CSS architecture for large projects, and the practical patterns that make it indispensable.

---

## The Problem: Specificity Wars

Before `@layer`, specificity conflicts in large CSS codebases were managed through convention, not through the cascade itself. BEM naming conventions, CSS-in-JS scoping, Shadow DOM encapsulation — these are all workaround solutions to the fact that CSS's default specificity system offers no escape hatch.

Here's the classic problem. You import a date picker library:

```css
/* date-picker-lib.css */
.dp-container { background: white; }
.dp-input { padding: 8px; }
#dp-main.dp-input { padding: 12px; } /* Library uses ID to force override */
```

Your own input styles:

```css
/* app.css */
.input {
  padding: 16px;
  border: 2px solid currentColor;
}
```

The ID selector `#dp-main.dp-input` has higher specificity than `.input`, so the library wins. Your `padding: 16px` is ignored. To fix this, you have to write an even more specific selector or reach for `!important` — both terrible options.

With `@layer`, you can declare that your application's styles always take priority, regardless of what specificity games the library plays:

```css
@layer reset, lib, app;

@layer app {
  .input { padding: 16px; }
}

@layer lib {
  /* Any specificity in here — IDs, !important — loses to @layer app */
  .dp-container { background: white; }
  #dp-main.dp-input { padding: 12px; }
}
```

The `@layer reset, lib, app;` declaration at the top defines the layer order: reset first, then lib, then app. Since `app` comes last, it has the highest priority. The ID selector in `lib` loses cleanly — no `!important` needed, no selector specificity battles, just the declared layer order.

---

## Defining and Ordering Layers

The syntax for `@layer` has two forms.

**Unnamed layers** — you can declare a layer without naming it, which creates an anonymous layer. Anonymous layers can't be referred to later (for adding styles to them), but they still participate in cascade ordering:

```css
@layer {
  /* Anonymous layer — styles here */
  p { margin: 1em; }
}
```

**Named layers** — the practical form, where you declare a layer name and can reference it throughout your stylesheet:

```css
@layer base {
  p { margin: 1em 0; }
}

@layer components {
  .card { background: white; border-radius: 8px; }
}

@layer utilities {
  .mt-0 { margin-top: 0; }
}
```

**Layer order** is determined by the first time a layer name appears in the CSS — either in a `@layer` declaration or inline in an `@layer` statement. The safest pattern is to declare the full layer order upfront:

```css
@layer reset, base, theme, components, utilities;
```

This line alone establishes the priority order before any actual styles are loaded. It doesn't matter what order styles appear in the file — if `components` is declared before `utilities` in the layer order, utilities always win.

---

## Nesting Layers

Layers can be nested inside other layers, creating a hierarchy:

```css
@layer design-system {
  @layer reset {
    * { box-sizing: border-box; }
  }

  @layer components {
    .button { border-radius: 4px; }
  }
}
```

To add styles to a nested layer, use the dot notation:

```css
@layer design-system.components {
  .button { padding: 8px 16px; }
}
```

The cascade applies both between top-level layers and within nested layers. Styles in `design-system.reset` still cascade against each other normally, but the `design-system` hierarchy itself is isolated from other top-level layers.

---

## The Key Behavior: Specificity Within Layers is Preserved, Not Cross-Layer

This is the most important thing to understand about `@layer`, and it's the source of most confusion.

**Within a layer**, specificity works exactly as it always has. `.button` beats `button`, `#submit` beats `.button`, and so on. The cascade within a layer is unchanged.

**Between layers**, layer priority wins. A low-specificity selector in a higher-priority layer beats a high-specificity selector in a lower-priority layer. Every time.

```css
@layer lib, app;

@layer lib {
  #login-form .button { padding: 4px; } /* ID selector — high specificity within lib */
}

@layer app {
  .button { padding: 16px; } /* Class selector — lower specificity within app */
  /* BUT: app layer wins over lib layer, so this wins overall */
}
```

This is the design decision that makes `@layer` powerful. It separates two concerns that CSS always mixed: selector specificity and architectural layering. Layer order handles architecture; specificity handles details within a layer.

---

## Importing CSS Into Layers

You can import CSS files directly into a layer using `@import` with the `layer` keyword:

```css
@import url('normalize.css') layer(reset);
@import url('date-picker.css') layer(lib);
@import url('components.css') layer(components);
```

This is the cleanest way to integrate third-party CSS. Instead of hoping their selectors don't conflict with yours, you explicitly declare which layer they're in. Their CSS is isolated to that layer and can only compete within it — your application layer wins by default.

If a library ships its own `@layer` definitions, importing it into a layer means those layers become nested inside yours:

```css
@import url('some-lib.css') layer(lib);
```

If `some-lib.css` defines its own `@layer components` and `@layer utilities`, those become `lib.components` and `lib.utilities` — nested inside your `lib` layer. Their internal layering is preserved, but the `lib` vs `app` boundary still applies.

---

## @layer and the !important Counter-Cascade

There's a subtle interaction between `@layer` and `!important`. Normally, `!important` in CSS elevates a declaration above the normal cascade — it wins even over inline styles. With `@layer`, `!important` declarations in a lower-priority layer are still overridden by normal declarations in a higher-priority layer.

This is actually intuitive, but it means the cascade order for `!important` is inverted:

```css
@layer lib, app;

@layer lib {
  .button {
    padding: 4px !important; /* Important but lower layer */
  }
}

@layer app {
  .button {
    padding: 16px; /* Normal — wins over !important in lower layer */
  }
}
```

The `!important` declaration in `lib` loses to the normal declaration in `app`. This is one of the most elegant aspects of the design — it means third-party `!important` flags can't break your styles. You don't need to fight `!important` with `!important` in return.

---

## The Practical Architecture: A Suggested Layer Stack

For a typical web application, here's a layer architecture that scales:

```css
/* 1. Declare the complete layer order upfront */
@layer reset, base, theme, layout, components, patterns, utilities;

/* 2. Reset — normalize browser defaults */
@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  /* etc. */
}

/* 3. Base — element selectors, typography defaults */
@layer base {
  body { font-family: system-ui, sans-serif; }
  h1 { font-size: 2rem; font-weight: 700; }
  a { color: inherit; }
}

/* 4. Theme — design tokens, CSS custom properties, brand colors */
@layer theme {
  :root {
    --color-primary: oklch(55% 0.2 250);
    --space-unit: 1rem;
    --radius-md: 8px;
  }
}

/* 5. Layout — macro-level structural styles */
@layer layout {
  .container { max-width: 1200px; margin: 0 auto; padding: 0 var(--space-unit); }
  .grid { display: grid; gap: var(--space-unit); }
}

/* 6. Components — UI components, scoped to component classes */
@layer components {
  .button { border-radius: var(--radius-md); padding: calc(var(--space-unit) * 0.75); }
  .card { background: white; border-radius: var(--radius-md); }
}

/* 7. Patterns — composable multi-component patterns */
@layer patterns {
  .product-card { /* Composes: .card + .grid-item + specific layout */ }
}

/* 8. Utilities — single-purpose, high-specificity overrides */
@layer utilities {
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
  .mt-0 { margin-top: 0; }
}
```

The principle: **higher layers compose from lower layers**. Components can use layout styles. Utilities are the highest layer — the escape hatch for one-off overrides. Reset is the lowest — the foundation everything else builds on.

---

## Real Pattern: Preventing Third-Party CSS from Breaking Your Site

The single most practical use of `@layer` is safely importing third-party CSS. Here's how to do it correctly:

```css
/* First: declare your layer order, with a slot for third-party */
@layer reset, lib, base, theme, layout, components, patterns, utilities;

/* Then import lib code into the lib layer */
@import url('normalize.css') layer(reset);     /* normalize goes into reset */
@import url('photobook.min.css') layer(lib);  /* Third-party UI kit goes into lib */
@import url('datepicker.css') layer(lib);     /* Also lib */

/* Your app styles in higher layers */
@layer components {
  /* Your buttons vs lib's buttons — your layer wins */
  .button { padding: 16px; }
}
```

Now it doesn't matter what specificity games `photobook.min.css` plays with IDs, `!important`, or deeply nested selectors. Your component styles are in a higher layer and always win.

---

## Real Pattern: Progressive Enhancement with @layer

When you're migrating from one design system to another, `@layer` makes a staged migration clean:

```css
/* Start: declare both systems in layer order */
@layer legacy, modern;

/* Legacy system in its own layer */
@layer legacy {
  .header { background: #333; color: white; }
  .btn { padding: 6px 12px; }
}

/* New system in a higher layer — overrides legacy automatically */
@layer modern {
  .header { background: var(--color-primary); }
  .btn { padding: 12px 24px; border-radius: 8px; }
}
```

As you migrate components, you move them from `legacy` to `modern`. The layer order handles the cascade — no specificity battles, no `!important`, no worried grep for where that old style is coming from.

---

## Detecting @layer Support

Feature detection is straightforward:

```css
@supports (container-type: inline-size) {
  /* Modern layout features */
}

@supports not (top: 0) {
  /* Very old browsers */
}

/* @layer itself can be detected with @supports */
@supports selector(:is(*, *)) {
  /* All browsers that support @layer (Chrome 99+, Safari 15.4+, Firefox 97+) */
}
```

In JavaScript:

```javascript
if (CSS.supports('top: 0')) {
  // Native CSS is supported
}
```

Browser support as of 2026: Chrome 99+, Firefox 97+, Safari 15.4+. That's approximately 95% global coverage. The remaining 5% (mostly older mobile browsers) will just use whatever CSS comes last in the cascade without layer ordering — which is usually fine for fallback styles.

---

## Conclusion

CSS Cascade Layers solve a problem that the CSS community has been working around for decades. The `@layer` syntax gives you a first-class primitive for managing CSS architecture — not through naming conventions, not through specificity games, not through Shadow DOM encapsulation, but through the cascade itself.

The key insight is that `@layer` separates two concerns: **selector specificity** (which handles conflicts within a layer) and **architectural priority** (which handles which layer wins overall). This separation is what makes the feature so powerful — you stop thinking about how specific a selector is and start thinking about which layer a stylesheet belongs to.

For projects using third-party CSS, `@layer` is essential. Isolate vendor code in its own layer and your application styles automatically take priority. For teams adopting a design system, `@layer` makes layered migrations clean. For any CSS codebase growing beyond a single stylesheet, `@layer` gives you an explicit, maintainable architecture instead of a cascade of specificity workarounds.
