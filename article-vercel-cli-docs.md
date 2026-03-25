# Deploy CLI Tool Documentation to Vercel in 3 Minutes

Your CLI tool works. It solves a real problem. But nobody can find it, nobody can share a link to the `--retry` flag explanation, and nobody trusts a tool whose entire documentation lives inside a `README.md` that requires scrolling past 47 badges.

Hosted documentation changes everything. It makes your CLI discoverable through search engines, shareable across teams, and immediately more professional. The good news: with modern static-site generators and Vercel, you can go from zero to a fully deployed documentation site in under three minutes.

This guide walks through the entire process with a working example.

## Why Host Your CLI Documentation

Most CLI authors stop at the README. That works for simple tools, but it breaks down fast:

**Searchability.** Google cannot deep-link into sections of a README rendered on GitHub. A hosted docs site gives every command, flag, and concept its own URL. Users searching "mycli export csv format" will land directly on the right page instead of scrolling through a monolithic file.

**Shareability.** When a user asks for help in a Slack channel or GitHub issue, you can paste `https://docs.mycli.dev/commands/export#csv-format` instead of saying "scroll down to the export section of the README and look for the CSV heading."

**Professionalism.** A polished docs site with search, navigation, and consistent styling signals that a tool is maintained and production-ready. For CLI tools competing in crowded categories, this is a genuine differentiator.

**Versioning.** As your CLI evolves, documentation needs to track multiple versions. Hosted docs frameworks handle this natively. A README cannot.

## Choosing a Framework: VitePress vs. Docusaurus

Two frameworks dominate the CLI documentation space. Both produce fast static sites, both deploy to Vercel with zero configuration, and both are well-maintained.

### VitePress

VitePress is the natural choice for lightweight CLI documentation. It is built on Vite and Vue, boots in milliseconds, and produces minimal output. Configuration lives in a single file.

```bash
# Initialize VitePress in your CLI project
npx vitepress init docs
```

The init wizard asks four questions (title, description, theme, directory) and generates a working site. The default theme includes a sidebar, dark mode, and a local search out of the box.

Directory structure after init:

```
mycli/
├── src/            # Your CLI source code
├── docs/
│   ├── .vitepress/
│   │   └── config.ts
│   ├── index.md         # Landing page
│   ├── getting-started.md
│   └── commands/
│       ├── init.md
│       ├── build.md
│       └── deploy.md
└── package.json
```

VitePress strengths for CLI docs: fast builds (sub-second for most projects), built-in code block features (line highlighting, code groups, import from files), and minimal dependencies.

### Docusaurus

Docusaurus is the heavier option, built on React. It shines when you need versioned docs, a blog alongside your documentation, or i18n support.

```bash
npx create-docusaurus@latest docs classic
```

Docusaurus produces more files and has a longer build time, but its plugin ecosystem is broader. If your CLI is part of a larger platform with multiple products, Docusaurus handles the complexity better.

**Recommendation:** For standalone CLI tools, use VitePress. For CLI tools that are part of a larger ecosystem, use Docusaurus.

## Full Working Example: VitePress + Vercel

Let's build a complete documentation site for a fictional CLI tool called `fastdeploy`. We will go from empty directory to live URL.

### Step 1: Scaffold the Docs

```bash
mkdir fastdeploy && cd fastdeploy
npm init -y
npx vitepress init docs
```

Answer the prompts:

- Site title: `fastdeploy`
- Description: `Zero-config deployment CLI`
- Theme: `Default Theme`
- Use TypeScript config: `Yes`

### Step 2: Add Command Documentation

Create `docs/commands/deploy.md`:

```markdown
# deploy

Deploy your application to the target environment.

## Usage

```bash
fastdeploy deploy [options] <target>
```

## Arguments

| Argument | Description | Required |
|----------|------------|----------|
| `target` | Deployment target (staging, production) | Yes |

## Options

| Flag | Description | Default |
|------|------------|---------|
| `--dry-run` | Simulate without deploying | `false` |
| `--timeout <ms>` | Deployment timeout in milliseconds | `30000` |
| `--retry <n>` | Number of retry attempts | `3` |
| `--verbose` | Enable detailed logging | `false` |

## Examples

```bash
# Deploy to staging
fastdeploy deploy staging

