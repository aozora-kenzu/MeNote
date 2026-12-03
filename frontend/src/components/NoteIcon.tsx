import React from "react";
import { Lock } from "lucide-react";

interface NoteTypeIconProps {
  format: string;
  isLocked?: boolean;
  isSessionUnlocked?: boolean;
  size?: number;
}

export const NoteTypeIcon: React.FC<NoteTypeIconProps> = ({
  format,
  isLocked,
  isSessionUnlocked,
  size = 15,
}) => {
  if (isLocked) {
    return (
      <Lock
        size={size}
        className="shrink-0"
        style={{ color: isSessionUnlocked ? "#10b981" : "#f59e0b" }}
      />
    );
  }

  if (format === "markdown") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ color: "#8b5cf6" }}
      >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10" />
        <path d="M7 15v-6l2 2l2 -2v6" />
        <path d="M14 13l2 2l2 -2m-2 2v-6" />
      </svg>
    );
  }

  if (format === "plain") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ color: "#0ea5e9" }}
      >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M3 8h4" />
        <path d="M5 8v8" />
        <path d="M17 8h4" />
        <path d="M19 8v8" />
        <path d="M10 8l4 8" />
        <path d="M10 16l4 -8" />
      </svg>
    );
  }

  if (format === "json") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ color: "#eab308" }}
      >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M7 4a2 2 0 0 0 -2 2v3a2 3 0 0 1 -2 3a2 3 0 0 1 2 3v3a2 2 0 0 0 2 2" />
        <path d="M17 4a2 2 0 0 1 2 2v3a2 3 0 0 0 2 3a2 3 0 0 0 -2 3v3a2 2 0 0 1 -2 2" />
      </svg>
    );
  }

  if (format === "html") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ color: "#f97316" }}
      >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M13 16l2 -8l2 8" />
        <path d="M13.5 14h3" />
        <path d="M4 8l-2 4l2 4" />
        <path d="M20 8l2 4l-2 4" />
        <path d="M9 16l2 -8" />
      </svg>
    );
  }

  if (format === "code") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
        style={{ color: "#10b981" }}
      >
        <path stroke="none" d="M0 0h24v24H0z" fill="none" />
        <path d="M7 8l-4 4l4 4" />
        <path d="M17 8l4 4l-4 4" />
        <path d="M14 4l-4 16" />
      </svg>
    );
  }

  // Extensionless plain text / File text
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
      style={{ color: "#f59e0b" }}
    >
      <path stroke="none" d="M0 0h24v24H0z" fill="none" />
      <path d="M14 3v4a1 1 0 0 0 1 1h4" />
      <path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2" />
      <path d="M9 9l1 0" />
      <path d="M9 13l6 0" />
      <path d="M9 17l6 0" />
    </svg>
  );
};

export function formatBadgeLabel(format: string): string {
  if (format === "markdown") return "MD";
  if (format === "raw") return "RAW";
  if (format === "json") return "JSON";
  if (format === "html") return "HTML";
  if (format === "code") return "CODE";
  return "TXT";
}
