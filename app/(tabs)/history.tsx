import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
  FlatList,
  Alert,
} from "react-native";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { router } from "expo-router";

import { useChatHistory, type ConversationRow } from "@/hooks/useChatHistory";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString();
}

export default function HistoryScreen() {
  const {
    conversations,
    loadingConversations,
    error,
    fetchConversations,
    renameConversation,
    deleteConversation,
  } = useChatHistory();

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState("");
  const [renameTarget, setRenameTarget] = useState<ConversationRow | null>(null);
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const emptyText = useMemo(() => {
    if (loadingConversations) return "";
    if (error) return error;
    return "No chat history yet.";
  }, [loadingConversations, error]);

  async function onRenameSave() {
    if (!renameTarget) return;
    const t = renameTitle.trim();
    if (!t) return;
    setBusy(true);
    try {
      await renameConversation(renameTarget.id, t);
      setRenameOpen(false);
      setRenameTarget(null);
      setRenameTitle("");
    } finally {
      setBusy(false);
    }
  }

  function openRename(conv: ConversationRow) {
    setRenameTarget(conv);
    setRenameTitle(conv.title);
    setRenameOpen(true);
  }

  function confirmDelete(conv: ConversationRow) {
    Alert.alert(
      "Delete chat?",
      "This will remove the conversation and its messages.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await deleteConversation(conv.id);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  return (
    <View className="flex-1 bg-slate-50 px-4 pt-4">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-xl font-bold text-slate-900">Chat History</Text>
        <Pressable
          onPress={fetchConversations}
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
        >
          <FontAwesome name="refresh" size={18} color="#007AFF" />
        </Pressable>
      </View>

      {loadingConversations ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text className="mt-8 text-center text-slate-500">{emptyText}</Text>
          }
          ItemSeparatorComponent={() => <View className="h-3" />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                router.push({ pathname: "/(tabs)", params: { conversationId: item.id } });
              }}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3"
            >
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-base font-semibold text-slate-900">
                    {item.title}
                  </Text>
                  <Text className="mt-1 text-xs text-slate-500">
                    {formatDate(item.updated_at ?? item.created_at)}
                  </Text>
                </View>

                <View className="flex-row items-center">
                  <Pressable
                    disabled={busy}
                    onPress={() => openRename(item)}
                    className="h-10 w-10 items-center justify-center rounded-full"
                  >
                    <FontAwesome name="edit" size={18} color="#111827" />
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => confirmDelete(item)}
                    className="h-10 w-10 items-center justify-center rounded-full"
                  >
                    <FontAwesome name="trash" size={18} color="#EF4444" />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          )}
        />
      )}

      <Modal transparent visible={renameOpen} animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-4">
            <Text className="text-lg font-bold text-slate-900">Rename chat</Text>
            <TextInput
              value={renameTitle}
              onChangeText={setRenameTitle}
              placeholder="Chat title"
              className="mt-3 rounded-xl border border-slate-200 px-3 py-3 text-base"
            />
            <View className="mt-4 flex-row justify-end">
              <Pressable
                disabled={busy}
                onPress={() => setRenameOpen(false)}
                className="mr-3 rounded-xl bg-slate-100 px-4 py-3"
              >
                <Text className="font-semibold text-slate-800">Cancel</Text>
              </Pressable>
              <Pressable
                disabled={busy || !renameTitle.trim()}
                onPress={onRenameSave}
                className="rounded-xl bg-blue-600 px-4 py-3"
                style={{ opacity: busy || !renameTitle.trim() ? 0.6 : 1 }}
              >
                <Text className="font-semibold text-white">Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

