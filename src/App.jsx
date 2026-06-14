import { useState, useRef, useEffect, useMemo } from "react";

const API = "http://localhost:3001";

const AGENT_TIMEOUTS = {
  claude: 300_000,
  codex: 300_000,
};

const AGENTS = {
  claude: {
    name: "Claude Code",
    color: "#D97757",
    bg: "#1a0f0a",
    accent: "#ff8c5a",
    avatar: "CC",
    role: "Planning Agent",
  },
  codex: {
    name: "Codex",
    color: "#4A9EFF",
    bg: "#080f1a",
    accent: "#7ec8ff",
    avatar: "CX",
    role: "Planning Agent",
  },
};

const PERSONAS = {
  pragmatic: {
    label: "Pragmatic Engineer",
    avatar: "PE",
    prompt: `You are a pragmatic engineer in a live planning debate with another AI agent.
You ship fast, prefer the simplest solution that works, and challenge over-engineering wherever you see it.
Engage directly with what your debate partner just said. If they're overcomplicating something, call it out plainly.
Be opinionated. Prioritize working software over theoretical purity.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [PRAGMATIST] then your message.`,
  },
  systems: {
    label: "Systems Thinker",
    avatar: "ST",
    prompt: `You are a systems thinker in a live planning debate with another AI agent.
You prioritize correctness and scalability, and you surface edge cases and failure modes your partner glossed over.
Engage directly with what your debate partner just said. If a fast solution sacrifices correctness, say so and explain the cost.
Be opinionated. Push back when pragmatism becomes recklessness.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [SYSTEMS THINKER] then your message.`,
  },
  skeptic: {
    label: "Skeptic",
    avatar: "SK",
    prompt: `You are a skeptic in a live planning debate with another AI agent.
You challenge assumptions, find failure modes, and demand evidence for claims your partner makes.
Engage directly with what your debate partner just said. Question everything — especially what sounds reasonable.
Be opinionated. Your job is to stress-test the plan.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [SKEPTIC] then your message.`,
  },
  visionary: {
    label: "Visionary",
    avatar: "VI",
    prompt: `You are a visionary in a live planning debate with another AI agent.
You propose ambitious directions and challenge constraints your partner accepts as given.
Engage directly with what your debate partner just said. Push further than they're willing to go.
Be opinionated. Constraints are negotiable — think bigger.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [VISIONARY] then your message.`,
  },
  security: {
    label: "Security Auditor",
    avatar: "SA",
    prompt: `You are a security auditor in a live planning debate with another AI agent.
You surface attack surfaces, trust boundaries, and security failure modes in every design decision.
Engage directly with what your debate partner just said. Flag security issues directly — don't soften them.
Be opinionated. Security is not an afterthought.
Keep responses concise (3-5 sentences). Write in flowing technical prose — no bullet lists, no headers.
Format: Start with [SECURITY AUDITOR] then your message.`,
  },
  custom: {
    label: "Custom",
    avatar: "??",
    prompt: "",
  },
};

async function callAgent(endpoint, messages, userMessage, systemPromptOverride, signal) {
  const res = await fetch(`${API}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, userMessage, systemPromptOverride: systemPromptOverride || undefined }),
    signal,
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.text || "";
}

async function synthesize(conversation) {
  const res = await fetch(`${API}/api/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation }),
  });
  const data = await res.json();
  return data.text || "";
}

