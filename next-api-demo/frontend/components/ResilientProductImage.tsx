"use client";

import Image from "next/image";
import { useState } from "react";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";

type ResilientProductImageProps = {
  sources: string[];
  alt: string;
  width: number;
  height: number;
  className?: string;
};

export default function ResilientProductImage({
  sources,
  alt,
  width,
  height,
  className,
}: ResilientProductImageProps) {
  const candidates = Array.from(new Set(sources.map((source) => source.trim()).filter(Boolean)));
  const [index, setIndex] = useState(0);
  const [allFailed, setAllFailed] = useState(false);

  if (allFailed || candidates.length === 0) {
    return (
      <Image
        src="/product-placeholder.svg"
        alt={`Image unavailable for ${alt}`}
        width={width}
        height={height}
        className={className}
      />
    );
  }

  return (
    <Image
      src={candidates[index]}
      alt={alt}
      width={width}
      height={height}
      unoptimized={!shouldOptimizeProductImage(candidates[index])}
      className={className}
      onError={() => {
        if (index < candidates.length - 1) setIndex((current) => current + 1);
        else setAllFailed(true);
      }}
    />
  );
}
