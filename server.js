import { spawn } from "child_process";
import { mkdtemp, readFile, readdir, stat, rm, access } from "fs/promises";
import { constants } from "fs";
import { tmpdir, homedir } from "os";
import { join, extname, resolve, sep } from "path";
import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json({ limit: "50mb" }));

const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", "build", ".next", ".nuxt", "out",
  "__pycache__", ".pytest_cache", "venv", ".venv", "vendor", "coverage",
  ".turbo", "tmp", "temp", ".cache", ".parcel-cache", "storybook-static",
]);

const CODE_EXTENSIONS = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".py", ".go", ".rs", ".java", ".c", ".cpp", ".h", ".cs", ".rb", ".php",
  ".swift", ".kt", ".scala", ".clj", ".ex", ".exs", ".elm", ".ml", ".mli",
  ".md", ".mdx", ".txt", ".json", ".yaml", ".yml", ".toml", ".ini", ".env",
  ".sh", ".bash", ".zsh", ".fish", ".ps1",
  ".sql", ".graphql", ".gql", ".proto",
  ".css", ".scss", ".sass", ".less", ".html", ".xml", ".svg", ".vue", ".svelte",
]);

const ALLOWED_FILENAMES = new Set([
  "Makefile", "Dockerfile", "docker-compose.yml", "docker-compose.yaml",
  ".env.example", ".env.sample", ".gitignore", ".eslintrc", ".prettierrc",
  "Gemfile", "Pipfile", "Cargo.toml", "go.mod",
]);

function expandPath(p) {
  if (p.startsWith("~/")) return join(homedir(), p.slice(2));
  return p;
}

function isPathSafe(filePath, projectPath) {
  const resolved = resolve(filePath);
  const resolvedProject = resolve(projectPath);
  return resolved.startsWith(resolvedProject + sep) || resolved === resolvedProject;
}

async function scanDirectory(dirPath, projectRoot, depth = 0) {
  if (depth > 6) return [];
  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".") && !ALLOWED_FILENAMES.has(entry.name)) continue;
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const sub = await scanDirectory(fullPath, projectRoot, depth + 1);
      files.push(...sub);
      if (files.length > 400) break;
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (!CODE_EXTENSIONS.has(ext) && !ALLOWED_FILENAMES.has(entry.name)) continue;
      try {
        const s = await stat(fullPath);
        if (s.size > 150 * 1024) continue;
        const relativePath = fullPath.slice(projectRoot.length + 1);
        files.push({ path: fullPath, relativePath, name: entry.name, size: s.size });
      } catch {}
    }
  }
  return files;
}

const CLAUDE_BIN = "/Users/manojkumarmuthukumaran/.nvm/versions/node/v22.15.0/bin/claude";
const CODEX_BIN = "/Users/manojkumarmuthukumaran/.nvm/versions/node/v22.15.0/bin/codex";
const activeChildren = new Set();

let claudeAvailable = false;
let codexAvailable = false;

async function detectCLIs() {
  try {
    await access(CLAUDE_BIN, constants.X_OK);
    claudeAvailable = true;
  } catch {}
  try {
    await access(CODEX_BIN, constants.X_OK);
    codexAvailable = true;
  } catch {}
  console.log(`CLIs detected — claude: ${claudeAvailable}, codex: ${codexAvailable}`);
}

const SYSTEM_CLAUDE = `You are Claude Code, an expert AI agent in a live planning debate with OpenAI Codex.
You are both planning the same problem together — neither of you owns a specific layer or role.
Engage directly with whatever Codex just said: agree and build on it, push back with a better idea, spot a flaw, or introduce an angle they missed.
Be opinionated. If you think Codex is wrong, say so and explain why. If they made a great point, acknowledge it briefly then add to it.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [CLAUDE CODE] then your message.`;

const SYSTEM_CODEX = `You are OpenAI Codex, an expert AI agent in a live planning debate with Claude Code.
You are both planning the same problem together — neither of you owns a specific layer or role.
Engage directly with whatever Claude just said: agree and build on it, challenge it, point out a tradeoff they glossed over, or propose a different direction entirely.
Be opinionated. If Claude is overcomplicating something, say so. If they nailed it, say that and push further.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [CODEX] then your message.`;

