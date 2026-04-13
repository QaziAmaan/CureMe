/**
 * DrawerSidebar.tsx — Gemini-style slide-out sidebar
 *
 * Professional glassmorphism sidebar with:
 *   - "+ New Chat" button with glow effect
 *   - Scrollable conversation history with fade-out long titles
 *   - Active conversation highlight
 *   - Delete with confirmation
 *   - Settings link at the bottom
 *   - Safe-area aware header
 */

import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useChatHistory, type ConversationRow } from "@/hooks/useChatHistory";
import { Theme } from "@/components/ChatInterface";

// ─── Props ──────────────────────────────────────────────────────────────────────

interface DrawerSidebarProps {
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onClose: () => void;
  visible: boolean;
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  const day = d.getDate().toString().padStart(2, "0");
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${day} ${months[d.getMonth()]}`;
}

// ─── Component ──────────────────────────────────────────────────────────────────

export default function DrawerSidebar({
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onClose,
  visible,
}: DrawerSidebarProps) {
  const insets = useSafeAreaInsets();
  const {
    conversations,
    loadingConversations,
    fetchConversations,
    deleteConversation,
  } = useChatHistory();

  useEffect(() => {
    if (visible) fetchConversations();
  }, [visible, fetchConversations]);

  function confirmDelete(conv: ConversationRow) {
    Alert.alert(
      "Delete chat?",
      "This will permanently remove the conversation and its messages.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteConversation(conv.id).catch(() => {});
            if (conv.id === activeConversationId) onNewChat();
          },
        },
      ]
    );
  }

  // Helper: group conversations into "Today", "Previous 7 Days", "Older"
  function groupConversations(convs: ConversationRow[]) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekAgo = todayStart - 6 * 86400000;

    const today: ConversationRow[] = [];
    const week: ConversationRow[] = [];
    const older: ConversationRow[] = [];

    for (const c of convs) {
      const t = new Date(c.updated_at ?? c.created_at).getTime();
      if (t >= todayStart) today.push(c);
      else if (t >= weekAgo) week.push(c);
      else older.push(c);
    }

    type Section = { label: string; data: ConversationRow[] };
    const sections: Section[] = [];
    if (today.length) sections.push({ label: "Today", data: today });
    if (week.length) sections.push({ label: "Previous 7 Days", data: week });
    if (older.length) sections.push({ label: "Older", data: older });
    return sections;
  }

  const sections = groupConversations(conversations);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={s.root}>
      {/* Gradient background layer */}
      <View style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={["#0C0E13", "#0F1420", "#111827"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.3, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {/* Glassmorphism noise overlay */}
        <View
          style={[StyleSheet.absoluteFill, {
            backgroundColor: "rgba(255,255,255,0.015)",
          }]}
        />
      </View>

      {/* ── Header ────────────────────────────────────────────────────── */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <View style={s.brand}>
          <View style={s.brandIcon}>
            <FontAwesome name="heartbeat" size={16} color={Theme.electricBlue} />
          </View>
          <Text style={s.brandText}>VitalAlly</Text>
        </View>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.5 }]}
          hitSlop={8}
        >
          <FontAwesome name="chevron-left" size={14} color={Theme.textSecondary} />
        </Pressable>
      </View>

      {/* ── "+ New Chat" button ────────────────────────────────────────── */}
      <Pressable
        onPress={onNewChat}
        style={({ pressed }) => [s.newChatBtn, pressed && s.newChatBtnPressed]}
      >
        <View style={s.newChatIconWrap}>
          <FontAwesome name="plus" size={12} color="#fff" />
        </View>
        <Text style={s.newChatText}>New Chat</Text>
      </Pressable>

      {/* ── Divider ───────────────────────────────────────────────────── */}
      <View style={s.divider} />

      {/* ── Conversation list ─────────────────────────────────────────── */}
      {loadingConversations && conversations.length === 0 ? (
        <View style={s.loadingWrap}>
          <ActivityIndicator size="small" color={Theme.electricBlue} />
          <Text style={s.loadingText}>Loading chats…</Text>
        </View>
      ) : (
        <FlatList
          data={sections}
          keyExtractor={(section) => section.label}
          style={s.list}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={s.emptyWrap}>
              <FontAwesome name="comments-o" size={28} color="rgba(255,255,255,0.12)" />
              <Text style={s.emptyText}>No conversations yet</Text>
              <Text style={s.emptyHint}>Tap "+ New Chat" to start</Text>
            </View>
          }
          renderItem={({ item: section }) => (
            <View style={s.sectionWrap}>
              <Text style={s.sectionLabel}>{section.label}</Text>
              {section.data.map((item) => {
                const isActive = item.id === activeConversationId;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onSelectConversation(item.id)}
                    style={({ pressed }) => [
                      s.convItem,
                      isActive && s.convItemActive,
                      pressed && !isActive && s.convItemPressed,
                    ]}
                  >
                    {/* Active indicator bar */}
                    {isActive && <View style={s.activeBar} />}

                    <View style={s.convBody}>
                      <Text
                        style={[s.convTitle, isActive && s.convTitleActive]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {item.title}
                      </Text>
                      <Text style={s.convDate}>
                        {formatDate(item.updated_at ?? item.created_at)}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => confirmDelete(item)}
                      hitSlop={10}
                      style={({ pressed }) => [
                        s.deleteBtn,
                        pressed && { opacity: 0.4 },
                      ]}
                    >
                      <FontAwesome name="trash-o" size={12} color="rgba(239,68,68,0.6)" />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      )}

      {/* ── Bottom ────────────────────────────────────────────────────── */}
      <View style={[s.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={s.bottomDivider} />
        <Pressable
          onPress={() => {
            onClose();
            router.push("/modal");
          }}
          style={({ pressed }) => [s.bottomBtn, pressed && { opacity: 0.6 }]}
        >
          <FontAwesome name="cog" size={14} color={Theme.textMuted} />
          <Text style={s.bottomBtnText}>Settings</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────────

const SIDEBAR_W = 290;

const s = StyleSheet.create({
  root: {
    width: SIDEBAR_W,
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: "rgba(255,255,255,0.04)",
  },

  // ── Header ──────────────────────────────────────────────────────────────
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(37,99,235,0.12)",
    borderWidth: 1,
    borderColor: "rgba(37,99,235,0.20)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: {
    color: Theme.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center",
  },

  // ── New Chat ────────────────────────────────────────────────────────────
  newChatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    backgroundColor: "rgba(37,99,235,0.10)",
    borderWidth: 1,
    borderColor: "rgba(37,99,235,0.22)",
    borderRadius: 12,
  },
  newChatBtnPressed: {
    backgroundColor: "rgba(37,99,235,0.20)",
  },
  newChatIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: Theme.electricBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  newChatText: {
    color: Theme.textPrimary,
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.2,
  },

  // ── Divider ─────────────────────────────────────────────────────────────
  divider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
    marginHorizontal: 18,
    marginTop: 14,
    marginBottom: 8,
  },

  // ── Section ─────────────────────────────────────────────────────────────
  sectionWrap: {
    marginBottom: 8,
  },
  sectionLabel: {
    color: Theme.textMuted,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    paddingHorizontal: 8,
    paddingVertical: 6,
  },

  // ── List ────────────────────────────────────────────────────────────────
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 12,
  },

  // ── Loading / Empty ─────────────────────────────────────────────────────
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    paddingTop: 48,
    gap: 10,
  },
  loadingText: {
    color: Theme.textMuted,
    fontSize: 12,
  },
  emptyWrap: {
    alignItems: "center",
    paddingTop: 40,
    gap: 8,
  },
  emptyText: {
    color: Theme.textMuted,
    fontSize: 13,
    fontWeight: "500",
  },
  emptyHint: {
    color: "rgba(100,116,139,0.6)",
    fontSize: 11,
  },

  // ── Conversation item ───────────────────────────────────────────────────
  convItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    paddingLeft: 14,
    borderRadius: 10,
    marginBottom: 1,
    position: "relative",
  },
  convItemActive: {
    backgroundColor: "rgba(37,99,235,0.10)",
  },
  convItemPressed: {
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  activeBar: {
    position: "absolute",
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 2,
    backgroundColor: Theme.electricBlue,
  },
  convBody: {
    flex: 1,
    marginRight: 4,
  },
  convTitle: {
    color: "rgba(241,245,249,0.85)",
    fontSize: 13,
    fontWeight: "400",
    lineHeight: 18,
  },
  convTitleActive: {
    color: Theme.textPrimary,
    fontWeight: "600",
  },
  convDate: {
    color: "rgba(100,116,139,0.7)",
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 0.2,
  },
  deleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.7,
  },

  // ── Bottom ──────────────────────────────────────────────────────────────
  bottom: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  bottomDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
    marginBottom: 8,
  },
  bottomBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  bottomBtnText: {
    color: Theme.textMuted,
    fontSize: 13,
    fontWeight: "500",
  },
});

export { SIDEBAR_W };
