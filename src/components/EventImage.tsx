import { useState } from "react";
import { CalendarDays, Leaf, Music2, Microscope, BrainCircuit, Sparkles } from "lucide-react";

const categoryVisuals: Record<string, { icon: typeof CalendarDays; label: string }> = {
  Cultura: { icon: Music2, label: "Cultura y comunidad" },
  Bienestar: { icon: Leaf, label: "Bienestar universitario" },
  Académico: { icon: BrainCircuit, label: "Encuentros académicos" },
  Investigación: { icon: Microscope, label: "Investigación" },
  Tecnología: { icon: Sparkles, label: "Innovación y tecnología" },
};

export function EventImage({ src, alt, category = "" }: { src: string; alt: string; category?: string }) {
  const [failed, setFailed] = useState(!src?.trim());
  const visual = categoryVisuals[category] ?? { icon: CalendarDays, label: "Encuentros EventUdeA" };
  const VisualIcon = visual.icon;

  return (
    <div className={`event-image-frame ${failed ? "event-image-fallback" : ""}`} role={failed ? "img" : undefined} aria-label={failed ? `${alt} · ${visual.label}` : undefined}>
      {!failed && <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />}
      {failed && <div className="event-image-placeholder">
        <span className="event-image-orbit" />
        <VisualIcon aria-hidden="true" size={48} strokeWidth={1.35} />
        <span>{visual.label}</span>
        <small>Universidad de Antioquia</small>
      </div>}
    </div>
  );
}
