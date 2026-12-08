import { attendanceOverview, createMeeting, markAttendance } from "@/lib/attendance";

export const GET = attendanceOverview;
export const POST = createMeeting;
export const PATCH = markAttendance;
