import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { courses, type Course, type CourseSeat } from "../../lib/courses";
import { parseAvailability, type TimeSlot } from "../../lib/schedule";

type Member = { memberId: string; name: string; photoUrl: null; isStaff: boolean };
type Registration = {
  id: string;
  memberId: string;
  name: string;
  contact: string;
  course: Course;
  availability: TimeSlot[];
  confirmedAt: string;
};

const accounts = new Map<string, Member>([
  ["900000001", { memberId: "900000001", name: "Anggota Demo", photoUrl: null, isStaff: false }],
  ["900000002", { memberId: "900000002", name: "Pengurus Demo", photoUrl: null, isStaff: true }],
]);
const nonmember = "900000003";
const demoPassword = "MccDemo123!";
const cookieName = "mcc_demo_session";
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function respond(response: ServerResponse, payload: object, status = 200) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(payload));
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown> | null> {
  const mimeType = request.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  if (mimeType !== "application/json" || Number(request.headers["content-length"]) > 8192) return null;
  try {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of request) {
      const buffer = Buffer.from(chunk);
      length += buffer.length;
      if (length > 8192) return null;
      chunks.push(buffer);
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function demoAuth(): Plugin {
  const sessions = new Map<string, Member>();
  const registrations = new Map<string, Registration>();
  const capacity: Record<Course, number> = { web: 40, ai: 20 };

  function catalog(): CourseSeat[] {
    return Object.values(courses).map(course => ({
      ...course,
      capacity: capacity[course.id],
      remaining: capacity[course.id] - [...registrations.values()].filter(row => row.course === course.id).length,
    }));
  }

  async function handle(request: IncomingMessage, response: ServerResponse, path: string) {
    const token = request.headers.cookie?.split(";")
      .map(cookie => cookie.trim()).find(cookie => cookie.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
    const member = token ? sessions.get(token) ?? null : null;
    const method = request.method;

    if (path === "/api/kelas" && method === "GET") {
      return respond(response, {
        classes: catalog(), open: true, member, demo: true,
        registration: member ? registrations.get(member.memberId) ?? null : null,
      });
    }

    if (path === "/api/anggota" && method === "DELETE") {
      if (token) sessions.delete(token);
      response.setHeader("Set-Cookie", `${cookieName}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict`);
      return respond(response, { signedOut: true });
    }

    if (path === "/api/anggota" && method === "POST") {
      const body = await readBody(request);
      const username = typeof body?.username === "string" ? body.username.trim() : "";
      const account = accounts.get(username);
      if (body?.password !== demoPassword || (!account && username !== nonmember)) {
        return respond(response, { error: "NIM atau kata sandi salah. Keanggotaan MCC belum bisa diverifikasi." }, 401);
      }
      if (!account) return respond(response, { error: "NIM belum terdata sebagai anggota MCC." }, 403);
      if (token) sessions.delete(token);
      const newToken = randomUUID();
      sessions.set(newToken, account);
      response.setHeader("Set-Cookie", `${cookieName}=${newToken}; Path=/; HttpOnly; SameSite=Strict`);
      return respond(response, { member: account });
    }

    if (path === "/api/registrations" && (method === "POST" || method === "PATCH")) {
      if (!member) return respond(response, { error: "Masuk terlebih dahulu untuk mengonfirmasi kelas." }, 401);
      const body = await readBody(request);
      const course = body?.course;
      const contact = typeof body?.contact === "string" ? body.contact.trim().replace(/[ ()-]/g, "") : "";
      const availability = parseAvailability(body?.availability);
      if ((course !== "web" && course !== "ai") || !/^(\+?[1-9]\d{7,14}|08\d{6,12})$/.test(contact) ||
        !availability || body?.committed !== true || body.attendanceAcknowledged !== true) {
        return respond(response, { error: "Periksa kelas, nomor WhatsApp, waktu luang, dan persetujuan komitmen." }, 400);
      }
      const existing = registrations.get(member.memberId);
      if ((method === "PATCH" && !existing) || (existing && existing.course !== course)) {
        return respond(response, { error: "Data kelas berubah. Periksa kembali pendaftaranmu." }, 409);
      }
      if (method === "POST" && existing) return respond(response, { registration: existing });
      const registration: Registration = {
        id: existing?.id ?? randomUUID(), memberId: member.memberId, name: member.name,
        contact, course, availability, confirmedAt: new Date().toISOString(),
      };
      registrations.set(member.memberId, registration);
      return respond(response, { registration }, method === "POST" ? 201 : 200);
    }

    if (path === "/api/pengurus" || path.startsWith("/api/pengurus/")) {
      if (!member?.isStaff) return respond(response, { error: "Portal hanya untuk pengurus MCC." }, member ? 403 : 401);
      if (method === "GET" && path === "/api/pengurus") {
        return respond(response, { classes: catalog(), registrations: [...registrations.values()], open: true });
      }
      if (method === "GET" && path === "/api/pengurus/anggota") {
        return respond(response, { members: [...accounts.values()] });
      }
      if (method === "GET" && path === "/api/pengurus/presensi") {
        return respond(response, { meetings: [], participants: [] });
      }
    }

    return respond(response, { error: "Tindakan ini tidak tersedia pada mode demo." }, 501);
  }

  return {
    name: "mcc-demo-auth",
    apply: "serve",
    enforce: "pre",
    configureServer(server) {
      server.config.logger.info("MCC demo lokal aktif");
      server.middlewares.use((request, response, next) => {
        let path: string;
        let authority: URL;
        let target: URL;
        try {
          authority = new URL(`http://${request.headers.host}`);
          target = new URL(request.url ?? "/", authority);
          path = decodeURIComponent(target.pathname).replace(/\/+$/, "");
        } catch {
          return respond(response, { error: "Alamat demo tidak valid." }, 400);
        }
        if (!loopbackHosts.has(authority.hostname) || !loopbackAddresses.has(request.socket.remoteAddress ?? "") ||
          authority.origin !== target.origin) {
          return respond(response, { error: "Mode demo hanya tersedia dari komputer ini." }, 403);
        }
        if (path !== "/api" && !path.startsWith("/api/")) return next();
        if (request.headers.origin && request.headers.origin !== target.origin) {
          return respond(response, { error: "Buka formulir dari halaman demo MCC." }, 403);
        }
        void handle(request, response, path).catch(() => {
          if (!response.writableEnded) respond(response, { error: "Mode demo belum bisa memproses permintaan ini." }, 500);
        });
      });
    },
  };
}
