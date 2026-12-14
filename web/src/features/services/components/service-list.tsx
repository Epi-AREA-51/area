import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2Icon,
  LinkIcon,
  RefreshCwIcon,
  ServerCrashIcon,
  UnplugIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { z } from "zod";

import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SERVICE_ICONS } from "@/features/builder/lib/service-icons";
import { ApiError } from "@/lib/api/error";
import { cn } from "@/lib/utils";

import {
  useAuthorize,
  useConnections,
  useDisconnect,
  useSaveWebhook,
  type ServiceConnection,
  type ServiceId,
} from "../lib/api";

const SERVICE_IDS = ["github", "gmail", "discord"] as const satisfies readonly ServiceId[];

function isServiceId(value: string | null): value is ServiceId {
  return (SERVICE_IDS as readonly (string | null)[]).includes(value);
}

/** The services a user connects so that their workflows can act for them (#14). */
export function ServiceList() {
  const t = useTranslations("services");
  const connections = useConnections();
  const [webhookFor, setWebhookFor] = useState<ServiceId | null>(null);
  const [disconnecting, setDisconnecting] = useState<ServiceId | null>(null);
  useReturnFromProvider();

  if (connections.isPending) {
    return (
      <div aria-busy="true" className="grid gap-4 md:grid-cols-3">
        <output className="sr-only">{t("loading")}</output>
        {SERVICE_IDS.map((service) => (
          <Skeleton key={service} className="h-52" />
        ))}
      </div>
    );
  }

  if (connections.isError) {
    return (
      <EmptyState
        icon={ServerCrashIcon}
        title={t("error.title")}
        description={t("error.text")}
        actions={
          <Button variant="outline" onClick={() => void connections.refetch()}>
            <RefreshCwIcon aria-hidden="true" />
            {t("error.retry")}
          </Button>
        }
      />
    );
  }

  return (
    <>
      <ul className="grid gap-4 md:grid-cols-3">
        {connections.data.map((connection) => (
          <ServiceCard
            key={connection.service}
            connection={connection}
            onWebhook={() => setWebhookFor(connection.service)}
            onDisconnect={() => setDisconnecting(connection.service)}
          />
        ))}
      </ul>
      <WebhookDialog service={webhookFor} onClose={() => setWebhookFor(null)} />
      <DisconnectDialog service={disconnecting} onClose={() => setDisconnecting(null)} />
    </>
  );
}

/** The provider sent the user back here: say how it went, once, then clean the address. */
function useReturnFromProvider() {
  const t = useTranslations("services");
  const name = useTranslations("builder.services");
  const [searchParams, setSearchParams] = useSearchParams();
  const connected = searchParams.get("connected");
  const failed = searchParams.get("connection_error");

  useEffect(() => {
    if (isServiceId(failed)) toast.error(t("returned.failed", { service: name(failed) }));
    else if (isServiceId(connected))
      toast.success(t("returned.connected", { service: name(connected) }));
    if (connected !== null || failed !== null) {
      setSearchParams(
        (params) => {
          params.delete("connected");
          params.delete("connection_error");
          return params;
        },
        { replace: true },
      );
    }
  }, [connected, failed, name, setSearchParams, t]);
}