# Production deploy with extended timeout
fastdeploy deploy production --timeout 60000

# Dry run to verify configuration
fastdeploy deploy production --dry-run --verbose
```
```

### Step 3: Configure the Sidebar

Edit `docs/.vitepress/config.ts`:

```typescript
import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'fastdeploy',
  description: 'Zero-config deployment CLI',
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/getting-started' },
      { text: 'Commands', link: '/commands/deploy' },
    ],
    sidebar: [
      {
        text: 'Introduction',
        items: [
          { text: 'Getting Started', link: '/getting-started' },
          { text: 'Installation', link: '/installation' },
        ],
      },
      {
        text: 'Commands',
        items: [
          { text: 'deploy', link: '/commands/deploy' },
          { text: 'init', link: '/commands/init' },
          { text: 'config', link: '/commands/config' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/yourname/fastdeploy' },
    ],
  },
})
```

### Step 4: Push to GitHub

```bash
git init
echo "node_modules\ndocs/.vitepress/dist\ndocs/.vitepress/cache" > .gitignore
git add -A && git commit -m "docs: initial VitePress setup"
gh repo create fastdeploy --public --push --source=.
```

### Step 5: Deploy to Vercel

```bash
npm i -g vercel
vercel
```

Vercel auto-detects VitePress. It sets the build command to `vitepress build docs` and the output directory to `docs/.vitepress/dist`. Accept the defaults and your site is live.

That is the three-minute path. But there is more you should set up.

## Auto-Deploy on Push

Once your repository is connected to Vercel (which happens automatically when you run `vercel` and link to a Git repo), every push to `main` triggers a new deployment. Pull requests get preview deployments with unique URLs.

No CI configuration is required. No GitHub Actions workflow file. Vercel watches your repository and builds on every commit.

To connect an existing repo through the Vercel dashboard:

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your GitHub repository
3. Vercel detects the framework and configures build settings
4. Click Deploy

Every subsequent `git push` to `main` produces a production deployment. Every push to a branch produces a preview deployment. Team members can review documentation changes at a preview URL before merging.

## Custom Domain Setup

Vercel assigns a `.vercel.app` subdomain by default. To use your own domain:

```bash
vercel domains add docs.fastdeploy.dev
```

Vercel provides the DNS records to add. For most registrars, you need a single CNAME record:

```
CNAME  docs  cname.vercel-dns.com
```

SSL is provisioned automatically. The domain is live within minutes. You can also configure this through the Vercel dashboard under Project Settings > Domains.

For CLI tools published on npm, adding a `homepage` field to `package.json` pointing to your docs domain is good practice:

```json
{
  "name": "fastdeploy",
  "homepage": "https://docs.fastdeploy.dev"
}
```

This URL appears on the npm registry page, giving users a direct path to your documentation.

## Generating API Reference from --help Output

The most tedious part of CLI documentation is keeping command references in sync with the actual tool. A script that extracts `--help` output and converts it to Markdown eliminates drift.

Create `scripts/generate-docs.js`:

```javascript
import { execSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'

const commands = ['deploy', 'init', 'config', 'rollback']

mkdirSync('docs/commands', { recursive: true })

for (const cmd of commands) {
  const help = execSync(`node ./bin/cli.js ${cmd} --help`, {
    encoding: 'utf-8',
  })

  const doc = `# ${cmd}

