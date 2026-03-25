# The Art of Naming npm Packages: A Guide to Standing Out on the Registry

With over 2.5 million packages on npm and thousands more published every week, your package name is the first — and sometimes only — impression you make on a potential user. It appears in `package.json` files across millions of projects. It gets typed into terminals by developers who are tired, distracted, and ready to move on to the next dependency if yours feels wrong.

Yet naming remains one of the most undervalued parts of the package development process. Developers spend weeks architecting code, writing tests, and polishing documentation, then spend five minutes brainstorming a name before hitting `npm publish`. That is a mistake.

This guide covers everything you need to know about naming npm packages well — from discoverability and SEO to trademark pitfalls, scoping strategies, and the hard-won lessons from naming over 47 CLI tools and libraries.

## Why Your Package Name Matters More Than You Think

A package name does three jobs simultaneously. It tells developers what the tool does. It helps them find it in search results. And it builds trust before a single line of documentation is read.

Consider the difference between discovering a package called `fq` versus one called `file-query-cli`. The first is mysterious. The second is self-explanatory. Depending on your audience, either could be the right choice — but neither is accidental.

**Discoverability** is the most immediate concern. When a developer searches npm for "markdown parser," packages with those words in their name rank higher than those that rely solely on keywords or descriptions. The name `markdown-it` tells you exactly what it does while being short enough to type comfortably. The name `remarkable` is evocative but requires you to already know what it is.

**Trust** comes from professionalism. A well-named package signals that the author thought carefully about the developer experience. Names with random numbers (`parser37`), leetspeak (`h4ck-tools`), or excessive punctuation feel amateur. Names that follow conventions feel reliable.

**Memorability** determines whether developers can recommend your tool in conversation. "Just use chalk for terminal colors" is a sentence that works because the name is one syllable, easy to spell, and distinct. Try recommending `terminal-color-output-formatter-utility` in a Slack message.

## Checking Name Availability Before You Build

Nothing is more demoralizing than finishing a package and discovering the name is taken. Check early and check often.

The fastest method is the command line:

```bash
npm view your-proposed-name
```

If the package exists, you will see its metadata. If it does not, you will see an E404 error — which in this case is good news.

For a broader search, use the npm website or npms.io, which provides quality scores and search rankings. This helps you understand not just whether a name is taken, but whether similar names are taken and how competitive the space is.

A less obvious check: search GitHub. Even if a name is not published on npm, someone may have a repository with that name and plans to publish. You do not want to race them to the registry.

Also check for **deprecated or abandoned packages**. A name might be "taken" by a package with zero downloads, no updates in five years, and a single file that exports an empty object. npm has a dispute resolution process for these cases, but it is slow. Better to find an available name than to fight for a squatted one.

One workflow that saves time: maintain a running list of names you like. When inspiration strikes — in the shower, on a walk, reading someone else's code — write the name down. When your next project needs a name, you have a shortlist ready.

## Scoped vs. Unscoped Packages: The @org/pkg Decision

npm supports two naming formats: unscoped (`lodash`) and scoped (`@angular/core`). The choice between them is more strategic than it appears.

### Unscoped packages

Unscoped names live in a single global namespace. They are shorter to type, easier to remember, and feel more "official" to many developers. When someone sees `express` in a dependency list, they do not wonder who published it.

The downside is competition. Good unscoped names are scarce. Single-word names are nearly extinct. Two-word names are going fast. You are increasingly pushed toward longer, more awkward constructions.

### Scoped packages

Scoped packages live under an organization namespace: `@myorg/package-name`. They offer several advantages:

- **Name availability**: You only compete within your own scope. `@yourname/utils` is always available if you own the scope.
- **Branding**: Scopes group related packages visually. `@babel/core`, `@babel/parser`, `@babel/cli` — the relationship is immediately clear.
- **Trust signals**: An `@vercel/` prefix carries the reputation of the organization behind it.

The downsides are real, though. Scoped packages are longer to type. They feel less "universal." Developers unfamiliar with your organization may hesitate before installing `@randomorg/critical-dependency`. And in some older tooling, scoped packages occasionally cause path resolution issues (though this has largely been resolved).

**Our recommendation**: Use scoped packages when you are building a suite of related tools or when you have organizational branding that adds value. Use unscoped packages when you want maximum reach and memorability for a standalone tool.

## Naming Conventions That Work

npm has one hard rule: package names must be lowercase, URL-safe, and cannot start with a dot or underscore. Everything else is convention — but conventions matter.

### Kebab-case is king

The npm ecosystem overwhelmingly uses kebab-case: `my-package-name`. This is not arbitrary. Kebab-case is readable, works in URLs without encoding, and matches how developers naturally break up words when typing.

Avoid camelCase (`myPackageName`), snake_case (`my_package_name`), or no separation (`mypackagename`). They work technically but feel out of place on npm and make your package harder to find.

### Meaningful suffixes

Suffixes communicate what kind of package you are publishing:

