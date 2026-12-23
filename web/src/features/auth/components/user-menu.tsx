import { LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { PreferenceItems } from "@/components/layout/preferences";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";

import { useSession, useSignOut } from "../lib/session";

/** The account behind one round button: who is signed in, language, theme, sign out. */
export function UserMenu() {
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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("account", { name: user.name })}
        className="grid size-11 place-items-center rounded-full bg-fun-pink type-h3 text-on-fun transition-[scale] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none active:scale-[0.97] motion-reduce:transition-none"
      >
        {user.name.trim().charAt(0).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-3 py-2">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
        <DropdownMenuSeparator />
        <PreferenceItems />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={leave} disabled={signOut.isPending}>
          <LogOutIcon aria-hidden="true" />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
