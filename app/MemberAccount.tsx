"use client";

import { useState } from "react";
import type { Course } from "@/lib/courses";
import type { TimeSlot } from "@/lib/schedule";

type Member = { memberId: string; name: string };
export type CampusMember = Member & { photoUrl: string | null; isStaff: boolean };
export type Registration = Member & { id: string; course: Course; contact: string; availability: TimeSlot[]; confirmedAt: string | null };
export type Catalog = {
  classes: { id: Course; capacity: number; remaining: number }[];
  member: CampusMember | null;
  registration: Registration | null;
  open: boolean;
  demo?: boolean;
};

export async function readCatalog(): Promise<Catalog> {
  const response = await fetch("/api/kelas", { cache: "no-store" });
  if (!response.ok) throw new Error("Data kelas belum bisa dimuat. Coba muat ulang.");
  return response.json() as Promise<Catalog>;
}

export function CampusProfile({ member }: { member: CampusMember }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  return <div className="mcc-profile" aria-label="Profil anggota">
    {member.photoUrl && failedPhoto !== member.photoUrl
      ? <img src={member.photoUrl} alt="" width={44} height={44} referrerPolicy="no-referrer" onError={() => setFailedPhoto(member.photoUrl)}/>
      : <span className="mcc-profile-initial" aria-hidden="true">{Array.from(member.name)[0]}</span>}
    <div><strong>{member.name}</strong><small>NIM {member.memberId}</small></div>
  </div>;
}
