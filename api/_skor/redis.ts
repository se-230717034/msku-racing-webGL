// Upstash Redis'e HTTP ile bağlanır. Adres ve anahtarı Vercel, veritabanı projeye bağlanınca kendisi ekler.
function env(...endings: string[]) {
  const key = Object.keys(process.env).find((name) => endings.some((ending) => name.endsWith(ending)) && process.env[name]);
  return key ? process.env[key] : undefined;
}

const url = () => env("KV_REST_API_URL", "REDIS_REST_URL");
const token = () => env("KV_REST_API_TOKEN", "REDIS_REST_TOKEN");

export function isConfigured() {
  return Boolean(url() && token());
}

// Komutları tek seferde ve bölünmeden (MULTI/EXEC) çalıştırır, sonuçları sırayla döndürür.
export async function run(...commands: string[][]): Promise<unknown[]> {
  const response = await fetch(`${url()?.replace(/\/$/, "")}/multi-exec`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  const body = (await response.json()) as { result?: unknown; error?: string }[] | { error?: string };
  if (!response.ok || !Array.isArray(body)) throw new Error(`Veritabanı hatası: ${Array.isArray(body) ? response.status : body.error}`);
  return body.map((item) => {
    if (item.error) throw new Error(`Veritabanı hatası: ${item.error}`);
    return item.result;
  });
}
