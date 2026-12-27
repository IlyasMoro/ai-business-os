"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "@/components/ui-dark/button";
import { Input } from "@/components/ui-dark/input";
import { Lightbulb, Pause, Play } from "@/components/ui/icons";

/** The same code again within this time is the same scan. */
const PAUSE_MS = 1300;

function beep(good: boolean) {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = good ? 1100 : 280;
    gain.gain.value = 0.08;
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + (good ? 0.09 : 0.25));
    tone.onended = () => void audio.close();
  } catch {
    // No sound is fine.
  }
  navigator.vibrate?.(good ? 40 : [80, 60, 80]);
}

/**
 * Reads barcodes with the phone's camera, and from a hand scanner or typed
 * codes in the box below. `onCode` says whether the code was known.
 */
export function Scanner({ onCode }: { onCode: (code: string) => boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const last = useRef({ code: "", at: 0 });
  const handler = useRef(onCode);
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [problem, setProblem] = useState("");
  const [torch, setTorch] = useState<boolean | null>(null);

  useEffect(() => {
    handler.current = onCode;
  }, [onCode]);

  const take = useCallback((code: string) => beep(handler.current(code)), []);

  const stop = useCallback(() => {
    controls.current?.stop();
    controls.current = null;
    setState("off");
    setTorch(null);
  }, []);
  // The camera goes off when the page is left.
  useEffect(() => () => controls.current?.stop(), []);

  async function start() {
    setProblem("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setProblem("This browser can't use the camera here. Type the code below, or use a hand scanner.");
      return;
    }
    setState("starting");
    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 300 });
      const c = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }, video.current!, (result) => {
        if (!result) return;
        const code = result.getText();
        const now = Date.now();
        if (code === last.current.code && now - last.current.at < PAUSE_MS) {
          last.current.at = now;
          return;
        }
        last.current = { code, at: now };
        take(code);
      });
      controls.current = c;
      setTorch(c.switchTorch ? false : null);
      setState("on");
    } catch (e) {
      setState("off");
      const name = e instanceof Error ? e.name : "";
      setProblem(name === "NotAllowedError" ? "The camera is not allowed for this site. Allow it in the browser's settings, then try again." : name === "NotFoundError" ? "No camera found. Type the code below, or use a hand scanner." : "The camera didn't start. Close other apps that use it and try again.");
    }
  }

  return (
    <div>
      <div className={`relative overflow-hidden rounded-2xl border border-white/[0.09] bg-black light:border-slate-300 ${state === "off" ? "hidden" : ""}`}>
        <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover sm:aspect-video" />
        {/* Where to hold the code. */}
        <span aria-hidden className="pointer-events-none absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-cyan-400/80 shadow-[0_0_0_100vmax_rgb(0_0_0/0.35)]" />
        <span aria-hidden className="pointer-events-none absolute inset-x-[16%] top-1/2 h-px bg-cyan-300" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" onClick={state === "off" ? start : stop} disabled={state === "starting"} variant={state === "off" ? "primary" : "secondary"}>
          {state === "off" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {state === "off" ? "Start camera" : state === "starting" ? "Starting..." : "Stop camera"}
        </Button>
        {torch !== null && (
          <Button
            type="button"
            variant="secondary"
            aria-pressed={torch}
            onClick={() => {
              void controls.current?.switchTorch?.(!torch);
              setTorch(!torch);
            }}
          >
            <Lightbulb className="h-4 w-4" />
            {torch ? "Light off" : "Light on"}
          </Button>
        )}
        <form
          className="flex min-w-48 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
            if (input.value.trim()) take(input.value);
            input.value = "";
            input.focus();
          }}
        >
          <Input name="code" aria-label="Barcode or SKU" placeholder="Or type a code" enterKeyHint="done" />
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-amber-400 light:text-amber-800">
          {problem}
        </p>
      )}
    </div>
  );
}
