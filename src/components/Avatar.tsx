"use client";

import { useEffect, useRef } from "react";
import { BUDDY_H, BUDDY_W, drawBuddy, type BuddyId } from "./office/sprites";

/** A buddy's pixel portrait, scaled up crisply. */
export function Avatar({ id, size = 64 }: { id: BuddyId; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, BUDDY_W, BUDDY_H);
    ctx.drawImage(drawBuddy(id, { squash: 0, blink: false, walk: 0 }), 0, 0);
  }, [id]);
  return <canvas ref={ref} width={BUDDY_W} height={BUDDY_H} className="fun-only" style={{ width: size, height: size, imageRendering: "pixelated" }} aria-hidden />;
}
