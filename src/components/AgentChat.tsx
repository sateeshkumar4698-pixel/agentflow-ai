import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, Zap, Code2, Globe, Database, Trash2, Copy, Check } from 'lucide-react';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  thinking?: boolean;
}

interface Agent {
  id: string;
  name: string;
  icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
  description: string;
  color: string;
  responses: Record<string, string>;
}

const AGENTS: Agent[] = [
  {
    id: 'code',
    name: 'CodeAgent',
    icon: Code2,
    description: 'Writes, reviews and debugs code',
    color: '#6366f1',
    responses: {
      default: "I'll help you with that code. Here's my analysis:\n\n```typescript\n// Example implementation\nconst solution = async (input: string) => {\n  const processed = input.trim().toLowerCase();\n  return processed.split(' ').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');\n};\n```\n\nThis approach handles edge cases efficiently with O(n) complexity. Want me to add unit tests?",
      react: "Here's a production-ready React component:\n\n```tsx\nconst DataTable = ({ data }: { data: Row[] }) => {\n  const [sort, setSort] = useState<keyof Row>('name');\n  const sorted = useMemo(() => [...data].sort((a, b) => a[sort] > b[sort] ? 1 : -1), [data, sort]);\n  return (\n    <table className=\"w-full\">\n      <thead>{/* headers */}</thead>\n      <tbody>{sorted.map(row => <Row key={row.id} {...row} />)}</tbody>\n    </table>\n  );\n};\n```\n\nUsing `useMemo` ensures we don't re-sort on every render.",
      bug: "Found the issue! The bug is on line 23 — you're mutating state directly instead of returning a new reference. React's reconciler won't detect the change.\n\n**Fix:**\n```typescript\n// ❌ Don't do this\nstate.items.push(newItem);\nsetState(state);\n\n// ✅ Do this instead\nsetState(prev => ({ ...prev, items: [...prev.items, newItem] }));\n```\n\nThis creates a new array reference, triggering a proper re-render.",
    }
  },
  {
    id: 'web',
    name: 'WebAgent',
    icon: Globe,
    description: 'Searches and summarises the web',
    color: '#10b981',
    responses: {
      default: "I've searched the web for the latest information on that topic.\n\n**Top results:**\n\n1. **React 19 Release Notes** — Concurrent features now stable, new `use()` hook for async data, compiler optimizations reduce re-renders by ~40%.\n\n2. **Next.js 15 Highlights** — Turbopack is now the default bundler, Server Actions are stable, partial prerendering moves to GA.\n\n3. **TypeScript 5.7** — Isolated declarations, composite project improvements, stricter type narrowing.\n\nWant me to dive deeper into any of these?",
      price: "Here's current market data I found:\n\n| Asset | Price | 24h Change |\n|-------|-------|------------|\n| BTC | $67,420 | +2.4% |\n| ETH | $3,891 | +1.8% |\n| AAPL | $211.43 | +1.1% |\n\n*Data is simulated for demo purposes.*",
    }
  },
  {
    id: 'data',
    name: 'DataAgent',
    icon: Database,
    description: 'Analyses data and generates insights',
    color: '#f59e0b',
    responses: {
      default: "I've analysed your dataset. Here are the key insights:\n\n**Summary Statistics**\n- Total records: 12,847\n- Date range: Jan 2024 – Jun 2026\n- Null values: 0.3% (well below threshold)\n\n**Findings:**\n1. Revenue grew **34%** YoY with a spike in Q4 2025\n2. Customer retention rate improved from **68% → 81%**\n3. Anomaly detected: 47 outlier transactions on 2025-11-03 (possible promo event)\n\nShall I generate a visualisation or export a report?",
      sql: "Here's an optimised SQL query for your use case:\n\n```sql\nSELECT \n  DATE_TRUNC('month', created_at) AS month,\n  COUNT(*) AS orders,\n  SUM(total_amount) AS revenue,\n  AVG(total_amount) AS avg_order_value\nFROM orders\nWHERE created_at >= NOW() - INTERVAL '12 months'\n  AND status = 'completed'\nGROUP BY 1\nORDER BY 1;\n```\n\nAdding an index on `(status, created_at)` will reduce query time by ~80% on large tables.",
    }
  },
];

const SUGGESTIONS = [
  'Write a React custom hook for API fetching',
  'Find the bug in my useState code',
  'Analyse my sales data trends',
  'Search for Next.js 15 features',
];

function pickResponse(agent: Agent, input: string): string {
  const lower = input.toLowerCase();
  if (lower.includes('react') || lower.includes('component') || lower.includes('hook')) return agent.responses.react ?? agent.responses.default;
  if (lower.includes('bug') || lower.includes('fix') || lower.includes('error')) return agent.responses.bug ?? agent.responses.default;
  if (lower.includes('sql') || lower.includes('query') || lower.includes('database')) return agent.responses.sql ?? agent.responses.default;
  if (lower.includes('price') || lower.includes('market') || lower.includes('stock')) return agent.responses.price ?? agent.responses.default;
  return agent.responses.default;
}

