import {
  MARKING_INSTRUCTIONS,
  buildUserPrompt,
  extractJsonObject,
  validateAndNormalizeFeedback,
} from './rubric.js';

const REQUEST_TIMEOUT_MS = 90_000;

async function callGemini({ apiKey, model, promptText, promptType, essay, wordCount }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const thinkingLevel = (process.env.GEMINI_THINKING_LEVEL || 'MEDIUM').trim().toUpperCase();
  const safeThinkingLevel = ['LOW', 'MEDIUM', 'HIGH'].includes(thinkingLevel)
    ? thinkingLevel
    : 'MEDIUM';

  const body = {
    systemInstruction: {
      parts: [{ text: MARKING_INSTRUCTIONS }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: buildUserPrompt({ promptText, promptType, essay, wordCount }) }],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      maxOutputTokens: 8192,
      thinkingConfig: {
        thinkingLevel: safeThinkingLevel,
      },
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const status = res.status;
      if (status === 429) {
        const err = new Error('The AI service is temporarily rate-limited. Please wait a minute and try again.');
        err.statusCode = 429;
        throw err;
      }
      if (status === 401 || status === 403) {
        const err = new Error('AI API key was rejected by Gemini. Verify GEMINI_API_KEY in server secrets.');
        err.statusCode = 502;
        throw err;
      }
      const err = new Error(`Gemini API request failed (HTTP ${status}).`);
      err.statusCode = 502;
      err.detail = errText.slice(0, 300);
      throw err;
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((part) => typeof part?.text === 'string' && !part?.thought)
      .map((part) => part.text)
      .join('\n')
      .trim();

    if (!text) {
      const finishReason = data?.candidates?.[0]?.finishReason || 'unknown';
      const err = new Error(`Gemini returned an empty response (finishReason: ${finishReason}).`);
      err.statusCode = 502;
      throw err;
    }

    const usage = data?.usageMetadata || {};
    return {
      rawText: text,
      usage: {
        inputTokens: Number(usage.promptTokenCount || 0),
        outputTokens: Number(usage.candidatesTokenCount || 0),
        thoughtTokens: Number(usage.thoughtsTokenCount || 0),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callClaude({ apiKey, model, promptText, promptType, essay, wordCount }) {
  const endpoint = 'https://api.anthropic.com/v1/messages';

  const body = {
    model,
    max_tokens: 4096,
    system: MARKING_INSTRUCTIONS,
    messages: [
      {
        role: 'user',
        content: buildUserPrompt({ promptText, promptType, essay, wordCount }),
      },
    ],
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const status = res.status;
      if (status === 429) {
        const err = new Error('The AI service is temporarily rate-limited. Please wait a minute and try again.');
        err.statusCode = 429;
        throw err;
      }
      if (status === 401 || status === 403) {
        const err = new Error('AI API key was rejected by Anthropic. Verify ANTHROPIC_API_KEY in server secrets.');
        err.statusCode = 502;
        throw err;
      }
      const err = new Error(`Anthropic API request failed (HTTP ${status}).`);
      err.statusCode = 502;
      err.detail = errText.slice(0, 300);
      throw err;
    }

    const data = await res.json();
    const content = Array.isArray(data?.content) ? data.content : [];
    const text = content
      .filter((block) => block?.type === 'text' && typeof block?.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim();

    if (!text) {
      const err = new Error(`Anthropic returned an empty response (stop_reason: ${data?.stop_reason || 'unknown'}).`);
      err.statusCode = 502;
      throw err;
    }

    const usage = data?.usage || {};
    return {
      rawText: text,
      usage: {
        inputTokens: Number(usage.input_tokens || 0),
        outputTokens: Number(usage.output_tokens || 0),
        thoughtTokens: 0,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateWritingReview(config, payload) {
  const provider = config.aiProvider;
  const model = config.aiModel;

  const result =
    provider === 'claude'
      ? await callClaude({ apiKey: config.anthropicApiKey, model, ...payload })
      : await callGemini({ apiKey: config.geminiApiKey, model, ...payload });

  const json = extractJsonObject(result.rawText);
  const feedback = validateAndNormalizeFeedback(json, payload.essay);

  return {
    provider,
    model,
    feedback,
    usage: result.usage,
  };
}
