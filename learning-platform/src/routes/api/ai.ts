import { createFileRoute } from "@tanstack/react-router";

// AI proxy that calls Google Gemini directly.
// Body: { system?, prompt, json?, schema?, model?, temperature? }
// Returns: { text: string, json?: any }

const DEFAULT_MODEL = "gemini-3-flash-preview";

async function verifyAuth(request: Request): Promise<{ ok: true; userId: string } | { ok: false; status: number; message: string }> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return { ok: false, status: 401, message: "Missing bearer token" };
  const token = auth.slice(7);

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return { ok: false, status: 500, message: "Server not configured" };
  }

  const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!resp.ok) return { ok: false, status: 401, message: "Invalid session" };
  const user = (await resp.json()) as { id?: string };
  if (!user.id) return { ok: false, status: 401, message: "No user" };
  return { ok: true, userId: user.id };
}

type AiBody = {
  system?: string;
  prompt: string;
  model?: string;
  json?: boolean;
  schema?: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
  temperature?: number;
  images?: Array<{ dataUrl: string; mimeType?: string }>;
};

// Recursively strip JSON-Schema fields Gemini doesn't accept.
function cleanSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(cleanSchema);
  if (s && typeof s === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
      if (k === "additionalProperties" || k === "$schema") continue;
      out[k] = cleanSchema(v);
    }
    return out;
  }
  return s;
}

function mapModel(name?: string): string {
  if (!name) return DEFAULT_MODEL;
  // Map Lovable-style identifiers to native Gemini model names
  if (name.startsWith("google/")) return name.slice("google/".length).replace(/-preview$/, "");
  if (name.startsWith("openai/")) return DEFAULT_MODEL; // fallback
  return name;
}

function imageParts(images: AiBody["images"]) {
  if (!images?.length) return [];
  if (images.length > 6) throw new Error("Too many images");
  return images.map((image) => {
    const dataUrl = image.dataUrl ?? "";
    const match = dataUrl.match(/^data:([^;,]+);base64,(.+)$/);
    if (!match) throw new Error("Invalid image data");
    const mimeType = image.mimeType || match[1] || "image/jpeg";
    const data = match[2];
    if (!/^image\/(png|jpe?g|webp)$/i.test(mimeType)) throw new Error("Unsupported image type");
    if (data.length > 11_000_000) throw new Error("Image too large");
    return { inlineData: { mimeType, data } };
  });
}

export const Route = createFileRoute("/api/ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await verifyAuth(request);
        if (!auth.ok) {
          return new Response(JSON.stringify({ error: auth.message }), {
            status: auth.status,
            headers: { "Content-Type": "application/json" },
          });
        }

        const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
        if (!GEMINI_API_KEY) {
          return new Response(
            JSON.stringify({ error: "مفتاح GEMINI_API_KEY غير مهيّأ على الخادم." }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        let body: AiBody;
        try {
          body = (await request.json()) as AiBody;
        } catch {
          return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (!body.prompt || typeof body.prompt !== "string" || body.prompt.length > 60000) {
          return new Response(JSON.stringify({ error: "Invalid prompt" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        let userParts: Array<Record<string, unknown>>;
        try {
          userParts = [{ text: body.prompt }, ...imageParts(body.images)];
        } catch {
          return new Response(JSON.stringify({ error: "Invalid image payload" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const model = mapModel(body.model);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;

        const payload: Record<string, unknown> = {
          contents: [{ role: "user", parts: userParts }],
          generationConfig: {
            temperature: body.temperature ?? 0.5,
            maxOutputTokens: 8192,
          },
        };

        if (body.system) {
          payload.systemInstruction = { role: "system", parts: [{ text: body.system }] };
        }

        if (body.schema) {
          payload.tools = [
            {
              functionDeclarations: [
                {
                  name: body.schema.name,
                  description: body.schema.description,
                  parameters: cleanSchema(body.schema.parameters),
                },
              ],
            },
          ];
          payload.toolConfig = {
            functionCallingConfig: { mode: "ANY", allowedFunctionNames: [body.schema.name] },
          };
        } else if (body.json) {
          (payload.generationConfig as Record<string, unknown>).responseMimeType = "application/json";
        }

        let aiResp: Response;
        try {
          aiResp = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
        } catch (e) {
          console.error("[ai] fetch failed", e);
          return new Response(JSON.stringify({ error: "تعذّر الاتصال بخدمة الذكاء الاصطناعي." }), {
            status: 502,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (aiResp.status === 429) {
          return new Response(
            JSON.stringify({ error: "تم تجاوز الحد المسموح. حاول بعد لحظات." }),
            { status: 429, headers: { "Content-Type": "application/json" } },
          );
        }
        if (!aiResp.ok) {
          const t = await aiResp.text();
          console.error("[ai] gemini error", aiResp.status, t);
          return new Response(
            JSON.stringify({ error: `خطأ من خدمة Gemini (${aiResp.status})` }),
            { status: 502, headers: { "Content-Type": "application/json" } },
          );
        }

        const data = (await aiResp.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                functionCall?: { name?: string; args?: unknown };
              }>;
            };
          }>;
        };

        const parts = data.candidates?.[0]?.content?.parts ?? [];
        let text = "";
        let parsed: unknown = null;

        for (const p of parts) {
          if (p.functionCall?.args !== undefined) {
            parsed = p.functionCall.args;
          }
          if (typeof p.text === "string") text += p.text;
        }

        if (!parsed && body.json && text) {
          try {
            // Strip ```json fences if any
            const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
            parsed = JSON.parse(cleaned);
          } catch {
            parsed = null;
          }
        }

        return new Response(JSON.stringify({ text, json: parsed }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
