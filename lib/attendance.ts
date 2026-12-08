import { env } from "cloudflare:workers";
import { ApiError, bodyObject, endpoint, json } from "./http";
import { authorizeAdmin } from "./members";

const meetingFields = "id, course, study_group AS studyGroup, active_week AS week, meeting_date AS date, topic";
const statuses = new Set(["hadir", "izin", "alpa"]);

export const attendanceOverview = endpoint(async request => {
  await authorizeAdmin(request);
  const [meetings, participants] = await env.DB.batch([
    env.DB.prepare(`SELECT ${meetingFields} FROM attendance_meetings ORDER BY meeting_date DESC, created_at DESC, id`),
    env.DB.prepare("SELECT meeting_id AS meetingId, registration_id AS registrationId, member_id AS memberId, name, status FROM attendance_participants ORDER BY name, member_id"),
  ]);
  return json({ meetings: meetings.results, participants: participants.results });
});

function id(value: unknown) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, "Identitas pertemuan atau peserta belum sesuai.");
  }
  return value;
}

function label(value: unknown, maximum: number) {
  if (typeof value !== "string") throw new ApiError(400, "Lengkapi nama study group dan topik pertemuan.");
  const result = value.trim();
  if (!result || result.length > maximum) throw new ApiError(400, "Periksa panjang nama study group dan topik.");
  return result;
}

function meetingDate(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = new Date(value + "T00:00:00Z");
    if (Number.isFinite(day.valueOf()) && day.toISOString().startsWith(value + "T")) return value;
  }
  throw new ApiError(400, "Pilih tanggal pertemuan yang valid.");
}

export const createMeeting = endpoint(async request => {
  await authorizeAdmin(request);
  const body = await bodyObject(request);
  const meetingId = id(body.id);
  if (body.course !== "web" && body.course !== "ai") throw new ApiError(400, "Pilih kelas pertemuan.");
  const week = body.week;
  if (typeof week !== "number" || !Number.isInteger(week) || week < 1 || week > 16) {
    throw new ApiError(400, "Pilih pekan kegiatan 1 sampai 16.");
  }
  const date = meetingDate(body.date);
  const group = label(body.studyGroup, 64);
  const topic = label(body.topic, 120);
  if (!Array.isArray(body.participants) || !body.participants.length || body.participants.length > 40) {
    throw new ApiError(400, "Pilih peserta study group yang mengikuti pertemuan ini.");
  }
  const roster = Array.from(new Set(body.participants.map(id)));
  const members = JSON.stringify(roster);
  const db = env.DB;
  // Validate and snapshot the selected course roster within one transaction.
  const [created, , existing] = await db.batch([
    db.prepare(`INSERT INTO attendance_meetings (id, course, study_group, active_week, meeting_date, topic)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (
        SELECT COUNT(*) FROM registrations WHERE course = ?2 AND id IN (SELECT value FROM json_each(?7))
      ) = ?8 ON CONFLICT(id) DO NOTHING`).bind(meetingId, body.course, group, week, date, topic, members, roster.length),
    db.prepare(`INSERT INTO attendance_participants (meeting_id, registration_id, member_id, name)
      SELECT ?1, r.id, r.member_id, r.name FROM registrations r
      JOIN attendance_meetings m ON m.id = ?1 AND m.course = r.course
      WHERE r.id IN (SELECT value FROM json_each(?2))
        AND NOT EXISTS (SELECT 1 FROM attendance_participants WHERE meeting_id = ?1)`).bind(meetingId, members),
    db.prepare("SELECT id FROM attendance_meetings WHERE id = ?").bind(meetingId),
  ]);
  if (!existing.results.length) throw new ApiError(409, "Daftar peserta kelas berubah. Muat ulang data dan periksa pilihanmu.");
  return json({ id: meetingId }, created.meta.changes ? 201 : 200);
});

function mark(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value === "string" && statuses.has(value)) return value;
  throw new ApiError(400, "Pilih status presensi yang tersedia.");
}

export const markAttendance = endpoint(async request => {
  await authorizeAdmin(request);
  const body = await bodyObject(request);
  const meetingId = id(body.meetingId), registrationId = id(body.registrationId);
  const status = mark(body.status), previous = mark(body.previous);
  const write = await env.DB.prepare(`UPDATE attendance_participants SET status = ?1
    WHERE meeting_id = ?2 AND registration_id = ?3 AND (status IS ?4 OR status IS ?1)`)
    .bind(status, meetingId, registrationId, previous).run();
  if (!write.meta.changes) throw new ApiError(409, "Presensi sudah berubah atau peserta tidak terdaftar pada pertemuan ini. Muat ulang presensi.");
  return json({ status });
});
