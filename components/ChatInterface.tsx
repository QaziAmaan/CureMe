/**
 * VitalAlly Design System — ChatInterface.tsx
 *
 * Provides design tokens + reusable UI primitives for the chat screen:
 *   - Theme constants (colours, gradients, radii, shadows)
 *   - Surface          — glassmorphism card container
 *   - UserBubble       — Electric Blue user message
 *   - AssistantBubble  — Slate Grey AI message with border-glow
 *   - ThinkingBubble   — animated skeleton loader
 *   - InputGroup       — pinned bottom input bar
 */

import React, { useEffect, useRef } from "react";
import {
  Animated,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import FontAwesome from "@expo/vector-icons/FontAwesome";

// ─── Theme Tokens ──────────────────────────────────────────────────────────────

export const Theme = {
  // Backgrounds
  bgDeepCharcoal: "#0D0F14",
  bgNavy: "#0F172A",
  bgCard: "rgba(255,255,255,0.04)",
  bgCardBorder: "rgba(255,255,255,0.08)",

  // Bubbles
  electricBlue: "#2563EB",
  electricBlueGlow: "rgba(37,99,235,0.35)",
  slateGrey: "#1E2433",
  slateGreyBorder: "rgba(99,125,175,0.30)",
  slateGreyGlow: "rgba(99,125,175,0.15)",

  // Typography
  textPrimary: "#F1F5F9",
  textSecondary: "#94A3B8",
  textMuted: "#64748B",
  textUser: "#FFFFFF",

  // UI
  tabBarBg: "#0D0F14",
  tabBarBorder: "rgba(255,255,255,0.07)",
  inputBg: "rgba(255,255,255,0.06)",
  inputBorder: "rgba(255,255,255,0.12)",
  sendActive: "#2563EB",
  sendInactive: "#1E3A5F",
  scanBg: "rgba(37,99,235,0.12)",

  // Radius
  radiusBubble: 20,
  radiusInput: 26,
  radiusCard: 16,
} as const;

// ─── Surface (Glassmorphism container) ─────────────────────────────────────────

interface SurfaceProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

export function Surface({ children, style }: SurfaceProps) {
  return (
    <View style={[styles.surface, style]}>
      {children}
    </View>
  );
}

// ─── Rich Text (bold ** markers) ───────────────────────────────────────────────

/**
 * Renders a string that may contain:
 *   - **bold** markers
 *   - [link text](https://url) markdown links
 */
export function RichText({
  text,
  color = Theme.textPrimary,
  style,
}: {
  text: string;
  color?: string;
  style?: object;
}) {
  // Split on both **bold** and [text](url) patterns
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);

  return (
    <Text style={{ color, fontSize: 15, lineHeight: 22 }}>
      {parts.map((part, idx) => {
        // Bold
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <Text key={idx} style={[{ fontWeight: "700" }, style]}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        // Markdown link [label](url)
        const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
        if (linkMatch) {
          const [, label, url] = linkMatch;
          return (
            <Text
              key={idx}
              style={[{ color: Theme.electricBlue, textDecorationLine: "underline" }, style]}
              onPress={() => Linking.openURL(url).catch(() => {})}
            >
              {label}
            </Text>
          );
        }
        // Plain text
        return (
          <Text key={idx} style={[{ color }, style]}>
            {part}
          </Text>
        );
      })}
    </Text>
  );
}

// ─── User Bubble ───────────────────────────────────────────────────────────────

export function UserBubble({ text }: { text: string }) {
  return (
    <View style={styles.userBubbleRow}>
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{text}</Text>
      </View>
    </View>
  );
}

// ─── Structured Block Parser ───────────────────────────────────────────────────

/**
 * Splits AI output into structured medicine blocks (delimited by ---)
 * and plain text segments. Returns an array of tokens.
 */
type TextToken = { kind: "text"; content: string };
type BlockToken = {
  kind: "block";
  fields: { key: string; value: string }[];
};
type Token = TextToken | BlockToken;

const BLOCK_KEYS = [
  "Condition",
  "Condition Analysis",
  "Home Remedies",
  "When to Worry",
  "Name",
  "Generic",
  "Category",
  "Dosage",
  "Price",
  "Live Price",   // legacy key support
  "Buy Now",
];