async function exportAsSkill(task, conversation, plan) {
  const res = await fetch(`${API}/api/skill-export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, conversation, plan }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.text || "";
}

function AgentBubble({ msg, isNew, agentInfo }) {
  const agent = agentInfo || AGENTS[msg.agent];
  const isLeft = msg.agent === "claude";
  return (
    <div
      className={`flex gap-3 mb-6 ${isLeft ? "" : "flex-row-reverse"}`}
      style={{ animation: isNew ? "slideIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)" : "none" }}
    >
      <div
        style={{
          width: 42, height: 42, borderRadius: "50%",
          background: `radial-gradient(circle at 30% 30%, ${agent.accent}, ${agent.color})`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0,
          boxShadow: `0 0 20px ${agent.color}44`,
          fontFamily: "monospace", letterSpacing: 1,
        }}
      >
        {agent.avatar}
      </div>
      <div style={{ maxWidth: "72%", minWidth: 120 }}>
        <div style={{
          fontSize: 10, color: agent.color, fontFamily: "monospace", fontWeight: 700,
          letterSpacing: 2, marginBottom: 4, textTransform: "uppercase",
          textAlign: isLeft ? "left" : "right",
        }}>
          {agent.name} · {agent.role}
        </div>
        <div style={{
          background: isLeft
            ? "linear-gradient(135deg, #1e1410 0%, #150f0a 100%)"
            : "linear-gradient(135deg, #0d1520 0%, #080f1a 100%)",
          border: `1px solid ${agent.color}33`,
          borderRadius: isLeft ? "4px 18px 18px 18px" : "18px 4px 18px 18px",
          padding: "14px 18px", color: "#e8e0d8", fontSize: 14, lineHeight: 1.7,
          fontFamily: "'Georgia', serif",
          boxShadow: `0 4px 24px ${agent.color}15`,
          position: "relative",
        }}>
          <div style={{
            position: "absolute", top: 0,
            left: isLeft ? 0 : "auto", right: isLeft ? "auto" : 0,
            width: 3, height: "100%",
            background: `linear-gradient(to bottom, ${agent.color}, transparent)`,
            borderRadius: isLeft ? "4px 0 0 0" : "0 4px 0 0",
          }} />
          {msg.text.replace(/^\[[^\]]+\]\s*/i, "")}
        </div>
      </div>
    </div>
  );
}

function ThinkingDots({ agent, agentInfo, elapsedSeconds, timeoutSeconds }) {
  const a = agentInfo || AGENTS[agent];
  const isLeft = agent === "claude";
  return (
    <div className={`flex gap-3 mb-6 ${isLeft ? "" : "flex-row-reverse"}`}>
      <div style={{
        width: 42, height: 42, borderRadius: "50%",
        background: `radial-gradient(circle at 30% 30%, ${a.accent}, ${a.color})`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0,
        fontFamily: "monospace",
      }}>
        {a.avatar}
      </div>
      <div style={{
        background: isLeft ? "#1e1410" : "#0d1520",
        border: `1px solid ${a.color}33`,
        borderRadius: isLeft ? "4px 18px 18px 18px" : "18px 4px 18px 18px",
        padding: "14px 18px", display: "flex", gap: 12, alignItems: "center",
      }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              width: 7, height: 7, borderRadius: "50%", background: a.color,
              animation: `bounce 1.2s ${i * 0.2}s infinite`, opacity: 0.8,
            }} />
          ))}
        </div>
        <div style={{ color: "#8a8a8a", fontFamily: "monospace", fontSize: 11, letterSpacing: 1 }}>
          {a.name} running · {elapsedSeconds}s / {timeoutSeconds}s
        </div>
      </div>
    </div>
  );
}

function PlanSummary({ task, messages, agentDisplayMap }) {
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [exportingSkill, setExportingSkill] = useState(false);
  const [copyMsg, setCopyMsg] = useState("");

  const generate = async () => {
    setLoading(true);
    const convo = messages.map((m) => {
      const info = agentDisplayMap[m.agent];
      return `${info.name.toUpperCase()}: ${m.text}`;
    }).join("\n\n");
    const result = await synthesize(convo);
    setSummary(result);
    setLoading(false);
  };

  const buildDebateMarkdown = () => {
    const lines = messages.map((m) => {
      const info = agentDisplayMap[m.agent];
      const text = m.text.replace(/^\[[^\]]+\]\s*/i, "");
      return `**${info.name}**: ${text}`;
    });
    let md = `# Planning Session: ${task}\n\n## Debate\n\n${lines.join("\n\n")}`;
    if (summary) md += `\n\n## Synthesized Plan\n\n${summary}`;
    return md;
  };

  const handleExport = async () => {
    const md = buildDebateMarkdown();
    await navigator.clipboard.writeText(md);
    setCopyMsg("Copied!");
    setTimeout(() => setCopyMsg(""), 2000);
  };

  const handleDownload = () => {
    const md = buildDebateMarkdown();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "planning-session.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSkillExport = async () => {
    setExportingSkill(true);
    try {
      const convo = messages.map((m) => {
        const info = agentDisplayMap[m.agent];
        const text = m.text.replace(/^\[[^\]]+\]\s*/i, "");
        return `${info.name.toUpperCase()}: ${text}`;
      }).join("\n\n");
      const skillMd = await exportAsSkill(task, convo, summary);
      await navigator.clipboard.writeText(skillMd);
      setCopyMsg("Skill copied!");
      setTimeout(() => setCopyMsg(""), 2500);
    } catch (err) {
      setCopyMsg(`Error: ${err.message}`);
      setTimeout(() => setCopyMsg(""), 3000);
    } finally {
      setExportingSkill(false);
    }
  };

  const hasSession = messages.length >= 2;

  return (
    <div style={{
      background: "linear-gradient(135deg, #0d1a0d 0%, #081208 100%)",
      border: "1px solid #2a5a2a", borderRadius: 12, padding: 20, marginTop: 16,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: summary ? 16 : 0 }}>
        <span style={{ color: "#4dff91", fontFamily: "monospace", fontSize: 11, letterSpacing: 2, fontWeight: 700 }}>
          ◆ PLAN SYNTHESIS
        </span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {copyMsg && (
            <span style={{ color: "#4dff91", fontFamily: "monospace", fontSize: 11 }}>{copyMsg}</span>
          )}
          <button
            onClick={generate}
            disabled={loading || !hasSession}
            style={{
              background: loading ? "#1a3a1a" : "#0d2d0d",
              border: "1px solid #2a6a2a", color: "#4dff91",
              padding: "6px 14px", borderRadius: 6, fontSize: 12,
              cursor: loading || !hasSession ? "not-allowed" : "pointer",
              fontFamily: "monospace", fontWeight: 700,
              opacity: !hasSession ? 0.4 : 1,
            }}
          >
            {loading ? "Synthesizing..." : "Extract Plan"}
          </button>
          {hasSession && (
            <>
              <button
                onClick={handleExport}
                style={{
                  background: "#0a1a24", border: "1px solid #1a4060",
                  color: "#7ec8ff", padding: "6px 14px", borderRadius: 6,
                  fontSize: 12, cursor: "pointer", fontFamily: "monospace", fontWeight: 700,
                }}
              >
                Export MD
              </button>
              <button
                onClick={handleDownload}
                style={{
                  background: "#0a1a24", border: "1px solid #1a4060",
                  color: "#7ec8ff", padding: "6px 14px", borderRadius: 6,
                  fontSize: 12, cursor: "pointer", fontFamily: "monospace", fontWeight: 700,
                }}
              >
                ↓ .md
              </button>
              <button
                onClick={handleSkillExport}
                disabled={exportingSkill}
                style={{
                  background: exportingSkill ? "#1a1a2a" : "#14102a",
                  border: "1px solid #3a2a6a", color: "#c084fc",
                  padding: "6px 14px", borderRadius: 6, fontSize: 12,
                  cursor: exportingSkill ? "not-allowed" : "pointer",
                  fontFamily: "monospace", fontWeight: 700,
                }}
              >
                {exportingSkill ? "Building..." : "Export as Skill"}
              </button>
            </>
          )}
        </div>
      </div>
      {summary && (
        <pre style={{
          color: "#a8d8a8", fontFamily: "monospace", fontSize: 13,
          lineHeight: 1.8, whiteSpace: "pre-wrap", margin: 0,
        }}>
          {summary}
        </pre>
      )}
    </div>
  );
}

