import { AppHeader } from "@/components/app/AppHeader";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <AppHeader />
      {children}
    </div>
  );
}
