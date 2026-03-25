# Obsidian Vault Structure & Routing Guide

Vault root: `/Users/wilsonxu/Panor/Personalinfo/Personal`

## Folder → Note Type Mapping

| Folder | Note Type | `type` property | When to route here |
|--------|-----------|-----------------|-------------------|
| `00 Inbox/` | idea | `idea` | Stray thoughts, vague concepts, things that don't clearly fit elsewhere |
| `01 Periodic/Daily/` | daily | `daily` | Daily journal entries, day logs |
| `02 Projects/` | project | `project` | Time-bound outcomes with clear "done" criteria |
| `03 Areas/Health & Fitness/` | health-log | `health-log` | Exercise, weight, sleep, nutrition, symptoms |
| `03 Areas/Finance/` | finance-review | `finance-review` | Income, expenses, investments, budgets |
| `03 Areas/Career & Skills/` | (area note) | `article` or `permanent` | Career insights, skill notes |
| `03 Areas/Relationships/` | (area note) | `permanent` | Relationship reflections |
| `03 Areas/Home & Living/` | (area note) | `permanent` | Home/environment notes |
| `03 Areas/Personal Growth/` | (area note) | `permanent` | Self-improvement, values, philosophy |
| `04 Resources/Books/` | book | `book` | Book notes, reading highlights, summaries |
| `04 Resources/Articles/` | article | `article` | Web articles, blog posts, saved links |
| `04 Resources/Courses/` | course | `course` | Course notes, learning progress |
| `04 Resources/Tools/` | article | `article` | Tool reviews, software notes |
| `04 Resources/Curated/XHS/` | xhs-note | `xhs-note` | 小红书 links or content |
| `06 People/` | person | `person` | Contact info, CRM entries, relationship notes about a specific person |

## Frontmatter Templates by Type

### idea
```yaml
type: idea
date: YYYY-MM-DD
status: captured
area:
energy:
tags:
  - idea
```

### project
```yaml
type: project
status: active
area:
start_date: YYYY-MM-DD
due_date:
priority:
tags:
  - project
```

### person
```yaml
type: person
relationship:
company:
met_date:
last_contact:
contact_frequency:
birthday:
tags:
  - person
```

### book
```yaml
type: book
title:
author:
category:
status: to-read
rating:
date_started:
date_finished:
tags:
  - book
```

### article
```yaml
type: article
source:
url:
author:
date_saved: YYYY-MM-DD
date_read:
status: unread
rating:
category:
tags:
  - article
```

### xhs-note
```yaml
type: xhs-note
source: 小红书
note_id:
note_url:
author:
content_type:
liked_count:
date_saved: YYYY-MM-DD
category:
status: unprocessed
rating:
tags:
  - xhs
```

### health-log
```yaml
type: health-log
date: YYYY-MM-DD
weight:
sleep_hours:
exercise_type:
exercise_duration:
energy:
mood:
tags:
  - health
```

### finance-review
```yaml
type: finance-review
period: YYYY-MM
tags:
  - finance
```

### meeting
```yaml
type: meeting
date: YYYY-MM-DD
attendees:
project:
tags:
  - meeting
```

### decision
```yaml
type: decision
date: YYYY-MM-DD
status: pending
area:
reversible: true
impact:
tags:
  - decision
```

### permanent (Zettelkasten atomic note)
```yaml
type: permanent
topics:
source:
created: YYYY-MM-DD
tags:
  - zettel
```

### course
```yaml
type: course
title:
instructor:
platform:
url:
status: in-progress
progress: 0
rating:
date_started: YYYY-MM-DD
date_completed:
area:
tags:
  - course
```

### goal
```yaml
type: goal
status: active
area:
timeframe:
start_date: YYYY-MM-DD
target_date:
progress: 0
tags:
  - goal
```

### agent-report
```yaml
type: agent-report
agent:
task:
date: YYYY-MM-DD
status: completed
model:
tokens_used:
duration:
tags:
  - agent-report
```

## AI-Maintained Types (DO NOT create manually)

These types are written exclusively by `/vault-refresh`. Never route content to these files:

| Type | Files | Maintained By |
|------|-------|--------------|
| `area-dashboard` | 6 area notes in `03 Areas/*/` | vault-refresh |
| `resource-dashboard` | `XHS Collections.md`, `AI Agents Hub.md` | vault-refresh |
| `system-dashboard` | `System/Life Wheel.md` | vault-refresh |
| `system` | `System/Dashboard.md` | vault-refresh |

## Note Body Sections by Type

When generating note bodies, use these AI-first section headers:

| Type | Sections |
|------|----------|
| `xhs-note` | Summary, Key Content, Tags & Categories, Related |
| `book` | Summary, Key Takeaways, Notes & Highlights, Applications, Quotes, Related |
| `article` | Summary, Key Points, Action Items, Related |
| `person` | About, Contact, Notes, Interaction Log, Gift Ideas / Interests, Related |
| `idea` | Description, Potential Value, How It Could Work, Next Step, Related |
| `project` | Purpose, Definition of Done, Milestones, Tasks, Log, Resources, Related |
| `goal` | Objective, Key Results, Action Plan, Obstacles & Mitigations, Progress Log, Related |
| `decision` | Context, Options, Decision Criteria, Decision, Review |
| `health-log` | Body, Exercise, Nutrition, Symptoms / Notes |
| `finance-review` | Summary, Income Breakdown, Expenses Breakdown, Investments, Net Worth Tracker, Observations & Actions |
| `meeting` | Agenda, Notes, Decisions, Action Items, Follow-up |
| `permanent` | Idea, Context, Connections |
| `course` | Curriculum, Notes, Key Takeaways, Projects / Exercises, Applications |
| `agent-report` | Task / Prompt, Output Summary, Key Results, Files Created / Modified, Quality Assessment, Learnings, Follow-up Actions |
