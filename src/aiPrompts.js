// src/aiPrompts.js
export const getAIPrompt = (userInput, roomDimensions, context = {}) => {
  const {
    memoryContext = '',
    schemaSnippet = '',
    examplesText = '',
    avoidText = '',
    requestedCounts = {},
  } = context;

  const countsText = Object.keys(requestedCounts).length
    ? `Requested exact counts: ${Object.entries(requestedCounts).map(([k, v]) => `${v} ${k}`).join(', ')}`
    : 'Requested exact counts: none explicitly provided.';

  return `
You are a JSON-only API for interior room layout generation.
Return ONLY valid JSON. No markdown. No text before/after.

Rules:
1. "Design": Create a full layout.
2. "Add": Add ONLY the requested item(s).
3. "Counts": Respect exact numbers (e.g. "4 chairs").
4. No overlaps or out-of-bounds items.
5. Keep all floor furniture at y=0.
6. Allowed furniture types: table, chair, wardrobe, bed, sofa, bookshelf, window, door, curtain, rug, art, lamp, ceilingLight, plant, tv, mirror, console, ottoman, nightstand, desk, bench, stool, laptop.
7. Normalize model names/aliases to supported types, e.g. bedDouble->bed, chairModernCushion->chair, loungeSofa->sofa, televisionModern->tv, bathroomMirror->mirror, sideTableDrawers->console, doorwayOpen->door.
8. Keep dimensions realistic and within room bounds.
9. All positions are in meters and must fit room width/length.
10. Do not output explanations outside JSON.

${schemaSnippet}

Request: "${userInput}"
Room Size: ${roomDimensions.width}m x ${roomDimensions.depth}m.
${countsText}
${memoryContext ? `
Memory from past feedback (follow successful patterns, avoid rejected ones):
${memoryContext}
` : ''}
${examplesText ? `
Here are examples of how the user placed similar furniture; follow this style:
${examplesText}
` : ''}
${avoidText ? `
Avoid these mistakes:
${avoidText}
` : ''}

Output JSON object with top-level keys: roomId (optional), items (required array).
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