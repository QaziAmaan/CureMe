import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
// databaseService removed — local DB no longer used for scan verification.

const SYSTEM_PROMPT =
  "You are a Medical Label Expert. Analyze this image of a medicine strip, label, or prescription. " +
  "If the OCR/text you infer is messy or blurry, clean it up internally and reconcile it with likely Indian medicine naming. " +
  "If you see partial brand text (e.g., 'Calp') or strength-only text (e.g., '500mg'), infer the most likely full medicine (e.g., 'Calpol 500mg') and verify it by matching against known Indian medicine names. " +
  "Only return a name that corresponds to a real Indian marketed medicine brand or generic. " +
  "1. Identify the main Brand Name (e.g., Calpol, Augmentin). " +
  "2. Identify the generic composition (e.g., Paracetamol). " +
  "3. If you see any text at all, try to match it to a known medicine. " +
  "4. Return ONLY the medicine name (brand or generic). If you cannot confidently verify it is a real Indian medicine, return an empty string.";

const MedicineNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60);

function extractStrengthSuffix(rawText: string): string {
  const s = rawText.toLowerCase();
  const m =
    s.match(/\b\d+(\.\d+)?\s*(mg|mcg|iu|g)\b/i) ||
    s.match(/\b\d+(\.\d+)?\s*(mg|mcg|iu|g)\b/i);
  if (!m) return "";
  const num = m[0].trim().replace(/\s+/g, " ");
  return num;
}

function sanitizeMedicineName(rawText: string): string {
  // Models may return quotes, bullets, or extra formatting; we reduce to the first meaningful line.
  let s = rawText.trim();
  s = s.replace(/```[a-zA-Z]*\n/g, "").replace(/```/g, "").trim();
  s = s.replace(/^\s*[-*]\s*/g, "");
  s = s.replace(/^\s*\d+\.\s*/g, "");

  // If the model accidentally returns JSON-like output, try to extract the name.
  const jsonMatch =
    s.match(/"medicine_name"\s*:\s*"([^"]+)"/i) ||
    s.match(/medicine_name\s*:\s*"([^"]+)"/i) ||
    s.match(/"name"\s*:\s*"([^"]+)"/i);
  if (jsonMatch?.[1]) s = jsonMatch[1];

  // Remove surrounding quotes like "Telma 40"
  s = s.replace(/^["']/, "").replace(/["']$/, "");
  s = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0] ?? "";

  // Keep letters/digits and common punctuation used in medicine names.
  s = s.replace(/[^\w\s\-()./+]+/g, "").trim();
  s = s.replace(/\s+/g, " ");

  // Validate.
  try {
    return MedicineNameSchema.parse(s);
  } catch {
    return "";
  }
}

/**
 * Extract the medicine name from a photo (base64-encoded image).
 * @param base64 base64 string (without data: URL prefix)
 */
export async function identifyMedicine(base64: string, mimeType: string = "image/jpeg"): Promise<string> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Missing EXPO_PUBLIC_GEMINI_API_KEY. Set it in your Expo env so Gemini calls can run."
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const result = await model.generateContent({
    systemInstruction: SYSTEM_PROMPT,
    contents: [
      {
        role: "user",
        parts: [
          { text: "Identify the medicine name from this image." },
          {
            inlineData: {
              mimeType,
              data: base64,
            },
          },
        ],
      },
    ],
    generationConfig: { responseMimeType: "text/plain" },
  });

  const text = result.response.text();
  const guess = sanitizeMedicineName(text);

  // Simple forgiveness for common OCR confusions.
  if (/calp/i.test(guess) && !/calpol/i.test(guess)) {
    return guess.replace(/calp/gi, "Calpol");
  }

  // Return the sanitized name directly — live search will resolve it.
  return guess;
}

