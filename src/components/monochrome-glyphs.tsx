import { cn } from "@/lib/utils";

/** Minimal 3x3 dot-grid glyph inspired by the dark interview reference */
export function DotMatrixIcon({
  className,
  active = false,
}: {
  className?: string;
  active?: boolean;
}) {
  const dots = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return (
    <span
      className={cn("inline-grid grid-cols-3 gap-[2.5px]", className)}
      aria-hidden="true"
    >
      {dots.map((i) => (
        <span
          key={i}
          className={cn(
            "h-[2.5px] w-[2.5px] rounded-full transition-opacity duration-300",
            active
              ? i % 2 === 0
                ? "bg-white opacity-100"
                : "bg-white opacity-45"
              : "bg-white/70 opacity-80"
          )}
        />
      ))}
    </span>
  );
}

/** Strict monochrome geometric brand mark for Vellum */
export function VellumMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn("h-5 w-5", className)}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 2.5"
      />
      <rect
        x="8.5"
        y="8.5"
        width="7"
        height="7"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** Clean monochrome blueprint preview SVG for kit cards (zero fake data, zero gradients) */
export function KitBlueprintPreview({
  category,
}: {
  category: "DSA" | "System Design" | "Hybrid";
}) {
  if (category === "System Design") {
    return (
      <svg
        viewBox="0 0 260 112"
        className="h-full w-full text-white/30"
        fill="none"
        aria-hidden="true"
      >
        <rect x="20" y="38" width="54" height="36" rx="4" stroke="currentColor" strokeWidth="1" />
        <rect x="103" y="18" width="54" height="28" rx="4" stroke="currentColor" strokeWidth="1" />
        <rect x="103" y="66" width="54" height="28" rx="4" stroke="currentColor" strokeWidth="1" />
        <rect x="186" y="38" width="54" height="36" rx="4" stroke="currentColor" strokeWidth="1" />
        <path d="M74 50L103 32" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M74 62L103 80" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M157 32L186 50" stroke="currentColor" strokeWidth="1" />
        <path d="M157 80L186 62" stroke="currentColor" strokeWidth="1" />
        <circle cx="47" cy="56" r="4" fill="currentColor" />
        <circle cx="213" cy="56" r="4" fill="currentColor" />
      </svg>
    );
  }

  if (category === "DSA") {
    return (
      <svg
        viewBox="0 0 260 112"
        className="h-full w-full text-white/30"
        fill="none"
        aria-hidden="true"
      >
        <rect x="24" y="20" width="212" height="72" rx="5" stroke="currentColor" strokeWidth="1" />
        <line x1="42" y1="40" x2="118" y2="40" stroke="currentColor" strokeWidth="1.5" />
        <line x1="58" y1="54" x2="164" y2="54" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
        <line x1="58" y1="68" x2="142" y2="68" stroke="currentColor" strokeWidth="1.2" opacity="0.55" />
        <line x1="42" y1="80" x2="94" y2="80" stroke="currentColor" strokeWidth="1.2" opacity="0.4" />
        <rect x="190" y="34" width="30" height="44" rx="3" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 260 112"
      className="h-full w-full text-white/30"
      fill="none"
      aria-hidden="true"
    >
      <rect x="22" y="20" width="102" height="72" rx="4" stroke="currentColor" strokeWidth="1" />
      <rect x="136" y="20" width="102" height="72" rx="4" stroke="currentColor" strokeWidth="1" />
      <line x1="36" y1="42" x2="96" y2="42" stroke="currentColor" strokeWidth="1.4" />
      <line x1="36" y1="56" x2="108" y2="56" stroke="currentColor" strokeWidth="1.1" opacity="0.65" />
      <line x1="36" y1="70" x2="82" y2="70" stroke="currentColor" strokeWidth="1.1" opacity="0.45" />
      <circle cx="166" cy="48" r="10" stroke="currentColor" strokeWidth="1" />
      <rect x="192" y="54" width="30" height="22" rx="3" stroke="currentColor" strokeWidth="1" />
      <path d="M176 50L192 62" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
    </svg>
  );
}
