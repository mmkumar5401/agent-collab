# Agent Collaboration Lab — Build Brief

## What this product is

A web app that orchestrates a structured planning debate between two AI agents. The user enters a technical task or prompt-design problem; the agents react to each other (not just to the user) across configurable rounds; a synthesis step extracts an actionable plan.

**The core differentiator:** agents respond to each other's arguments, not just to the original prompt. This produces non-obvious steps and forces tension between perspectives — output neither agent would generate alone.

**Primary confirmed use case:** building Claude skills and structured prompts. The positioning-advisor skill was itself built from agent-collab output.

**Status quo this replaces:** opening two browser tabs (Claude + Codex), asking the same question separately, comparing manually.

---

## Codebase overview

```
agent-collab/
├── server.js        # Express backend — /api/claude, /api/codex, /api/synthesize, /api/stop
├── src/
│   └── App.jsx      # All frontend logic — chat UI, agent bubbles, plan synthesis
├── package.json
└── vite.config.js
```

**Key facts:**
- Backend spawns `claude` and `codex` CLIs as child processes via `spawn()`
- System prompts for each agent are hardcoded strings in `server.js` (`SYSTEM_CLAUDE`, `SYSTEM_CODEX`)
- Each agent endpoint receives `{ messages, userMessage }` and returns `{ text }`
- The synthesize endpoint uses Claude to extract a numbered action plan from the full conversation
- Frontend polls sequentially: Claude opens → Codex responds → Claude responds → repeat for N rounds
- No persistence — sessions are in-memory only

---

## Build order (prioritized, do these in sequence)

### 1. Flexible agent pairing — S effort

**The problem:** running this app currently requires both `claude` CLI and `codex` CLI installed. Most users have only one.

**What to build:**
- On server startup, detect which CLIs are available (`which claude`, `which codex`) and expose a `/api/config` endpoint that returns `{ claudeAvailable: bool, codexAvailable: bool }`
- If only one CLI is available, route both `/api/claude` and `/api/codex` to the same binary but with **different system prompts**
- Persona A (default Claude role): pragmatic engineer — ships fast, prefers simple solutions, challenges over-engineering
- Persona B (default Codex role): systems thinker — prioritizes correctness, scalability, surfaces edge cases
- Frontend: on load, call `/api/config` and show which agents are active. If single-model mode, label agents by persona name (e.g. "Pragmatist" / "Systems Thinker") not model name

**Do not change:** the `/api/claude` and `/api/codex` endpoint names — the frontend uses them as-is.

---

### 2. Export — S effort

**The problem:** users copy output manually to use in skill builders, docs, etc. There is no export affordance.

**What to build:**
- After a session completes, show an **Export** button in the plan synthesis panel (`PlanSummary` component in `App.jsx`)
- Export should produce a single Markdown string containing:
  - The original task
  - The full debate (agent name + message, in order)
  - The synthesized plan (if generated)
- Copy to clipboard (primary action). Optionally offer download as `.md` file (secondary)
- No backend changes needed — all data is in React state

---

### 3. Setup help — S effort

**The problem:** new users don't know they need to install two CLI tools before the app works. The current README is a default Vite template with no instructions.

**What to build:**
- Replace `README.md` with proper setup instructions covering:
  - Install Claude CLI: `npm install -g @anthropic-ai/claude-code`
  - Install Codex CLI: `npm install -g @openai/codex`
  - Note that only one is required (flexible pairing handles the rest — see feature 1)
  - `npm install && npm run server` in one terminal, `npm run dev` in another
- In the app UI: if `/api/config` shows neither CLI is available, show a setup screen instead of the empty state — link to install docs for each CLI

---

### 4. Skill builder integration — M effort

**The problem:** the confirmed primary use case is building Claude skills, but the output is unstructured prose. The user has to manually reformat it.

**What to build:**
- Add an **Export as Skill** button alongside the regular Export button
- This calls a new `/api/skill-export` endpoint that takes the conversation + synthesized plan and prompts Claude to format the output as a Claude skill markdown document with these sections:
  - `# Skill Name` (inferred from the task)
  - `## Purpose` (one paragraph)
  - `## When to use`
  - `## Steps` (numbered, from the synthesized plan)
  - `## Output format`
- Return the formatted markdown to the frontend for clipboard copy / download as `.md`
- The system prompt for this endpoint should instruct Claude to write a complete, ready-to-use skill document — not a summary

---

### 5. Custom agent personas — S effort (extend feature 1)

**The problem:** the current Claude vs Codex framing doesn't suit all task types. A security review benefits from a "skeptic" persona; a greenfield design benefits from a "visionary" persona.

**What to build:**
- In the sidebar, add a **Personas** section with a dropdown for each agent slot
- Built-in persona options (each is a distinct system prompt):
  - Pragmatic Engineer — ships fast, avoids over-engineering
  - Systems Thinker — correctness, scalability, edge cases
  - Skeptic — challenges assumptions, finds failure modes
  - Visionary — proposes ambitious directions, challenges constraints
  - Security Auditor — surfaces attack surfaces and trust boundaries
- Custom option: free-text system prompt field (advanced)
- Store selected personas in component state; pass to backend as `{ personaA, personaB }` alongside the existing request body
- Backend: accept optional `systemPromptOverride` in request body; fall back to defaults if absent

---

## What not to build (yet)

**More agents (GPT-4o, Gemini):** the value is the debate format, not the model count. Adding more agents risks diluting the focused two-way dynamic. Revisit after validating that single-model-different-persona produces sufficient divergence.

**Full codebase upload:** token limits make this genuinely complex. Start with PDFs/MDs (smaller scope, same validation) before committing to codebase ingestion.

**Branching debates:** high effort, no confirmed user demand. Defer.

**Streaming responses:** polish, not value. Do after the above five features ship.

**Persistent sessions:** plausible but unvalidated. Do not add a database dependency until there is clear evidence users return to past sessions.

---

## Assumptions to validate as you build

- **Custom personas produce real divergence:** two Claude instances with different system prompts should surface meaningfully different perspectives, not just stylistically different ones. Test this with the same task before shipping feature 5.
- **Skill export format is reusable:** the skill markdown format produced by feature 4 should match what Claude's skill builder actually expects. Verify against a real skill file before finalizing the prompt.

---

## Constraints

- Keep the two-endpoint architecture (`/api/claude`, `/api/codex`) — the frontend depends on it
- Do not add a database for the current scope — all state stays in memory or client-side
- The app is local-only (no auth, no multi-user) — do not design for multi-tenancy