> Auto-generated from \`fastdeploy ${cmd} --help\`

\`\`\`
${help.trim()}
\`\`\`
`

  writeFileSync(`docs/commands/${cmd}.md`, doc)
  console.log(`Generated docs/commands/${cmd}.md`)
}
```

Add it to your build pipeline:

```json
{
  "scripts": {
    "docs:generate": "node scripts/generate-docs.js",
    "docs:dev": "npm run docs:generate && vitepress dev docs",
    "docs:build": "npm run docs:generate && vitepress build docs"
  }
}
```

Now Vercel runs `docs:generate` before every build, ensuring the deployed documentation always matches the latest CLI behavior. No manual updates, no stale docs.

For more structured output, tools like `commander` and `yargs` expose their option definitions programmatically. You can iterate over registered commands and flags to produce formatted Markdown tables instead of raw help text.

## Adding Search with Algolia DocSearch

VitePress includes built-in local search that works without any configuration. For most CLI tools, this is sufficient. But if your documentation grows beyond 50 pages or you want typo-tolerant, instant search, Algolia DocSearch is the standard.

### Apply for DocSearch

DocSearch is free for open-source projects. Apply at [docsearch.algolia.com](https://docsearch.algolia.com/apply/). Approval typically takes a few days. You need:

- A public documentation site (your Vercel deployment)
- An open-source repository

### Configure VitePress

Once approved, Algolia provides an `appId`, `apiKey`, and `indexName`. Add them to your VitePress config:

```typescript
export default defineConfig({
  themeConfig: {
    search: {
      provider: 'algolia',
      options: {
        appId: 'YOUR_APP_ID',
        apiKey: 'YOUR_SEARCH_API_KEY',
        indexName: 'fastdeploy',
      },
    },
  },
})
```

Algolia crawls your site on a schedule (usually weekly) and indexes every page. Users get instant, typo-tolerant search across all commands, flags, and guide content.

### Alternative: Built-in Search

If you do not want to wait for Algolia approval or prefer zero external dependencies, VitePress local search is surprisingly capable:

```typescript
export default defineConfig({
  themeConfig: {
    search: {
      provider: 'local',
    },
  },
})
```

This uses MiniSearch under the hood and works entirely client-side. No API keys, no external services, no crawling delay.

## Putting It All Together

Here is the complete `docs/.vitepress/config.ts` for a production-ready CLI documentation site:

```typescript
import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'fastdeploy',
  description: 'Zero-config deployment CLI',
  head: [
    ['link', { rel: 'icon', href: '/favicon.ico' }],
  ],
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/getting-started' },
      { text: 'Commands', link: '/commands/deploy' },
      { text: 'Changelog', link: '/changelog' },
    ],
    sidebar: [
      {
        text: 'Introduction',
        items: [
          { text: 'Getting Started', link: '/getting-started' },
          { text: 'Installation', link: '/installation' },
          { text: 'Configuration', link: '/configuration' },
        ],
      },
      {
        text: 'Commands',
        items: [
          { text: 'deploy', link: '/commands/deploy' },
          { text: 'init', link: '/commands/init' },
          { text: 'config', link: '/commands/config' },
          { text: 'rollback', link: '/commands/rollback' },
        ],
      },
      {
        text: 'Advanced',
        items: [
          { text: 'CI/CD Integration', link: '/advanced/cicd' },
          { text: 'Plugin API', link: '/advanced/plugins' },
        ],
      },
    ],
    search: {
      provider: 'local',
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/yourname/fastdeploy' },
    ],
    editLink: {
      pattern: 'https://github.com/yourname/fastdeploy/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License.',
    },
  },
})
```

## Recap

The full workflow:

1. **Scaffold** docs with `npx vitepress init docs` (30 seconds)
2. **Write** command pages in Markdown (60 seconds for the first page)
3. **Push** to GitHub (30 seconds)
4. **Deploy** with `vercel` or import in dashboard (30 seconds)
5. **Configure** custom domain and search (done once)

Every subsequent documentation update is a `git push`. Vercel handles building, deploying, SSL, and CDN distribution. Your CLI tool gets a professional, searchable, shareable documentation site that stays in sync with your code.

The three-minute investment pays for itself the first time a user finds your tool through a search engine instead of never finding it at all.
