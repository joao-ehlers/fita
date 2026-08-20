import { buildSystemPrompt } from "./_prompt.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// A instrução de turno é curta de propósito: tudo que é regra permanente mora
// no system prompt, não se repete a cada chamada.
const USER_TURN = "Transcreva a gravação anexada seguindo as regras definidas.";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST." });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(500).json({
      error: "GEMINI_API_KEY não está configurada nas variáveis de ambiente do projeto.",
    });
  }

  const {
    audioBase64,
    mimeType,
    useFewShot = true,
    contextText = "",
    thinking = false,
  } = req.body || {};

  if (!audioBase64 || !mimeType) {
    return res.status(400).json({ error: "Envie o áudio e o tipo do arquivo." });
  }

  const systemPrompt = buildSystemPrompt({ useFewShot, contextText });

  const payload = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [
      {
        role: "user",
        parts: [
          { inline_data: { mime_type: mimeType, data: audioBase64 } },
          { text: USER_TURN },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      // Raciocínio desligado: transcrição não se beneficia dele e os tokens de
      // pensamento são cobrados como saída, que é a faixa mais cara.
      thinkingConfig: { thinkingBudget: thinking ? -1 : 0 },
    },
  };

  const started = Date.now();

  try {
    const r = await fetch(`${ENDPOINT}?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await r.json();

    if (!r.ok) {
      return res.status(r.status).json({
        error: data?.error?.message || "A API do Gemini recusou a chamada.",
        raw: data,
      });
    }

    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();

    if (!text) {
      return res.status(502).json({
        error: `O modelo não devolveu texto. Motivo informado: ${
          candidate?.finishReason || "desconhecido"
        }.`,
        raw: data,
      });
    }

    const u = data.usageMetadata || {};
    const byModality = {};
    for (const d of u.promptTokensDetails || []) {
      byModality[(d.modality || "OUTRO").toUpperCase()] = d.tokenCount || 0;
    }

    return res.status(200).json({
      text,
      model: MODEL,
      elapsedMs: Date.now() - started,
      usage: {
        inputTotal: u.promptTokenCount || 0,
        inputAudio: byModality.AUDIO || 0,
        inputText: byModality.TEXT || 0,
        output: u.candidatesTokenCount || 0,
        thoughts: u.thoughtsTokenCount || 0,
        total: u.totalTokenCount || 0,
      },
      // Devolvido para o painel de evidências: prova que o número exibido na
      // tela veio mesmo da resposta da API, sem cálculo intermediário.
      usageMetadataBruto: u,
    });
  } catch (err) {
    return res.status(500).json({ error: `Falha ao chamar a API: ${err.message}` });
  }
}
