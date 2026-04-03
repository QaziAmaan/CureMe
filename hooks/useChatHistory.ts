/**
 * useChatHistory — DEV BYPASS (local-only, in-memory mode)
 *
 * All data lives in React state. No Supabase calls are made, so the
 * "Auth session missing!" error is completely eliminated.
 *
 * To restore the Supabase-backed version when auth is working:
 *  1. Re-enable auth in lib/supabase.ts (persistSession + autoRefreshToken → true)
 *  2. Re-add the auth gate in app/_layout.tsx
 *  3. Replace this file with the original Supabase implementation.
 */

import { useCallback, useMemo, useRef, useState } from "react";

export type ConversationRow = {
  id: string;
  title: string;
  created_at: string;
  updated_at?: string | null;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

function makeId(): string {
  return `local_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function now(): string {
  return new Date().toISOString();
}

export function useChatHistory() {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [loadingConversations] = useState(false);
  const [loadingMessages] = useState(false);
  const [error] = useState<string | null>(null);

  // In-memory message store: conversationId → MessageRow[]
  const messagesStore = useRef<Record<string, MessageRow[]>>({});

  const fetchConversations = useCallback(async () => {
    // Already in state — nothing to fetch.
    return conversations;
  }, [conversations]);

  const createConversation = useCallback(async (title: string): Promise<ConversationRow> => {
    const row: ConversationRow = {
      id: makeId(),
      title,
      created_at: now(),
      updated_at: null,
    };
    messagesStore.current[row.id] = [];
    setConversations((prev) => [row, ...prev]);
    return row;
  }, []);

  const renameConversation = useCallback(async (id: string, newTitle: string): Promise<ConversationRow> => {
    let updated!: ConversationRow;
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        updated = { ...c, title: newTitle, updated_at: now() };
        return updated;
      })
    );
    return updated;
  }, []);

  const deleteConversation = useCallback(async (id: string): Promise<boolean> => {
    delete messagesStore.current[id];
    setConversations((prev) => prev.filter((c) => c.id !== id));
    return true;
  }, []);

  const fetchMessages = useCallback(async (conversationId: string): Promise<MessageRow[]> => {
    return messagesStore.current[conversationId] ?? [];
  }, []);

  const addMessage = useCallback(
    async (conversationId: string, role: MessageRow["role"], content: string): Promise<MessageRow> => {
      const row: MessageRow = {
        id: makeId(),
        conversation_id: conversationId,
        role,
        content,
        created_at: now(),
      };
      if (!messagesStore.current[conversationId]) {
        messagesStore.current[conversationId] = [];
      }
      messagesStore.current[conversationId].push(row);
      return row;
    },
    []
  );

  return useMemo(
    () => ({
      conversations,
      loadingConversations,
      loadingMessages,
      error,
      fetchConversations,
      createConversation,
      renameConversation,
      deleteConversation,
      fetchMessages,
      addMessage,
    }),
    [
      conversations,
      loadingConversations,
      loadingMessages,
      error,
      fetchConversations,
      createConversation,
      renameConversation,
      deleteConversation,
      fetchMessages,
      addMessage,
    ]
  );
}
