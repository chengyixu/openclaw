# AI Agent Dev Starter Kit

**Everything you need to build production Claude API agents from day one.**

---

## What's Included

```
product-ai-agent-kit/
├── README.md                    ← You are here
├── templates/
│   ├── basic-agent.ts           ← Single-turn agent template
│   ├── multi-step-agent.ts      ← Agentic loop with tool use
│   ├── streaming-agent.ts       ← Streaming responses
│   ├── file-agent.ts            ← Agent that reads/writes files
│   └── web-agent.ts             ← Agent with web search tools
├── prompts/
│   ├── system-prompts.md        ← Proven system prompt patterns
│   ├── tool-definitions.md      ← How to write great tool specs
│   └── chain-of-thought.md      ← CoT prompting patterns
├── patterns/
│   ├── error-handling.ts        ← Retry logic, error recovery
│   ├── rate-limiting.ts         ← Token limits, request throttling
│   ├── cost-tracking.ts         ← Track token usage and costs
│   └── multi-agent.ts           ← Orchestrating multiple agents
└── examples/
    ├── code-reviewer.ts         ← Full working code review agent
    ├── research-agent.ts        ← Research and summarization agent
    └── data-processor.ts        ← Bulk data processing agent
```

---

## Quick Start

```bash
# Install dependencies
npm install @anthropic-ai/sdk dotenv

# Set your API key
echo "ANTHROPIC_API_KEY=your-key-here" > .env

# Run the basic agent
npx ts-node templates/basic-agent.ts
```

---

## Templates Overview

### basic-agent.ts — Start Here
Single prompt-response pattern. Use for:
- Simple Q&A bots
- Text transformation pipelines
- Classification tasks

### multi-step-agent.ts — The Workhorse
Agentic loop with tool use. The agent decides when to call tools and when to stop. Use for:
- Autonomous task completion
- Research tasks
- Code generation with execution

### streaming-agent.ts — Real-Time UX
Stream tokens as they generate. Use for:
- Chat interfaces
- Long-form generation
- User-facing applications

### file-agent.ts — File Operations
Agent with read/write/list file tools. Use for:
- Code refactoring agents
- Document processing
- Batch file operations

### web-agent.ts — Internet Access
Agent with web search and fetch tools. Use for:
- Research automation
- Content monitoring
- Data extraction

---

## License

MIT — use freely in personal and commercial projects.

*Version 1.0 — March 2026*
