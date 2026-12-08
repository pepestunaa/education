import { adminKeyHash } from "./admin-key";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function json(value: unknown, status = 200) {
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

export async function authorizeAdmin(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const key = /^Bearer ([^\s]{1,512})$/i.exec(authorization)?.[1];
  if (key) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
    if (hex === adminKeyHash) return;
  }
  throw new ApiError(401, "Masukkan kunci akses pengurus yang valid.");
}

export async function bodyObject(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Gunakan formulir pendaftaran untuk mengirim data.");
  }
  const body = await request.json().catch(() => null);
  if (!body || Array.isArray(body) || typeof body !== "object") throw new ApiError(400, "Data yang dikirim belum lengkap.");
  return body as Record<string, unknown>;
}
