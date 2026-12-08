import { notFound } from "next/navigation";
import Enrollment from "./Enrollment";
import { courses } from "@/lib/courses";

export default async function EnrollmentPage({ params }: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = await params;
  const course = Object.values(courses).find(item => item.code.toLowerCase() === kode);
  if (!course) notFound();

  return <Enrollment course={course.id}/>;
}
