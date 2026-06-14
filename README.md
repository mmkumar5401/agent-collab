# Agent Collaboration Lab

A web app that orchestrates a structured planning debate between two AI agents. Enter a technical task; the agents react to each other across configurable rounds; a synthesis step extracts an actionable plan.

## Setup

### 1. Install AI CLI(s)

You need at least one installed. Both gives you a true two-model debate; one gives you a single model with two different personas.

**Claude CLI** (Anthropic):
```bash
npm install -g @anthropic-ai/claude-code
```

**Codex CLI** (OpenAI):
```bash
npm install -g @openai/codex
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start the app

Run the backend and frontend in two terminals:

```bash
# Terminal 1 — backend
npm run server

# Terminal 2 — frontend
npm run dev
```

Then open http://localhost:5173.

## Features

- **Flexible agent pairing** — works with Claude only, Codex only, or both. Single-model mode uses two distinct personas (Pragmatist vs Systems Thinker) so you still get divergent perspectives.
- **Custom personas** — switch either agent slot to one of five built-in personas (Pragmatic Engineer, Systems Thinker, Skeptic, Visionary, Security Auditor) or write a custom system prompt.
- **Plan synthesis** — extracts a numbered action plan from the full debate.
- **Export** — copy the full session (debate + plan) as Markdown, or download as a `.md` file.
- **Export as Skill** — formats the session output as a ready-to-use Claude skill document.
