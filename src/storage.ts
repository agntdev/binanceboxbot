import { createRequire } from "node:module";
import type { RedisLike } from "./toolkit/session/redis.js";

export interface CodeItem {
  id: string;
  code: string;
  sourceType: "owner" | "scrape";
  sourceUrl?: string;
  amount?: string;
  currency?: string;
  expiry?: string;
  timestamp: number;
  status: "pending" | "posted" | "failed";
}

export interface ChannelPost {
  id: string;
  codeId: string;
  messageId: number;
  timestamp: number;
  success: boolean;
}

export interface ScrapeSource {
  id: string;
  url: string;
  lastChecked?: number;
  lastHash?: string;
  enabled: boolean;
}

interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

class RedisStore implements Store {
  private client: RedisLike;
  constructor(client: RedisLike) {
    this.client = client;
  }
  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }
  async set(key: string, value: string): Promise<void> {
    await this.client.set(key, value);
  }
  async del(key: string): Promise<void> {
    await this.client.del(key);
  }
}

class MemoryStore implements Store {
  private map = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: string): Promise<void> {
    this.map.set(key, value);
  }
  async del(key: string): Promise<void> {
    this.map.delete(key);
  }
}

let store: Store | null = null;

function getStore(): Store {
  if (!store) {
    const url = process.env.REDIS_URL;
    if (url) {
      const require = createRequire(import.meta.url);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ioredis: any = require("ioredis");
      const Redis = ioredis.default ?? ioredis.Redis ?? ioredis;
      const client = new Redis(url, { maxRetriesPerRequest: null, lazyConnect: false });
      store = new RedisStore(client as RedisLike);
    } else {
      store = new MemoryStore();
    }
  }
  return store;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// --- Owner ---

export async function getOwner(): Promise<number | null> {
  const raw = await getStore().get("owner:id");
  return raw ? Number(raw) : null;
}

export async function setOwner(userId: number): Promise<void> {
  await getStore().set("owner:id", String(userId));
}

// --- Channel ---

export async function getChannelId(): Promise<string | null> {
  return getStore().get("channel:id");
}

export async function setChannelId(channelId: string): Promise<void> {
  await getStore().set("channel:id", channelId);
}

// --- Codes ---

export async function saveCode(code: CodeItem): Promise<void> {
  const s = getStore();
  await s.set(`code:${code.id}`, JSON.stringify(code));
  const raw = await s.get("codes:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  if (!ids.includes(code.id)) {
    ids.push(code.id);
    await s.set("codes:index", JSON.stringify(ids));
  }
}

export async function getCode(id: string): Promise<CodeItem | null> {
  const raw = await getStore().get(`code:${id}`);
  return raw ? (JSON.parse(raw) as CodeItem) : null;
}

export async function updateCode(code: CodeItem): Promise<void> {
  await getStore().set(`code:${code.id}`, JSON.stringify(code));
}

export async function deleteCode(id: string): Promise<void> {
  const s = getStore();
  await s.del(`code:${id}`);
  const raw = await s.get("codes:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  const filtered = ids.filter((i) => i !== id);
  await s.set("codes:index", JSON.stringify(filtered));
}

export async function getAllCodes(): Promise<CodeItem[]> {
  const raw = await getStore().get("codes:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  const codes: CodeItem[] = [];
  for (const id of ids) {
    const code = await getCode(id);
    if (code) codes.push(code);
  }
  return codes;
}

export async function getPendingCodes(): Promise<CodeItem[]> {
  const all = await getAllCodes();
  return all.filter((c) => c.status === "pending");
}

export async function findCodeByString(codeStr: string): Promise<CodeItem | null> {
  const all = await getAllCodes();
  return all.find((c) => c.code === codeStr) ?? null;
}

// --- Posts ---

export async function savePost(post: ChannelPost): Promise<void> {
  const s = getStore();
  await s.set(`post:${post.id}`, JSON.stringify(post));
  const raw = await s.get("posts:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  if (!ids.includes(post.id)) {
    ids.push(post.id);
    await s.set("posts:index", JSON.stringify(ids));
  }
}

// --- Sources ---

export async function saveSource(source: ScrapeSource): Promise<void> {
  const s = getStore();
  await s.set(`source:${source.id}`, JSON.stringify(source));
  const raw = await s.get("sources:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  if (!ids.includes(source.id)) {
    ids.push(source.id);
    await s.set("sources:index", JSON.stringify(ids));
  }
}

export async function getSource(id: string): Promise<ScrapeSource | null> {
  const raw = await getStore().get(`source:${id}`);
  return raw ? (JSON.parse(raw) as ScrapeSource) : null;
}

export async function deleteSource(id: string): Promise<void> {
  const s = getStore();
  await s.del(`source:${id}`);
  const raw = await s.get("sources:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  const filtered = ids.filter((i) => i !== id);
  await s.set("sources:index", JSON.stringify(filtered));
}

export async function getAllSources(): Promise<ScrapeSource[]> {
  const raw = await getStore().get("sources:index");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  const sources: ScrapeSource[] = [];
  for (const id of ids) {
    const source = await getSource(id);
    if (source) sources.push(source);
  }
  return sources;
}

export function newId(): string {
  return generateId();
}

// Reset for test isolation
export function _resetStore(): void {
  store = null;
}
