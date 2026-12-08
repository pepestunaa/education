import { adminCancel, adminOverview, adminUpdate } from "@/lib/registration";

export const dynamic = "force-dynamic";
export const GET = adminOverview;
export const PATCH = adminUpdate;
export const DELETE = adminCancel;
