---
name: vault-refresh
description: "Refresh the Obsidian life management vault with live computed data. Use when the user says 'refresh vault', 'update dashboard', 'refresh dashboard', 'vault refresh', 'sync my system', 'update my life system', or '/vault-refresh'. Scans all vault notes, computes aggregated stats, and rewrites all 10 dashboards with real static tables — no Dataview queries needed. The human only needs to read dashboards to see everything."
---

# Vault Refresh

Scan the entire Obsidian vault, compute stats from all notes, and rewrite **all 10 dashboard files** with live computed data.

**Vault root:** `/Users/wilsonxu/Panor/Personalinfo/Personal`
**XHS JSON:** `/Users/wilsonxu/Panor/Personalinfo/red/data/json/`

Read [references/vault-map.md](references/vault-map.md) for full folder/file mapping and data sources.

## Dashboard Files (10 total)

| # | File | Type |
|---|------|------|
| 1 | `System/Dashboard.md` | Main dashboard |
| 2 | `System/Life Wheel.md` | System dashboard |
| 3 | `03 Areas/Health & Fitness/Health & Fitness.md` | Area dashboard |
| 4 | `03 Areas/Finance/Finance.md` | Area dashboard |
| 5 | `03 Areas/Career & Skills/Career & Skills.md` | Area dashboard |
| 6 | `03 Areas/Relationships/Relationships.md` | Area dashboard |
| 7 | `03 Areas/Home & Living/Home & Living.md` | Area dashboard |
| 8 | `03 Areas/Personal Growth/Personal Growth.md` | Area dashboard |
| 9 | `04 Resources/Curated/XHS/XHS Collections.md` | Resource dashboard |
| 10 | `04 Resources/Tools/AI Agents Hub.md` | Resource dashboard |

## Workflow

### Phase 1: Collect Data

Run these scans (parallel where possible):

1. **Projects**: Glob `02 Projects/*.md` → read frontmatter (`status`, `area`, `due_date`, `priority`)
2. **Goals**: Grep `type: goal` across vault → read frontmatter
3. **Decisions**: Grep `type: decision` across vault → filter `status: pending`
4. **People**: Glob `06 People/*.md` → read frontmatter (`relationship`, `last_contact`)
5. **XHS notes**: Glob `04 Resources/Curated/XHS/*.md` (exclude `XHS Collections.md`). Read ALL frontmatter for category/status/rating/author/content_type/liked_count/date_saved stats.
6. **Books/Articles/Courses**: Glob each `04 Resources/` subfolder → read frontmatter for status
7. **Daily notes**: Glob `01 Periodic/Daily/*.md` → read last 7 days' `energy`, `mood`
8. **Area scores**: Read Review History table from each of the 6 area dashboard notes in `03 Areas/*/`
9. **Agent reports**: Grep `type: agent-report` → read frontmatter
10. **Agent dashboards**: Grep `type: agent-dashboard` → read frontmatter
11. **Automation status**: Run `launchctl list | grep xhs` and read last 3 lines of `red/logs/obsidian_sync.log` and `red/logs/fetch_favorites.log`
12. **Inbox**: Count .md files in `00 Inbox/` (exclude `Someday Maybe.md`, `.backups/`)
13. **XHS JSON**: Read latest `red/data/json/favorites_*.json` for total count
14. **Health logs**: Grep `type: health-log` → read frontmatter for last 10 entries
15. **Finance reviews**: Grep `type: finance-review` → read frontmatter for last 6 entries
16. **Books for reading list**: Glob `04 Resources/Books/*.md` → read frontmatter (author, status, rating)
17. **Weekly reviews**: Glob `01 Periodic/Weekly/*.md` → read latest for "This Week" section
18. **Total vault count**: Count all .md files in vault (exclude Templates/, .backups/)

### Phase 2: Compute

From collected data, derive:

