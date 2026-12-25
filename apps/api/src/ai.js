export async function geminiText(input) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Gemini is not configured');
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({ model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', input }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Gemini unavailable');
  const data = await response.json();
  const text = (data.steps ?? []).filter(step => step.type === 'model_output')
    .flatMap(step => step.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('').trim();
  if (!text) throw new Error('Empty Gemini response');
  return text;
}
