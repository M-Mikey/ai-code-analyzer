import { useState, useCallback, useRef } from "react";

// ─── Token & cost utilities ───────────────────────────────────────────────────
// Approximates GPT/Claude tokenisation: ~4 chars per token on English code.
// This is a best-effort estimate; exact counts require a tokenizer library.
const estimateTokens = (text) => Math.ceil(text.length / 4);

const MODEL_PRICING = {
  // price per 1M tokens, [input, output]
  "claude-sonnet-4-20250514": [3.0, 15.0],
};

const estimateCost = (inputTokens, outputTokens, model) => {
  const [inPrice, outPrice] = MODEL_PRICING[model] ?? [3.0, 15.0];
  const inputCost = (inputTokens / 1_000_000) * inPrice;
  const outputCost = (outputTokens / 1_000_000) * outPrice;
  return { inputCost, outputCost, totalCost: inputCost + outputCost };
};

// ─── Analysis mode definitions ────────────────────────────────────────────────
const ANALYSIS_MODES = [
  {
    id: "security",
    label: "Security audit",
    icon: "🔐",
    color: "#E24B4A",
    bgColor: "#FCEBEB",
    darkBg: "#501313",
    darkColor: "#F7C1C1",
    description: "Detect vulnerabilities, injection risks, insecure patterns",
    systemPrompt: `You are a senior application security engineer with expertise in OWASP Top 10, 
CWE classifications, and secure coding standards. Analyse the provided code for:
1. Security vulnerabilities (injection, XSS, CSRF, auth flaws, broken access control)
2. Insecure data handling (plaintext secrets, unvalidated input, unsafe deserialization)
3. Dependency and supply-chain risks (if imports are visible)
4. Severity rating for each finding: CRITICAL / HIGH / MEDIUM / LOW / INFORMATIONAL
5. Concrete remediation steps with corrected code snippets

Format your response in clear sections. Lead with a one-line executive summary.`,
  },
  {
    id: "performance",
    label: "Performance review",
    icon: "⚡",
    color: "#BA7517",
    bgColor: "#FAEEDA",
    darkBg: "#412402",
    darkColor: "#FAC775",
    description: "Identify bottlenecks, unnecessary re-renders, memory leaks",
    systemPrompt: `You are a performance engineering expert specialising in algorithmic efficiency, 
runtime profiling, and platform-specific optimisation. Analyse the provided code for:
1. Algorithmic complexity — identify O(n²) or worse loops, redundant iterations
2. Memory allocation patterns — leaks, large object retention, excessive cloning
3. I/O and network inefficiencies — N+1 queries, missing caching opportunities
4. Language/framework-specific anti-patterns (React re-renders, Python GIL, etc.)
5. Concrete optimisation suggestions with before/after complexity analysis

Quantify improvements where possible (e.g. "reduces O(n²) to O(n log n)").`,
  },
  {
    id: "complexity",
    label: "Complexity & readability",
    icon: "🧩",
    color: "#185FA5",
    bgColor: "#E6F1FB",
    darkBg: "#042C53",
    darkColor: "#B5D4F4",
    description: "Cyclomatic complexity, coupling, maintainability score",
    systemPrompt: `You are a software architect focused on clean code, SOLID principles, and maintainability. 
Analyse the provided code for:
1. Cyclomatic complexity — estimate per-function complexity score, flag anything above 10
2. Coupling & cohesion — identify high coupling, low cohesion, god objects/functions
3. Code smells — long methods, deep nesting, magic numbers, duplicated logic
4. Naming and documentation quality
5. Refactoring recommendations ordered by impact

Provide an overall Maintainability Index estimate (A=excellent, B=good, C=fair, D=poor, F=critical).`,
  },
  {
    id: "full",
    label: "Full review",
    icon: "🔭",
    color: "#0F6E56",
    bgColor: "#E1F5EE",
    darkBg: "#04342C",
    darkColor: "#9FE1CB",
    description: "Comprehensive audit covering all dimensions",
    systemPrompt: `You are a principal software engineer conducting a thorough code review. 
Cover ALL of the following dimensions:
1. **Correctness** — logic errors, edge cases, off-by-one errors
2. **Security** — vulnerabilities, insecure patterns (reference OWASP/CWE where relevant)
3. **Performance** — complexity analysis, bottlenecks, memory issues
4. **Readability & maintainability** — naming, structure, coupling, cyclomatic complexity
5. **Testing** — testability, missing edge case coverage, suggested test cases
6. **Best practices** — language/framework idioms, design patterns

Start with a 3-bullet executive summary. Use headings for each section. 
End with a priority-ordered action list.`,
  },
];

