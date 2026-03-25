# Vault Map & Data Collection Guide

Vault root: `/Users/wilsonxu/Panor/Personalinfo/Personal`

## Dashboard Files

vault-refresh writes these 10 files (and ONLY these):

| # | Path | Type | Data Sources |
|---|------|------|-------------|
| 1 | `System/Dashboard.md` | Main | All vault data aggregated |
| 2 | `System/Life Wheel.md` | System | Area Review History scores |
| 3 | `03 Areas/Health & Fitness/Health & Fitness.md` | Area | health-log notes, projects, goals |
| 4 | `03 Areas/Finance/Finance.md` | Area | finance-review notes, projects, goals |
| 5 | `03 Areas/Career & Skills/Career & Skills.md` | Area | projects, goals, skill notes |
| 6 | `03 Areas/Relationships/Relationships.md` | Area | 06 People/ notes, projects, goals |
| 7 | `03 Areas/Home & Living/Home & Living.md` | Area | projects, goals |
| 8 | `03 Areas/Personal Growth/Personal Growth.md` | Area | books, courses, projects, goals |
| 9 | `04 Resources/Curated/XHS/XHS Collections.md` | Resource | XHS note frontmatter |
| 10 | `04 Resources/Tools/AI Agents Hub.md` | Resource | agent-dashboard, agent-report notes, launchctl |

## Dashboard Type Mapping

| Type Value | Meaning | Written By |
|-----------|---------|------------|
| `system` | Main dashboard | vault-refresh |
| `system-dashboard` | System-level dashboard (Life Wheel) | vault-refresh |
| `area-dashboard` | Area dashboard (6 life areas) | vault-refresh |
| `resource-dashboard` | Resource dashboard (XHS, Agents) | vault-refresh |

## Data Collection Steps

### 1. Scan Notes by Type

Use Glob + Read to collect frontmatter from all .md files. Extract the `type` field to categorize:

```
Glob: Personal/**/*.md (exclude Templates/, System/)
```

Group by `type`:
- `project` → 02 Projects/
- `goal` → anywhere
- `decision` → anywhere
- `person` → 06 People/
- `book` → 04 Resources/Books/
- `article` → 04 Resources/Articles/
- `course` → 04 Resources/Courses/
- `xhs-note` → 04 Resources/Curated/XHS/
- `health-log` → 03 Areas/Health & Fitness/
- `finance-review` → 03 Areas/Finance/
- `agent-report` → anywhere
- `agent-dashboard` → 04 Resources/Tools/
- `daily` → 01 Periodic/Daily/
- `weekly` → 01 Periodic/Weekly/
- `monthly` → 01 Periodic/Monthly/
- `quarterly` → 01 Periodic/Quarterly/
- `annual` → 01 Periodic/Annual/
- `idea` → 00 Inbox/
- `meeting` → anywhere
- `permanent` → 03 Areas/Personal Growth/

**Do NOT scan** dashboard files themselves (type: area-dashboard, resource-dashboard, system-dashboard, system).

### 2. Extract Key Metrics from Each Type

**Projects** (`status`, `area`, `due_date`, `priority`): Count active/completed/on-hold. Group active by area.

**Goals** (`status`, `area`, `progress`, `target_date`): List active with progress %. Group by area.

**People** (`relationship`, `last_contact`, `contact_frequency`): List overdue contacts (last_contact > 30 days).

**XHS notes** (`status`, `category`, `rating`, `liked_count`, `content_type`, `author`, `date_saved`): Count by status. Group by category. List top rated (rating >= 4). List recent imports (last 20 by date_saved).

**Daily notes** (`energy`, `mood`, `date`): Last 7 days trend.

**Health logs** (`weight`, `sleep_hours`, `exercise_type`, `energy`, `mood`): Latest 10 entries.

**Finance reviews** (`period`): Latest 6 entries.

**Books** (`author`, `status`, `rating`): Full list for reading list dashboard.

**Agent reports** (`agent`, `task`, `date`, `tokens_used`, `status`): Last 15 runs.

**Agent dashboards** (`agent`, `status`, `setup_date`): List active agents.

### 3. Area Scores

Read each area dashboard's Review History table. The last row = current score. If empty, report as "Not yet assessed".

Area files:
- `03 Areas/Health & Fitness/Health & Fitness.md`
- `03 Areas/Finance/Finance.md`
- `03 Areas/Career & Skills/Career & Skills.md`
- `03 Areas/Relationships/Relationships.md`
- `03 Areas/Home & Living/Home & Living.md`
- `03 Areas/Personal Growth/Personal Growth.md`

### 4. XHS Data (External)

JSON snapshots at: `/Users/wilsonxu/Panor/Personalinfo/red/data/json/favorites_YYYY-MM-DD.json`
Cumulative: `/Users/wilsonxu/Panor/Personalinfo/red/data/cumulative/all_favorites.json`

### 5. Automation Status

launchd agents:
- `com.wilsonxu.xhs-favorites` — XHS scraper, daily 10AM
- `com.wilsonxu.xhs-obsidian-sync` — XHS→Obsidian sync, daily 10:05AM

Check status: `launchctl list | grep xhs`
Check last run: read log at `red/logs/fetch_favorites.log` and `red/logs/obsidian_sync.log`

### 6. Sections to Preserve (Read Before Overwrite)

When rewriting area dashboards, these sections must be READ from the existing file and preserved unchanged:
- `## Standards & Commitments` — user-defined reference content
- `## Review History` — append-only historical data
- `## Recurring Tasks` (Home & Living only) — static reference
- `## Skills Inventory` (Career & Skills only) — if populated

When rewriting Life Wheel:
- `## Assessment History` — append-only historical data
- `## Area Definitions` — static reference
- `## Scoring Guide` — static reference

When rewriting AI Agents Hub:
- `## Agent Inventory` — semi-static reference (update Last Run/Status from automation checks)
