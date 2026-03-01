import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDragControls } from 'framer-motion';
import { THEME } from './theme';
import { JellyPanel } from './JellyPanel';
import { getAIPrompt, getChatPrompt } from './aiPrompts';
import { getFeatureFlags } from './featureFlags';
import { ollamaGenerate, ollamaGenerateJSON } from './api';
import { AI_DEFAULT_MODEL } from './ai/modelConfig';
import { parseAndValidateAIJson } from './ai/jsonSafeParse';
import { getAISchemaPromptSnippet } from './ai/schema';
import { extractRequestedCounts, reconcileCountsInDesign } from './ai/promptParser';
import { buildRetrievalContext } from './ai/retrieval';
import { estimateCapacity } from './ai/capacity';
import {
  clearAIHistory,
  getRecentExperiences,
  recordExperienceEvent,
  recordFailureEvent,
} from './ai/experienceLogger';
import { compileDesign, compileFallbackFromPrompt } from './ai/designCompiler';

const AI_MODEL = AI_DEFAULT_MODEL;

function loadFeedbackLog() {
  try {
    const raw = localStorage.getItem('roomDesigner.aiFeedback.v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getPersistedDesign() {
  try {
    const raw = localStorage.getItem('roomDesign');
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      dimensions: parsed?.dimensions || null,
      furniture: Array.isArray(parsed?.furniture) ? parsed.furniture : [],
    };
  } catch {
    return { dimensions: null, furniture: [] };
  }
}

function buildMemoryContext(feedbackLog) {
  if (!feedbackLog?.length) return '';
  return feedbackLog.slice(-10).map((item, index) => {
    const verdict = item.related ? 'GOOD' : 'BAD';
    return `${index + 1}. ${verdict} | User: ${item.userPrompt} | Assistant: ${item.assistantSummary}`;
  }).join('\n');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const AIAssistant = ({ onAIDesign, onClose, roomDimensions }) => {
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('designer');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedbackLog, setFeedbackLog] = useState(() => loadFeedbackLog());
  const [rawAIOutput, setRawAIOutput] = useState('');
  const [jsonParseStatus, setJsonParseStatus] = useState('idle');
  const [unplacedItems, setUnplacedItems] = useState([]);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [examplesUsedCount, setExamplesUsedCount] = useState(0);
  const [showLearningLog, setShowLearningLog] = useState(false);

  const messagesEndRef = useRef(null);
  const dragControls = useDragControls();
  const lastSnapshotRef = useRef('');

  const flags = useMemo(() => getFeatureFlags(), []);
  const enableAIHardening = flags.enableAIHardening !== false;
  const enableAIDebug = flags.enableAIDebug === true;
  const enableAIOverflowConfirm = flags.enableAIOverflowConfirm !== false;
  const enableAILearning = flags.enableAILearning !== false;

  const debugLog = useCallback((...args) => {
    if (enableAIDebug) console.log('[AI Debug]', ...args);
  }, [enableAIDebug]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    localStorage.setItem('roomDesigner.aiFeedback.v1', JSON.stringify(feedbackLog));
  }, [feedbackLog]);

  useEffect(() => {
    if (!enableAILearning) return undefined;

    const captureIfChanged = () => {
      const snapshot = getPersistedDesign().furniture;
      const compact = snapshot
        .map((item) => `${item.id}|${item.type}|${(item.position || []).join(',')}`)
        .sort()
        .join('||');

      if (!compact || compact === lastSnapshotRef.current) return;
      lastSnapshotRef.current = compact;

      recordExperienceEvent({
        roomDims: roomDimensions,
        promptUsed: '',
        finalFurnitureSnapshot: snapshot,
        actionsSummary: 'User manually adjusted furniture after AI suggestion',
        source: 'user',
      });
    };

    captureIfChanged();
    const timer = setInterval(captureIfChanged, 1500);
    return () => clearInterval(timer);
  }, [enableAILearning, roomDimensions]);

  const repairDesignJSON = useCallback(async (rawResponse, userPrompt) => {
    const repairPrompt = `
Convert this into valid JSON ONLY that matches schema. Output only JSON.
${getAISchemaPromptSnippet()}
Request: ${userPrompt}
Raw content to repair:
${rawResponse}
`;

    const payload = await ollamaGenerateJSON({
      model: AI_MODEL,
      prompt: repairPrompt,
      options: { temperature: 0.1, num_ctx: 4096 },
    });

    return payload?.response || '';
  }, []);

  const verifyRenderSync = useCallback(async (beforeCount, addedCount) => {
    // Post-apply verification: confirm same data source used by renderer (roomDesign.furniture)
    // receives newly added items with valid shape.
    for (let i = 0; i < 6; i += 1) {
      await sleep(90);
      const persisted = getPersistedDesign().furniture || [];
      const delta = persisted.length - beforeCount;
      const shapeOk = persisted.every((item) => (
        item?.id != null
        && typeof item?.type === 'string'
        && Array.isArray(item?.position)
        && Number.isFinite(item.position?.[0])
        && Number.isFinite(item.position?.[2])
      ));
      if (delta >= addedCount && shapeOk) return true;
    }
    return false;
  }, []);

  const safeApplyItems = useCallback(async (items) => {
    const safe = (items || []).map((item, idx) => ({
      id: Date.now() + idx,
      type: item.type,
      position: item.position,
      dimensions: item.dimensions,
      roomId: item.roomId,
    })).filter((item) => (
      item.id != null
      && item.type
      && Array.isArray(item.position)
      && Number.isFinite(item.position[0])
      && Number.isFinite(item.position[2])
      && item.dimensions
    ));

    const beforeCount = getPersistedDesign().furniture.length;
    onAIDesign(safe);

    const renderVerified = await verifyRenderSync(beforeCount, safe.length);
    return { safe, renderVerified };
  }, [onAIDesign, verifyRenderSync]);

  const applyPlacementDecision = useCallback(async (choice, context) => {
    if (!context) return;

    if (choice === 'cancel') {
      setPendingConfirm(null);
      setMessages((prev) => [...prev, { id: Date.now(), role: 'assistant', content: 'Okay — cancelled. No changes were made.' }]);
      return;
    }

    const { design, requestedCounts, promptText, parseFailed } = context;
    const existing = getPersistedDesign().furniture;

    let compiled;
    if (parseFailed) {
      compiled = compileFallbackFromPrompt({
        requestedCounts,
        roomDimensions,
        existingFurniture: choice === 'replace' ? [] : existing,
        allowOverlapWhenNecessary: choice === 'place_anyway',
      });
    } else {
      compiled = compileDesign({
        validatedDesign: design,
        roomDimensions,
        existingFurniture: choice === 'replace' ? [] : existing,
        allowOverlapWhenNecessary: choice === 'place_anyway',
      });
    }

    if (choice === 'replace') {
      onAIDesign([]);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }

    const { safe: placed, renderVerified } = await safeApplyItems(compiled.items || []);
    const leftovers = compiled.unplacedItems || [];
    setUnplacedItems(leftovers);

    if (!renderVerified) {
      recordFailureEvent({
        prompt: promptText,
        rawOutput: JSON.stringify(design || {}),
        reason: 'AI placement failed post-apply render verification.',
      });

      const fallbackCompiled = compileFallbackFromPrompt({
        requestedCounts,
        roomDimensions,
        existingFurniture: getPersistedDesign().furniture,
        allowOverlapWhenNecessary: choice === 'place_anyway',
      });

      const fallbackResult = await safeApplyItems(fallbackCompiled.items || []);
      setError('AI placement failed to render; fallback used.');
      setTimeout(() => setError(null), 3000);

      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        content: `AI placement failed to render; fallback used (${fallbackResult.safe.length} items).`,
        mode: 'designer',
        sourcePrompt: promptText,
      }]);

      setPendingConfirm(null);
      return;
    }

    if (leftovers.length > 0 && choice === 'add') {
      setError(`Some items couldn’t fit; added to Unplaced list (${leftovers.length}).`);
      setTimeout(() => setError(null), 2500);
    }

    if (enableAILearning) {
      recordExperienceEvent({
        roomDims: roomDimensions,
        promptUsed: promptText,
        finalFurnitureSnapshot: placed,
        actionsSummary: `AI placed ${placed.length}, unplaced ${leftovers.length}`,
        source: 'ai',
        wasFallbackUsed: parseFailed,
        unplacedCount: leftovers.length,
      });
    }

    setMessages((prev) => [...prev, {
      id: Date.now() + 1,
      role: 'assistant',
      content: leftovers.length > 0
        ? `Placed ${placed.length} items. ${leftovers.length} items could not fit and were added to Unplaced list.`
        : `Placed ${placed.length} items successfully.`,
      mode: 'designer',
      sourcePrompt: promptText,
    }]);

    setPendingConfirm(null);
  }, [enableAILearning, onAIDesign, roomDimensions, safeApplyItems]);

  const submitFeedback = useCallback((message, related) => {
    if (!message?.sourcePrompt || !message?.content) return;
    setFeedbackLog((prev) => ([
      ...prev,
      {
        id: `${Date.now()}_${message.id}`,
        related,
        userPrompt: message.sourcePrompt,
        assistantSummary: String(message.content).slice(0, 280),
        timestamp: new Date().toISOString(),
      },
    ]));
  }, []);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || loading) return;

    const promptText = input.trim();
    const messageId = Date.now();
    setMessages((prev) => [...prev, { id: messageId, role: 'user', content: promptText }]);
    setInput('');
    setLoading(true);
    setError(null);
    setJsonParseStatus('idle');
    setExamplesUsedCount(0);

    try {
      if (mode === 'chat') {
        const payload = await ollamaGenerateJSON({
          model: AI_MODEL,
          prompt: getChatPrompt(promptText),
          options: { temperature: 0.7, num_ctx: 2048 },
        });
        setMessages((prev) => [...prev, { id: messageId + 1, role: 'assistant', content: payload?.response || '...' }]);
        return;
      }

      const memoryContext = buildMemoryContext(feedbackLog);
      const requestedCounts = extractRequestedCounts(promptText);
      const retrieval = enableAILearning
        ? buildRetrievalContext(promptText, requestedCounts, roomDimensions)
        : { examplesText: '', avoidText: '', examplesUsedCount: 0 };
      setExamplesUsedCount(retrieval.examplesUsedCount || 0);

      const enhancedPrompt = getAIPrompt(promptText, roomDimensions, {
        memoryContext,
        schemaSnippet: getAISchemaPromptSnippet(),
        examplesText: retrieval.examplesText,
        avoidText: retrieval.avoidText,
        requestedCounts,
      });

      debugLog('Prompt', enhancedPrompt);
      const response = await ollamaGenerate({
        model: AI_MODEL,
        prompt: enhancedPrompt,
        stream: true,
        options: { temperature: 0.3, num_ctx: 4096 },
      });

      if (!response.body) throw new Error('ReadableStream not supported');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let fullText = '';

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const json = JSON.parse(line);
            if (json.response) fullText += json.response;
            if (json.done) done = true;
          } catch {
            // ignore partial chunk
          }
        }
      }

      setRawAIOutput(fullText);

      if (!enableAIHardening) {
        throw new Error('enableAIHardening is OFF. This build requires hardening pipeline ON.');
      }

      const parseResult = await parseAndValidateAIJson({
        raw: fullText,
        repairJSON: (raw) => repairDesignJSON(raw, promptText),
      });

      setJsonParseStatus(parseResult.parseStatus || 'fallback');

      let design = null;
      let parseFailed = false;

      if (parseResult.ok) {
        design = reconcileCountsInDesign(parseResult.data, requestedCounts);
      } else {
        parseFailed = true;
        recordFailureEvent({
          prompt: promptText,
          rawOutput: fullText,
          reason: parseResult.error || 'JSON parsing failed',
        });
      }

      const capacity = estimateCapacity({
        roomDimensions,
        existingFurniture: getPersistedDesign().furniture,
        requestedCounts,
      });

      if (enableAIOverflowConfirm && capacity.requiresConfirm && capacity.newCount > 0) {
        setPendingConfirm({
          promptText,
          design,
          requestedCounts,
          parseFailed,
          capacity,
        });
        setMessages((prev) => [...prev, {
          id: Date.now() + 1,
          role: 'assistant',
          content: `Your request will add ${capacity.newCount} new items. Room may become crowded. Choose an option below.`,
          mode: 'designer',
          sourcePrompt: promptText,
        }]);
        return;
      }

      await applyPlacementDecision('add', {
        promptText,
        design,
        requestedCounts,
        parseFailed,
      });
    } catch (err) {
      console.error('AI error:', err);
      const rawMessage = err?.message || 'Unknown error';
      const normalized = String(rawMessage).toLowerCase();
      const memoryError = normalized.includes('out of memory')
        || normalized.includes('insufficient memory')
        || normalized.includes('requires more memory')
        || normalized.includes('cuda out of memory');
      setError(memoryError ? 'Model requires more memory. Switch model or increase RAM.' : `AI request failed: ${rawMessage}`);
      setMessages((prev) => [...prev, {
        id: Date.now() + 2,
        role: 'assistant',
        content: 'I could not complete that request safely. Please try again.',
      }]);
    } finally {
      setLoading(false);
    }
  }, [
    applyPlacementDecision,
    enableAIHardening,
    enableAILearning,
    enableAIOverflowConfirm,
    feedbackLog,
    input,
    loading,
    mode,
    repairDesignJSON,
    roomDimensions,
    debugLog,
  ]);

  const quickPrompts = [
    'Create a bedroom with bed',
    'add 3 tables and 2 chairs in room next to bookshelf',
    'add 10 chairs and 5 tables',
  ];

  const learningEntries = getRecentExperiences(10);

  return (
    <JellyPanel
      style={{
        width: '470px',
        height: '680px',
        borderRadius: THEME.radius.xl,
        display: 'flex',
        flexDirection: 'column',
        ...THEME.glass.modal,
        overflow: 'hidden',
      }}
      dragControls={dragControls}
    >
      <div
        onPointerDown={(e) => dragControls.start(e)}
        style={{
          padding: '14px 18px',
          background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryHover} 100%)`,
          color: 'white',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontWeight: 700 }}>AI Assistant</div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>Using model: {AI_MODEL}</div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>JSON parse: {jsonParseStatus}</div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>Learning: {enableAILearning ? 'ON' : 'OFF'} • Examples used: {examplesUsedCount}</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setMode('designer')} style={{ border: 'none', borderRadius: 8, padding: '6px 10px', background: mode === 'designer' ? 'white' : 'rgba(255,255,255,0.2)', color: mode === 'designer' ? THEME.colors.primary : 'white' }}>Designer</button>
          <button onClick={() => setMode('chat')} style={{ border: 'none', borderRadius: 8, padding: '6px 10px', background: mode === 'chat' ? 'white' : 'rgba(255,255,255,0.2)', color: mode === 'chat' ? THEME.colors.primary : 'white' }}>Chat</button>
          <button onClick={onClose} style={{ border: 'none', borderRadius: '50%', width: 30, height: 30 }}>×</button>
        </div>
      </div>

      {error && <div style={{ padding: 10, background: '#FEF2F2', color: THEME.colors.danger }}>{error}</div>}

      {pendingConfirm && (
        <div style={{ margin: 10, padding: 10, borderRadius: 10, background: '#fff7ed', border: '1px solid #fdba74' }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Crowding warning</div>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            Your request will add <b>{pendingConfirm.capacity.newCount}</b> new items. Room may become crowded.
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            <button onClick={() => applyPlacementDecision('replace', pendingConfirm)} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', background: 'white', textAlign: 'left' }}>Replace current setup</button>
            <button onClick={() => applyPlacementDecision('add', pendingConfirm)} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', background: 'white', textAlign: 'left' }}>Add to current setup</button>
            <button onClick={() => applyPlacementDecision('place_anyway', pendingConfirm)} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', background: 'white', textAlign: 'left' }}>Place anyway (allow overlap if needed)</button>
            <button onClick={() => applyPlacementDecision('cancel', pendingConfirm)} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', background: '#fef2f2', textAlign: 'left' }}>Cancel</button>
          </div>
        </div>
      )}

      {unplacedItems.length > 0 && (
        <div style={{ margin: '0 10px 10px', padding: 10, borderRadius: 10, background: '#eff6ff', border: '1px solid #93c5fd' }}>
          <div style={{ fontWeight: 700 }}>Unplaced items ({unplacedItems.length})</div>
          <div style={{ maxHeight: 90, overflowY: 'auto', fontSize: 12 }}>
            {unplacedItems.map((item, i) => (
              <div key={`${item.type}_${i}`}>• {item.type} — {item.reason}</div>
            ))}
          </div>
        </div>
      )}

      <div style={{ flex: 1, padding: 14, overflowY: 'auto', background: '#F9FAFB' }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2rem' }}>🤖</div>
            <p>Describe your request.</p>
            {quickPrompts.map((prompt) => (
              <button key={prompt} onClick={() => setInput(prompt)} style={{ width: '100%', marginBottom: 6, border: '1px solid #ddd', borderRadius: 8, padding: 8, textAlign: 'left' }}>
                {prompt}
              </button>
            ))}
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} style={{ marginBottom: 12, textAlign: message.role === 'user' ? 'right' : 'left' }}>
            <div style={{ display: 'inline-block', maxWidth: '85%', background: message.role === 'user' ? THEME.colors.primary : 'white', color: message.role === 'user' ? 'white' : THEME.colors.text.main, padding: '10px 12px', borderRadius: 12 }}>
              {message.content}
            </div>
            {message.role === 'assistant' && message.mode === 'designer' && (
              <div style={{ marginTop: 5 }}>
                <button onClick={() => submitFeedback(message, true)} style={{ marginRight: 6 }}>👍</button>
                <button onClick={() => submitFeedback(message, false)}>👎</button>
              </div>
            )}
          </div>
        ))}

        <div ref={messagesEndRef} />
      </div>

      <div style={{ borderTop: '1px solid #E5E7EB', padding: 10, background: 'white' }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
          <button onClick={() => navigator.clipboard.writeText(rawAIOutput || '')} disabled={!rawAIOutput}>Copy raw AI output</button>
          <button onClick={() => setShowLearningLog((v) => !v)}>View learning log</button>
          <button onClick={() => { clearAIHistory(); setFeedbackLog([]); }}>Clear learning data</button>
        </div>

        {showLearningLog && (
          <div style={{ maxHeight: 110, overflowY: 'auto', border: '1px solid #E5E7EB', borderRadius: 8, padding: 8, marginBottom: 8, fontSize: 12 }}>
            {/* Local replay log only: this is not model training. */}
            {learningEntries.length === 0 && <div>No learning entries yet.</div>}
            {learningEntries.map((entry) => (
              <div key={entry.id} style={{ marginBottom: 6 }}>
                <b>{new Date(entry.ts).toLocaleString()}</b> — {entry.actionsSummary} — fallback:{String(entry.wasFallbackUsed)} — unplaced:{entry.unplacedCount}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={mode === 'designer' ? 'Describe your room request...' : 'Type a chat message...'}
            style={{ flex: 1, border: '1px solid #ddd', borderRadius: 8, padding: 8, resize: 'none', height: 54 }}
            disabled={loading}
          />
          <button onClick={sendMessage} disabled={loading || !input.trim()} style={{ padding: '0 14px' }}>
            {loading ? '...' : 'Send'}
          </button>
        </div>
      </div>
    </JellyPanel>
  );
};

AIAssistant.defaultProps = {
  roomDimensions: { width: 4, depth: 4, height: 2.5 },
};

export default AIAssistant;
