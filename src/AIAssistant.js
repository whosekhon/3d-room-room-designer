// src/AIAssistant.js
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDragControls } from 'framer-motion';
import { THEME } from './theme';
import { JellyPanel } from './JellyPanel';

const AI_MODEL = 'nemotron-mini:latest';

const AIAssistant = ({ onAIDesign, onNewRoom, onClose, roomDimensions }) => {
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('designer'); // 'designer' or 'chat'
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const messagesEndRef = useRef(null);
  const dragControls = useDragControls();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const getDefaultDimensions = useCallback((type) => {
    const defaults = {
      table: { width: 1.5, height: 0.8, depth: 0.8 },
      chair: { width: 0.6, height: 0.9, depth: 0.6 },
      wardrobe: { width: 1.2, height: 2.4, depth: 0.6 },
      bed: { width: 2, height: 0.4, depth: 1.5 },
      sofa: { width: 2, height: 0.8, depth: 0.9 },
      bookshelf: { width: 1, height: 2, depth: 0.3 },
      window: { width: 1.2, height: 1.5, floorDistance: 1 },
      door: { width: 0.9, height: 2.1 },
      curtain: { width: 1.5, height: 2.0, depth: 0.1 },
      rug: { width: 2, height: 0.02, depth: 1.5 },
      art: { width: 0.8, height: 1.0, depth: 0.05 },
      lamp: { width: 0.3, height: 0.5, depth: 0.3 },
      ceilingLight: { width: 0.4, height: 0.2, depth: 0.4 },
      plant: { width: 0.4, height: 0.8, depth: 0.4 },
      tv: { width: 1.2, height: 0.7, depth: 0.1 },
      mirror: { width: 0.6, height: 1.0, depth: 0.05 },
      console: { width: 1.2, height: 0.8, depth: 0.4 },
      ottoman: { width: 0.6, height: 0.4, depth: 0.6 },
      nightstand: { width: 0.5, height: 0.6, depth: 0.4 }
    };
    return defaults[type] || defaults.table;
  }, []);



  const { getAIPrompt, getChatPrompt } = require('./aiPrompts');

  const sendMessage = useCallback(async () => {
    if (!input.trim()) return;

    const userMessage = { role: 'user', content: input };
    setMessages(prev => [...prev, userMessage]);
    setLoading(true);
    setInput('');
    setError(null);

    // Use the imported prompt generator
    const enhancedPrompt = mode === 'designer'
      ? getAIPrompt(input, roomDimensions)
      : getChatPrompt(input);

    try {
      console.log("Sending prompt to AI:", enhancedPrompt);

      // Streaming implementation using fetch
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: AI_MODEL,
          prompt: enhancedPrompt,
          stream: true,
          options: {
            temperature: 0.7,
            num_ctx: 4096, // Increase context if needed for vision model capabilities
          },
        }),
      });

      if (!response.body) throw new Error("ReadableStream not supported");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let done = false;

      // Create a temporary message for streaming
      setMessages(prev => [...prev, { role: 'assistant', content: "Thinking..." }]);

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunkValue = decoder.decode(value, { stream: true });

        // Parse NDJSON chunks (Ollama sends JSON objects per line)
        const lines = chunkValue.split('\n');

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const json = JSON.parse(line);
            if (json.response) {
              fullText += json.response;

              // We need to capture the current text to use in the closure
              const currentText = fullText;

              setMessages(prev => {
                const newMessages = [...prev];
                const lastMsg = newMessages[newMessages.length - 1];
                if (lastMsg.role === 'assistant') {
                  lastMsg.content = currentText + " ▌";
                }
                return newMessages;
              });
            }
            if (json.done) {
              done = true;
            }
          } catch (e) {
            // Ignore incomplete chunks
          }
        }
      }

      const aiResponse = fullText;
      console.log("AI Raw Response (Streamed):", aiResponse);

      // Remove cursor from final message
      setMessages(prev => {
        const newMessages = [...prev];
        const lastMsg = newMessages[newMessages.length - 1];
        if (lastMsg.role === 'assistant') {
          lastMsg.content = fullText;
        }
        return newMessages;
      });

      // ONLY parse JSON if in designer mode
      if (mode === 'designer') {
        try {
          let jsonText = aiResponse.trim();

          // Remove markdown code blocks if present
          jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '');

          // Find the first '{' and last '}'
          const firstBrace = jsonText.indexOf('{');
          const lastBrace = jsonText.lastIndexOf('}');

          if (firstBrace !== -1 && lastBrace !== -1) {
            jsonText = jsonText.substring(firstBrace, lastBrace + 1);
          }

          const designData = JSON.parse(jsonText);
          console.log("Parsed Design Data:", designData);

          if (designData && Array.isArray(designData.furniture)) {
            // Helper to check collision (simple box overlap)
            const isColliding = (pos1, dim1, pos2, dim2) => {
              const buffer = 0.1; // small buffer
              return (
                Math.abs(pos1[0] - pos2[0]) < (dim1.width / 2 + dim2.width / 2 - buffer) &&
                Math.abs(pos1[2] - pos2[2]) < (dim1.depth / 2 + dim2.depth / 2 - buffer)
              );
            };

            // Validate furniture positions
            const validatedFurniture = designData.furniture.map((item, index) => {
              let yPos = item.position?.[1] || 0;
              const type = item.type?.toLowerCase() || 'table';

              // Ensure floor items are strictly on floor
              const floorItems = ['table', 'chair', 'bed', 'sofa', 'wardrobe', 'bookshelf', 'rug', 'plant', 'console', 'ottoman', 'nightstand'];
              if (floorItems.includes(type)) {
                yPos = 0;
              }

              let pos = [
                item.position?.[0] || 0,
                yPos,
                item.position?.[2] || 0
              ];

              let dims = item.dimensions || getDefaultDimensions(type);

              // STRICT RESIZE: Ensure item is NEVER bigger than the room
              // Use 90% of room dimension as absolute max to leave a buffer
              const rWidth = roomDimensions?.width || 4;
              const rDepth = roomDimensions?.depth || 4;
              const maxW = rWidth * 0.9;
              const maxD = rDepth * 0.9;
              const maxH = 2.4; // Default ceiling height

              if (dims.width > maxW) dims.width = maxW;
              if (dims.depth > maxD) dims.depth = maxD;
              if (dims.height > maxH) dims.height = maxH;

              // CLAMP POSITION: Ensure item stays inside room
              const halfRoomW = rWidth / 2;
              const halfRoomD = rDepth / 2;

              const boundX = halfRoomW - (dims.width / 2);
              const boundZ = halfRoomD - (dims.depth / 2);

              pos[0] = Math.max(-boundX, Math.min(boundX, pos[0]));
              pos[2] = Math.max(-boundZ, Math.min(boundZ, pos[2]));

              // LAZY AI FIX: If everything is at [0,0,0], spread them out circularly
              if (index > 0 && Math.abs(pos[0]) < 0.1 && Math.abs(pos[2]) < 0.1) {
                const angle = (index / designData.furniture.length) * Math.PI * 2;
                const radius = Math.min(halfRoomW, halfRoomD) * 0.6; // Scale radius to room size 
                pos[0] = Math.cos(angle) * radius;
                pos[2] = Math.sin(angle) * radius;
              }

              return {
                type: type,
                position: pos,
                dimensions: dims
              };
            });

            // Helper: Clamp position to be inside room
            const clampToRoom = (pos, dims, rDims) => {
              const halfW = (rDims?.width || 4) / 2;
              const halfD = (rDims?.depth || 4) / 2;
              const boundX = halfW - (dims.width / 2);
              const boundZ = halfD - (dims.depth / 2);
              return [
                Math.max(-boundX, Math.min(boundX, pos[0])),
                pos[1],
                Math.max(-boundZ, Math.min(boundZ, pos[2]))
              ];
            };

            // Enhanced Collision Resolver
            for (let i = 0; i < validatedFurniture.length; i++) {
              for (let j = i + 1; j < validatedFurniture.length; j++) {
                const item1 = validatedFurniture[i];
                const item2 = validatedFurniture[j];

                if (isColliding(item1.position, item1.dimensions, item2.position, item2.dimensions)) {
                  // Spiral search for a free spot
                  const directions = [
                    [1, 0], [-1, 0], [0, 1], [0, -1],
                    [1, 1], [1, -1], [-1, 1], [-1, -1]
                  ];

                  let solved = false;
                  for (let d = 0; d < directions.length; d++) {
                    const shift = 1.0; // 1 meter nudge
                    const [dx, dz] = directions[d];

                    // Try candidate position
                    const candidatePos = [
                      item2.position[0] + dx * shift,
                      item2.position[1],
                      item2.position[2] + dz * shift
                    ];

                    // Clamp it to room first
                    const clampedPos = clampToRoom(candidatePos, item2.dimensions, designData.roomDimensions || roomDimensions);

                    // Check if this new spot collides with item1 (or others? ideally all, but simple pair check for now)
                    if (!isColliding(item1.position, item1.dimensions, clampedPos, item2.dimensions)) {
                      item2.position = clampedPos;
                      solved = true;
                      break;
                    }
                  }

                  // If still failing, just force a move and clamp (better than overlapping perfectly)
                  if (!solved) {
                    item2.position[0] += 0.5;
                    item2.position = clampToRoom(item2.position, item2.dimensions, designData.roomDimensions || roomDimensions);
                  }
                }
              }
            }

            // Handle Room Creation - Only if dimensions actually changed
            if (designData.roomDimensions && onNewRoom) {
              const currentW = roomDimensions?.width || 0;
              const currentD = roomDimensions?.depth || 0;
              const newW = designData.roomDimensions.width;
              const newD = designData.roomDimensions.depth;

              if (Math.abs(currentW - newW) > 0.1 || Math.abs(currentD - newD) > 0.1) {
                console.log("AI creating new room (dims changed):", designData.roomDimensions);
                onNewRoom(designData.roomDimensions);
              } else {
                console.log("AI returned same dimensions, skipping reset.");
              }
            }
            // Final update with explanation
            setMessages(prev => {
              const newMessages = [...prev];
              // Replace the raw JSON stream with the explanation
              newMessages[newMessages.length - 1] = {
                role: 'assistant',
                content: designData.explanation || "I've created your room design!"
              };
              return newMessages;
            });

            onAIDesign(validatedFurniture);
          } else {
            throw new Error('Invalid response structure');
          }
        } catch (parseError) {
          console.error('JSON parsing error:', parseError);
          console.log("Failed JSON text:", aiResponse);
          setError("AI response wasn't valid JSON. Try again with a simpler prompt.");

          // Ensure final message reflects the failure state properly
          setMessages(prev => {
            const newMessages = [...prev];
            newMessages[newMessages.length - 1] = {
              role: 'assistant',
              content: "I understood your request but had trouble formatting the design data. Please try again."
            };
            return newMessages;
          });
        }
      } else {
        // Chat mode - basically done, message is already there
      }
    } catch (apiError) {
      console.error('API error:', apiError);
      setError(`Is Ollama running? (Try 'ollama serve' and 'ollama pull ${AI_MODEL}')`);

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: "I couldn't connect to the AI. Please ensure Ollama is running."
      }]);
    } finally {
      setLoading(false);
    }
  }, [input, roomDimensions, onAIDesign, onNewRoom, getDefaultDimensions, getAIPrompt, getChatPrompt, mode]);

  const handleKeyPress = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }, [sendMessage]);

  const quickPrompts = [
    "Design a living room with sofa",
    "Create a bedroom with bed",
    "Set up a home office",
    "Design a minimalist room"
  ];

  const handleQuickPrompt = useCallback((prompt) => {
    setInput(prompt);
  }, []);

  // --- Toggle UI ---
  const ModeToggle = () => (
    <div style={{ display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.1)', padding: '4px', borderRadius: THEME.radius.md }}>
      <button
        onClick={() => setMode('designer')}
        style={{
          background: mode === 'designer' ? 'white' : 'transparent',
          color: mode === 'designer' ? THEME.colors.primary : 'white',
          border: 'none', borderRadius: THEME.radius.sm, padding: '4px 12px', cursor: 'pointer', fontWeight: 600,
          boxShadow: mode === 'designer' ? THEME.shadows.sm : 'none',
          fontSize: '0.85rem'
        }}
      >
        Designer 🎨
      </button>
      <button
        onClick={() => setMode('chat')}
        style={{
          background: mode === 'chat' ? 'white' : 'transparent',
          color: mode === 'chat' ? THEME.colors.primary : 'white',
          border: 'none', borderRadius: THEME.radius.sm, padding: '4px 12px', cursor: 'pointer', fontWeight: 600,
          boxShadow: mode === 'chat' ? THEME.shadows.sm : 'none',
          fontSize: '0.85rem'
        }}
      >
        Chat 💬
      </button>
    </div>
  );

  return (
    <JellyPanel
      style={{
        width: '450px',
        height: '600px',
        borderRadius: THEME.radius.xl,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: THEME.typography.fontFamily,
        ...THEME.glass.modal,
        overflow: 'hidden',
        userSelect: 'text',
        cursor: 'default'
      }}
      dragControls={dragControls}
    >
      {/* Header */}
      <div
        onPointerDown={(e) => dragControls.start(e)}
        style={{
          padding: '20px',
          background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryHover} 100%)`,
          color: 'white',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: THEME.shadows.md,
        }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>AI Assistant</h3>
        <ModeToggle />
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            color: 'white',
            borderRadius: '50%',
            cursor: 'pointer',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginLeft: '12px'
          }}
        >
          ×
        </button>
      </div>

      {/* Error */}
      {error && (
        <div style={{
          padding: '12px 20px',
          background: '#FEF2F2',
          color: THEME.colors.danger,
          borderBottom: '1px solid #FEE2E2',
          fontSize: '0.85rem',
          fontWeight: 500,
        }}>
          {error}
        </div>
      )}

      {/* Messages */}
      <div style={{
        flex: 1,
        padding: '20px',
        overflowY: 'auto',
        background: '#F9FAFB',
        userSelect: 'text',
        cursor: 'auto'
      }}
      >
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: THEME.colors.text.secondary, marginTop: '40px' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🤖</div>
            <p style={{ fontWeight: 600, marginBottom: '8px' }}>
              {mode === 'designer' ? "How can I help verify your room?" : "Hello! What's on your mind?"}
            </p>
            <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>
              {mode === 'designer' ? "Describe furniture to add, move, or styling ideas." : "I can answer questions or just chat."}
            </p>

            <div style={{ marginTop: '30px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {quickPrompts.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => handleQuickPrompt(prompt)}
                  style={{
                    padding: '10px 16px',
                    background: 'white',
                    border: '1px solid #E5E7EB',
                    borderRadius: THEME.radius.md,
                    color: THEME.colors.primary,
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    textAlign: 'left',
                    transition: 'all 0.2s',
                    boxShadow: THEME.shadows.sm
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.borderColor = THEME.colors.primary;
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.borderColor = '#E5E7EB';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            style={{
              marginBottom: '16px',
              textAlign: message.role === 'user' ? 'right' : 'left'
            }}
          >
            <div
              style={{
                display: 'inline-block',
                padding: '12px 16px',
                borderRadius: '16px',
                borderTopRightRadius: message.role === 'user' ? '4px' : '16px',
                borderTopLeftRadius: message.role === 'user' ? '16px' : '4px',
                background: message.role === 'user' ? THEME.colors.primary : 'white',
                color: message.role === 'user' ? 'white' : THEME.colors.text.main,
                maxWidth: '85%',
                wordWrap: 'break-word',
                boxShadow: THEME.shadows.sm,
                fontSize: '0.95rem',
                lineHeight: '1.5',
                userSelect: 'text',
                cursor: 'text'
              }}
            >
              {message.content}
            </div>
          </div>
        ))}

        {loading && (
          <div style={{ textAlign: 'left', marginBottom: '16px' }}>
            <div
              style={{
                display: 'inline-block',
                padding: '12px 16px',
                borderRadius: '16px',
                borderTopLeftRadius: '4px',
                background: 'white',
                color: THEME.colors.text.secondary,
                boxShadow: THEME.shadows.sm,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                <div style={{
                  width: '12px',
                  height: '12px',
                  border: `2px solid ${THEME.colors.primary}`,
                  borderTop: '2px solid transparent',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite'
                }} />
                Thinking...
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: '20px',
        borderTop: '1px solid #E5E7EB',
        background: 'white',
        cursor: 'auto'
      }}
      >
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={mode === 'designer' ? "Describe your room..." : "Type a message..."}
            style={{
              flex: 1,
              padding: '12px',
              border: '1px solid #E5E7EB',
              borderRadius: THEME.radius.md,
              resize: 'none',
              height: '50px', // Min height
              fontFamily: 'inherit',
              fontSize: '0.95rem',
              outline: 'none',
            }}
            disabled={loading}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            style={{
              padding: '12px 20px',
              height: '50px',
              background: loading ? '#9CA3AF' : THEME.colors.primary,
              color: 'white',
              border: 'none',
              borderRadius: THEME.radius.md,
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              boxShadow: THEME.shadows.sm,
              transition: 'background 0.2s',
            }}
          >
            {loading ? '...' : 'Send'}
          </button>
        </div>
      </div >

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </JellyPanel>
  );
};

AIAssistant.defaultProps = {
  roomDimensions: { width: 4, depth: 4, height: 2.5 }
};

export default AIAssistant;