**For Main Dashboard:**
- Active projects list (sort by priority, then due_date)
- Active goals with progress percentage
- Pending decisions
- Life Areas: 6 scores + trend arrows (↑↗→↘↓ based on Review History delta)
- Life Areas average score
- Resource counts: total / unread / unprocessed per category
- Overdue contacts: last_contact > 30 days ago
- Daily trend: energy/mood for last 7 days
- Agent stats + automation health
- Inbox pending count
- Total vault note count

**Per Area Dashboard:**
- Area score from Review History (last entry)
- Area trend arrow vs previous entry
- Active projects filtered by `area = [this area]`
- Active goals filtered by `area = [this area]`
- Area-specific metrics and recent activity:
  - Health: recent health-log entries (weight, exercise, energy, mood)
  - Finance: recent finance-review entries (period, income, expenses, savings rate)
  - Career: skills inventory (if any skill-type notes)
  - Relationships: key people + overdue check-ins
  - Home: (recurring tasks are static reference, kept as-is)
  - Personal Growth: reading list from books, courses count, journal entries count

**For XHS Dashboard:**
- Total / unprocessed / processed counts
- Recent imports (last 20 notes by date_saved)
- Category breakdown (group by category field, count each)
- Top rated (rating >= 4)

**For AI Agents Hub:**
- Active agent dashboards
- Recent agent reports (last 15)
- Automation health (launchctl status + last run timestamps from logs)

**For Life Wheel:**
- Current scores from each area dashboard's Review History
- Trend arrows
- Average score
- Lowest area identification

### Phase 3: Write Main Dashboard

**Rewrite `System/Dashboard.md` entirely** with computed static tables. Structure:

```
---
type: system
tags:
  - dashboard
last_refreshed: YYYY-MM-DD HH:MM
---
# Dashboard

> Last refreshed: YYYY-MM-DD HH:MM | Run `/vault-refresh` to update

---

## Inbox
X items pending | [[Random]] for quick capture | [[00 Inbox/Someday Maybe|Someday Maybe]]

## Active Projects
(table: Project, Area, Priority, Due, Status — or "No active projects")

## Active Goals
(table: Goal, Area, Progress, Target, Status — or "No active goals")

## Life Areas
(table: Area (as wikilink), Score, Trend, Last Reviewed — all 6 areas + average row)

## This Week
(summary from latest weekly review note, or "No weekly review yet")

## Recent Daily Notes
(table: Date, Energy, Mood — last 7 days, or "No daily notes yet")

## Pending Decisions
(table: Decision, Area, Impact, Date — or "No pending decisions")

## Resources
(table: Category, Total, Unread/Unprocessed)

## People
(table: Person, Relationship, Last Contact, Overdue? — or "No contacts tracked")

## AI Agents & Automations
(table: Agent, Status, Last Run, Schedule)

### Recent Agent Reports
(table: Agent, Task, Date, Status — last 5)

---

## Dashboards
(navigation table linking to all 9 Tier-2 dashboards)

## Review Schedule
(static table — always include)

## Vault Stats
(table: Metric, Count)
```

### Phase 4: Write Area Dashboards (6 files)

For each area in `03 Areas/*/`, rewrite the area note with computed data. Preserve the `Standards & Commitments` section and `Review History` table from the existing file (read before overwrite). Structure:

```
---
type: area-dashboard
area: {area name}
status: active
last_refreshed: YYYY-MM-DD HH:MM
tags:
  - area-dashboard
  - {area-tag}
---
# {area name}

> Last refreshed: YYYY-MM-DD HH:MM | Part of [[System/Dashboard|Main Dashboard]]

## Current Score: X/10 (trend arrow)

## Standards & Commitments
(preserved from existing file)

## Active Projects
(table: Project, Priority, Due, Status — filtered by area)

## Active Goals
(table: Goal, Progress, Target, Status — filtered by area)

## Key Metrics
(table: Metric, Current, Target — area-specific)

## {Area-Specific Section}
(Health: Recent Health Logs table; Finance: Recent Finance Reviews table;
 Career: Skills Inventory table; Relationships: Key People + Overdue Check-ins;
 Home: Recurring Tasks; Personal Growth: Reading List table)

## Review History
(preserved from existing file — append-only)
```

