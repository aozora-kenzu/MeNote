import { enMessages } from "./en";
import { idMessages } from "./id";
import type { Lang, Messages } from "./types";

export type { Lang, Messages };
export { enMessages, idMessages };

export function getMessages(lang: string | undefined): Messages {
  return lang === "en" ? enMessages : idMessages;
}

export function formatRelativeTimeLocalized(
  iso: string,
  lang: string | undefined,
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  const isEn = lang === "en";
  if (diffSec < 45) return isEn ? "Just now" : "Baru saja";
  if (diffSec < 3600)
    return isEn
      ? `${Math.floor(diffSec / 60)}m ago`
      : `${Math.floor(diffSec / 60)}m lalu`;
  if (diffSec < 86400)
    return isEn
      ? `${Math.floor(diffSec / 3600)}h ago`
      : `${Math.floor(diffSec / 3600)}j lalu`;
  if (diffSec < 604800)
    return isEn
      ? `${Math.floor(diffSec / 86400)}d ago`
      : `${Math.floor(diffSec / 86400)}h lalu`;
  return d.toLocaleDateString(isEn ? "en-US" : "id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatFullDateTimeLocalized(
  iso: string,
  lang: string | undefined,
): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === "en" ? "en-US" : "id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
