import { OperatorShell } from '@/components/operator/OperatorShell';

export const instant = false;

export default function OperatorSectionLayout({ children }: { children: React.ReactNode }) {
  return <OperatorShell>{children}</OperatorShell>;
}
