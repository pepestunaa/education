export type Course = "web" | "ai";

export const courseNames: Record<Course, string> = {
  web: "Full Stack Web",
  ai: "Data Science dan AI",
};

export const courseCodes: Record<Course, string> = { web: "FS", ai: "AI" };

export function courseHref(course: Course) {
  return "/daftar/" + courseCodes[course].toLowerCase();
}

export const courseDetails: Record<Course, string> = {
  web: "Bangun aplikasi web dari antarmuka yang digunakan pengunjung hingga logika dan penyimpanan datanya.",
  ai: "Olah data, cari pola, dan kenali cara kerja model kecerdasan buatan lewat latihan praktis.",
};
