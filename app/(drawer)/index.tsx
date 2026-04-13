/**
 * app/(drawer)/index.tsx — Chat Screen
 *
 * Live internet-search powered chat. getMedicalFeedback() now returns
 * a plain Markdown string (grounding mode), so there is no JSON parsing here.
 *
 * Adapted for the Gemini-style drawer sidebar:
 *   - Hamburger (☰) button opens the drawer
 *   - "+" button starts a new chat
 *   - Reacts to activeConversationId & newChatSignal from DrawerContext
 *
 * All Groq logic, Buy Now links, camera/scan, and ChatInterface
 * styles are 100% preserved from the original.
 */

import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getMedicalFeedback } from "@/services/geminiService";
import { identifyMedicine } from "@/services/visionService";
import { useChatHistory, type MessageRow } from "@/hooks/useChatHistory";
import {
  Theme,
  UserBubble,
  AssistantBubble,
  ThinkingBubble,
  InputGroup,
} from "@/components/ChatInterface";

import { useDrawer } from "@/app/(drawer)/_layout";

// ─── Types ──────────────────────────────────────────────────────────────────────

type Role = "user" | "assistant";

type ChatMessage =
  | { id: string; role: Role; kind: "message"; text: string }
  | { id: string; role: "assistant"; kind: "thinking" };

// ─── Helpers ────────────────────────────────────────────────────────────────────

function uid(): string {
  return `${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function mapRowsToChatMessages(rows: MessageRow[]): ChatMessage[] {
  return rows.map((r) => ({
    id: r.id,
    role: r.sender === "user" ? "user" : "assistant",
    kind: "message",
    text: r.content,
  }));
}

/** Generate a title for a conversation from the first user message. */
function makeTitle(source: "scan" | "manual", firstText: string): string {
  const t = firstText.trim().slice(0, 50);
  return source === "scan" ? `Scan: ${t}` : t || "Chat";
}

/** Fallback text when the AI is completely unreachable. */
function offlineFallback(query: string): string {
  return [
    `**${query}** — Could not reach the live database.`,
    "",
    "Check your internet connection and try again, or search directly:",
    `- [1mg](https://www.1mg.com/search/all?name=${encodeURIComponent(query)})`,
    `- [Apollo Pharmacy](https://www.apollopharmacy.in/search-medicines/${encodeURIComponent(query.replace(/\s+/g, "-"))})`,
  ].join("\n");
}

// ─── Welcome message ────────────────────────────────────────────────────────────

const WELCOME: ChatMessage = {
  id: "welcome_0",
  role: "assistant",
  kind: "message",
  text: "Namaste! I'm **VitalAlly** — your live Indian medicine database.\n\nI search the internet in real-time for current prices, dosages, and availability on 1mg & Apollo Pharmacy.\n\n📌 Just type a medicine name or describe a symptom.",
};

const EMPTY_SESSION: ChatMessage = {
  id: "empty_session_0",
  role: "assistant",
  kind: "message",
  text: "No messages in this session.\n\nType a medicine name or symptom below to get started!",
};

