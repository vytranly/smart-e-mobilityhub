import { StudentShell } from '@/components/Student/StudentShell';

export const instant = false;

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}