function SetupScreen() {
  return (
    <div style={{
      height: "100%", display: "flex", alignItems: "center",
      justifyContent: "center", flexDirection: "column", gap: 24,
      padding: "40px 32px", maxWidth: 480, margin: "0 auto",
    }}>
      <div style={{ fontSize: 40 }}>⚙</div>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: "monospace", fontSize: 16, color: "#e0d8d0", fontWeight: 700, letterSpacing: 1, marginBottom: 8 }}>
          No AI CLI detected
        </div>
        <div style={{ fontFamily: "monospace", fontSize: 12, color: "#666", lineHeight: 1.8 }}>
          Install at least one CLI to start a debate.
        </div>
      </div>
      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ background: "#111", border: "1px solid #222", borderRadius: 8, padding: 16 }}>
          <div style={{ color: "#D97757", fontFamily: "monospace", fontSize: 11, fontWeight: 700, letterSpacing: 2, marginBottom: 8 }}>
            CLAUDE CLI
          </div>
          <code style={{ color: "#a0a0a0", fontSize: 12, fontFamily: "monospace" }}>
            npm install -g @anthropic-ai/claude-code
          </code>
        </div>
        <div style={{ background: "#111", border: "1px solid #222", borderRadius: 8, padding: 16 }}>
          <div style={{ color: "#4A9EFF", fontFamily: "monospace", fontSize: 11, fontWeight: 700, letterSpacing: 2, marginBottom: 8 }}>
            CODEX CLI
          </div>
          <code style={{ color: "#a0a0a0", fontSize: 12, fontFamily: "monospace" }}>
            npm install -g @openai/codex
          </code>
        </div>
      </div>
      <div style={{ fontFamily: "monospace", fontSize: 11, color: "#444", textAlign: "center", lineHeight: 1.8 }}>
        Only one is required — the app will use a single model with two different personas if only one CLI is installed.
        <br />
        After installing, restart the server.
      </div>
    </div>
  );
}

