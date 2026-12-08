import { env } from "cloudflare:workers";
import { adminKeyHash } from "./admin-key";

type Course = "web" | "ai";
type Row = Record<string, unknown>;

const fields = "id, member_id AS memberId, name, contact, course";
const openQuery = "SELECT COALESCE((SELECT is_open FROM registration_settings WHERE id = 1), 1) AS is_open";
const seatsQuery = "SELECT id, capacity, remaining FROM class_seats ORDER BY capacity DESC";
const byUser = `SELECT ${fields} FROM registrations WHERE user_id = ?`;
const available = "(SELECT remaining FROM class_seats WHERE id = ?1) > 0";

class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" } });
}

export function endpoint(action: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await action(request);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      return json({ error: "Data pendaftaran belum bisa diakses. Coba lagi sebentar." }, 503);
    }
  };
}

function userId(request: Request) {
  return request.headers.get("oai-authenticated-user-id")?.trim() || null;
}

async function authorizeAdmin(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const key = /^Bearer ([^\s]{1,512})$/i.exec(authorization)?.[1];
  if (key) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
    if (hex === adminKeyHash) return;
  }
  throw new ApiError(401, "Masukkan kunci akses pengurus yang valid.");
}

async function bodyObject(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Gunakan formulir pendaftaran untuk mengirim data.");
  }
  const body = await request.json().catch(() => null);
  if (!body || Array.isArray(body) || typeof body !== "object") throw new ApiError(400, "Data yang dikirim belum lengkap.");
  return body as Record<string, unknown>;
}

function courseValue(value: unknown): Course {
  if (value !== "web" && value !== "ai") throw new ApiError(400, "Pilih kelas Web/FS atau DS/AI.");
  return value;
}

function parseRegistration(body: Record<string, unknown>) {
  const course = courseValue(body.course);
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 100 || /[\u0000-\u001f]/.test(name)) throw new ApiError(400, "Isi nama lengkap sepanjang 2–100 karakter.");
  const memberId = typeof body.memberId === "string" ? body.memberId.normalize("NFKC").trim().replace(/[ ./\-]/g, "").toUpperCase() : "";
  if (!/^(?=.*\d)[A-Z0-9]{4,32}$/.test(memberId)) throw new ApiError(400, "Periksa NIM. Gunakan 4–32 karakter dan sertakan angka.");
  let contact = typeof body.contact === "string" ? body.contact.trim().replace(/[ ()\-]/g, "") : "";
  if (contact.startsWith("08")) contact = "+62" + contact.slice(1);
  if (contact.startsWith("62")) contact = "+" + contact;
  if (!/^\+[1-9]\d{7,14}$/.test(contact)) throw new ApiError(400, "Isi nomor WhatsApp aktif dengan awalan 08 atau kode negara, misalnya +62.");
  return { name, memberId, contact, course };
}

function closed() {
  return new ApiError(409, "Pendaftaran sudah ditutup.");
}

function full() {
  return new ApiError(409, "Kuota kelas sudah penuh. Pilih kelas lain yang masih tersedia.");
}

function isOpen(result: D1Result<Row>) {
  return result.results[0]?.is_open === 1;
}

export const classOverview = endpoint(async request => {
  const db = env.DB;
  const actor = userId(request);
  const queries = [db.prepare(seatsQuery), db.prepare(openQuery)];
  if (actor) queries.push(db.prepare(byUser).bind(actor));
  const [seats, settings, mine] = await db.batch<Row>(queries);
  return json({ classes: seats.results, open: isOpen(settings), signedIn: Boolean(actor), registration: mine?.results[0] ?? null });
});

export const createRegistration = endpoint(async request => {
  const actor = userId(request);
  if (!actor) throw new ApiError(401, "Masuk terlebih dahulu untuk mengonfirmasi kelas.");
  const { name, memberId, contact, course } = parseRegistration(await bodyObject(request));
  const db = env.DB;
  // The eligibility test and write are a single SQL statement. The snapshot
  // returned by the batch also resolves retries of a previously confirmed seat.
  const insert = db.prepare(`
    INSERT INTO registrations (course, id, user_id, member_id, name, contact)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (${openQuery}) = 1 AND ${available}
    ON CONFLICT DO NOTHING
  `).bind(course, crypto.randomUUID(), actor, memberId, name, contact);
  const [write, mine, settings, seats] = await db.batch<Row>([
    insert, db.prepare(byUser).bind(actor), db.prepare(openQuery),
    db.prepare("SELECT remaining FROM class_seats WHERE id = ?").bind(course),
  ]);
  const registration = mine.results[0];
  if (registration) {
    if (registration.course !== course || registration.memberId !== memberId) throw new ApiError(409, "Akunmu sudah memiliki pendaftaran. Hubungi pengurus untuk mengubahnya.");
    return json({ registration }, write.meta.changes === 1 ? 201 : 200);
  }
  if (!isOpen(settings)) throw closed();
  if (seats.results[0]?.remaining === 0) throw full();
  throw new ApiError(409, "Pendaftaran dengan NIM tersebut sudah ada. Hubungi pengurus untuk memeriksa datanya.");
});

export const adminOverview = endpoint(async request => {
  await authorizeAdmin(request);
  const db = env.DB;
  const [seats, list, settings] = await db.batch<Row>([
    db.prepare(seatsQuery), db.prepare(`SELECT ${fields} FROM registrations ORDER BY created_at, id`), db.prepare(openQuery),
  ]);
  return json({ classes: seats.results, registrations: list.results, open: isOpen(settings) });
});

function registrationId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f\d-]{36}$/i.test(value)) throw new ApiError(400, "Pilih peserta dari daftar pendaftaran.");
  return value;
}

export const adminUpdate = endpoint(async request => {
  await authorizeAdmin(request);
  const body = await bodyObject(request);
  const db = env.DB;
  if (typeof body.open === "boolean" && Object.keys(body).length === 1) {
    await db.prepare("INSERT INTO registration_settings (id, is_open) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET is_open = excluded.is_open").bind(Number(body.open)).run();
    return json({ open: body.open });
  }
  const id = registrationId(body.id);
  const course = courseValue(body.course);
  const [, settings, target] = await db.batch<Row>([
    db.prepare(`UPDATE registrations SET course = ?1 WHERE id = ?2 AND (${openQuery}) = 1 AND (course = ?1 OR ${available})`).bind(course, id),
    db.prepare(openQuery), db.prepare(`SELECT ${fields} FROM registrations WHERE id = ?`).bind(id),
  ]);
  if (!isOpen(settings)) throw closed();
  const registration = target.results[0];
  if (!registration) throw new ApiError(404, "Pendaftaran tidak ditemukan. Muat ulang rekap peserta.");
  if (registration.course !== course) throw full();
  return json({ registration });
});

export const adminCancel = endpoint(async request => {
  await authorizeAdmin(request);
  const id = registrationId((await bodyObject(request)).id);
  const db = env.DB;
  const [removed, settings] = await db.batch<Row>([
    db.prepare(`DELETE FROM registrations WHERE id = ? AND (${openQuery}) = 1`).bind(id), db.prepare(openQuery),
  ]);
  if (!isOpen(settings)) throw closed();
  if (!removed.meta.changes) throw new ApiError(404, "Pendaftaran sudah tidak tercatat. Muat ulang rekap peserta.");
  return json({ removed: true });
});