// ─── Syntax highlighting (lightweight, regex-based) ───────────────────────────
const highlight = (code) => {
  // Order matters: strings first to prevent keyword matches inside strings
  return code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g, '<span class="hl-str">$&</span>')
    .replace(/\/\/.*/g, '<span class="hl-comment">$&</span>')
    .replace(/\/\*[\s\S]*?\*\//g, '<span class="hl-comment">$&</span>')
    .replace(
      /\b(const|let|var|function|return|if|else|for|while|class|import|export|default|async|await|new|typeof|instanceof|null|undefined|true|false|void|throw|try|catch|finally|switch|case|break|continue|of|in|from|extends|super|static|this|yield|delete|do)\b/g,
      '<span class="hl-kw">$&</span>'
    )
    .replace(/\b(\d+\.?\d*)\b/g, '<span class="hl-num">$&</span>');
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function TokenMeter({ code, mode }) {
  const promptTokens = estimateTokens(
    (mode?.systemPrompt ?? "") + "\n\nAnalyse this code:\n" + code
  );
  const estimatedOutputTokens = 600; // conservative estimate for a structured review
  const { inputCost, outputCost, totalCost } = estimateCost(
    promptTokens,
    estimatedOutputTokens,
    "claude-sonnet-4-20250514"
  );

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(0,1fr))",
        gap: 8,
        marginBottom: 16,
      }}
    >
      {[
        { label: "Input tokens (est.)", value: promptTokens.toLocaleString() },
        { label: "Output tokens (est.)", value: estimatedOutputTokens.toLocaleString() },
        { label: "Input cost", value: `$${inputCost.toFixed(5)}` },
        { label: "Est. total cost", value: `$${totalCost.toFixed(5)}` },
      ].map(({ label, value }) => (
        <div
          key={label}
          style={{
            background: "var(--color-background-secondary)",
            borderRadius: "var(--border-radius-md)",
            padding: "10px 12px",
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: "var(--color-text-secondary)",
              marginBottom: 4,
              fontWeight: 500,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {label}
          </div>
          <div style={{ fontSize: 15, fontWeight: 500, fontFamily: "var(--font-mono)" }}>
            {value}
          </div>
        </div>
      ))}
    </div>
  );
}

