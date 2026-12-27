"use client";

import { useEffect, useRef } from "react";

/** A box to sign in with a finger, pen or mouse. Hands over a PNG picture,
 * or an empty text while there is no real signature yet. */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const drawn = useRef(0);

  useEffect(() => {
    const c = canvas.current!;
    // Fixed inside size: turning the phone must not wipe the signature.
    c.width = 900;
    c.height = 360;
    // Safari scrolls the page under the finger unless touches are stopped here.
    const stop = (e: TouchEvent) => e.preventDefault();
    c.addEventListener("touchmove", stop, { passive: false });
    return () => c.removeEventListener("touchmove", stop);
  }, []);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 900, y: ((e.clientY - r.top) / r.height) * 360 };
  };
  const line = (to: { x: number; y: number }) => {
    const g = canvas.current!.getContext("2d")!;
    const from = last.current!;
    g.strokeStyle = "#0a1428";
    g.lineWidth = 6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x, to.y);
    g.stroke();
    drawn.current += Math.hypot(to.x - from.x, to.y - from.y);
    last.current = to;
  };
  const done = () => {
    if (!last.current) return;
    last.current = null;
    // A single dot is no signature.
    onChange(drawn.current > 120 ? canvas.current!.toDataURL("image/png") : "");
  };

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvas}
          aria-label="Sign here"
          className="block aspect-[5/2] w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-slate-300 bg-white"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            last.current = at(e);
          }}
          onPointerMove={(e) => last.current && line(at(e))}
          onPointerUp={done}
          onPointerCancel={done}
        />
        <span aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-slate-200" />
      </div>
      <button
        type="button"
        className="mt-2 rounded-md px-2 py-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        onClick={() => {
          canvas.current!.getContext("2d")!.clearRect(0, 0, 900, 360);
          drawn.current = 0;
          onChange("");
        }}
      >
        Clear the signature
      </button>
    </div>
  );
}
