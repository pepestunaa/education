import { env } from "cloudflare:workers";
import { courses, type Course, type CourseSeat } from "./courses";
import { ApiError, bodyObject, endpoint, json } from "./http";
import { authorizeAdmin, getMember } from "./members";
import { parseAvailability } from "./schedule";

type Row = Record<string, unknown>;

const fields = "id, member_id AS memberId, name, contact, course, availability, confirmed_at AS confirmedAt";
const openQuery = "SELECT COALESCE((SELECT is_open FROM registration_settings WHERE id = 1), 1) AS is_open";
const seatsQuery = "SELECT id, capacity, remaining FROM class_seats ORDER BY capacity DESC";
const byMember = `SELECT ${fields} FROM registrations WHERE member_id = ?`;
const available = "(SELECT remaining FROM class_seats WHERE id = ?1) > 0";

function unpack(row?: Row) {
  return row ? { ...row, availability: JSON.parse(String(row.availability || "[]")) } : null;
}

function courseValue(value: unknown): Course {
  if (value !== "web" && value !== "ai") throw new ApiError(400, "Pilih salah satu kelas yang tersedia.");
  return value;
}

function parseRegistration(body: Record<string, unknown>) {
  const course = courseValue(body.course);
  const availability = parseAvailability(body.availability);
  if (!availability) throw new ApiError(400, "Isi minimal satu pilihan hari dan rentang jam yang valid (WIB).");
  if (body.committed !== true || body.attendanceAcknowledged !== true) throw new ApiError(400, "Konfirmasikan komitmen kehadiran dan pencatatan presensi.");
  let contact = typeof body.contact === "string" ? body.contact.trim().replace(/[ ()\-]/g, "") : "";
  if (contact.startsWith("08")) contact = "+62" + contact.slice(1);
  if (contact.startsWith("62")) contact = "+" + contact;
  if (!/^\+[1-9]\d{7,14}$/.test(contact)) throw new ApiError(400, "Isi nomor WhatsApp aktif dengan awalan 08 atau kode negara, misalnya +62.");
  return { availability: JSON.stringify(availability), contact, course };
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

function packClasses(seats: Row[]): CourseSeat[] {
  return seats.map(({ id, capacity, remaining }) => ({
    ...courses[courseValue(id)],
    capacity: Number(capacity),
    remaining: Number(remaining),
  }));
}

export const classOverview = endpoint(async request => {
  const db = env.DB;
  const member = await getMember(request);
  const queries = [db.prepare(seatsQuery), db.prepare(openQuery)];
  if (member) queries.push(db.prepare(byMember).bind(member.memberId));
  const [seats, settings, mine] = await db.batch<Row>(queries);
  return json({ classes: packClasses(seats.results), open: isOpen(settings), member, registration: unpack(mine?.results[0]) });
});

export const createRegistration = endpoint(async request => {
  const member = await getMember(request);
  if (!member) throw new ApiError(401, "Masuk terlebih dahulu untuk mengonfirmasi kelas.");
  const { name, memberId } = member;
  const { availability, contact, course } = parseRegistration(await bodyObject(request));
  const db = env.DB;
  // The eligibility test and write are a single SQL statement. The snapshot
  // returned by the batch also resolves retries of a previously confirmed seat.
  const insert = db.prepare(`
    INSERT INTO registrations (course, id, user_id, member_id, name, contact, availability, confirmed_at)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, CURRENT_TIMESTAMP WHERE (${openQuery}) = 1 AND ${available}
    ON CONFLICT DO NOTHING
  `).bind(course, crypto.randomUUID(), `mcc:${memberId}`, memberId, name, contact, availability);
  const [write, mine, settings, seats] = await db.batch<Row>([
    insert, db.prepare(byMember).bind(memberId), db.prepare(openQuery),
    db.prepare("SELECT remaining FROM class_seats WHERE id = ?").bind(course),
  ]);
  const registration = mine.results[0];
  if (registration) {
    if (registration.course !== course || registration.memberId !== memberId) throw new ApiError(409, "Akunmu sudah memiliki pendaftaran. Hubungi pengurus untuk mengubahnya.");
    return json({ registration: unpack(registration) }, write.meta.changes === 1 ? 201 : 200);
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
  return json({ classes: packClasses(seats.results), registrations: list.results.map(unpack), open: isOpen(settings) });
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
  return json({ registration: unpack(registration) });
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

export const updatePreferences = endpoint(async request => {
  const member = await getMember(request);
  if (!member) throw new ApiError(401, "Masuk kembali dengan akun MCC.");
  const { contact, course, availability } = parseRegistration(await bodyObject(request));
  const result = await env.DB.prepare(`UPDATE registrations SET name = ?, contact = ?, availability = ?, confirmed_at = CURRENT_TIMESTAMP
    WHERE member_id = ? AND course = ? RETURNING ${fields}`).bind(member.name, contact, availability, member.memberId, course).first<Row>();
  if (!result) throw new ApiError(409, "Data kelas berubah. Periksa kembali pendaftaranmu.");
  return json({ registration: unpack(result) });
});