### Phase 5: Write Resource Dashboards (2 files)

**XHS Collections** (`04 Resources/Curated/XHS/XHS Collections.md`):
```
---
type: resource-dashboard
last_refreshed: YYYY-MM-DD HH:MM
tags:
  - xhs
  - resource-dashboard
---
# XHS Collections (小红书收藏)

> Last refreshed: YYYY-MM-DD HH:MM | Part of [[System/Dashboard|Main Dashboard]]

## Stats
(Total notes, Unprocessed, Processed)

## Recent Imports
(table: Date, Title, Author, Type, Likes — last 20)

## By Category
(table: Category, Count — grouped)

## Unprocessed
(list of unprocessed note titles, or "No unprocessed notes")

## Top Rated
(table: Title, Author, Category, Rating — where rating >= 4)
```

**AI Agents Hub** (`04 Resources/Tools/AI Agents Hub.md`):
```
---
type: resource-dashboard
last_refreshed: YYYY-MM-DD HH:MM
tags:
  - ai-agents
  - resource-dashboard
---
# AI Agents Hub

> Last refreshed: YYYY-MM-DD HH:MM | Part of [[System/Dashboard|Main Dashboard]]

## Active Agents
(table from agent-dashboard notes)

## Recent Reports
(table: Agent, Task, Date, Status — last 15)

## Agent Inventory
(static table — always include, update status/last-run from automation checks)

## Cost Tracking
(table — if any agent-report notes have tokens_used data)

## Automation Health
(table: Agent, Last Run, Status, Config — from launchctl + logs)
```

### Phase 6: Write Life Wheel

**Rewrite `System/Life Wheel.md`** with current area scores:
```
---
type: system-dashboard
tags:
  - life-wheel
  - dashboard
last_refreshed: YYYY-MM-DD HH:MM
---
# Life Wheel

> Last refreshed: YYYY-MM-DD HH:MM | Part of [[System/Dashboard|Main Dashboard]]

## Current Assessment
(table: Area, Score, Trend, Last Updated — from area Review History data)
Average + Lowest area

## Assessment History
(table — preserved from existing file, append new row if quarterly review detected)

## Area Definitions
(static — always include)

## Scoring Guide
(static — always include)
```

### Phase 7: Report

Print to user:
```
Vault refreshed at YYYY-MM-DD HH:MM
- X active projects, X active goals
- Life areas avg: X.X/10
- X unprocessed resources
- X overdue contacts
- Automations: healthy / issues
- Updated 10 dashboard files
```

## Rules

1. **Only write the 10 dashboard files listed above** — never modify any other note.
2. Use **"Not yet assessed"** or **"No data yet"** for empty fields. Never leave blanks.
3. **Trend arrows**: ↑ = +2 or more, ↗ = +1, → = same, ↘ = -1, ↓ = -2 or more vs previous Review History entry.
4. Dates: `YYYY-MM-DD` format. Timestamps: `YYYY-MM-DD HH:MM`.
5. **Scannable in 60 seconds** — that's the design target for the main dashboard.
6. Keep wikilinks like `[[Random]]`, `[[00 Inbox/Someday Maybe|Someday Maybe]]`, area links for Obsidian navigation.
7. If a Glob/Grep returns 0 results for a section, still include the section header with "None" message.
8. **Preserve Review History**: When rewriting area dashboards, READ the existing Review History table first and include it unchanged. This is append-only data.
9. **Preserve Standards & Commitments**: These are reference content set by the user. Read and preserve them.
10. **Preserve static reference sections**: Area Definitions, Scoring Guide, Agent Inventory, Recurring Tasks — read and preserve.
