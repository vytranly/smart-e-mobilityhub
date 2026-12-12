import { OperatorNav } from '@/components/operator/OperatorNav';

export const instant = false;

export default function OperatorSectionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:p-6">
      <div className="mx-auto max-w-7xl">
        <OperatorNav />
        {children}
      </div>
    </div>
  );
}