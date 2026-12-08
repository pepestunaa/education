import { env } from "cloudflare:workers";
import { adminKeyHash } from "@/lib/admin-key";
import { ApiError, bodyObject, endpoint, json } from "@/lib/http";
import { normalizeMemberId } from "@/lib/members";

export const POST = endpoint(async request => {
  const key = /^Bearer ([^\s]{1,512})$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!key) throw new ApiError(401, "Penyiapan pengurus pertama memerlukan otorisasi.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== adminKeyHash) throw new ApiError(401, "Otorisasi penyiapan tidak valid.");

  const memberId = normalizeMemberId((await bodyObject(request)).memberId);
  if (!memberId) throw new ApiError(400, "Masukkan NIM anggota MCC yang akan menjadi pengurus pertama.");
  // Only the first activation uses the legacy setup key. The regular permission
  // update requires an active staff account and cannot remove the acting staff member.
  const activated = await env.DB.prepare(`
    UPDATE mcc_members SET is_staff = 1 WHERE member_id = ?
      AND NOT EXISTS (SELECT 1 FROM mcc_members WHERE is_staff = 1)
    RETURNING is_staff
  `).bind(memberId).first();
  if (!activated) throw new ApiError(409, "Pengurus pertama sudah ditetapkan atau NIM belum terdaftar.");
  return json({ isStaff: true });
});
