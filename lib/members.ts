import { env } from "cloudflare:workers";
import { ApiError, bodyObject, endpoint, json } from "./http";

import { authenticateCampus, fetchCampusPhoto } from "./campus";

type Member = { memberId: string; name: string };
type CampusMember = Member & { photoUrl: string | null; isStaff: boolean };
type StaffFlag = { isStaff: 0 | 1 };
const sessionSeconds = 14 * 24 * 60 * 60;

export function normalizeMemberId(input: unknown) {
  if (typeof input !== "string") return "";
  const canonical = input.normalize("NFKC").trim().replace(/[ ./\-]/g, "").toUpperCase();
  return /^(?=.*\d)[A-Z0-9]{4,32}$/.test(canonical) ? canonical : "";
}

function randomToken(bytes: number) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function cookiePolicy(request: Request) {
  // A separate name keeps local HTTP preview cookies out of the hosted credential namespace.
  const url = new URL(request.url);
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return local
    ? { name: "mcc_local_session", attributes: "HttpOnly; SameSite=Lax; Path=/" }
    : { name: "__Host-mcc_session", attributes: "Secure; HttpOnly; SameSite=Lax; Path=/" };
}

async function sessionHash(request: Request) {
  const prefix = cookiePolicy(request).name + "=";
  const cookie = (request.headers.get("cookie") || "").split(";").map(item => item.trim()).find(item => item.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hash(token) : null;
}

export async function getMember(request: Request): Promise<CampusMember | null> {
  const tokenHash = await sessionHash(request);
  if (!tokenHash) return null;
  const member = await env.DB.prepare(`
    SELECT members.member_id AS memberId, sessions.campus_name AS name,
      sessions.campus_photo_url AS photoUrl, members.is_staff AS isStaff
    FROM mcc_member_sessions AS sessions
    JOIN mcc_members AS members ON members.member_id = sessions.member_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > unixepoch() AND sessions.campus_name IS NOT NULL
  `).bind(tokenHash).first<Omit<CampusMember, "isStaff"> & StaffFlag>();
  return member && { ...member, isStaff: member.isStaff === 1 };
}

export async function authorizeAdmin(request: Request) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) throw new ApiError(403, "Buka portal pengurus dari situs MCC.");
  const member = await getMember(request);
  if (!member) throw new ApiError(401, "Masuk dengan akun kampus untuk membuka portal pengurus.");
  if (!member.isStaff) throw new ApiError(403, "Akun kampus ini belum mendapat akses pengurus MCC.");
  return member;
}

async function limitLogin(request: Request, username: string) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const [networkKey, accountKey] = await Promise.all([
    hash("network:" + ip), hash("login:" + ip + ":" + username.toLowerCase()),
  ]);
  const now = Math.floor(Date.now() / 1000);
  const window = now - now % 300;
  const db = env.DB;
  const count = (key: string, max: number) => db.prepare(`
    INSERT INTO campus_login_attempts (rate_key, window_start, attempts) VALUES (?, ?, 1)
    ON CONFLICT(rate_key, window_start) DO UPDATE SET attempts = attempts + 1 WHERE attempts < ?
    RETURNING attempts
  `).bind(key, window, max);
  const [network, account] = await db.batch([
    count(networkKey, 120), count(accountKey, 5),
    db.prepare("DELETE FROM campus_login_attempts WHERE window_start < ?").bind(window - 300),
  ]);
  if (!network.results.length || !account.results.length) {
    throw new ApiError(429, "Terlalu banyak percobaan masuk. Coba lagi dalam beberapa menit.");
  }
}

export const signIn = endpoint(async request => {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) throw new ApiError(403, "Buka formulir masuk dari situs MCC.");
  const body = await bodyObject(request);
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || username.length > 100 || /[\s\x00-\x1f\x7f]/.test(username) || !password || password.length > 256) {
    throw new ApiError(400, "Isi NIM dan kata sandi.");
  }
  await limitLogin(request, username);
  const profile = await authenticateCampus(username, password);
  const memberId = normalizeMemberId(profile.nim);
  if (!memberId) throw new ApiError(502, "NIM dari profil kampus tidak bisa diverifikasi.");
  const db = env.DB;
  const exists = await db.prepare("SELECT 1 FROM mcc_members WHERE member_id = ?").bind(memberId).first();
  if (!exists) throw new ApiError(403, "NIM ini belum terdata sebagai anggota MCC. Hubungi pengurus untuk memeriksa daftar anggota.");
  const photoUrl = await fetchCampusPhoto(username, password);
  const token = randomToken(32);
  const tokenHash = await hash(token);
  const previous = await sessionHash(request);
  const [write, , role] = await db.batch<StaffFlag>([
    db.prepare(`
      INSERT INTO mcc_member_sessions (token_hash, member_id, expires_at, campus_name, campus_photo_url)
      SELECT ?, member_id, unixepoch() + ?, ?, ? FROM mcc_members WHERE member_id = ?
    `).bind(tokenHash, sessionSeconds, profile.name, photoUrl, memberId),
    db.prepare("DELETE FROM mcc_member_sessions WHERE expires_at <= unixepoch() OR token_hash = ?").bind(previous),
    db.prepare("SELECT is_staff AS isStaff FROM mcc_members WHERE member_id = ?").bind(memberId),
  ]);
  if (write.meta.changes !== 1) throw new ApiError(403, "NIM ini belum terdata sebagai anggota MCC. Hubungi pengurus untuk memeriksa daftar anggota.");
  const response = json({ member: { memberId, name: profile.name, photoUrl, isStaff: role.results[0]?.isStaff === 1 } });
  const { name, attributes } = cookiePolicy(request);
  response.headers.set("Set-Cookie", name + "=" + token + "; " + attributes + "; Max-Age=" + sessionSeconds);
  return response;
});