- **`-cli`**: A command-line tool (`create-react-app`, `vercel-cli`). This suffix sets expectations — the package has a `bin` field and is meant to be run from the terminal.
- **`-js`**: Sometimes used to distinguish a JavaScript implementation from packages in other ecosystems (`pdf-js`, `chart-js`). Use sparingly — on npm, everything is JavaScript.
- **`-kit`**: A collection of utilities or a framework (`react-native-kit`). Implies breadth rather than a single focused function.
- **`-loader`**, **`-plugin`**, **`-adapter`**: These suffixes indicate that the package extends another tool. They are particularly common in the webpack and Babel ecosystems.

### Prefixes to consider

- **`create-`**: Reserved by convention for project scaffolding tools (`create-react-app`, `create-next-app`). The `npm create` command automatically maps to packages with this prefix.
- **`eslint-config-`**, **`babel-plugin-`**, **`webpack-loader-`**: Ecosystem conventions that enable automatic discovery. If you are writing a plugin for an established tool, follow its naming convention exactly.
- **`re-`**, **`un-`**, **`de-`**: Prefixes that imply transformation or reversal. `unbuild`, `defu`, `recast` — these read naturally and suggest action.

## SEO for npm: Getting Found

npm search is not Google, but it has its own ranking algorithm, and you can optimize for it.

### The name field

The package name is the strongest signal. If your package parses CSV files, having "csv" in the name helps enormously. `csv-parser` will rank higher than `tabular-data-interpreter` for the search query "csv."

### The description field

The `description` in `package.json` is the second-strongest signal and appears directly in search results. Make it concise, keyword-rich, and human-readable:

```json
{
  "description": "Fast, streaming CSV parser for Node.js with TypeScript support"
}
```

This description hits multiple search terms (CSV, parser, Node.js, TypeScript, streaming) while remaining natural to read.

### The keywords array

Keywords help with long-tail searches. Include synonyms, related terms, and use-case descriptions:

```json
{
  "keywords": ["csv", "parser", "tsv", "delimiter", "streaming", "transform", "data", "import"]
}
```

Do not stuff keywords with unrelated terms. npm's search algorithm penalizes this, and developers who find your package through misleading keywords will leave negative feedback.

### README quality

npms.io (which powers much of the npm search experience) factors in README quality, including length, presence of code examples, badges, and links. A well-structured README with a clear "Getting Started" section improves your search ranking.

## Avoiding Name Squatting and Trademark Issues

npm takes name squatting seriously. Publishing an empty package to reserve a name you are not using violates npm's terms of service. If reported, the name can be transferred to someone with a legitimate use.

More importantly, trademark law applies to package names. You cannot name your package `google-auth` and imply affiliation with Google. You cannot call it `react-native-official` if you are not part of the React Native team. Even names that are similar enough to cause confusion can trigger takedown requests.

**Safe practices**:

- Do not include another company's trademark in your package name unless you are building a genuine integration and make the unofficial nature clear (e.g., `unofficial-slack-client`).
- Do not register names you have no immediate plans to use.
- If you want to reserve a name for a project in active development, publish a minimal but real package with a README explaining what is coming.
- If you receive a trademark dispute, respond promptly. npm's dispute resolution process is faster and less painful if you engage cooperatively.

## What Makes a Great CLI Tool Name

CLI tools have unique naming requirements because they are typed repeatedly in terminals. The best CLI names share several traits:

**Short**: One or two syllables is ideal. `git`, `npm`, `yarn`, `pnpm`, `bun`, `deno` — the most-used tools are all short. Every extra character is friction.

**Memorable**: The name should stick after hearing it once. `esbuild` tells you it builds things, and it is fast (the "es" suggests ESModules). `turbo` implies speed. `prettier` implies making things pretty.

**Verb-like or action-oriented**: CLI tools do things. Names that suggest action feel natural in a terminal context. `grep`, `curl`, `wget`, `rsync` — these read like verbs. `serve`, `patch`, `lint`, `test` — these are literally verbs.

**Distinct from existing commands**: Before naming your CLI tool `test`, check whether that command already exists in common shells. `which test` will show you that `test` is a bash built-in. Shadowing existing commands causes confusion and path issues.

**Easy to type**: Avoid names that require awkward finger movements. Names with alternating hands on the keyboard are easiest to type. Avoid consecutive characters on the same finger.

## Case Studies: What Successful Names Got Right

### chalk

One syllable. A physical metaphor for coloring (chalk on a blackboard). Easy to spell. Completely unique on npm — no one confuses it with another package. The name suggests its purpose without being literal. You do not think "terminal ANSI escape code wrapper" — you think "chalk adds color," which is exactly right.

### express

A word that means both "fast" and "to convey." For a web framework, both meanings apply. It is a real English word, easy to remember, and carries positive connotations. The name predates the explosion of npm packages, which gave it the advantage of securing a single common word.

### webpack

A compound of "web" and "pack." It packs things for the web. The name is functional and descriptive without being boring. The "pack" suffix has since become a loose convention — `snowpack`, `turbopack`, `rspack` — each building on the mental model that webpack established.

### zod

