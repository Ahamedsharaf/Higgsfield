const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
function reply(data, status = 200) { return Response.json(data, { status, headers }); }
export async function onRequestPost({ request }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply({ error: 'Invalid request origin.' }, 403);
  const key = request.headers.get('Authorization') || '';
  if (!/^Bearer [A-Za-z0-9_-]{15,300}$/.test(key)) return reply({ error: 'Add a valid OpenAI API key first.' }, 401);
  const reader = request.body?.getReader();
  if (!reader) return reply({ error: 'Enter a prompt.' }, 400);
  let chunks = [], size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 128 * 1024) { await reader.cancel(); return reply({ error: 'Request is too large.' }, 413); }
    chunks.push(value);
  }
  let data;
  try { data = JSON.parse(new TextDecoder().decode(await new Blob(chunks).arrayBuffer())); } catch { return reply({ error: 'Invalid request.' }, 400); }
  if (!data || typeof data !== 'object') return reply({error:'Invalid request.'},400);
  const prompt = typeof data.prompt === 'string' ? data.prompt.trim() : '';
  const model = typeof data.model === 'string' ? data.model.trim() : '';
  if (!prompt || prompt.length > 20000 || !MODEL_PATTERN.test(model)) return reply({ error: 'Enter a prompt and a valid OpenAI image model ID.' }, 400);
  const format = ['png','webp','jpeg'].includes(data.format) ? data.format : 'png';
  const options = {};
  if (['low','medium','high'].includes(data.quality)) options.quality = data.quality;
  if (format !== 'png') options.output_format = format;
  if (['opaque','transparent'].includes(data.background)) options.background = data.background;
  try {
    const upstream = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', redirect: 'error', headers: { 'Authorization': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, ...options, n: 1, size: ['1024x1536','1536x1024'].includes(data.size) ? data.size : '1024x1024' }), signal: AbortSignal.timeout(90000)
    });
    if (!upstream.ok) {
      const error = upstream.status === 401 ? 'The API key was rejected.' : upstream.status === 429 ? 'The provider rate limit or quota was reached.' : upstream.status === 400 || upstream.status === 404 ? 'The provider rejected this model or request. Check the model ID and account access.' : 'The image provider could not complete the request.';
      return reply({ error }, upstream.status === 401 ? 401 : upstream.status === 429 ? 429 : 502);
    }
    const result = await upstream.json();
    const image = result.data?.[0]?.b64_json;
    if (typeof image !== 'string' || image.length > 25000000 || !/^[A-Za-z0-9+/=]+$/.test(image)) throw new Error('Invalid image response');
    return reply({ image, model, format });
  } catch { return reply({ error: 'Image generation failed. Please try again.' }, 502); }
}
