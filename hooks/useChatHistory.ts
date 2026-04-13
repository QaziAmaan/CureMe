/**
 * useChatHistory — Supabase-backed persistence
 *
 * All conversation and message data is stored in Supabase tables:
 *   - conversations (id, title, created_at, updated_at)
 *   - messages      (id, conversation_id, role, content, created_at)
 *
 * The hook API surface (return shape) is unchanged from the dev-bypass
 * version, so index.tsx and history.tsx work without modification.
 */

import { useCallback, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

// ─── Row types ──────────────────────────────────────────────────────────────────

export type ConversationRow = {
  id: string;
  title: string;
  created_at: string;
  updated_at?: string | null;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender: "user" | "assistant" | "ai";
  content: string;
  created_at: string;
};

// ─── Hook ───────────────────────────────────────────────────────────────────────

export function useChatHistory() {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Fetch all conversations (newest first) ──────────────────────────────────

  const fetchConversations = useCallback(async () => {
    setLoadingConversations(true);
    setError(null);
    try {
      const { data, error: sbError } = await supabase
        .from("conversations")
        .select("*")
        .order("created_at", { ascending: false });

      if (sbError) throw sbError;
      const rows = (data ?? []) as ConversationRow[];
      setConversations(rows);
      return rows;
    } catch (err: any) {
      const msg = err?.message ?? String(err);
      console.error("[useChatHistory] fetchConversations:", msg);
      setError(msg);
      return conversations; // return stale data so UI doesn't break
    } finally {
      setLoadingConversations(false);
    }
  }, [conversations]);

  // ── Create a new conversation ───────────────────────────────────────────────

  const createConversation = useCallback(
    async (title: string): Promise<ConversationRow> => {
      const { data, error: sbError } = await supabase
        .from("conversations")
        .insert({ title })
        .select()
        .single();

      if (sbError || !data) {
        console.error("[useChatHistory] createConversation:", sbError?.message);
        throw sbError ?? new Error("Failed to create conversation");
      }

      const row = data as ConversationRow;
      // Optimistically prepend to local state so History tab updates instantly
      setConversations((prev) => [row, ...prev]);
      return row;
    },
    []
  );

  // ── Rename a conversation ───────────────────────────────────────────────────

  const renameConversation = useCallback(
    async (id: string, newTitle: string): Promise<ConversationRow> => {
      const { data, error: sbError } = await supabase
        .from("conversations")
        .update({ title: newTitle, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (sbError || !data) {
        console.error("[useChatHistory] renameConversation:", sbError?.message);
        throw sbError ?? new Error("Failed to rename conversation");
      }

      const row = data as ConversationRow;
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? row : c))
      );
      return row;
    },
    []
  );

  // ── Delete a conversation (cascades to messages via Supabase FK) ────────────

  const deleteConversation = useCallback(
    async (id: string): Promise<boolean> => {
      // Delete messages first (in case there's no cascade policy)
      await supabase.from("messages").delete().eq("conversation_id", id);

      const { error: sbError } = await supabase
        .from("conversations")
        .delete()
        .eq("id", id);

      if (sbError) {
        console.error("[useChatHistory] deleteConversation:", sbError.message);
        throw sbError;
      }

      setConversations((prev) => prev.filter((c) => c.id !== id));
      return true;
    },
    []
  );

  // ── Fetch messages for a conversation ───────────────────────────────────────

  const fetchMessages = useCallback(
    async (conversationId: string): Promise<MessageRow[]> => {
      setLoadingMessages(true);
      try {
        const { data, error: sbError } = await supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true });

        if (sbError) throw sbError;
        return (data ?? []) as MessageRow[];
      } catch (err: any) {
        console.error("[useChatHistory] fetchMessages:", err?.message);
        return [];
      } finally {
        setLoadingMessages(false);
      }
    },
    []
  );

  // ── Add a message (fire-and-forget safe — caller uses .catch(() => {})) ─────

  const addMessage = useCallback(
    async (
      conversationId: string,
      sender: "user" | "assistant" | "ai",
      content: string
    ): Promise<MessageRow> => {
      const { data, error: sbError } = await supabase
        .from("messages")
        .insert({ conversation_id: conversationId, sender, content })
        .select()
        .single();

      if (sbError || !data) {
        console.error("[useChatHistory] addMessage:", sbError?.message);
        throw sbError ?? new Error("Failed to add message");
      }

      // Also bump updated_at on the conversation (non-blocking)
      (async () => {
        try {
          await supabase
            .from("conversations")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", conversationId);
        } catch {
          // Silently ignore — non-critical side-effect
        }
      })();

      return data as MessageRow;
    },
    []
  );

  // ── Return ──────────────────────────────────────────────────────────────────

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