export const signOut = endpoint(async request => {
  const tokenHash = await sessionHash(request);
  if (tokenHash) await env.DB.prepare("DELETE FROM mcc_member_sessions WHERE token_hash = ?").bind(tokenHash).run();
  const { name, attributes } = cookiePolicy(request);
  const response = json({ signedOut: true });
  response.headers.set("Set-Cookie", name + "=; " + attributes + "; Max-Age=0");
  return response;
});

export const listMembers = endpoint(async request => {
  await authorizeAdmin(request);
  const { results } = await env.DB.prepare("SELECT member_id AS memberId, name, is_staff AS isStaff FROM mcc_members ORDER BY member_id").all<Member & StaffFlag>();
  return json({ members: results.map(member => ({ ...member, isStaff: member.isStaff === 1 })) });
});

function parseImport(rows: unknown): Member[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
    throw new ApiError(400, "Impor antara 1 dan 500 anggota per berkas.");
  }
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const memberId = normalizeMemberId(row?.memberId);
    const name = typeof row?.name === "string" ? row.name.trim().replace(/\s+/g, " ") : "";
    if (!memberId || !name || name.length > 100 || /[\x00-\x1F\x7F]/.test(name)) {
      throw new ApiError(400, "Periksa NIM dan nama pada data anggota ke-" + (index + 1) + ".");
    }
    if (seen.has(memberId)) throw new ApiError(400, "Ada NIM ganda dalam berkas. Periksa NIM " + memberId + ".");
    seen.add(memberId);
    return { memberId, name };
  });
}

export const importMembers = endpoint(async request => {
  await authorizeAdmin(request);
  const members = parseImport((await bodyObject(request)).members);
  const payload = JSON.stringify(members);
  const db = env.DB;
  // Preserve existing members; the legacy code column is retained for rollback.
  const [added, updated] = await db.batch([
    db.prepare(`
      INSERT INTO mcc_members (member_id, name, code_hash)
      SELECT value ->> '$.memberId', value ->> '$.name', '' FROM json_each(?) WHERE 1
      ON CONFLICT(member_id) DO NOTHING
    `).bind(payload),
    db.prepare(`
      UPDATE mcc_members SET name = incoming.name
      FROM (SELECT value ->> '$.memberId' AS member_id, value ->> '$.name' AS name FROM json_each(?)) AS incoming
      WHERE mcc_members.member_id = incoming.member_id AND mcc_members.name <> incoming.name
    `).bind(payload),
  ]);
  return json({ added: added.meta.changes, updated: updated.meta.changes });
});

export const changeStaffPermission = endpoint(async request => {
  const actor = await authorizeAdmin(request);
  const body = await bodyObject(request);
  const memberId = normalizeMemberId(body.memberId);
  if (!memberId || typeof body.isStaff !== "boolean") throw new ApiError(400, "Pilih anggota dan izin pengurus yang sesuai.");
  if (actor.memberId === memberId) throw new ApiError(400, "Izin akses akunmu sendiri dikelola oleh pengurus lain.");
  const updated = await env.DB.prepare(`
    UPDATE mcc_members SET is_staff = ?1 WHERE member_id = ?2
      AND EXISTS (SELECT 1 FROM mcc_members WHERE member_id = ?3 AND is_staff = 1)
    RETURNING is_staff AS isStaff
  `).bind(Number(body.isStaff), memberId, actor.memberId).first<StaffFlag>();
  if (!updated) {
    await authorizeAdmin(request);
    throw new ApiError(404, "NIM tidak ditemukan di daftar anggota MCC.");
  }
  return json({ memberId, isStaff: updated.isStaff === 1 });
});
