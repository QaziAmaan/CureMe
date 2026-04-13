/**
 * visionService.ts — Medicine label OCR via Groq Vision
 *
 * Switched from Google Gemini → Groq vision model (llama-3.2-11b-vision-preview).
 * Uses plain fetch() — no npm package needed.
 * Sends the image as a base64 data URL in the OpenAI vision message format.
 */

// ─── Constants ─────────────────────────────────────────────────────────────────

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// llama-3.2-11b-vision-preview is Groq's free vision model
const GROQ_VISION_MODEL = "llama-3.2-11b-vision-preview";

// ─── Prompt ────────────────────────────────────────────────────────────────────

const VISION_SYSTEM_PROMPT =
  "You are a Medical Label OCR Expert. Your only job is to read medicine labels, strips, and prescription images.\n" +
  "Look at the image and identify the main medicine brand name or generic name.\n" +
  "Rules:\n" +
  "1. Return ONLY the medicine name — nothing else. No explanation, no punctuation after the name.\n" +
  "2. If the label is blurry or partial (e.g. 'Calp'), infer the most likely full Indian medicine name (e.g. 'Calpol 500mg').\n" +
  "3. Only return names of real Indian marketed medicines (e.g. Dolo 650, Augmentin 625, Pan-D, Calpol, Telma 40).\n" +
  "4. If you cannot identify a real medicine name, return exactly: UNKNOWN\n" +
  "5. Format: [Brand Name] [Strength] — e.g. 'Dolo 650' or 'Augmentin 625mg'";

// ─── Sanitizer ─────────────────────────────────────────────────────────────────

function sanitizeMedicineName(rawText: string): string {
  let s = rawText.trim();

  // Strip markdown / code fences
  s = s.replace(/```[\s\S]*?```/g, "").replace(/`/g, "").trim();

  // Strip leading bullets/numbers
  s = s.replace(/^[\s\-*•\d.]+/, "").trim();

  // Extract from JSON-like output if model wraps it
  const jsonMatch =
    s.match(/"(?:medicine_name|name)"\s*:\s*"([^"]+)"/i) ??
    s.match(/(?:medicine_name|name)\s*:\s*"([^"]+)"/i);
  if (jsonMatch?.[1]) s = jsonMatch[1];

  // Strip surrounding quotes
  s = s.replace(/^["']/, "").replace(/["']$/, "");

  // Take only the first line
  s = s.split(/\r?\n/)[0]?.trim() ?? "";

  // Keep characters valid in medicine names
  s = s.replace(/[^\w\s\-().+/]/g, "").trim();
  s = s.replace(/\s+/g, " ");

  // Reject if empty or "UNKNOWN"
  if (!s || s.toUpperCase() === "UNKNOWN" || s.length < 2) return "";

  // Max 60 chars
  return s.slice(0, 60);
}

// ─── Export ────────────────────────────────────────────────────────────────────

/**
 * Reads the medicine name from a base64-encoded photo using Groq Vision.
 * Returns the medicine name string, or "" if identification fails.
 */
export async function identifyMedicine(
  base64: string,
  mimeType: string = "image/jpeg"
): Promise<string> {
  const apiKey = process.env.EXPO_PUBLIC_GROQ_API_KEY;
  if (!apiKey) {
    // Vision is non-critical — return empty string so the app doesn't crash
    console.warn("[VitalAlly] EXPO_PUBLIC_GROQ_API_KEY missing — camera scan disabled.");
    return "";
  }

  try {
    const dataUrl = `data:${mimeType};base64,${base64}`;

    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_VISION_MODEL,
        messages: [
          { role: "system", content: VISION_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Read this medicine label and tell me the medicine name.",
              },
              {
                type: "image_url",
                image_url: { url: dataUrl },
              },
            ],
          },
        ],
        temperature: 0.1,   // deterministic for OCR
        max_tokens: 60,     // medicine name is short
        stream: false,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn("[VitalAlly] Vision API error:", err);
      return "";
    }

    const data = await response.json() as {
      choices: Array<{ message: { content: string } }>;
    };

    const raw = data.choices?.[0]?.message?.content ?? "";
    const name = sanitizeMedicineName(raw);

    // Common OCR fix: "Calp" → "Calpol"
    if (/\bcalp\b/i.test(name) && !/calpol/i.test(name)) {
      return name.replace(/\bcalp\b/gi, "Calpol");
    }

    return name;
  } catch (err) {
    console.warn("[VitalAlly] Vision scan failed:", err);
    return "";
  }
}
