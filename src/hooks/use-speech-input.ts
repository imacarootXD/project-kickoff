import { useCallback, useEffect, useRef, useState } from "react";

// The browser's own speech-to-text (Web Speech API). It is free and needs no AI call.
// The audio never reaches Study AI: the browser hands back text only.

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recogniser {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function recogniserClass(): (new () => Recogniser) | null {
  const w = window as unknown as Record<string, unknown>;
  const found = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  return typeof found === "function" ? (found as new () => Recogniser) : null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's settings, or type instead.",
  "service-not-allowed":
    "The microphone is blocked. Allow it in your browser's settings, or type instead.",
  "audio-capture": "No microphone was found. Plug one in, or type instead.",
  network: "Speech needs an internet connection in this browser. You can type instead.",
};

export function useSpeechInput(onFinal: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recogniser = useRef<Recogniser | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    setSupported(recogniserClass() !== null);
    return () => recogniser.current?.abort();
  }, []);

  const stop = useCallback(() => recogniser.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = recogniserClass();
    if (!Ctor || recogniser.current) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = "en-GB";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) {
          if (text.trim()) onFinalRef.current(text.trim());
        } else pending += text;
      }
      setInterim(pending);
    };
    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      setError(ERRORS[event.error] ?? "Speech stopped working. Please try again, or type instead.");
    };
    rec.onend = () => {
      recogniser.current = null;
      setListening(false);
      setInterim("");
    };
    try {
      rec.start();
      recogniser.current = rec;
      setListening(true);
    } catch {
      setError("Speech could not start. Please try again, or type instead.");
    }
  }, []);

  return { supported, listening, interim, error, start, stop };
}