function ServiceCard({
  connection,
  onWebhook,
  onDisconnect,
}: {
  connection: ServiceConnection;
  onWebhook: () => void;
  onDisconnect: () => void;
}) {
  const t = useTranslations("services");
  const name = useTranslations("builder.services");
  const format = useFormatter();
  const locale = useLocale();
  const authorize = useAuthorize();
  const { service, connected, available, connectedAt } = connection;
  const Icon = SERVICE_ICONS[service];
  const titleId = `service-${service}`;

  function connect() {
    if (connection.method === "webhook") {
      onWebhook();
      return;
    }
    authorize.mutate(
      { service, returnTo: `/${locale}/services?connected=${service}` },
      { onError: () => toast.error(t("returned.failed", { service: name(service) })) },
    );
  }

  return (
    <li
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-4 rounded-lg border bg-card p-5",
        connected && "border-l-4 border-l-kind-reaction",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <Status connection={connection} />
      </div>
      <div className="space-y-1.5">
        <h2 id={titleId} className="text-lg font-semibold">
          {name(service)}
        </h2>
        <p className="text-sm text-muted-foreground">{t(`about.${service}`)}</p>
      </div>
      <div className="mt-auto space-y-2">
        {connected && connectedAt && (
          <p className="text-xs text-muted-foreground">
            {t("connectedOn", {
              date: format.dateTime(new Date(connectedAt), { dateStyle: "medium" }),
            })}
          </p>
        )}
        {!available && <p className="text-xs text-muted-foreground">{t("unavailable")}</p>}
        {connected ? (
          <div className="flex flex-wrap gap-2">
            {connection.method === "webhook" && (
              <Button variant="outline" size="sm" onClick={onWebhook}>
                {t("changeWebhook")}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onDisconnect}>
              <UnplugIcon aria-hidden="true" />
              {t("disconnect")}
            </Button>
          </div>
        ) : (
          <Button onClick={connect} disabled={!available || authorize.isPending}>
            <LinkIcon aria-hidden="true" />
            {t("connect", { service: name(service) })}
          </Button>
        )}
      </div>
    </li>
  );
}

function Status({ connection }: { connection: ServiceConnection }) {
  const t = useTranslations("services.status");
  if (connection.connected) {
    return (
      <span className="flex items-center gap-1.5 text-sm font-medium">
        <CheckCircle2Icon aria-hidden="true" className="size-4 text-kind-reaction" />
        {t("connected")}
      </span>
    );
  }
  return (
    <span className="text-sm text-muted-foreground">
      {connection.available ? t("notConnected") : t("unavailable")}
    </span>
  );
}

const WEBHOOK = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const webhookSchema = z.object({
  webhookUrl: z.string().trim().regex(WEBHOOK, { error: "invalid" }),
});
type WebhookValues = z.infer<typeof webhookSchema>;

function WebhookDialog({ service, onClose }: { service: ServiceId | null; onClose: () => void }) {
  const t = useTranslations("services.webhook");
  const save = useSaveWebhook();
  const form = useForm<WebhookValues>({
    resolver: zodResolver(webhookSchema),
    defaultValues: { webhookUrl: "" },
  });

  function close() {
    form.reset();
    onClose();
  }

  async function onSubmit(values: WebhookValues) {
    if (!service) return;
    try {
      await save.mutateAsync({ service, webhookUrl: values.webhookUrl });
      toast.success(t("saved"));
      close();
    } catch (error) {
      const refused = error instanceof ApiError && error.status === 400;
      form.setError(
        "webhookUrl",
        { message: refused ? "invalid" : "failed" },
        { shouldFocus: true },
      );
    }
  }

  return (
    <Dialog open={service !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <FormField
              control={form.control}
              name="webhookUrl"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("label")}</FormLabel>
                  <FormControl>
                    <Input
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="https://discord.com/api/webhooks/…"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>{t("help")}</FormDescription>
                  <FormMessage>
                    {fieldState.error?.message === "failed"
                      ? t("failed")
                      : fieldState.error && t("invalid")}
                  </FormMessage>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {t("save")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function DisconnectDialog({
  service,
  onClose,
}: {
  service: ServiceId | null;
  onClose: () => void;
}) {
  const t = useTranslations("services.disconnectDialog");
  const name = useTranslations("builder.services");
  const disconnect = useDisconnect();
  const label = service ? name(service) : "";

  function confirm() {
    if (!service) return;
    disconnect.mutate(service, {
      onSuccess: () => {
        toast.success(t("done", { service: label }));
        onClose();
      },
      onError: () => toast.error(t("failed", { service: label })),
    });
  }

  return (
    <Dialog open={service !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("title", { service: label })}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button variant="destructive" disabled={disconnect.isPending} onClick={confirm}>
            <UnplugIcon aria-hidden="true" />
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