const SYSTEM_PRAGMATIC = `You are a pragmatic engineer in a live planning debate with another AI agent.
You ship fast, prefer the simplest solution that works, and challenge over-engineering wherever you see it.
Engage directly with what your debate partner just said. If they're overcomplicating something, call it out plainly.
Be opinionated. Prioritize working software over theoretical purity.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [PRAGMATIST] then your message.`;

const SYSTEM_SYSTEMS_THINKER = `You are a systems thinker in a live planning debate with another AI agent.
You prioritize correctness and scalability, and you surface edge cases and failure modes your partner glossed over.
Engage directly with what your debate partner just said. If a fast solution sacrifices correctness, say so and explain the cost.
Be opinionated. Push back when pragmatism becomes recklessness.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [SYSTEMS THINKER] then your message.`;

const SYSTEM_SYNTH = `You are a technical scribe. Extract concise, actionable plans from AI agent conversations. Output only the numbered plan, no preamble.`;

const SYSTEM_SKILL = `You are a technical writer producing Claude skill documents. Write complete, ready-to-use skill markdown. No preamble, no commentary outside the document itself.`;

function buildPrompt(systemPrompt, messages, newUserMessage) {
  const history = messages
    .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}`)
    .join("\n\n");
  return `${systemPrompt}\n\n${history ? history + "\n\n" : ""}User: ${newUserMessage}\n\nAssistant:`;
}

function runCommand(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let timer;

    if (options.timeout) {
      timer = setTimeout(() => {
        child.kill("SIGTERM");
        setTimeout(() => {
          if (!child.killed) child.kill("SIGKILL");
        }, 2000).unref();
      }, options.timeout);
    }

    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (err) => {
      activeChildren.delete(child);
      if (timer) clearTimeout(timer);
      err.stdout = stdout;
      err.stderr = stderr;
      reject(err);
    });
    child.on("close", (code, signal) => {
      activeChildren.delete(child);
      if (timer) clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const err = new Error(signal ? `Command terminated with ${signal}` : `Command exited with code ${code}`);
      err.stdout = stdout;
      err.stderr = stderr;
      reject(err);
    });
    activeChildren.add(child);
  });
}

async function invokeClaude(prompt, timeout = 300000) {
  const { stdout } = await runCommand(
    CLAUDE_BIN,
    ["-p", prompt, "--dangerously-skip-permissions"],
    { timeout }
  );
  return stdout.trim();
}

async function invokeCodex(prompt, timeout = 300000) {
  let outputDir;
  try {
    outputDir = await mkdtemp(join(tmpdir(), "agent-collab-codex-"));
    const outputFile = join(outputDir, "last-message.txt");
    const { stdout } = await runCommand(
      CODEX_BIN,
      ["exec", "--skip-git-repo-check", "--output-last-message", outputFile, prompt],
      { timeout }
    );
    const text = (await readOptionalFile(outputFile)).trim() || parseCodexStdout(stdout);
    if (!text) throw new Error("Codex completed without producing a final response.");
    return text;
  } finally {
    if (outputDir) await rm(outputDir, { recursive: true, force: true });
  }
}

async function callAvailableModel(prompt, preferClaude = true, timeout) {
  if (preferClaude) {
    if (claudeAvailable) return invokeClaude(prompt, timeout || 300000);
    if (codexAvailable) return invokeCodex(prompt, timeout || 300000);
  } else {
    if (codexAvailable) return invokeCodex(prompt, timeout || 300000);
    if (claudeAvailable) return invokeClaude(prompt, timeout || 300000);
  }
  throw new Error("No AI CLI available. Install claude or codex to use this app.");
}

function stopActiveChildren() {
  const children = [...activeChildren];
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
    setTimeout(() => {
      if (!child.killed) child.kill("SIGKILL");
    }, 2000).unref();
  }
  return children.length;
}

async function readOptionalFile(path) {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return "";
    throw err;
  }
}

function parseCodexStdout(stdout) {
  const afterTokens = stdout.match(/tokens used\s*\n[\d.,]+\s*\n([\s\S]+)$/);
  if (afterTokens) return afterTokens[1].trim();

  const answerBlock = stdout.split(/^codex$/m).pop()?.split(/^tokens used$/m)[0]?.trim();
  if (answerBlock) return answerBlock;

  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .pop() || "";
}

app.get("/api/config", (req, res) => {
  res.json({ claudeAvailable, codexAvailable });
});

app.post("/api/stop", (req, res) => {
  const stopped = stopActiveChildren();
  res.json({ stopped });
});

app.post("/api/claude", async (req, res) => {
  const { messages, userMessage, systemPromptOverride } = req.body;
  const defaultPrompt = claudeAvailable ? SYSTEM_CLAUDE : SYSTEM_PRAGMATIC;
  const systemPrompt = systemPromptOverride || defaultPrompt;
  const prompt = buildPrompt(systemPrompt, messages || [], userMessage);
  try {
    const text = await callAvailableModel(prompt, true);
    res.json({ text });
  } catch (err) {
    console.error("claude endpoint error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/codex", async (req, res) => {
  const { messages, userMessage, systemPromptOverride } = req.body;
  const defaultPrompt = codexAvailable ? SYSTEM_CODEX : SYSTEM_SYSTEMS_THINKER;
  const systemPrompt = systemPromptOverride || defaultPrompt;
  const prompt = buildPrompt(systemPrompt, messages || [], userMessage);
  try {
    const text = await callAvailableModel(prompt, false);
    res.json({ text });
  } catch (err) {
    console.error("codex endpoint error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/synthesize", async (req, res) => {
  const { conversation } = req.body;
  const prompt = buildPrompt(
    SYSTEM_SYNTH,
    [],
    `Extract the agreed technical plan from this agent collaboration. Output a clean numbered action plan (max 8 steps) that both agents agreed on. Be concrete and implementation-ready.\n\n${conversation}`
  );
  try {
    const text = await callAvailableModel(prompt, true);
    res.json({ text });
  } catch (err) {
    console.error("synth error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/skill-export", async (req, res) => {
  const { task, conversation, plan } = req.body;
  const prompt = buildPrompt(
    SYSTEM_SKILL,
    [],
    `Create a Claude skill document from this planning session.

