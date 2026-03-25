---
name: random-inbox-processor
description: "Process raw content from Random.md into the Obsidian life management vault. Use when the user says 'process random', 'process inbox', 'sort random', 'file my notes', 'process my dump', or mentions Random.md. Analyzes arbitrary text (ideas, links, people info, book notes, health data, finance info, meeting notes, decisions, XHS links, journal entries, mixed content) and routes each item to the correct vault location with proper frontmatter."
---

# Random Inbox Processor

Process raw content dumped into `Random.md` and route it into the Obsidian life management system.

**Source file:** `/Users/wilsonxu/Panor/Personalinfo/Personal/Random.md`
**Vault root:** `/Users/wilsonxu/Panor/Personalinfo/Personal`
**Backup dir:** `/Users/wilsonxu/Panor/Personalinfo/Personal/00 Inbox/.backups/`

## Workflow

1. Read `Random.md`
2. If empty or only whitespace, report "Nothing to process" and stop
3. Back up the raw content to `00 Inbox/.backups/random_YYYY-MM-DD_HHmmss.md`
4. Analyze and segment the content into discrete items
5. For each item, classify → generate note → write to correct location
6. Clear `Random.md` (leave only the frontmatter header)
7. Report what was created

## Classification Rules

Read [references/vault-structure.md](references/vault-structure.md) for the full folder/type mapping and frontmatter templates.

Classify each content segment by matching these patterns (check in order):

| Signal | Type | Destination |
|--------|------|-------------|
| xiaohongshu.com URL, 小红书 link | `xhs-note` | `04 Resources/Curated/XHS/` |
| Person's name + contact info (phone, email, WeChat, company) | `person` | `06 People/` |
| Book title + author, reading notes, "finished reading" | `book` | `04 Resources/Books/` |
| URL/link to article or blog post | `article` | `04 Resources/Articles/` |
| Course name, lesson notes, "learning", platform name | `course` | `04 Resources/Courses/` |
| Meeting notes, attendees, agenda, action items | `meeting` | `00 Inbox/` |
| Decision to make, options/pros/cons | `decision` | `00 Inbox/` |
| Health data: weight, exercise, sleep, symptoms, food | `health-log` | `03 Areas/Health & Fitness/` |
| Money, expenses, income, budget, investment | `finance-review` | `03 Areas/Finance/` |
| Goal, objective, "I want to achieve", key results | `goal` | `00 Inbox/` |
| Project plan, deliverable, deadline, milestones | `project` | `02 Projects/` |
| Agent/AI tool output, model report, automation log | `agent-report` | `04 Resources/Tools/` |
| Single atomic insight or connected thought | `permanent` | `03 Areas/Personal Growth/` |
| Everything else (thoughts, ideas, fragments) | `idea` | `00 Inbox/` |

**When ambiguous, default to `idea` in `00 Inbox/`.** It's better to capture loosely than to misfile.

## Segmentation Rules

The content in Random.md may contain multiple unrelated items. Split them by:

- Horizontal rules (`---`, `***`, `===`)
- Blank lines separating clearly different topics
- Numbered/bulleted lists where each item is a distinct topic
- Headers (`#`, `##`)
- If the entire content is one coherent topic, treat it as a single item

**Do NOT over-segment.** A paragraph about one topic is one item, not five sentences.

## Note Generation

For each classified item:

1. **Title**: Extract or generate a concise title (imperative or noun phrase, no date prefix)
2. **Frontmatter**: Use the exact YAML template from [references/vault-structure.md](references/vault-structure.md) for that type. Fill in all fields extractable from the content; leave others empty.
3. **Body**: Preserve the original content under an appropriate heading. Add empty template sections from the note type for future enrichment.
4. **Filename**: Use the title. Sanitize: remove `\/:*?"<>|`, trim to 80 chars. If collision, append ` (2)`.

## After Processing

Clear `Random.md` to this reset state:

```markdown
---
type: inbox
tags:
  - random
---
# Random

> Dump anything here. Run `/random-inbox-processor` to sort it into your vault.

```

## Example

**Input in Random.md:**
```
Met John at the AI meetup. Works at Google on LLM infra. WeChat: john_llm

---

https://www.xiaohongshu.com/explore/abc123?xsec_token=xyz

---

I should start running 3x/week. Current weight 75kg.
```

**Output:**
1. `06 People/John (Google LLM).md` — type: person
2. `04 Resources/Curated/XHS/abc123.md` — type: xhs-note (fetch title if possible, else use note_id)
3. `03 Areas/Health & Fitness/Running Goal.md` — type: goal or health-log

**Report to user:**
```
Processed 3 items from Random.md:
- John (Google LLM) → 06 People/
- abc123 → 04 Resources/Curated/XHS/
- Running Goal → 03 Areas/Health & Fitness/
Backup saved to: 00 Inbox/.backups/random_2026-02-10_143000.md
```
