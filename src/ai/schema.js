import { z } from 'zod';

const FurnitureItemSchema = z.object({
  type: z.string(),
  count: z.number().optional(),
  x: z.number().optional(),
  z: z.number().optional(),
  rotationY: z.number().optional(),
  width: z.number().optional(),
  length: z.number().optional(),
  depth: z.number().optional(),
});

const DesignSchema = z.object({
  roomId: z.string().optional(),
  items: z.array(FurnitureItemSchema),
});
export const validateDesign = (data) => {
  if (!data || typeof data !== 'object') return { success: false, error: 'Not an object' };
  
  // Handle case where AI returns array directly
  const input = Array.isArray(data) ? { items: data } : data;
  
  const result = DesignSchema.safeParse(input);
  return result;
};

export function getAISchemaPromptSnippet() {
  return '{"items":[{"type":"string","count":1,"x":0,"z":0,"rotationY":0,"width":1,"length":1}]}';
}

// Export the Zod schema directly for callers that want to run safeParse().
export const aiSchema = DesignSchema;