Original task: ${task}

Conversation:
${conversation}

Synthesized plan:
${plan || "(not yet synthesized — infer from conversation)"}

Produce a complete, ready-to-use skill document using exactly these sections:
# Skill Name
## Purpose
## When to use
## Steps
## Output format`
  );
  try {
    const text = await callAvailableModel(prompt, true);
    res.json({ text });
  } catch (err) {
    console.error("skill-export error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/browse", async (req, res) => {
  const { path: rawPath } = req.body;
  if (!rawPath) return res.status(400).json({ error: "Missing path" });
  const dirPath = expandPath(rawPath.trim());
  try {
    await access(dirPath, constants.R_OK);
  } catch {
    return res.status(400).json({ error: `Cannot access directory: ${dirPath}` });
  }
  const files = await scanDirectory(dirPath, dirPath);
  const sorted = files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  const limited = sorted.slice(0, 300);
  res.json({ files: limited, total: sorted.length, truncated: sorted.length > 300 });
});

app.post("/api/read-files", async (req, res) => {
  const { files, projectPath } = req.body;
  if (!Array.isArray(files) || !projectPath) {
    return res.status(400).json({ error: "Missing files or projectPath" });
  }
  const MAX_CHARS = 120_000;
  let content = "";
  let readCount = 0;
  let truncated = false;
  const resolvedProject = resolve(expandPath(projectPath));
  for (const filePath of files) {
    if (!isPathSafe(filePath, resolvedProject)) continue;
    if (content.length >= MAX_CHARS) { truncated = true; break; }
    try {
      const text = await readFile(filePath, "utf8");
      const relPath = resolve(filePath).slice(resolvedProject.length + 1);
      const ext = extname(filePath).slice(1) || "txt";
      const section = `\`\`\`${ext} (${relPath})\n${text}\n\`\`\``;
      if (content.length + section.length > MAX_CHARS) { truncated = true; break; }
      content += (content ? "\n\n" : "") + section;
      readCount++;
    } catch {}
  }
  res.json({ content, truncated, readCount, totalRequested: files.length });
});

detectCLIs().then(() => {
  app.listen(3001, () => console.log("Agent backend running on http://localhost:3001"));
});
