"use client";

import { useEffect, useState } from "react";
import { extOf, fileCategory, fileIconCandidates } from "@/lib/file-icons";

interface FileIconProps {
  name: string;
  isDir?: boolean;
  size?: number;
}

const CATEGORY_COLOR: Record<string, string> = {
  code: "#7c3aed",
  markup: "#ea580c",
  style: "#2563eb",
  data: "#0f766e",
  config: "#475569",
  text: "#64748b",
  image: "#db2777",
  video: "#dc2626",
  audio: "#9333ea",
  archive: "#b45309",
  document: "#1d4ed8",
  font: "#0891b2",
  binary: "#334155",
  folder: "#64748b",
};

/**
 * Official file-type artwork for 500+ extensions (vscode-icons via Iconify)
 * with graceful category fallback and an extension badge as the last resort.
 */
export default function FileIcon({ name, isDir = false, size = 18 }: FileIconProps) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const candidates = fileIconCandidates(name, isDir);

  useEffect(() => {
    setIndex(0);
    setFailed(false);
  }, [name, isDir]);

  const src = candidates[index];
  const ext = extOf(name).slice(0, 4).toUpperCase();
  const category = fileCategory(name, isDir);

  if (failed || !src) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-[4px] font-semibold text-white"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(7, Math.round(size * 0.42)),
          background: CATEGORY_COLOR[category] ?? "#64748b",
        }}
        title={name}
      >
        {isDir ? "" : ext || "•"}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      title={name}
      width={size}
      height={size}
      className="shrink-0 object-contain"
      style={{ width: size, height: size }}
      onError={() => {
        if (index < candidates.length - 1) setIndex(index + 1);
        else setFailed(true);
      }}
    />
  );
}
