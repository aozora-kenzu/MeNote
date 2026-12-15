import { enMessages } from "./en";
import { idMessages } from "./id";
import type { Lang, Messages } from "./types";

export type { Lang, Messages };
export { enMessages, idMessages };

export function getMessages(lang: string | undefined): Messages {
  return lang === "id" ? idMessages : enMessages;
}

export function formatRelativeTimeLocalized(
  iso: string,
  lang: string | undefined,
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  const isId = lang === "id";
  if (diffSec < 45) return isId ? "Baru saja" : "Just now";
  if (diffSec < 3600)
    return isId
      ? `${Math.floor(diffSec / 60)}m lalu`
      : `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400)
    return isId
      ? `${Math.floor(diffSec / 3600)}j lalu`
      : `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800)
    return isId
      ? `${Math.floor(diffSec / 86400)}h lalu`
      : `${Math.floor(diffSec / 86400)}d ago`;
  return d.toLocaleDateString(isId ? "id-ID" : "en-US", {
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
  return d.toLocaleString(lang === "id" ? "id-ID" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
