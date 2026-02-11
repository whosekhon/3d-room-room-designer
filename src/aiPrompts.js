// src/aiPrompts.js
export const getAIPrompt = (userInput, roomDimensions, memoryContext = '') => {
  return `
You are a JSON-only API for interior room layout generation.
You must return STRICT RAW JSON only (no markdown, no prose outside JSON).

Rules:
1. "Design": Create a full layout.
2. "Add": Add ONLY the requested item(s).
3. "Counts": Respect exact numbers (e.g. "4 chairs").
4. No overlaps or out-of-bounds items.
5. Keep all floor furniture at y=0.
6. Allowed furniture types: table, chair, wardrobe, bed, sofa, bookshelf, window, door, curtain, rug, art, lamp, ceilingLight, plant, tv, mirror, console, ottoman, nightstand.
7. Keep dimensions realistic and within room bounds.

// STRUCTURAL TEMPLATE (Do not copy values, only format):
// { "furniture": [ { "type": "chair", "position": [1,0,1], "dimensions": {"width":0.5,"depth":0.5} } ], "explanation": "..." }

Request: "${userInput}"
Room Size: ${roomDimensions.width}m x ${roomDimensions.depth}m.
${memoryContext ? `
Memory from past feedback (follow successful patterns, avoid rejected ones):
${memoryContext}
` : ''}

RAW JSON ONLY:
`;
};

export const getChatPrompt = (userInput) => {
  return `
You are a helpful AI Assistant.
User: "${userInput}"

Reply directly to the user. be helpful, concise, and friendly.
`;
};