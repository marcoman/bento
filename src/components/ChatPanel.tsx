import React, { useEffect, useRef, useState } from 'react';
import { formatElapsed } from '../chat/duration';
import { ChatMessage, listChatModels, ollamaProvider, type ChatModelChoice } from '../chat/provider';
import { makeId } from '../data/library';
import { SAMPLE_PROMPTS } from '../data/samplePrompts';
import { Diagram } from '../types';
import { resolveChatModel, writePreferredChatModel } from '../ui/chatPrefs';

interface ChatPanelProps {
  diagram: Diagram;
  onApplyDiagram: (next: Diagram) => void;
  onNotify: (msg: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  diagram,
  onApplyDiagram,
  onNotify,
}) => {
  const [models, setModels] = useState<ChatModelChoice[]>([]);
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
      const list = await listChatModels();
      setModels(list);
      const ids = list.map((choice) => choice.id);
      const nextModel =
        selectedModel && ids.includes(selectedModel)
          ? selectedModel
          : resolveChatModel(ids);
      setSelectedModel(nextModel);
      if (nextModel) writePreferredChatModel(nextModel);
      if (list.length === 0) {
        setModelError(
          'No chat models. Start Ollama, or export ANTHROPIC_API_KEY or AWS_ACCESS_KEY / AWS_SECRET_ACCESS_KEY and restart the dev server.'
        );
      }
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
            aria-label="Chat model"
            value={selectedModel}
            disabled={loadingModels || models.length === 0}
            onChange={(e) => {
              const value = e.target.value;
              setSelectedModel(value);
              writePreferredChatModel(value);
            }}
            style={{ flex: 1 }}
          >
            {models.length === 0 ? (
              <option value="">
                {loadingModels ? 'Checking models...' : 'No chat models'}
              </option>
            ) : (
              models.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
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
              Describe your pipeline in plain English, or start from one of these.
              Changes apply automatically with 1-click Undo.
            </p>
            <div className="chat-samples">
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setInput(prompt.text);
                    const lines = Math.ceil(prompt.text.length / 46);
                    setInputHeight(Math.min(168, Math.max(84, lines * 18)));
                  }}
                >
                  {prompt.label}
                </button>
              ))}
            </div>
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