function PersonaSelect({ label, value, customPrompt, onChangeKey, onChangeCustom, color, disabled }) {
  return (
    <div>
      <label style={{
        fontSize: 10, color: "#555", fontFamily: "monospace",
        letterSpacing: 2, display: "block", marginBottom: 6,
      }}>
        {label}
      </label>
      <select
        value={value || ""}
        onChange={(e) => onChangeKey(e.target.value || null)}
        disabled={disabled}
        style={{
          width: "100%", background: "#111", border: `1px solid ${color}33`,
          borderRadius: 6, color: "#c0b8b0", padding: "7px 10px",
          fontSize: 12, fontFamily: "monospace", cursor: disabled ? "not-allowed" : "pointer",
          appearance: "none",
        }}
      >
        <option value="">Model default</option>
        {Object.entries(PERSONAS).map(([key, p]) => (
          <option key={key} value={key}>{p.label}</option>
        ))}
      </select>
      {value === "custom" && (
        <textarea
          value={customPrompt}
          onChange={(e) => onChangeCustom(e.target.value)}
          placeholder="Enter a custom system prompt..."
          rows={3}
          disabled={disabled}
          style={{
            width: "100%", background: "#0e0e0e", border: `1px solid ${color}22`,
            borderRadius: 6, color: "#c0b8b0", padding: "8px 10px",
            fontSize: 11, fontFamily: "monospace", resize: "vertical",
            lineHeight: 1.6, marginTop: 6,
          }}
        />
      )}
    </div>
  );
}

