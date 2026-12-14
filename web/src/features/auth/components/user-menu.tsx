import { LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { useSession, useSignOut } from "../lib/session";

/** Who is signed in, and the button to sign out. */
export function UserMenu({ variant = "default" }: { variant?: "default" | "sidebar" }) {
  const t = useTranslations("auth");
  const { data: user } = useSession();
  const signOut = useSignOut();
  const router = useRouter();

  if (!user) return null;

  function leave() {
    signOut.mutate(undefined, {
      onSuccess: () => {
        toast.success(t("signedOut"));
        void router.replace("/login");
      },
      onError: () => toast.error(t("errors.unreachable")),
    });
  }

  const sidebar = variant === "sidebar";
  return (
    <div className={cn("flex min-w-0 items-center gap-2", sidebar && "px-2")}>
      <div className={cn("min-w-0 flex-1 text-sm", !sidebar && "hidden sm:block")}>
        <p className="truncate font-medium">{user.name}</p>
        <p
          className={cn(
            "truncate text-xs",
            sidebar ? "text-sidebar-foreground/70" : "text-muted-foreground",
          )}
        >
          {user.email}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={leave}
        disabled={signOut.isPending}
        aria-label={t("signOut")}
        title={t("signOut")}
        className={cn(
          sidebar &&
            "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        )}
      >
        <LogOutIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
