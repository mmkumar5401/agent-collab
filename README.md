# Agent Collaboration Lab

A local web app that runs a structured planning debate between two AI agents. You describe a technical problem; the agents argue with each other across multiple rounds; a synthesis step distills the best ideas into an actionable plan.

**The core idea:** agents respond to each other's arguments — not just to your prompt. This produces non-obvious steps and forces tension between perspectives that neither agent would generate alone.

---

## What it's for

- Planning a new feature or system and want two strong, opposing takes before you start
- Deciding between architectural approaches and want the tradeoffs surfaced
- Building a Claude skill or structured prompt and want a debate-driven first draft
- Reviewing a codebase and want a Skeptic and a Security Auditor to argue over it

---

## Prerequisites

You need **Node.js 18+** and at least one AI CLI installed.

**Claude CLI** (Anthropic):
```bash
npm install -g @anthropic-ai/claude-code
```

**Codex CLI** (OpenAI):
```bash
npm install -g @openai/codex
```

Both CLIs together give you a true two-model debate. Only one? The app falls back to single-model mode with two distinct personas (Pragmatist vs Systems Thinker) — you still get real divergence.

---

## Setup

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/agent-collab.git
cd agent-collab
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start the app

Open two terminals:

```bash
# Terminal 1 — backend (Express server on port 3001)
npm run server

# Terminal 2 — frontend (Vite dev server on port 5173)
npm run dev
```

Then open **http://localhost:5173** in your browser.

---

## How to use it

### Basic flow

1. **Enter a planning task** in the sidebar — describe what you want to build or decide.
2. **Set dialogue rounds** (1–5). More rounds = deeper debate, longer runtime.
3. Click **▶ START PLANNING**. The agents take turns, each responding to what the other just said.
4. When the debate ends, click **Extract Plan** to synthesize an action plan from the full conversation.
5. **Export** the session as Markdown (copy or download) or **Export as Skill** to get a formatted Claude skill document.

### Loading project context

Before starting, you can point the app at a local code folder so the agents debate *your actual codebase* rather than a blank slate.

1. In the **PROJECT CONTEXT** sidebar section, paste the path to your project (e.g. `~/Documents/Work/my-app` or `/Users/you/project`).
2. Click **Load** — the server scans the directory and lists all code files (skipping `node_modules`, `.git`, `dist`, etc.).
3. Check/uncheck individual files to include or exclude them.
4. Click **Load N files into context** — file contents are read and injected into every agent prompt.

The agents will reference specific files, patterns, and code from your project throughout the debate. Up to ~120 KB of content is included; larger selections are truncated with a warning.

### Personas

Switch either agent slot to a built-in persona or write a custom system prompt:

| Persona | Character |
|---|---|
| Pragmatic Engineer | Ships fast, fights over-engineering |
| Systems Thinker | Correctness, scalability, edge cases |
| Skeptic | Challenges assumptions, finds failure modes |
| Visionary | Ambitious directions, questions constraints |
| Security Auditor | Attack surfaces, trust boundaries |
| Custom | Your own system prompt |

---

## How it works

```
agent-collab/
├── server.js      # Express backend — /api/claude, /api/codex, /api/synthesize,
│                  #   /api/skill-export, /api/browse, /api/read-files, /api/stop
├── src/
│   └── App.jsx    # All frontend logic — chat UI, agent bubbles, plan synthesis
├── package.json
└── vite.config.js
```

- **Backend** spawns `claude` and `codex` CLIs as child processes. CLIs are resolved from your system `PATH` — no hardcoded paths.
- **Agent timeout** is 5 minutes per turn.
- **No database** — all state is in memory and client-side only. Sessions are not persisted.
- **Local only** — no auth, no telemetry, no network calls except to the AI CLIs you've already authenticated.

---

## Example tasks to try

- *Plan a real-time collaborative code editor with conflict resolution*
- *Design a vector database with hybrid semantic + keyword search*
- *Architect a multi-tenant SaaS with row-level security*
- *Review this codebase for security issues* (load your project context first)
- *Build a CI/CD pipeline with automatic rollback on anomaly detection*
