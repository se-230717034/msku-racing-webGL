import { createHash } from "node:crypto";
import { run } from "./redis.js";

// msku:sure  sıralı küme: oyuncu -> en iyi süre (ms)
// msku:ad, msku:tur, msku:ilk, msku:son: oyuncu -> yazdığı isim, tur sayısı, ilk ve son oyun zamanı
const TIMES = "msku:sure";
const [NAMES, LAPS, FIRST, LAST] = ["msku:ad", "msku:tur", "msku:ilk", "msku:son"];
const FIELDS = [NAMES, LAPS, FIRST, LAST];
const BOARD_SIZE = 10;
const MIN_LAP_MS = 15_000; // oyun da bundan kısa turu saymaz
const MAX_LAP_MS = 3_600_000;

type LapEntry = { name: string; ms: number };

const toKey = (name: string) => name.trim().toLocaleLowerCase("tr");
const now = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Istanbul" }).slice(0, 16);

export function maskName(name: string) {
  const letters = Array.from(name.trim());
  return letters.length > 1 ? `${letters[0]}***${letters[letters.length - 1]}` : `${letters[0] ?? ""}***`;
}

export function parseEntry(body: { ad?: unknown; ms?: unknown } | null): LapEntry | null {
  const name = typeof body?.ad === "string" ? body.ad.replace(/[\p{Cc}\p{Cf}]/gu, "").trim() : "";
  const ms = body?.ms;
  const validTime = typeof ms === "number" && Number.isInteger(ms) && ms >= MIN_LAP_MS && ms <= MAX_LAP_MS;
  return name && name.length <= 18 && validTime ? { name, ms } : null;
}

export async function board() {
  const flat = (await run(["ZRANGE", TIMES, "0", String(BOARD_SIZE - 1), "WITHSCORES"]))[0] as string[];
  if (!flat.length) return [];
  const keys = flat.filter((_, index) => index % 2 === 0);
  const names = (await run(["HMGET", NAMES, ...keys]))[0] as (string | null)[];
  return keys.map((key, index) => ({ ad: maskName(names[index] ?? key), ms: Number(flat[index * 2 + 1]) }));
}

export async function save({ name, ms }: LapEntry) {
  const key = toKey(name);
  await run(
    ["HSETNX", NAMES, key, name],
    ["HSETNX", FIRST, key, now()],
    ["HSET", LAST, key, now()],
    ["HINCRBY", LAPS, key, "1"],
    ["ZADD", TIMES, "LT", String(ms), key], // yalnız daha iyi süre yazılır
  );
}

export async function players() {
  const results = (await run(["ZRANGE", TIMES, "0", "-1", "WITHSCORES"], ...FIELDS.map((field) => ["HGETALL", field]))) as string[][];
  const [best, names, laps, first, last] = results.map((flat) => {
    const map = new Map<string, string>();
    for (let index = 0; index < flat.length; index += 2) map.set(flat[index], flat[index + 1]);
    return map;
  });
  return [...names].map(([key, ad]) => ({ ad, ms: Number(best.get(key) ?? 0), tur: Number(laps.get(key) ?? 0), ilk: first.get(key), son: last.get(key) }));
}

export async function remove(name: string) {
  const key = toKey(name);
  const [, removed] = await run(["ZREM", TIMES, key], ...FIELDS.map((field) => ["HDEL", field, key]));
  return removed as number;
}

// Aynı bağlantıdan gelen istekleri sınırlar. Adres açık yazılmaz, sayaç süresi dolunca silinir.
const limitKey = (request: Request, scope: string) => {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "bilinmiyor";
  return `msku:sinir:${scope}:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
};

export async function overLimit(request: Request, scope: string, limit: number, seconds: number) {
  const key = limitKey(request, scope);
  const [, count] = await run(["SET", key, "0", "EX", String(seconds), "NX"], ["INCR", key]);
  return Number(count) > limit;
}

export async function failedLogins(request: Request) {
  const [count] = await run(["GET", limitKey(request, "sifre")]);
  return Number(count ?? 0);
}