// ─── Screen ─────────────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const {
    activeConversationId,
    setActiveConversationId,
    openDrawer,
    onNewChat,
    newChatSignal,
    loadSignal,
  } = useDrawer();

  const { createConversation, fetchMessages, addMessage } = useChatHistory();

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanFailed, setScanFailed] = useState(false);
  const [cameraPermissionRequested, setCameraPermissionRequested] =
    useState(false);
  const [cameraPermissionGranted, setCameraPermissionGranted] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);

  const listRef = useRef<FlatList<ChatMessage> | null>(null);

  // Auto-scroll to bottom whenever messages change
  useEffect(() => {
    const t = setTimeout(
      () => listRef.current?.scrollToEnd({ animated: true }),
      60
    );
    return () => clearTimeout(t);
  }, [messages.length, busy]);

  // ── React to drawer context: load conversation or reset ─────────────────────

  // When activeConversationId changes from sidebar
  useEffect(() => {
    if (activeConversationId === null) return; // handled by newChatSignal
    setConversationId(activeConversationId);
    setInput("");
    setScanFailed(false);
    (async () => {
      const rows = await fetchMessages(activeConversationId);
      if (rows.length > 0) {
        setMessages(mapRowsToChatMessages(rows));
      } else {
        // History item exists but has no messages
        setMessages([EMPTY_SESSION]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId, loadSignal]);

  // When "New Chat" is triggered from sidebar or header
  useEffect(() => {
    if (newChatSignal === 0) return; // skip initial mount
    setConversationId(null);
    setMessages([WELCOME]);
    setInput("");
    setScanFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newChatSignal]);

  // ── Conversation management ──────────────────────────────────────────────────

  async function ensureConvId(source: "scan" | "manual", firstText: string) {
    if (conversationId) return conversationId;
    const conv = await createConversation(makeTitle(source, firstText));
    setConversationId(conv.id);
    setActiveConversationId(conv.id);
    return conv.id;
  }

  // ── Send logic ───────────────────────────────────────────────────────────────

  async function sendPrompt(prompt: string, source: "scan" | "manual") {
    const text = prompt.trim();
    if (!text || busy) return;

    const convId = await ensureConvId(source, text);

    const userMsg: ChatMessage = {
      id: uid(),
      role: "user",
      kind: "message",
      text,
    };
    const thinkingMsg: ChatMessage = {
      id: "thinking_" + uid(),
      role: "assistant",
      kind: "thinking",
    };

    setMessages((prev) => [...prev, userMsg, thinkingMsg]);
    setBusy(true);

    // Persist user message (non-blocking)
    addMessage(convId, "user", text).catch(() => {});

    try {
      // getMedicalFeedback now returns plain Markdown string
      const assistantText = await getMedicalFeedback(text);

      setMessages((prev) => [
        ...prev.filter((m) => m.kind !== "thinking"),
        { id: uid(), role: "assistant", kind: "message", text: assistantText },
      ]);

      addMessage(convId, "assistant", assistantText).catch(() => {});
    } catch {
      const fallback = offlineFallback(text);
      setMessages((prev) => [
        ...prev.filter((m) => m.kind !== "thinking"),
        { id: uid(), role: "assistant", kind: "message", text: fallback },
      ]);
      addMessage(convId, "assistant", fallback).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function onSend() {
    const prompt = input.trim();
    if (!prompt || busy) return;
    setInput("");
    await sendPrompt(prompt, "manual");
  }

  // ── Camera / Scan ────────────────────────────────────────────────────────────

  async function ensureCameraPermission(): Promise<boolean> {
    if (cameraPermissionRequested) return cameraPermissionGranted;
    try {
      const res = await ImagePicker.requestCameraPermissionsAsync();
      const granted = res.status === "granted";
      setCameraPermissionRequested(true);
      setCameraPermissionGranted(granted);
      return granted;
    } catch {
      setCameraPermissionRequested(true);
      setCameraPermissionGranted(false);
      return false;
    }
  }

  async function onScanPress() {
    if (busy) return;
    setScanFailed(false);

    const granted = await ensureCameraPermission();
    if (!granted) return;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        base64: true,
        allowsEditing: false,
      });
      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.base64) return;

      const readingMsg: ChatMessage = {
        id: uid(),
        role: "assistant",
        kind: "message",
        text: "🔍 Reading the medicine label...",
      };
      setMessages((prev) => [
        ...prev,
        readingMsg,
        { id: "thinking_" + uid(), role: "assistant", kind: "thinking" },
      ]);
      setBusy(true);

      let medicineName = "";
      try {
        medicineName = await identifyMedicine(
          asset.base64,
          asset.mimeType ?? "image/jpeg"
        );
      } catch {
        medicineName = "";
      }

      if (!medicineName) {
        setScanFailed(true);
        setInput("");
        setMessages((prev) => [
          ...prev.filter((m) => m.kind !== "thinking"),
          {
            id: uid(),
            role: "assistant",
            kind: "message",
            text: "Couldn't identify the medicine from the label.\nTap **Retry** to scan again, or type the name below.",
          },
        ]);
        return;
      }

      setInput(medicineName);
      setMessages((prev) => prev.filter((m) => m.kind !== "thinking"));
      await sendPrompt(medicineName, "scan");
    } catch {
      // Camera unavailable on emulator — silently ignore
    } finally {
      setBusy(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: Theme.bgDeepCharcoal }}>
      <StatusBar barStyle="light-content" backgroundColor={Theme.bgDeepCharcoal} />

      {/* Subtle navy depth layer */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: Theme.bgNavy,
          opacity: 0.45,
        }}
        pointerEvents="none"
      />

      {/* ── Responsive header bar ─────────────────────────────────────── */}
      <View style={[headerStyles.safeArea, { paddingTop: insets.top }]}>
        <View style={headerStyles.bar}>
          {/* Hamburger — 44×44 hit target */}
          <Pressable
            onPress={openDrawer}
            style={({ pressed }) => [
              headerStyles.iconBtn,
              pressed && { opacity: 0.5 },
            ]}
          >
            <FontAwesome name="bars" size={24} color={Theme.textPrimary} />
          </Pressable>

          {/* Title */}
          <Text style={headerStyles.title} numberOfLines={1}>
            VitalAlly
          </Text>

          {/* New Chat — 44×44 hit target */}
          <Pressable
            onPress={onNewChat}
            style={({ pressed }) => [
              headerStyles.iconBtn,
              headerStyles.newChatBtn,
              pressed && { opacity: 0.5 },
            ]}
          >
            <FontAwesome name="plus" size={18} color={Theme.electricBlue} />
          </Pressable>
        </View>
      </View>

      {/* ── Chat area with keyboard avoidance ───────────────────────── */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        {/* Message list — fills available space */}
        <FlatList
          ref={(r) => {
            listRef.current = r;
          }}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 8 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            if (item.kind === "thinking") return <ThinkingBubble />;
            if (item.role === "user") return <UserBubble text={item.text} />;
            return <AssistantBubble text={item.text} />;
          }}
        />

        {/* Glassmorphism input bar — always pinned above keyboard */}
        <InputGroup
          value={input}
          onChangeText={setInput}
          onSend={onSend}
          onScan={onScanPress}
          busy={busy}
          scanFailed={scanFailed}
          placeholder="Search any medicine or symptom..."
        />
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Header Styles ──────────────────────────────────────────────────────────────

const headerStyles = StyleSheet.create({
  /** Outer wrapper: absorbs the safe-area inset as top padding */
  safeArea: {
    width: "100%",
    backgroundColor: Theme.bgDeepCharcoal,
    borderBottomWidth: 1,
    borderBottomColor: Theme.tabBarBorder,
  },
  /** Inner row: fixed 60px content height */
  bar: {
    height: 60,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  /** 44×44 touch target (Apple/Material standard for thumbs) */
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  newChatBtn: {
    backgroundColor: "rgba(37,99,235,0.12)",
    borderWidth: 1,
    borderColor: "rgba(37,99,235,0.25)",
  },
  title: {
    flex: 1,
    textAlign: "center",
    color: Theme.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