function parseStructuredBlocks(text: string): Token[] {
  // Split on --- dividers
  const segments = text.split(/\n---+\n?/g);
  const tokens: Token[] = [];

  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;

    // Check if this segment contains at least 2 known structured keys
    const keyCount = BLOCK_KEYS.filter((k) =>
      new RegExp(`\\*\\*${k}\\*\\*\\s*:`).test(trimmed)
    ).length;

    if (keyCount >= 2) {
      // Parse as a structured block
      const fields: { key: string; value: string }[] = [];
      const lines = trimmed.split("\n");
      let currentKey = "";
      let currentValue = "";

      for (const line of lines) {
        const match = line.match(/^\*\*([^*]+)\*\*\s*:\s*(.*)/);
        if (match) {
          if (currentKey) fields.push({ key: currentKey, value: currentValue.trim() });
          currentKey = match[1].trim();
          currentValue = match[2].trim();
        } else if (currentKey) {
          currentValue += " " + line.trim();
        }
      }
      if (currentKey) fields.push({ key: currentKey, value: currentValue.trim() });

      if (fields.length > 0) {
        tokens.push({ kind: "block", fields });
        continue;
      }
    }

    tokens.push({ kind: "text", content: trimmed });
  }

  return tokens;
}

// ─── Medical Card (structured block renderer) ──────────────────────────────────

const FIELD_COLORS: Record<string, string> = {
  "Condition": "#F1F5F9",
  "Condition Analysis": "#94A3B8",
  "Home Remedies": "#34D399",
  "When to Worry": "#F87171",
  "Name": "#F1F5F9",
  "Generic": "#94A3B8",
  "Category": "#60A5FA",
  "Dosage": "#34D399",
  "Price": "#FBBF24",
  "Live Price": "#FBBF24",
  "Buy Now": "#2563EB",
};

const FIELD_LABEL_BG: Record<string, string> = {
  "Condition": "rgba(37,99,235,0.15)",
  "Condition Analysis": "transparent",
  "Home Remedies": "rgba(52,211,153,0.10)",
  "When to Worry": "rgba(248,113,113,0.10)",
  "Name": "rgba(37,99,235,0.12)",
  "Generic": "transparent",
  "Category": "rgba(96,165,250,0.10)",
  "Dosage": "rgba(52,211,153,0.10)",
  "Price": "rgba(251,191,36,0.12)",
  "Live Price": "rgba(251,191,36,0.12)",
  "Buy Now": "transparent",
};

/** Detect if a block is a diagnosis block (has Home Remedies OR When to Worry). */
function isDiagnosisBlock(fields: { key: string }[]): boolean {
  return fields.some((f) => f.key === "Home Remedies" || f.key === "When to Worry" || f.key === "Condition");
}

/** Renders bullet lines (lines starting with •) as individual Text elements. */
function BulletList({ text, color }: { text: string; color: string }) {
  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <View style={{ gap: 4 }}>
      {lines.map((line, idx) => (
        <View key={idx} style={{ flexDirection: "row", gap: 6 }}>
          <Text style={{ color, fontSize: 13, lineHeight: 19 }}>
            {line.startsWith("•") ? "" : "• "}
          </Text>
          <Text style={{ flex: 1, color, fontSize: 13, lineHeight: 19 }}>
            {line.replace(/^[•\-]\s*/, "")}
          </Text>
        </View>
      ))}
    </View>
  );
}