function ModeSelector({ selected, onSelect }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0,1fr))",
        gap: 8,
        marginBottom: 16,
      }}
    >
      {ANALYSIS_MODES.map((mode) => {
        const active = selected?.id === mode.id;
        return (
          <button
            key={mode.id}
            onClick={() => onSelect(mode)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              padding: "12px 14px",
              border: active
                ? `2px solid ${mode.color}`
                : "0.5px solid var(--color-border-tertiary)",
              borderRadius: "var(--border-radius-md)",
              background: active ? mode.bgColor : "var(--color-background-primary)",
              cursor: "pointer",
              textAlign: "left",
              transition: "border-color 0.15s, background 0.15s",
            }}
          >
            <span style={{ fontSize: 16 }}>{mode.icon}</span>
            <span
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: active ? mode.color : "var(--color-text-primary)",
              }}
            >
              {mode.label}
            </span>
            <span style={{ fontSize: 11, color: "var(--color-text-secondary)", lineHeight: 1.4 }}>
              {mode.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ResultBlock({ result, mode, tokenStats }) {
  if (!result) return null;

  const paragraphs = result.split(/\n\n+/);

  return (
    <div
      style={{
        border: "0.5px solid var(--color-border-tertiary)",
        borderRadius: "var(--border-radius-lg)",
        overflow: "hidden",
        marginTop: 16,
      }}
    >
      <div
        style={{
          padding: "10px 16px",
          background: "var(--color-background-secondary)",
          borderBottom: "0.5px solid var(--color-border-tertiary)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 500, color: "var(--color-text-primary)" }}>
          {mode?.icon} {mode?.label} — result
        </span>
        {tokenStats && (
          <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", fontFamily: "var(--font-mono)" }}>
            {tokenStats.inputTokens.toLocaleString()} in · {tokenStats.outputTokens.toLocaleString()} out · ${tokenStats.totalCost.toFixed(5)}
          </span>
        )}
      </div>
      <div style={{ padding: "16px", maxHeight: 480, overflowY: "auto" }}>
        {paragraphs.map((para, i) => {
          // Detect markdown headings
          const headingMatch = para.match(/^#{1,3} (.+)/);
          if (headingMatch) {
            const level = para.match(/^(#+)/)[1].length;
            const sizes = { 1: 17, 2: 15, 3: 14 };
            return (
              <p
                key={i}
                style={{
                  fontSize: sizes[level] ?? 14,
                  fontWeight: 500,
                  color: "var(--color-text-primary)",
                  margin: "16px 0 6px",
                  borderBottom: level === 1 ? "0.5px solid var(--color-border-tertiary)" : "none",
                  paddingBottom: level === 1 ? 6 : 0,
                }}
              >
                {headingMatch[1]}
              </p>
            );
          }
          // Code blocks
          if (para.startsWith("```")) {
            const code = para.replace(/^```\w*\n?/, "").replace(/\n?```$/, "");
            return (
              <pre
                key={i}
                style={{
                  background: "var(--color-background-secondary)",
                  border: "0.5px solid var(--color-border-tertiary)",
                  borderRadius: "var(--border-radius-md)",
                  padding: "10px 14px",
                  fontSize: 12,
                  lineHeight: 1.6,
                  overflowX: "auto",
                  fontFamily: "var(--font-mono)",
                  margin: "10px 0",
                }}
                dangerouslySetInnerHTML={{ __html: highlight(code) }}
              />
            );
          }
          // Bold inline **text**
          const formatted = para
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/`([^`]+)`/g, `<code style="font-family:var(--font-mono);font-size:12px;background:var(--color-background-secondary);padding:1px 5px;border-radius:4px;">$1</code>`);

          return (
            <p
              key={i}
              style={{
                fontSize: 14,
                lineHeight: 1.7,
                color: "var(--color-text-primary)",
                margin: "8px 0",
              }}
              dangerouslySetInnerHTML={{ __html: formatted }}
            />
          );
        })}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function CodeAnalyzer() {
  const [code, setCode] = useState(
    `// Paste your code here — try something with obvious issues!\nfunction getUser(id) {\n  const query = "SELECT * FROM users WHERE id = " + id;\n  return db.execute(query);\n}\n\nfunction processItems(items) {\n  let results = [];\n  for (let i = 0; i < items.length; i++) {\n    for (let j = 0; j < items.length; j++) {\n      if (items[i].category === items[j].category) {\n        results.push({ a: items[i], b: items[j] });\n      }\n    }\n  }\n  return results;\n}`
  );
  const [selectedMode, setSelectedMode] = useState(ANALYSIS_MODES[0]);
  const [result, setResult] = useState(null);
  const [tokenStats, setTokenStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]); // [{mode, summary, timestamp}]
  const abortRef = useRef(null);

  const handleAnalyse = useCallback(async () => {
    if (!code.trim() || !selectedMode) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    setResult(null);
    setTokenStats(null);

    const userMessage = `Analyse this code:\n\`\`\`\n${code}\n\`\`\``;
    const inputTokens = estimateTokens(selectedMode.systemPrompt + "\n\n" + userMessage);

    try {
     const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${import.meta.env.VITE_GROQ_API_KEY}`,
  },
  signal: controller.signal,
  body: JSON.stringify({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: selectedMode.systemPrompt },
      { role: "user", content: userMessage },
    ],
  }),
});

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.error?.message ?? `API error ${response.status}`);
      }

      const data = await response.json();
      const text = data.choices[0].message.content;

      const outputTokens = data.usage?.output_tokens ?? estimateTokens(text);
      const costs = estimateCost(inputTokens, outputTokens, "claude-sonnet-4-20250514");

      setResult(text);
      setTokenStats({ inputTokens, outputTokens, ...costs });

      // Save a history entry
      const firstLine = text.split("\n").find((l) => l.trim()) ?? "Analysis complete";
      setHistory((h) => [
        { mode: selectedMode, summary: firstLine.slice(0, 80), timestamp: Date.now() },
        ...h.slice(0, 4),
      ]);
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [code, selectedMode]);

  const codeTokens = estimateTokens(code);

  return (
    <div style={{ padding: "1.5rem 0", fontFamily: "var(--font-sans)" }}>
      <style>{`
        .hl-kw { color: #534AB7; }
        .hl-str { color: #0F6E56; }
        .hl-comment { color: #888780; font-style: italic; }
        .hl-num { color: #D85A30; }
        @media (prefers-color-scheme: dark) {
          .hl-kw { color: #AFA9EC; }
          .hl-str { color: #5DCAA5; }
          .hl-comment { color: #B4B2A9; }
          .hl-num { color: #F0997B; }
        }
        textarea:focus { outline: none; box-shadow: 0 0 0 2px var(--color-border-secondary); }
        .analyse-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .analyse-btn:not(:disabled):hover { background: var(--color-background-secondary); }
        .analyse-btn:not(:disabled):active { transform: scale(0.98); }
      `}</style>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 500, color: "var(--color-text-primary)" }}>
          Code analyzer
        </h1>
        <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", fontFamily: "var(--font-mono)" }}>
          claude-sonnet-4-20250514
        </span>
      </div>

      {/* Mode selector */}
      <p style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
        Analysis type
      </p>
      <ModeSelector selected={selectedMode} onSelect={setSelectedMode} />

      {/* Code input */}
      <div style={{ position: "relative", marginBottom: 12 }}>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          rows={14}
          style={{
            width: "100%",
            boxSizing: "border-box",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            lineHeight: 1.65,
            padding: "12px 14px",
            border: "0.5px solid var(--color-border-tertiary)",
            borderRadius: "var(--border-radius-md)",
            background: "var(--color-background-secondary)",
            color: "var(--color-text-primary)",
            resize: "vertical",
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: 10,
            right: 12,
            fontSize: 10,
            color: "var(--color-text-tertiary)",
            fontFamily: "var(--font-mono)",
            pointerEvents: "none",
          }}
        >
          ~{codeTokens.toLocaleString()} tokens
        </span>
      </div>

      {/* Token / cost meter */}
      <TokenMeter code={code} mode={selectedMode} />

      {/* Analyse button */}
      <button
        className="analyse-btn"
        disabled={loading || !code.trim()}
        onClick={handleAnalyse}
        style={{
          width: "100%",
          padding: "11px 0",
          fontSize: 14,
          fontWeight: 500,
          border: "0.5px solid var(--color-border-secondary)",
          borderRadius: "var(--border-radius-md)",
          background: "var(--color-background-primary)",
          color: "var(--color-text-primary)",
          cursor: "pointer",
          transition: "background 0.1s, transform 0.1s",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {loading ? (
          <>
            <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", border: "2px solid var(--color-border-secondary)", borderTopColor: "var(--color-text-secondary)", animation: "spin 0.7s linear infinite" }} />
            Analysing…
          </>
        ) : (
          `${selectedMode?.icon} Run ${selectedMode?.label}`
        )}
      </button>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* Error */}
      {error && (
        <div
          style={{
            marginTop: 12,
            padding: "10px 14px",
            background: "var(--color-background-danger)",
            border: "0.5px solid var(--color-border-danger)",
            borderRadius: "var(--border-radius-md)",
            fontSize: 13,
            color: "var(--color-text-danger)",
          }}
        >
          Error: {error}
        </div>
      )}

      {/* Result */}
      <ResultBlock result={result} mode={selectedMode} tokenStats={tokenStats} />

      {/* History */}
      {history.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <p style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)", margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Recent analyses
          </p>
          {history.map((h, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "8px 0",
                borderBottom: i < history.length - 1 ? "0.5px solid var(--color-border-tertiary)" : "none",
              }}
            >
              <span style={{ fontSize: 14, flexShrink: 0 }}>{h.mode.icon}</span>
              <div>
                <span style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-primary)" }}>{h.mode.label}</span>
                <span style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginLeft: 8 }}>
                  {new Date(h.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                <p style={{ fontSize: 12, color: "var(--color-text-secondary)", margin: "2px 0 0", lineHeight: 1.4 }}>{h.summary}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}