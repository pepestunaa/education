import { env } from "cloudflare:workers";
import { ApiError, authorizeAdmin, bodyObject, endpoint, json } from "./http";

type Member = { memberId: string; name: string };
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

export async function getMember(request: Request): Promise<Member | null> {
  const tokenHash = await sessionHash(request);
  if (!tokenHash) return null;
  return env.DB.prepare(`
    SELECT members.member_id AS memberId, members.name
    FROM mcc_member_sessions AS sessions
    JOIN mcc_members AS members ON members.member_id = sessions.member_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > unixepoch()
  `).bind(tokenHash).first<Member>();
}

export const signIn = endpoint(async request => {
  const body = await bodyObject(request);
  const memberId = normalizeMemberId(body.memberId);
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const invalid = () => new ApiError(401, "NIM atau kode akses belum cocok. Periksa kembali atau hubungi pengurus MCC.");
  if (!memberId || !/^[A-Za-z0-9_-]{22}$/.test(code)) throw invalid();
  const token = randomToken(32);
  const tokenHash = await hash(token);
  const db = env.DB;
  const [, membership] = await db.batch<Member>([
    db.prepare(`
      INSERT INTO mcc_member_sessions (token_hash, member_id, expires_at)
      SELECT ?, member_id, unixepoch() + ? FROM mcc_members WHERE member_id = ? AND code_hash = ?
    `).bind(tokenHash, sessionSeconds, memberId, await hash(code)),
    db.prepare(`
      SELECT m.member_id AS memberId, m.name FROM mcc_members AS m
      JOIN mcc_member_sessions AS s ON s.member_id = m.member_id WHERE s.token_hash = ?
    `).bind(tokenHash),
    db.prepare("DELETE FROM mcc_member_sessions WHERE expires_at <= unixepoch()"),
  ]);
  const member = membership.results[0];
  if (!member) throw invalid();
  const response = json({ member });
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
  const { results } = await env.DB.prepare("SELECT member_id AS memberId, name FROM mcc_members ORDER BY member_id").all<Member>();
  return json({ members: results });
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
  const codes = members.map(member => ({ ...member, code: randomToken(16) }));
  const records = await Promise.all(codes.map(async ({ memberId, name, code }) => ({ memberId, name, digest: await hash(code) })));

  // RETURNING identifies the rows this transaction actually created, including during overlapping imports.
  const db = env.DB;
  const [inserted, changed] = await db.batch<{ memberId: string }>([
    db.prepare(`
      INSERT INTO mcc_members(member_id, name, code_hash)
      SELECT value ->> '$.memberId', value ->> '$.name', value ->> '$.digest' FROM json_each(?) WHERE 1
      ON CONFLICT(member_id) DO NOTHING RETURNING member_id AS memberId
    `).bind(JSON.stringify(records)),
    db.prepare(`
      UPDATE mcc_members SET name = incoming.name
      FROM (SELECT value ->> '$.memberId' AS member_id, value ->> '$.name' AS name FROM json_each(?)) AS incoming
      WHERE mcc_members.member_id = incoming.member_id AND mcc_members.name <> incoming.name
      RETURNING member_id AS memberId
    `).bind(JSON.stringify(members)),
  ]);
  const newIds = new Set(inserted.results.map(row => row.memberId));
  return json({ added: newIds.size, updated: changed.results.length, codes: codes.filter(row => newIds.has(row.memberId)) });
});

export const rotateCode = endpoint(async request => {
  await authorizeAdmin(request);
  const memberId = normalizeMemberId((await bodyObject(request)).memberId);
  if (!memberId) throw new ApiError(400, "Pilih NIM anggota yang terdaftar.");
  const code = randomToken(16);
  const db = env.DB;
  const [updated] = await db.batch<Member>([
    db.prepare("UPDATE mcc_members SET code_hash = ? WHERE member_id = ? RETURNING member_id AS memberId, name")
      .bind(await hash(code), memberId),
    db.prepare("DELETE FROM mcc_member_sessions WHERE member_id = ?").bind(memberId),
  ]);
  if (!updated.results[0]) throw new ApiError(404, "Anggota tidak ditemukan.");
  return json({ ...updated.results[0], code });
});
