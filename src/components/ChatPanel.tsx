import React, { useEffect, useRef, useState } from 'react';
import { formatElapsed } from '../chat/duration';
import { ChatMessage, ollamaProvider } from '../chat/provider';
import { makeId } from '../data/library';
import { Diagram } from '../types';

interface ChatPanelProps {
  diagram: Diagram;
  onApplyDiagram: (next: Diagram) => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_PROMPT =
  'Build a 5 stage pipeline named code, build/test, deploy, release, monitor. For code, Python and Node with GitHub PRs. Use GitHub Actions in build/test for containerized microservices. Deploy with Helm and Terraform to AWS. Monitor with Grafana. Explore Feature Flags, Observability, and Release Autopilot as aspirational, and Experimentation as not in scope for prod.';

export const ChatPanel: React.FC<ChatPanelProps> = ({
  diagram,
  onApplyDiagram,
  onNotify,
}) => {
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [captureTranscripts, setCaptureTranscripts] = useState(false);
  const [inputHeight, setInputHeight] = useState(84);

  const bottomRef = useRef<HTMLDivElement>(null);

  const startResizingInput = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = inputHeight;
    const onMove = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      setInputHeight(Math.min(360, Math.max(64, startH + delta)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const refreshModels = async () => {
    setLoadingModels(true);
    setModelError(null);
    try {
      const list = await ollamaProvider.listModels();
      setModels(list);
      if (list.length > 0 && !list.includes(selectedModel)) {
        setSelectedModel(list[0]);
      }
      if (list.length === 0) {
        setModelError('Ollama is running, but no models are pulled yet (e.g. ollama pull llama3.2).');
      }
    } catch {
      setModels([]);
      setModelError(
        'Cannot reach Ollama at localhost:11434. Start it with "ollama serve" and click Refresh.'
      );
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    void refreshModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending || !selectedModel) return;

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: prompt,
    };

    const previousSnapshot: Diagram = JSON.parse(JSON.stringify(diagram));
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setSendError(null);

    try {
      const result = await ollamaProvider.sendMessage({
        model: selectedModel,
        history: messages,
        userPrompt: prompt,
        currentDiagram: diagram,
        captureTranscript: captureTranscripts,
      });

      onApplyDiagram(result.diagram);
      const assistantMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: result.reply,
        previousDiagram: previousSnapshot,
        metrics: result.metrics,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      onNotify('Applied chat update to diagram');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reach local LLM.';
      setSendError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleUndo = (messageId: string) => {
    const target = messages.find((m) => m.id === messageId);
    if (!target?.previousDiagram) return;
    onApplyDiagram(target.previousDiagram);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, undone: true } : m))
    );
    onNotify('Reverted chat change');
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div className="chat-model-row">
          <select
            className="select-input"
            aria-label="Ollama model"
            value={selectedModel}
            disabled={loadingModels || models.length === 0}
            onChange={(e) => setSelectedModel(e.target.value)}
            style={{ flex: 1 }}
          >
            {models.length === 0 ? (
              <option value="">
                {loadingModels ? 'Checking Ollama...' : 'No Ollama models'}
              </option>
            ) : (
              models.map((m) => (
                <option key={m} value={m}>
                  {ollamaProvider.name}: {m}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void refreshModels()}
            disabled={loadingModels}
          >
            Refresh
          </button>
        </div>

        {modelError && <p className="chat-error">{modelError}</p>}
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p className="empty-hint">
              Describe your pipeline in plain English, or ask for edits like{' '}
              <em>&ldquo;change code to ideation&rdquo;</em>. Changes apply automatically
              with 1-click Undo.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setInput(SAMPLE_PROMPT)}
            >
              Try sample prompt
            </button>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`chat-bubble is-${msg.role}`}>
              <div className="chat-bubble-role">
                {msg.role === 'user' ? 'You' : selectedModel || 'Assistant'}
              </div>
              <div className="chat-bubble-text">{msg.content}</div>
              {msg.metrics && (
                <div className="chat-metrics">
                  {formatElapsed(msg.metrics.totalMs)}
                  {msg.metrics.tokensIn !== undefined &&
                    msg.metrics.tokensOut !== undefined &&
                    ` · ${msg.metrics.tokensIn} in / ${msg.metrics.tokensOut} out`}
                  {msg.metrics.tokensPerSec !== undefined &&
                    ` · ${msg.metrics.tokensPerSec} tok/s`}
                  {msg.metrics.loadMs !== undefined && msg.metrics.loadMs > 500
                    ? ` (load ${formatElapsed(msg.metrics.loadMs)})`
                    : ''}
                </div>
              )}
              {msg.role === 'assistant' && msg.previousDiagram && (
                <div className="chat-bubble-actions">
                  {msg.undone ? (
                    <span className="badge">Reverted</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleUndo(msg.id)}
                    >
                      Undo change
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        {sending && (
          <div className="chat-bubble is-assistant">
            <div className="chat-bubble-role">{selectedModel}</div>
            <div className="chat-bubble-text">Updating diagram...</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="chat-error">{sendError}</p>}

      <form className="chat-input-form" onSubmit={handleSend}>
        <div
          className="chat-input-resizer"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize prompt input height"
          title="Drag up or down to resize prompt box"
          onPointerDown={startResizingInput}
        />
        <textarea
          className="text-input chat-textarea"
          style={{ height: `${inputHeight}px` }}
          placeholder="Describe stages, tools, LaunchDarkly capabilities, or edits..."
          value={input}
          disabled={sending}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
        />
        <div className="chat-input-actions">
          <div className="chat-input-left">
            <button
              type="button"
              className="btn-danger-link"
              disabled={messages.length === 0 || sending}
              onClick={() => {
                setMessages([]);
                setSendError(null);
              }}
            >
              Clear chat
            </button>
            <label className="chat-capture-toggle" title="Write prompts and raw replies to logs/llm-transcripts.jsonl (gitignored)">
              <input
                type="checkbox"
                checked={captureTranscripts}
                onChange={(e) => setCaptureTranscripts(e.target.checked)}
              />
              Save transcripts
            </label>
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={sending || !input.trim() || !selectedModel}
          >
            {sending ? 'Thinking...' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
};
