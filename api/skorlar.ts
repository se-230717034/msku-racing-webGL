import { isConfigured } from "./_skor/redis.js";
import { board, overLimit, parseEntry, save } from "./_skor/scores.js";

// Site girişindeki tablo okur, oyun (public/game) yazar.
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const failed = (error: unknown) => {
  console.error(error);
  return reply({ hata: "Skor kaydına şu an ulaşılamıyor." }, 503);
};

export async function GET() {
  if (!isConfigured()) return reply({ hata: "Veritabanı bağlı değil." }, 503);
  try {
    return reply({ liste: await board() }, 200, { "Cache-Control": "public, max-age=0, s-maxage=5" });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request) {
  if (!isConfigured()) return reply({ hata: "Veritabanı bağlı değil." }, 503);
  const text = await request.text();
  let entry = null;
  try {
    entry = text.length <= 2000 ? parseEntry(JSON.parse(text)) : null;
  } catch {
    // Bozuk istek aşağıda reddedilir.
  }
  if (!entry) return reply({ hata: "İsim ya da süre hatalı." }, 400);
  try {
    if (await overLimit(request, "kayit", 60, 60)) return reply({ hata: "Çok fazla istek geldi." }, 429);
    await save(entry);
    return reply({ tamam: true });
  } catch (error) {
    return failed(error);
  }
}
