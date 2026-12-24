import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon, RefreshCwIcon, ServerCrashIcon, UnplugIcon } from "lucide-react";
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
import { ApiError } from "@/lib/api/error";
import { useLastValue } from "@/lib/motion";

import {
  useAuthorize,
  useConnections,
  useDisconnect,
  useSaveWebhook,
  type ServiceConnection,
  type ServiceId,
} from "../lib/api";
import { Plug } from "./plug";

const SERVICE_IDS = [
  "github",
  "gmail",
  "google_calendar",
  "discord",
] as const satisfies readonly ServiceId[];

function isServiceId(value: string | null): value is ServiceId {
  return (SERVICE_IDS as readonly (string | null)[]).includes(value);
}

/** The services a user connects so that their workflows can act for them (#14). */
export function ServiceList() {
  const t = useTranslations("services");
  const connections = useConnections();
  const [webhookFor, setWebhookFor] = useState<ServiceId | null>(null);
  const [disconnecting, setDisconnecting] = useState<ServiceId | null>(null);
  // Read once: useReturnFromProvider() then takes it out of the address.
  const [returnedFrom] = useState(useSearchParams()[0].get("connected"));
  useReturnFromProvider(connections.data);

  if (connections.isPending) {
    return (
      <div aria-busy="true" className="grid gap-4 lg:grid-cols-2">
        <output className="sr-only">{t("loading")}</output>
        {SERVICE_IDS.map((service) => (
          <Skeleton key={service} className="h-96 rounded-xl" />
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
      <ul className="grid gap-4 lg:grid-cols-2">
        {connections.data.map((connection) => (
          <ServiceCard
            key={connection.service}
            connection={connection}
            justConnected={connection.service === returnedFrom}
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

/**
 * The provider sent the user back here: say how it went, once, then clean the address. The
 * connections decide: Google sends the user back the same way when they refused the access itself.
 */
function useReturnFromProvider(connections: readonly ServiceConnection[] | undefined) {
  const t = useTranslations("services");
  const name = useTranslations("builder.services");
  const [searchParams, setSearchParams] = useSearchParams();
  const connected = searchParams.get("connected");
  const failed = searchParams.get("connection_error");

  useEffect(() => {
    const service = failed ?? connected;
    if (service === null || !connections) return;
    if (isServiceId(service)) {
      const succeeded =
        failed === null && connections.some((item) => item.service === service && item.connected);
      if (succeeded) toast.success(t("returned.connected", { service: name(service) }));
      else toast.error(t("returned.failed", { service: name(service) }));
    }
    setSearchParams(
      (params) => {
        params.delete("connected");
        params.delete("connection_error");
        return params;
      },
      { replace: true },
    );
  }, [connected, connections, failed, name, setSearchParams, t]);
}

function ServiceCard({
  connection,
  justConnected,
  onWebhook,
  onDisconnect,
}: {
  connection: ServiceConnection;
  justConnected: boolean;
  onWebhook: () => void;
  onDisconnect: () => void;
}) {
  const t = useTranslations("services");
  const name = useTranslations("builder.services");
  const format = useFormatter();
  const locale = useLocale();
  const authorize = useAuthorize();
  const { service, connected, available, connectedAt } = connection;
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
    <li aria-labelledby={titleId} className="flex flex-col gap-6 rounded-xl bg-card p-6 md:p-8">
      <Plug
        service={service}
        state={connected ? "on" : available ? "off" : "unavailable"}
        justConnected={justConnected}
      />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={titleId} className="type-h2">
            {name(service)}
          </h2>
          <Status connection={connection} />
        </div>
        <p className="text-pretty text-muted-foreground">{t(`about.${service}`)}</p>
      </div>
      <div className="mt-auto flex flex-col items-start gap-3">
        {connected && connectedAt && (
          <p className="text-sm text-muted-foreground">
            {t("connectedOn", {
              date: format.dateTime(new Date(connectedAt), { dateStyle: "medium" }),
            })}
          </p>
        )}
        {connected ? (
          <div className="flex flex-wrap gap-2">
            {connection.method === "webhook" && (
              <Button variant="outline" onClick={onWebhook}>
                {t("changeWebhook")}
              </Button>
            )}
            <Button variant="outline" onClick={onDisconnect}>
              <UnplugIcon aria-hidden="true" />
              {t("disconnect")}
            </Button>
          </div>
        ) : available ? (
          <Button size="lg" onClick={connect} disabled={authorize.isPending}>
            {t("connect", { service: name(service) })}
          </Button>
        ) : (
          <p>{t("unavailable")}</p>
        )}
      </div>
    </li>
  );
}

function Status({ connection }: { connection: ServiceConnection }) {
  const t = useTranslations("services.status");
  if (connection.connected) {
    return (
      <span className="flex h-8 items-center gap-1.5 rounded-full bg-kind-reaction px-3 text-sm font-medium text-on-fun">
        <CheckIcon aria-hidden="true" className="size-4" />
        {t("connected")}
      </span>
    );
  }
  return (
    <span className="flex h-8 items-center rounded-full bg-secondary px-3 text-sm font-medium">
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

  // On opening, not on closing: the dialog must not empty itself while it fades out.
  useEffect(() => {
    if (service) form.reset();
  }, [service, form]);

  async function onSubmit(values: WebhookValues) {
    if (!service) return;
    try {
      await save.mutateAsync({ service, webhookUrl: values.webhookUrl });
      toast.success(t("saved"));
      onClose();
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
    <Dialog open={service !== null} onOpenChange={(open) => !open && onClose()}>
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
              <Button type="button" variant="outline" onClick={onClose}>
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
  const shown = useLastValue(service);
  const label = shown ? name(shown) : "";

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
