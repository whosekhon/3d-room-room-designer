import axios from 'axios';
import { AI_DEFAULT_MODEL } from './ai/modelConfig';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || '/api',
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error)
);

export default api;

export const OLLAMA_BASE_URL = process.env.REACT_APP_OLLAMA_URL || '/api/ollama';

export async function ollamaGenerate({ model = AI_DEFAULT_MODEL, prompt, stream = false, options = {} }) {
  let response;
  try {
    response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream,
        options,
      }),
    });
  } catch (error) {
    throw new Error(`Unable to reach Ollama endpoint (${OLLAMA_BASE_URL}). ${error?.message || ''}`.trim());
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    const normalized = bodyText.toLowerCase();
    const memoryError = normalized.includes('out of memory')
      || normalized.includes('insufficient memory')
      || normalized.includes('requires more memory')
      || normalized.includes('cuda out of memory');
    if (memoryError) {
      throw new Error('Model requires more memory. Switch model or increase RAM.');
    }
    throw new Error(`Ollama request failed with status ${response.status}`);
  }

  return response;
}

export async function ollamaGenerateJSON({ model = AI_DEFAULT_MODEL, prompt, options = {} }) {
  const response = await ollamaGenerate({ model, prompt, stream: false, options });
  return response.json();
}
