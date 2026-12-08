export const courses = {
  web: {
    id: "web",
    code: "FS",
    name: "Full Stack Web",
    description: "Bangun aplikasi web dari antarmuka yang digunakan pengunjung hingga logika dan penyimpanan datanya.",
  },
  ai: {
    id: "ai",
    code: "AI",
    name: "Data Science dan AI",
    description: "Olah data, cari pola, dan kenali cara kerja model kecerdasan buatan lewat latihan praktis.",
  },
} as const;

export const upcomingCourse = {
  id: "cyber",
  code: "CY",
  name: "Cyber Security",
  description: "Pelajari dasar keamanan digital dan cara melindungi akun, jaringan, serta sistem.",
  status: "Coming soon",
} as const;

export type Course = keyof typeof courses;
export type CourseSeat = (typeof courses)[Course] & { capacity: number; remaining: number };

export function courseHref(course: Course) {
  return "/daftar/" + courses[course].code.toLowerCase();
}