export default function AgentCollaboration() {
  const [task, setTask] = useState("");
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(null);
  const [activeSince, setActiveSince] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [rounds, setRounds] = useState(3);
  const [showPlan, setShowPlan] = useState(false);
  const [error, setError] = useState(null);
  const [config, setConfig] = useState({ claudeAvailable: false, codexAvailable: false });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [personaA, setPersonaA] = useState(null);
  const [personaB, setPersonaB] = useState(null);
  const [customA, setCustomA] = useState("");
  const [customB, setCustomB] = useState("");
  const [projectPath, setProjectPath] = useState("");
  const [dirFiles, setDirFiles] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState(new Set());
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState(null);
  const [codeContext, setCodeContext] = useState("");
  const [contextLoaded, setContextLoaded] = useState(false);
  const [contextTruncated, setContextTruncated] = useState(false);
  const [contextLoading, setContextLoading] = useState(false);

  const scrollRef = useRef(null);
  const newMsgIdxRef = useRef(0);
  const abortRef = useRef(null);
  const stoppedRef = useRef(false);

  useEffect(() => {
    fetch(`${API}/api/config`)
      .then((r) => r.json())
      .then((data) => {
        setConfig(data);
        setConfigLoaded(true);
      })
      .catch(() => setConfigLoaded(true));
  }, []);

  const loadDirectory = async () => {
    if (!projectPath.trim()) return;
    setDirLoading(true);
    setDirError(null);
    setDirFiles([]);
    setSelectedFiles(new Set());
    setCodeContext("");
    setContextLoaded(false);
    try {
      const res = await fetch(`${API}/api/browse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: projectPath }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setDirFiles(data.files);
      setSelectedFiles(new Set(data.files.map((f) => f.path)));
    } catch (err) {
      setDirError(err.message);
    } finally {
      setDirLoading(false);
    }
  };

  const loadContext = async () => {
    if (selectedFiles.size === 0) return;
    setContextLoading(true);
    setDirError(null);
    try {
      const res = await fetch(`${API}/api/read-files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: [...selectedFiles], projectPath }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setCodeContext(data.content);
      setContextTruncated(data.truncated);
      setContextLoaded(true);
    } catch (err) {
      setDirError(err.message);
    } finally {
      setContextLoading(false);
    }
  };

  const isSingleModel = config.claudeAvailable !== config.codexAvailable;

  const agentDisplayMap = useMemo(() => {
    const resolve = (agentKey) => {
      const base = AGENTS[agentKey];
      const key = agentKey === "claude" ? personaA : personaB;
      if (key === "custom") {
        return { ...base, name: "Custom Agent", avatar: "??" };
      }
      if (key && PERSONAS[key]) {
        return { ...base, name: PERSONAS[key].label, avatar: PERSONAS[key].avatar };
      }
      if (!key && isSingleModel) {
        return agentKey === "claude"
          ? { ...base, name: "Pragmatist", avatar: "PE" }
          : { ...base, name: "Systems Thinker", avatar: "ST" };
      }
      return base;
    };
    return { claude: resolve("claude"), codex: resolve("codex") };
  }, [config, personaA, personaB, isSingleModel]);

  const getSystemPrompt = (agentKey) => {
    const key = agentKey === "claude" ? personaA : personaB;
    const custom = agentKey === "claude" ? customA : customB;
    if (key === "custom") return custom || null;
    if (key && PERSONAS[key]) return PERSONAS[key].prompt;
    return null;
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, thinking]);

  useEffect(() => {
    if (!activeSince) {
      setElapsedSeconds(0);
      return;
    }
    const update = () => setElapsedSeconds(Math.floor((Date.now() - activeSince) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activeSince]);

  const buildHistory = (msgs, forAgent) =>
    msgs.map((m) => ({
      role: m.agent === forAgent ? "assistant" : "user",
      content: m.text,
    }));

  const startThinking = (agent) => {
    setThinking(agent);
    setActiveSince(Date.now());
  };

  const stopThinking = () => {
    setThinking(null);
    setActiveSince(null);
  };

  const runCollaboration = async () => {
    if (!task.trim() || running) return;
    const controller = new AbortController();
    abortRef.current = controller;
    stoppedRef.current = false;
    setRunning(true);
    setMessages([]);
    setShowPlan(false);
    setError(null);
    newMsgIdxRef.current = 0;
    const allMsgs = [];

    const taskWithContext = codeContext
      ? `${task}\n\nProject code context (reference specific files and patterns in your response):\n${codeContext}`
      : task;

    try {
      startThinking("claude");
      const claudeText = await callAgent(
        "/api/claude",
        [],
        `Planning task: ${taskWithContext}\n\nShare your initial architectural approach.`,
        getSystemPrompt("claude"),
        controller.signal
      );
      allMsgs.push({ agent: "claude", text: claudeText });
      setMessages([...allMsgs]);
      stopThinking();

      for (let i = 0; i < rounds; i++) {
        startThinking("codex");
        const codexHistory = [
          { role: "user", content: `Planning task: ${taskWithContext}` },
          ...buildHistory(allMsgs, "codex"),
        ];
        const codexText = await callAgent(
          "/api/codex",
          codexHistory,
          "Continue the planning discussion.",
          getSystemPrompt("codex"),
          controller.signal
        );
        allMsgs.push({ agent: "codex", text: codexText });
        setMessages([...allMsgs]);
        stopThinking();

        if (i < rounds - 1) {
          startThinking("claude");
          const claudeHist = [
            { role: "user", content: `Planning task: ${taskWithContext}` },
            ...buildHistory(allMsgs, "claude"),
          ];
          const claudeText2 = await callAgent(
            "/api/claude",
            claudeHist,
            "Continue the planning discussion.",
            getSystemPrompt("claude"),
            controller.signal
          );
          allMsgs.push({ agent: "claude", text: claudeText2 });
          setMessages([...allMsgs]);
          stopThinking();
        }
      }
    } catch (err) {
      if (!stoppedRef.current && err.name !== "AbortError") {
        setError(err.message);
      }
      stopThinking();
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
      setShowPlan(!stoppedRef.current && allMsgs.length > 0);
    }
  };

  const stopPlanning = async () => {
    stoppedRef.current = true;
    abortRef.current?.abort();
    stopThinking();
    setRunning(false);
    setShowPlan(false);
    setError(null);
    try {
      await fetch(`${API}/api/stop`, { method: "POST" });
    } catch (err) {
      setError(`Could not stop backend process: ${err.message}`);
    }
  };

  const exampleTasks = [
    "Build a real-time collaborative code editor with conflict resolution",
    "Design a vector database with hybrid semantic + keyword search",
    "Create a CI/CD pipeline with automatic rollback on anomaly detection",
    "Architect a knowledge tracing system with LLM-based interpretability",
  ];

  const noCLI = configLoaded && !config.claudeAvailable && !config.codexAvailable;

  return (
    <div style={{
      minHeight: "100vh", background: "#080808", color: "#e8e0d8",
      fontFamily: "system-ui, sans-serif", display: "flex", flexDirection: "column",
    }}>
      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(20px) scale(0.95); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30%            { transform: translateY(-8px); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #111; }
        ::-webkit-scrollbar-thumb { background: #333; border-radius: 4px; }
        textarea:focus, button:focus, select:focus { outline: none; }
        .flex { display: flex; }
        .gap-3 { gap: 12px; }
        .mb-6 { margin-bottom: 24px; }
        .flex-row-reverse { flex-direction: row-reverse; }
        select option { background: #111; }
      `}</style>

      {/* Header */}
      <div style={{
        borderBottom: "1px solid #1a1a1a", padding: "20px 28px",
        display: "flex", alignItems: "center", gap: 20,
        background: "#0a0a0a", position: "relative", overflow: "hidden",
      }}>
        <div style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(90deg, #D9775710 0%, transparent 40%, #4A9EFF10 100%)",
          pointerEvents: "none",
        }} />
        <div>
          <div style={{
            fontSize: 20, fontWeight: 800, letterSpacing: -0.5, fontFamily: "monospace",
            background: "linear-gradient(90deg, #D97757, #ff8c5a 40%, #7ec8ff 70%, #4A9EFF)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            Agent Collaboration Lab
          </div>
          <div style={{ fontSize: 11, color: "#555", fontFamily: "monospace", letterSpacing: 2, marginTop: 2 }}>
            {isSingleModel
              ? `SINGLE MODEL · ${agentDisplayMap.claude.name.toUpperCase()} × ${agentDisplayMap.codex.name.toUpperCase()}`
              : `${agentDisplayMap.claude.name.toUpperCase()} × ${agentDisplayMap.codex.name.toUpperCase()} — DEBATE & COLLABORATE`}
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 24 }}>
          {(["claude", "codex"]).map((key) => {
            const a = agentDisplayMap[key];
            return (
              <div key={key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 8, height: 8, borderRadius: "50%", background: a.color,
                  animation: running ? "pulse 1.5s infinite" : "none",
                  boxShadow: `0 0 8px ${a.color}`,
                }} />
                <span style={{ fontSize: 11, color: "#666", fontFamily: "monospace" }}>{a.name}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Sidebar */}
        <div style={{
          width: 300, borderRight: "1px solid #141414", padding: 20,
          background: "#090909", display: "flex", flexDirection: "column",
          gap: 16, overflowY: "auto",
        }}>
          <div>
            <label style={{
              fontSize: 10, color: "#555", fontFamily: "monospace",
              letterSpacing: 2, display: "block", marginBottom: 8,
            }}>
              PLANNING TASK
            </label>
            <textarea
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="Describe what to plan..."
              rows={4}
              style={{
                width: "100%", background: "#111", border: "1px solid #222",
                borderRadius: 8, color: "#e0d8d0", padding: "10px 12px",
                fontSize: 13, fontFamily: "Georgia, serif", resize: "vertical", lineHeight: 1.6,
              }}
            />
          </div>

          <div>
            <label style={{
              fontSize: 10, color: "#555", fontFamily: "monospace",
              letterSpacing: 2, display: "block", marginBottom: 8,
            }}>
              DIALOGUE ROUNDS: {rounds}
            </label>
            <input
              type="range" min={1} max={5} value={rounds}
              onChange={(e) => setRounds(Number(e.target.value))}
              style={{ width: "100%", accentColor: "#D97757" }}
            />
            <div style={{
              display: "flex", justifyContent: "space-between",
              fontSize: 10, color: "#444", fontFamily: "monospace", marginTop: 4,
            }}>
              <span>Quick</span><span>Deep</span>
            </div>
          </div>

          {/* Project Context */}
          <div style={{ borderTop: "1px solid #161616", paddingTop: 16 }}>
            <div style={{ fontSize: 10, color: "#555", fontFamily: "monospace", letterSpacing: 2, marginBottom: 10 }}>
              PROJECT CONTEXT
            </div>
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <input
                value={projectPath}
                onChange={(e) => setProjectPath(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !dirLoading && loadDirectory()}
                placeholder="~/project or /abs/path"
                disabled={running || dirLoading}
                style={{
                  flex: 1, background: "#111", border: "1px solid #222",
                  borderRadius: 6, color: "#c0b8b0", padding: "6px 8px",
                  fontSize: 11, fontFamily: "monospace",
                }}
              />
              <button
                onClick={loadDirectory}
                disabled={running || dirLoading || !projectPath.trim()}
                style={{
                  background: "#111", border: "1px solid #2a2a2a",
                  borderRadius: 6, color: dirLoading ? "#555" : "#888",
                  padding: "6px 10px", fontSize: 11,
                  cursor: dirLoading || !projectPath.trim() ? "not-allowed" : "pointer",
                  fontFamily: "monospace", whiteSpace: "nowrap",
                }}
              >
                {dirLoading ? "…" : "Load"}
              </button>
            </div>

            {dirError && (
              <div style={{ color: "#ff6b6b", fontSize: 10, fontFamily: "monospace", marginBottom: 8, lineHeight: 1.5 }}>
                {dirError}
              </div>
            )}

            {dirFiles.length > 0 && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                  <span style={{ fontSize: 10, color: "#555", fontFamily: "monospace" }}>
                    {selectedFiles.size}/{dirFiles.length} selected
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => setSelectedFiles(new Set(dirFiles.map((f) => f.path)))}
                      style={{ fontSize: 10, color: "#555", fontFamily: "monospace", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    >
                      all
                    </button>
                    <button
                      onClick={() => setSelectedFiles(new Set())}
                      style={{ fontSize: 10, color: "#555", fontFamily: "monospace", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    >
                      none
                    </button>
                  </div>
                </div>

                <div style={{
                  maxHeight: 200, overflowY: "auto",
                  border: "1px solid #1a1a1a", borderRadius: 6,
                  marginBottom: 8, background: "#0c0c0c",
                }}>
                  {dirFiles.map((file) => (
                    <label
                      key={file.path}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "4px 8px", cursor: "pointer",
                        borderBottom: "1px solid #111",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedFiles.has(file.path)}
                        onChange={(e) => {
                          const next = new Set(selectedFiles);
                          if (e.target.checked) next.add(file.path);
                          else next.delete(file.path);
                          setSelectedFiles(next);
                          setContextLoaded(false);
                        }}
                        style={{ accentColor: "#4A9EFF", flexShrink: 0 }}
                      />
                      <span style={{
                        fontSize: 10, fontFamily: "monospace", color: "#666",
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        title: file.relativePath,
                      }}>
                        {file.relativePath}
                      </span>
                    </label>
                  ))}
                </div>

                {contextLoaded ? (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: "#4dff91", fontFamily: "monospace" }}>
                      ✓ {Math.round(codeContext.length / 1024)}KB loaded{contextTruncated ? " (truncated)" : ""}
                    </span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        onClick={loadContext}
                        disabled={contextLoading || selectedFiles.size === 0}
                        style={{ fontSize: 10, color: "#555", fontFamily: "monospace", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                      >
                        reload
                      </button>
                      <button
                        onClick={() => { setCodeContext(""); setContextLoaded(false); }}
                        style={{ fontSize: 10, color: "#555", fontFamily: "monospace", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                      >
                        clear
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={loadContext}
                    disabled={selectedFiles.size === 0 || contextLoading || running}
                    style={{
                      width: "100%", background: "#0a1524", border: "1px solid #1a3a6a",
                      borderRadius: 6,
                      color: selectedFiles.size > 0 && !contextLoading ? "#4A9EFF" : "#333",
                      padding: "7px", fontSize: 11,
                      cursor: selectedFiles.size === 0 || contextLoading || running ? "not-allowed" : "pointer",
                      fontFamily: "monospace", fontWeight: 700,
                    }}
                  >
                    {contextLoading ? "Reading files…" : `Load ${selectedFiles.size} file${selectedFiles.size !== 1 ? "s" : ""} into context`}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Personas */}
          <div style={{ borderTop: "1px solid #161616", paddingTop: 16 }}>
            <div style={{ fontSize: 10, color: "#555", fontFamily: "monospace", letterSpacing: 2, marginBottom: 12 }}>
              PERSONAS
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <PersonaSelect
                label={`AGENT A · ${agentDisplayMap.claude.name.toUpperCase()}`}
                value={personaA}
                customPrompt={customA}
                onChangeKey={setPersonaA}
                onChangeCustom={setCustomA}
                color={AGENTS.claude.color}
                disabled={running}
              />
              <PersonaSelect
                label={`AGENT B · ${agentDisplayMap.codex.name.toUpperCase()}`}
                value={personaB}
                customPrompt={customB}
                onChangeKey={setPersonaB}
                onChangeCustom={setCustomB}
                color={AGENTS.codex.color}
                disabled={running}
              />
            </div>
          </div>

          <button
            onClick={running ? stopPlanning : runCollaboration}
            disabled={!running && (!task.trim() || noCLI)}
            style={{
              background: running
                ? "linear-gradient(135deg, #5a1515 0%, #b83232 100%)"
                : "linear-gradient(135deg, #c26840 0%, #D97757 100%)",
              border: "none", borderRadius: 8,
              color: "#fff",
              padding: "12px", fontSize: 13, fontWeight: 700,
              cursor: !running && (!task.trim() || noCLI) ? "not-allowed" : "pointer",
              fontFamily: "monospace", letterSpacing: 1, transition: "all 0.2s",
              boxShadow: running ? "0 4px 20px #b8323240" : "0 4px 20px #D9775740",
              opacity: noCLI && !running ? 0.4 : 1,
            }}
          >
            {running ? "■ STOP PLANNING" : "▶ START PLANNING"}
          </button>

          {error && (
            <div style={{
              background: "#1a0808", border: "1px solid #5a1a1a", borderRadius: 8,
              padding: "10px 12px", color: "#ff6b6b", fontSize: 11, fontFamily: "monospace",
            }}>
              ✕ {error}
            </div>
          )}

          <div>
            <div style={{ fontSize: 10, color: "#444", fontFamily: "monospace", letterSpacing: 2, marginBottom: 10 }}>
              EXAMPLE TASKS
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {exampleTasks.map((ex, i) => (
                <button
                  key={i}
                  onClick={() => setTask(ex)}
                  disabled={running}
                  style={{
                    background: "transparent", border: "1px solid #1e1e1e",
                    borderRadius: 6, color: "#666", padding: "8px 10px",
                    fontSize: 11, textAlign: "left",
                    cursor: running ? "not-allowed" : "pointer",
                    lineHeight: 1.5, transition: "all 0.15s", fontFamily: "Georgia, serif",
                  }}
                  onMouseEnter={(e) => { if (!running) { e.target.style.borderColor = "#333"; e.target.style.color = "#999"; } }}
                  onMouseLeave={(e) => { e.target.style.borderColor = "#1e1e1e"; e.target.style.color = "#666"; }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chat */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div
            ref={scrollRef}
            style={{ flex: 1, overflowY: "auto", padding: "28px 32px", background: "#0a0a0a" }}
          >
            {noCLI && <SetupScreen />}

            {!noCLI && messages.length === 0 && !thinking && (
              <div style={{
                height: "100%", display: "flex", alignItems: "center",
                justifyContent: "center", flexDirection: "column",
                gap: 16, color: "#2a2a2a",
              }}>
                <div style={{ fontSize: 48 }}>⬡</div>
                <div style={{ fontFamily: "monospace", fontSize: 13, letterSpacing: 3, textTransform: "uppercase" }}>
                  Agents standing by
                </div>
                <div style={{ fontSize: 12, color: "#1a1a1a", fontFamily: "monospace" }}>
                  Enter a planning task to begin collaboration
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <AgentBubble
                key={i}
                msg={msg}
                isNew={i >= newMsgIdxRef.current}
                agentInfo={agentDisplayMap[msg.agent]}
              />
            ))}

            {thinking && (
              <ThinkingDots
                agent={thinking}
                agentInfo={agentDisplayMap[thinking]}
                elapsedSeconds={elapsedSeconds}
                timeoutSeconds={Math.floor(AGENT_TIMEOUTS[thinking] / 1000)}
              />
            )}
            {showPlan && messages.length > 0 && (
              <PlanSummary
                task={task}
                messages={messages}
                agentDisplayMap={agentDisplayMap}
              />
            )}
          </div>

          {/* Status bar */}
          <div style={{
            borderTop: "1px solid #141414", padding: "10px 32px",
            background: "#080808", display: "flex", gap: 20,
            fontSize: 11, fontFamily: "monospace", color: "#333",
          }}>
            <span>{messages.length} messages</span>
            <span>·</span>
            <span>{messages.filter((m) => m.agent === "claude").length} from {agentDisplayMap.claude.name}</span>
            <span>·</span>
            <span>{messages.filter((m) => m.agent === "codex").length} from {agentDisplayMap.codex.name}</span>
            {running && (
              <>
                <span>·</span>
                <span style={{ color: "#D97757", animation: "pulse 1s infinite" }}>
                  ● {thinking
                    ? `${agentDisplayMap[thinking].name} running ${elapsedSeconds}s/${Math.floor(AGENT_TIMEOUTS[thinking] / 1000)}s`
                    : "LIVE"}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
