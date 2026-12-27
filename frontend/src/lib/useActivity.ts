import { useQuery } from "@tanstack/react-query";
import type { AccountProfile } from "@wikilol/contracts";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { api, ApiError } from "../services/api";

export function useActivity(profile: AccountProfile | undefined) {
  const { dataDragonLocale } = useI18n();
  const activity = useQuery({
    queryKey: ["account-activity", profile?.puuid, profile?.region, dataDragonLocale],
    queryFn: () => api.activity(profile!.puuid, profile!.region, dataDragonLocale),
    enabled: Boolean(profile),
  });
  const seconds = activity.error instanceof ApiError && activity.error.status === 429
    ? activity.error.retryAfterSeconds : 0;
  const deadline = activity.errorUpdatedAt + seconds * 1000;
  const [, tick] = useState(0);
  const retryAfter = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setTimeout(() => tick((value) => value + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter, deadline]);

  return { activity, retryAfter };
}
