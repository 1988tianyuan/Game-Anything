// OpenAI image provider: one prompt becomes one PNG, with the person's own OPENAI_API_KEY.
export default {
  id: 'openai',
  name: 'OpenAI Images',
  media: 'image',
  env: 'OPENAI_API_KEY',
  keyUrl: 'https://platform.openai.com/api-keys',
  termsUrl: 'https://openai.com/policies/terms-of-use',
  inputs: ['prompt'],
  params: {
    // gpt-image-1 was shut down on 2026-10-23 (developers.openai.com/api/docs/models/gpt-image-1).
    model: { type: 'string', default: 'gpt-image-2.5-sunburst', help: 'image model id' },
    size: { type: 'enum', values: ['1024x1024', '1536x1024', '1024x1536', 'auto'], default: '1024x1024', help: 'output size' },
  },
  async generate({ prompt, kind, style, params, key, fetch }) {
    // Derive the style from the hero's own prompt so every asset shares one look.
    const full = `${style?.prompt ? `Match this established style exactly: ${style.prompt}. ` : ''}${prompt}`;
    const transparent = kind === 'sprite' || kind === 'icon';
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: params.model, prompt: full, size: params.size, n: 1, ...(transparent ? { background: 'transparent' } : {}) }),
    });
    if (!res.ok) throw new Error(`OpenAI returned HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = await res.json();
    return { body: Buffer.from(j.data[0].b64_json, 'base64'), prompt: full, provenance: { model: params.model } };
  },
};