function MedicalCardBlock({ fields }: { fields: { key: string; value: string }[] }) {
  const isDiagnosis = isDiagnosisBlock(fields);
  const cardBg = isDiagnosis ? "#0D1F1A" : "#131929";
  const cardBorder = isDiagnosis
    ? "rgba(52,211,153,0.20)"
    : "rgba(99,125,175,0.25)";

  return (
    <View style={[cardStyles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
      {fields.map(({ key, value }, idx) => {
        const isCondition = key === "Condition";
        const isConditionAnalysis = key === "Condition Analysis";
        const isBuyNow = key === "Buy Now";
        const isHomeRemedies = key === "Home Remedies";
        const isWhenToWorry = key === "When to Worry";
        const isFirst = idx === 0;
        const valueColor = FIELD_COLORS[key] ?? Theme.textPrimary;
        const labelBg = FIELD_LABEL_BG[key] ?? "transparent";
        const isBulletField = isHomeRemedies || isWhenToWorry;

        return (
          <View
            key={key}
            style={[
              cardStyles.fieldRow,
              isFirst && {
                marginBottom: 10,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: isDiagnosis
                  ? "rgba(52,211,153,0.12)"
                  : "rgba(255,255,255,0.06)",
              },
            ]}
          >
            {/* Label pill */}
            {!isConditionAnalysis && (
              <View style={[cardStyles.labelPill, { backgroundColor: labelBg }]}>
                <Text style={[
                  cardStyles.labelText,
                  isCondition && { color: "#60A5FA", fontSize: 12 },
                  isHomeRemedies && { color: "#34D399" },
                  isWhenToWorry && { color: "#F87171" },
                ]}>
                  {key.toUpperCase()}
                </Text>
              </View>
            )}

            {/* Value */}
            {isBuyNow ? (
              <RichText text={value} color={valueColor} style={{ fontSize: 14 }} />
            ) : isConditionAnalysis ? (
              <Text style={cardStyles.conditionText}>{value}</Text>
            ) : isCondition ? (
              <Text style={{ color: "#F1F5F9", fontSize: 16, fontWeight: "700" }}>{value}</Text>
            ) : isBulletField ? (
              <BulletList text={value} color={valueColor} />
            ) : (
              <Text style={[cardStyles.valueText, { color: valueColor }]}>{value}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function MedicalCard({ text }: { text: string }) {
  const tokens = parseStructuredBlocks(text);
  const hasBlocks = tokens.some((t) => t.kind === "block");

  if (!hasBlocks) {
    // Plain message (greeting, offline fallback, etc.)
    return (
      <View style={styles.assistantBubbleRow}>
        <View style={styles.avatarDot}>
          <Text style={{ fontSize: 10 }}>💊</Text>
        </View>
        <View style={styles.assistantBubble}>
          <RichText text={text} color={Theme.textPrimary} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.assistantBubbleRow, { alignItems: "flex-start" }]}>
      <View style={[styles.avatarDot, { marginTop: 6 }]}>
        <Text style={{ fontSize: 10 }}>💊</Text>
      </View>
      <View style={{ flex: 1 }}>
        {tokens.map((token, idx) =>
          token.kind === "block" ? (
            <MedicalCardBlock key={idx} fields={token.fields} />
          ) : (
            <View key={idx} style={{ marginBottom: 8, paddingHorizontal: 4 }}>
              <RichText text={token.content} color={Theme.textSecondary} style={{ fontSize: 13 }} />
            </View>
          )
        )}
      </View>
    </View>
  );
}

// ─── Assistant Bubble (kept for simple / fallback messages) ────────────────────

export function AssistantBubble({ text }: { text: string }) {
  return <MedicalCard text={text} />;
}

// ─── Thinking Bubble (skeleton) ─────────────────────────────────────────────────

export function ThinkingBubble() {
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.4,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <View style={styles.assistantBubbleRow}>
      <View style={styles.avatarDot}>
        <Text style={{ fontSize: 10 }}>💊</Text>
      </View>
      <View style={[styles.assistantBubble, { paddingVertical: 16, minWidth: 200 }]}>
        <Animated.View style={{ opacity: pulse }}>
          <View style={styles.skeletonLine} />
          <View style={[styles.skeletonLine, { width: "65%", marginTop: 9 }]} />
          <View style={[styles.skeletonLine, { width: "80%", marginTop: 9 }]} />
          <View style={[styles.skeletonLine, { width: "50%", marginTop: 9 }]} />
        </Animated.View>
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 12, gap: 6 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: Theme.electricBlue }} />
          <Text style={styles.thinkingLabel}>Searching live data...</Text>
        </View>
      </View>
    </View>
  );
}

// ─── Input Group ───────────────────────────────────────────────────────────────

interface InputGroupProps {
  value: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
  onScan: () => void;
  busy: boolean;
  scanFailed: boolean;
  placeholder?: string;
  inputProps?: TextInputProps;
}

export function InputGroup({
  value,
  onChangeText,
  onSend,
  onScan,
  busy,
  scanFailed,
  placeholder = "Ask about a medicine...",
  inputProps,
}: InputGroupProps) {
  const canSend = value.trim().length > 0 && !busy;

  return (
    <View style={styles.inputGroupWrapper}>
      <View style={styles.inputGroupInner}>
        {/* Camera scan button */}
        <Pressable
          onPress={onScan}
          disabled={busy}
          style={[styles.iconBtn, { backgroundColor: Theme.scanBg }]}
        >
          <FontAwesome
            name="camera"
            size={17}
            color={busy ? Theme.textMuted : Theme.electricBlue}
          />
        </Pressable>

        {/* Text input */}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Theme.textMuted}
          editable={!busy}
          multiline
          maxLength={800}
          style={styles.textInput}
          {...inputProps}
        />

        {/* Retry / Send */}
        {scanFailed ? (
          <Pressable
            onPress={onScan}
            disabled={busy}
            style={[styles.sendBtn, { backgroundColor: Theme.electricBlue, opacity: busy ? 0.6 : 1 }]}
          >
            <Text style={styles.sendBtnText}>Retry</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={onSend}
            disabled={!canSend}
            style={[
              styles.sendBtn,
              {
                backgroundColor: canSend ? Theme.electricBlue : Theme.sendInactive,
                opacity: canSend ? 1 : 0.7,
              },
            ]}
          >
            <FontAwesome
              name="send"
              size={15}
              color={canSend ? "#fff" : Theme.textMuted}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Surface
  surface: {
    backgroundColor: Theme.bgCard,
    borderWidth: 1,
    borderColor: Theme.bgCardBorder,
    borderRadius: Theme.radiusCard,
    overflow: "hidden",
  },

  // User bubble
  userBubbleRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginVertical: 4,
    paddingHorizontal: 12,
  },
  userBubble: {
    maxWidth: "78%",
    backgroundColor: Theme.electricBlue,
    borderRadius: Theme.radiusBubble,
    borderBottomRightRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    // glow
    ...Platform.select({
      ios: {
        shadowColor: Theme.electricBlueGlow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 1,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
    }),
  },
  userText: {
    color: Theme.textUser,
    fontSize: 15,
    lineHeight: 22,
  },

  // Assistant bubble
  assistantBubbleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginVertical: 4,
    paddingHorizontal: 12,
  },
  avatarDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(37,99,235,0.15)",
    borderWidth: 1,
    borderColor: "rgba(37,99,235,0.3)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    flexShrink: 0,
  },
  assistantBubble: {
    flex: 1,
    maxWidth: "85%",
    backgroundColor: Theme.slateGrey,
    borderRadius: Theme.radiusBubble,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: Theme.slateGreyBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
    // glow
    ...Platform.select({
      ios: {
        shadowColor: Theme.slateGreyGlow,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 1,
        shadowRadius: 10,
      },
      android: { elevation: 2 },
    }),
  },

  // Skeleton
  skeletonLine: {
    height: 10,
    width: "90%",
    backgroundColor: "rgba(148,163,184,0.15)",
    borderRadius: 6,
  },
  thinkingLabel: {
    color: Theme.textMuted,
    fontSize: 11,
    marginTop: 10,
    letterSpacing: 0.5,
  },

  // Input
  inputGroupWrapper: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.tabBarBorder,
    backgroundColor: Theme.bgDeepCharcoal,
  },
  inputGroupInner: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: Theme.inputBg,
    borderWidth: 1,
    borderColor: Theme.inputBorder,
    borderRadius: Theme.radiusInput,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  textInput: {
    flex: 1,
    color: Theme.textPrimary,
    fontSize: 15,
    maxHeight: 120,
    paddingTop: Platform.OS === "android" ? 6 : 8,
    paddingBottom: Platform.OS === "android" ? 6 : 8,
    paddingHorizontal: 4,
  },
  sendBtn: {
    height: 36,
    minWidth: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
  },
});

// ─── Card Styles ───────────────────────────────────────────────────────────────

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: "#131929",
    borderWidth: 1,
    borderColor: "rgba(99,125,175,0.25)",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    marginRight: 4,
    // border glow
    ...Platform.select({
      ios: {
        shadowColor: "rgba(37,99,235,0.20)",
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 1,
        shadowRadius: 12,
      },
      android: { elevation: 3 },
    }),
  },
  fieldRow: {
    marginBottom: 8,
  },
  labelPill: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 3,
  },
  labelText: {
    fontSize: 10,
    fontWeight: "700",
    color: Theme.textMuted,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  valueText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
  },
  conditionText: {
    fontSize: 13,
    lineHeight: 19,
    color: Theme.textSecondary,
    fontStyle: "italic",
    marginBottom: 2,
  },
});
