"use client";

import type { ChatMessageView, ConversationSummary } from "./client-types";

type LocalRecord<T> = { id: string; data: T; savedAt: number };
const DB_NAME = "don-ai-local-v1";
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is unavailable"));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("conversations")) db.createObjectStore("conversations", { keyPath: "id" });
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "id" });
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local database"));
  });
}

async function put<T>(storeName: "conversations" | "snapshots" | "settings", record: LocalRecord<T>): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Local write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("Local write aborted"));
  });
  db.close();
}

async function get<T>(storeName: "conversations" | "snapshots" | "settings", id: string): Promise<T | null> {
  const db = await openDB();
  const record = await new Promise<LocalRecord<T> | undefined>((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result as LocalRecord<T> | undefined);
    request.onerror = () => reject(request.error ?? new Error("Local read failed"));
  });
  db.close();
  return record?.data ?? null;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    return await navigator.storage.persist();
  } catch { return false; }
}

export async function cacheConversations(items: ConversationSummary[]): Promise<void> {
  await put("conversations", { id: "all", data: items, savedAt: Date.now() });
}

export async function readCachedConversations(): Promise<ConversationSummary[]> {
  return (await get<ConversationSummary[]>("conversations", "all")) ?? [];
}

export async function cacheConversationSnapshot(id: string, data: { conversation: ConversationSummary | null; messages: ChatMessageView[] }): Promise<void> {
  await put("snapshots", { id, data, savedAt: Date.now() });
}

export async function readConversationSnapshot(id: string): Promise<{ conversation: ConversationSummary | null; messages: ChatMessageView[] } | null> {
  return await get("snapshots", id);
}

export async function cacheLocalSettings(data: Record<string, unknown>): Promise<void> {
  await put("settings", { id: "app", data, savedAt: Date.now() });
}

export async function readLocalSettings(): Promise<Record<string, unknown>> {
  return (await get<Record<string, unknown>>("settings", "app")) ?? {};
}