Three characters. One syllable. Sounds powerful (like "god" with a "z"). For a schema validation library, the name does not describe the function at all — but it is so short and distinctive that it achieves memorability through sheer brevity. This strategy works only when your package achieves enough adoption that the name becomes synonymous with the category.

### left-pad

A cautionary tale, but also a naming success in one narrow sense: the name is perfectly descriptive. You know exactly what it does. The problem was not the name — it was everything else.

## Tools for Checking and Evaluating Names

Beyond `npm view`, several tools help you evaluate potential names:

- **npms.io**: Search for similar packages and see their quality scores. Useful for understanding competitive density.
- **npm-name-cli**: A command-line tool that checks name availability across npm and multiple registries simultaneously.
- **namechk.com**: If you want a name that works as both an npm package and a domain/social media handle, this cross-platform checker helps.
- **GitHub search**: Check if the name is used as a major repository name, even if not published to npm.
- **`npm search <term>`**: Returns packages matching a search term, helping you see what names exist in your space.

## Our Naming Journey: Lessons from 47 Tools

Over the course of publishing 47 npm packages — CLI tools, libraries, and utilities — we made every naming mistake possible and eventually developed a system that works.

### What worked

**Descriptive compound names** had the highest install-to-impression ratio. `websnap-reader` tells you it reads web snapshots. `repo-readme-gen` tells you it generates READMEs for repositories. Developers who found these packages installed them because the name matched their intent.

**Action-first names** performed well for CLI tools. `devpitch` (a tool for pitching to developer publications) reads like a command: "dev pitch." `pricemon` (price monitoring) is compact and verb-like: "price-mon[itor]."

**Abbreviated but understandable names** hit the sweet spot between brevity and clarity. `ghbounty` is shorter than `github-bounty-finder` but immediately understandable to the target audience (developers who know `gh` means GitHub).

### What did not work

**Too-generic names** got lost in search results. We published a utility with a common two-word name and it never appeared above page three of search results because dozens of similar names existed.

**Too-clever names** required explanation. One tool had a name that was a portmanteau of two technical terms. It was clever in a meeting and incomprehensible on a registry page. We renamed it.

**Inconsistent naming across a suite** made our tools feel unrelated. When we standardized on a naming pattern (shared prefix, consistent suffixes), install rates for the whole suite improved because installing one tool led developers to discover the others.

### The system we use now

1. **Start with the verb**: What does the tool do? Parse, generate, monitor, convert, build?
2. **Add the object**: What does it act on? Files, APIs, repos, packages, configs?
3. **Compress**: Shorten without losing meaning. `generate-readme` becomes `readme-gen`. `monitor-prices` becomes `pricemon`.
4. **Check availability**: `npm view`, GitHub, and npms.io.
5. **Say it out loud**: If you cannot say it in conversation naturally — "just run pricemon" — go back to step 3.
6. **Sleep on it**: Names that feel brilliant at 2 AM often feel embarrassing at 10 AM. Wait a day.

## Common Naming Mistakes and How to Avoid Them

**Mistake: Using version numbers in names.** `parser2` implies that `parser` exists and is worse. It also creates a problem when you need `parser3`. Use semver for versioning, not names.

**Mistake: Misspelling intentionally.** `flickr` made it work. You probably will not. `kolor-formattr` is not cute — it is hard to type and impossible to spell from memory.

**Mistake: Making the name too long.** `universal-javascript-module-bundler-for-modern-web-applications` is a description, not a name. If it does not fit comfortably in an `import` statement, it is too long.

**Mistake: Ignoring the global audience.** npm is global. A name that is a clever pun in English may be meaningless or offensive in another language. If your package has global ambitions, test the name with non-native English speakers.

**Mistake: Choosing a name that is impossible to search for.** Single-character names (`_`, `a`, `x`) are terrible for discoverability. So are names that are common English words with many meanings (`is`, `has`, `set`). Your package will be drowned out by unrelated search results.

**Mistake: Not checking for pronunciation ambiguity.** Is `readcsv` pronounced "read-csv" or "red-csv"? Is `livedata` pronounced "live-data" (as in alive) or "live-data" (as in a broadcast)? Ambiguity creates confusion when developers discuss your tool verbally.

## Final Thoughts

A great npm package name is a small act of communication design. It tells a developer what to expect, helps them find you in a sea of alternatives, and sticks in their memory long enough to recommend you to a colleague.

The perfect name is short enough to type without thinking, clear enough to understand without reading the README, and distinct enough to find in a single search. It follows the conventions of the ecosystem without being boring. It respects trademarks without being generic.

You will not always nail it. We have renamed packages, regretted names, and settled for "good enough" when "perfect" was taken. That is fine. The important thing is to treat naming as a deliberate part of your development process — not an afterthought.

The npm registry is not running out of good names. It is running out of obvious names. The creative, thoughtful, well-researched names are still out there, waiting for someone who takes the time to find them.

---

*Wilson Xu has published 47 npm packages and has strong opinions about every single one of their names. He writes about JavaScript tooling, developer experience, and the surprising complexity of things that seem simple.*