function MessageBubble({ msg, agentColor }: { msg: Message; agentColor: string }) {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === 'user';

  const copyText = () => {
    navigator.clipboard.writeText(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`fade-up flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1"
        style={{ background: isUser ? '#334155' : agentColor + '33', border: `1px solid ${isUser ? '#475569' : agentColor + '66'}` }}
      >
        {isUser
          ? <User size={14} className="text-slate-300" />
          : <Bot size={14} style={{ color: agentColor }} />
        }
      </div>

      <div className={`max-w-[75%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
        {msg.thinking ? (
          <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3">
            <div className="flex gap-1.5 items-center">
              {[0, 150, 300].map((delay) => (
                <div key={delay} className="w-2 h-2 rounded-full bg-indigo-400" style={{ animation: `blink 1.2s ease infinite ${delay}ms` }} />
              ))}
              <span className="text-slate-400 text-xs ml-1">Thinking…</span>
            </div>
          </div>
        ) : (
          <div
            className={`relative group rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              isUser
                ? 'bg-indigo-600 text-white rounded-tr-sm'
                : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-sm'
            }`}
          >
            <pre className="whitespace-pre-wrap font-sans m-0">{msg.content}</pre>
            {!isUser && (
              <button
                onClick={copyText}
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-slate-600"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            )}
          </div>
        )}
        <span className="text-slate-600 text-xs px-1">
          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </div>
  );
}

export default function AgentChat() {
  const [activeAgent, setActiveAgent] = useState<Agent>(AGENTS[0]);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: 'assistant',
      content: `Hi! I'm ${AGENTS[0].name} — ${AGENTS[0].description}. Ask me anything or try one of the suggestions below.`,
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  let nextId = useRef(1);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const switchAgent = (agent: Agent) => {
    setActiveAgent(agent);
    setMessages([{
      id: nextId.current++,
      role: 'assistant',
      content: `Switched to ${agent.name}. ${agent.description}. How can I help?`,
      timestamp: new Date(),
    }]);
  };

  const send = useCallback(async (text: string) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { id: nextId.current++, role: 'user', content: text.trim(), timestamp: new Date() };
    const thinkingMsg: Message = { id: nextId.current++, role: 'assistant', content: '', timestamp: new Date(), thinking: true };
    setMessages((prev) => [...prev, userMsg, thinkingMsg]);
    setInput('');
    setLoading(true);

    await new Promise((r) => setTimeout(r, 1000 + Math.random() * 800));
    const response = pickResponse(activeAgent, text);
    setMessages((prev) => prev.map((m) => m.id === thinkingMsg.id ? { ...m, content: response, thinking: false } : m));
    setLoading(false);
  }, [loading, activeAgent]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); }
  };

  return (
    <div className="flex h-screen bg-[#0d1117] text-slate-200">
      {/* Sidebar */}
      <div className="w-64 bg-[#161b22] border-r border-slate-800 flex flex-col shrink-0">
        {/* Logo */}
        <div className="p-4 border-b border-slate-800 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">AgentFlow</p>
            <p className="text-slate-500 text-xs">AI Workflow Platform</p>
          </div>
        </div>

        {/* Agents */}
        <div className="p-3 flex-1">
          <p className="text-slate-500 text-xs uppercase tracking-widest font-medium mb-3 px-1">Agents</p>
          {AGENTS.map((agent) => {
            const Icon = agent.icon;
            const active = agent.id === activeAgent.id;
            return (
              <button
                key={agent.id}
                onClick={() => switchAgent(agent)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mb-1 transition-all text-left ${
                  active ? 'bg-slate-700' : 'hover:bg-slate-800'
                }`}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: agent.color + '22', border: `1px solid ${agent.color}44` }}>
                  <Icon size={14} style={{ color: agent.color }} />
                </div>
                <div className="min-w-0">
                  <p className={`text-sm font-medium truncate ${active ? 'text-white' : 'text-slate-300'}`}>{agent.name}</p>
                  <p className="text-slate-500 text-xs truncate">{agent.description}</p>
                </div>
                {active && <div className="w-1.5 h-1.5 rounded-full ml-auto shrink-0" style={{ background: agent.color }} />}
              </button>
            );
          })}
        </div>

        {/* Clear */}
        <div className="p-3 border-t border-slate-800">
          <button
            onClick={() => setMessages([{ id: nextId.current++, role: 'assistant', content: `Cleared. I'm ${activeAgent.name} — ready to help!`, timestamp: new Date() }])}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors text-sm"
          >
            <Trash2 size={13} /> Clear conversation
          </button>
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="bg-[#161b22] border-b border-slate-800 px-6 py-3 flex items-center gap-3">
          {(() => { const Icon = activeAgent.icon; return <Icon size={16} style={{ color: activeAgent.color }} />; })()}
          <p className="text-white font-semibold">{activeAgent.name}</p>
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 ml-1" />
          <span className="text-slate-500 text-xs">Online</span>
          <span className="ml-auto text-slate-500 text-xs">AgentFlow v2.0 · Built by Sateesh Kumar</span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {messages.map((msg) => (
            <MessageBubble key={msg.id} msg={msg} agentColor={activeAgent.color} />
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggestions */}
        {messages.length <= 2 && (
          <div className="px-6 pb-2 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="text-xs px-3 py-1.5 rounded-full border border-slate-700 text-slate-400 hover:border-indigo-500 hover:text-indigo-400 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="px-6 py-4 border-t border-slate-800">
          <div className="flex gap-3 items-end bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 focus-within:border-indigo-500 transition-colors">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={`Ask ${activeAgent.name} anything…`}
              rows={1}
              className="flex-1 bg-transparent text-slate-200 placeholder-slate-500 outline-none resize-none text-sm leading-relaxed"
              style={{ maxHeight: 120 }}
            />
            <button
              onClick={() => send(input)}
              disabled={!input.trim() || loading}
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all disabled:opacity-30"
              style={{ background: activeAgent.color }}
            >
              <Send size={14} className="text-white" />
            </button>
          </div>
          <p className="text-slate-600 text-xs text-center mt-2">Press Enter to send · Shift+Enter for new line</p>
        </div>
      </div>
    </div>
  );
}
