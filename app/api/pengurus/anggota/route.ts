import { changeStaffPermission, importMembers, listMembers } from "@/lib/members";

export const dynamic = "force-dynamic";
export const GET = listMembers;
export const POST = importMembers;
export const PATCH = changeStaffPermission;
