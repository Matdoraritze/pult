import { getCurrentUser } from "@/lib/auth";
import { AppHeader } from "@/components/app/AppHeader";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const user = (await getCurrentUser())!;
  return (
    <div className="min-h-dvh bg-paper">
      <AppHeader user={{ name: user.name, email: user.email }} />
      {children}
    </div>
  );
}
