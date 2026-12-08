import { notFound } from "next/navigation";
import Enrollment from "./Enrollment";
import { courseCodes, type Course } from "@/lib/courses";

export default async function EnrollmentPage({ params }: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = await params;
  const course = (Object.keys(courseCodes) as Course[])
    .find(id => courseCodes[id].toLowerCase() === kode);
  if (!course) notFound();

  return <Enrollment course={course}/>;
}
