export type Course = "web" | "ai";

export const courseNames: Record<Course, string> = {
  web: "Pengembangan Web Full Stack",
  ai: "Data Science dan AI",
};

export const courseDetails: Record<Course, string> = {
  web: "Bangun aplikasi web dari antarmuka yang digunakan pengunjung hingga logika dan penyimpanan datanya.",
  ai: "Olah data, cari pola, dan kenali cara kerja model kecerdasan buatan lewat latihan praktis.",
};
