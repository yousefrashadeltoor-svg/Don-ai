"use client";

import { useEffect, useState } from "react";
import { monogram, modelLogoCandidates, neutralToneFor, providerLogoCandidates } from "@/lib/logos";

interface LogoProps {
  name: string;
  icon?: string | null;
  domain?: string | null;
  modelId?: string | null;
  size?: number;
  rounded?: string;
}

export default function Logo({
  name,
  icon,
  domain,
  modelId,
  size = 28,
  rounded = "rounded-lg",
}: LogoProps) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  const modelCandidates = modelId
    ? modelLogoCandidates(modelId, { icon, domain })
    : { urls: [] as string[], color: "#18181b" };
  const candidates = modelId
    ? modelCandidates.urls
    : providerLogoCandidates({ icon, domain, name });

  useEffect(() => {
    setIndex(0);
    setFailed(false);
  }, [icon, domain, modelId]);

  const src = candidates[index];

  if (failed || !src) {
    return (
      <div
        className={`${rounded} flex shrink-0 items-center justify-center font-bold text-white`}
        style={{
          width: size,
          height: size,
          fontSize: Math.max(10, Math.round(size * 0.42)),
          background: neutralToneFor(name || modelId || "D"),
        }}
        title={name}
      >
        {monogram(modelId ?? name)}
      </div>
    );
  }

  return (
    <span
      className={`${rounded} flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/80 bg-white`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={name}
        title={name}
        className="h-[74%] w-[74%] object-contain"
        onError={() => {
          if (index < candidates.length - 1) setIndex(index + 1);
          else setFailed(true);
        }}
      />
    </span>
  );
}

/** Official Don AI geometric monogram logo mark. */
export function DonLogo({ size = 34 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-transparent"
      style={{ width: size, height: size }}
      aria-label="Joseph — Don AI"
    >
      {/* Supplied brand artwork: self-contained SVG, no remote image dependency. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/joseph-logo.svg" alt="Joseph" width={size} height={size} className="h-full w-full object-contain" />
    </span>
  );
}
