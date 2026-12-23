import { createHash, timingSafeEqual } from "node:crypto";
import { isConfigured } from "./_skor/redis.js";
import { failedLogins, overLimit, players, remove } from "./_skor/scores.js";

const MIN_PASSWORD_LENGTH = 10;
const MAX_FAILED_LOGINS = 10;
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const hash = (text: string) => createHash("sha256").update(text).digest();

// Giriş uygunsa null, değilse hata yanıtı döndürür.
async function refuse(request: Request) {
  const password = process.env.YONETIM_SIFRESI ?? "";
  if (!isConfigured()) return reply({ hata: "Veritabanı bağlı değil. Bağladıktan sonra yeniden yayınla (Redeploy)." }, 503);
  if (password.length < MIN_PASSWORD_LENGTH) return reply({ hata: `YONETIM_SIFRESI ayarlanmamış ya da ${MIN_PASSWORD_LENGTH} karakterden kısa.` }, 503);
  if ((await failedLogins(request)) >= MAX_FAILED_LOGINS) return reply({ hata: "Çok fazla yanlış deneme. 15 dakika sonra tekrar dene." }, 429);
  let given = "";
  try {
    given = decodeURIComponent(request.headers.get("x-sifre") ?? "");
  } catch {
    // Bozuk başlık yanlış şifre sayılır.
  }
  if (timingSafeEqual(hash(given), hash(password))) return null;
  await overLimit(request, "sifre", MAX_FAILED_LOGINS, 900);
  return reply({ hata: "Şifre yanlış." }, 401);
}

async function guarded(request: Request, action: () => Promise<unknown>) {
  try {
    return (await refuse(request)) ?? reply(await action());
  } catch (error) {
    console.error(error);
    return reply({ hata: "Skor kaydına şu an ulaşılamıyor." }, 503);
  }
}

export function GET(request: Request) {
  return guarded(request, async () => ({ oyuncular: await players() }));
}

export function DELETE(request: Request) {
  return guarded(request, async () => ({ silinen: await remove(new URL(request.url).searchParams.get("ad") ?? "") }));
}
