"use client";

import { useEffect, useRef } from "react";

export function InterviewExpiredView({
  heading = "This interview is already done.",
  subtext = "Your session has been submitted and this link has permanently expired.",
}: {
  heading?: string;
  subtext?: string;
}) {
  const bgTextRef = useRef<HTMLSpanElement | null>(null);
  const bgOvalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateScale = () => {
      const bgText = bgTextRef.current;
      const bgOval = bgOvalRef.current;
      if (!bgText || !bgOval) return;
      const naturalHeight = bgText.offsetHeight || 1;
      const viewportHeight = window.innerHeight || 1;
      const scaleY = viewportHeight / naturalHeight;
      bgText.style.transform = `scale(1.15, ${scaleY * 1.4})`;
      bgOval.style.transform = `scaleY(${scaleY})`;
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  return (
    <div
      className="relative flex h-screen w-full flex-col overflow-hidden"
      style={{ background: "linear-gradient(to bottom, #FF8233, #FDAC55)" }}
    >
      {/* Background 404 text + oval */}
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, black 40%, transparent 95%)",
          maskImage: "linear-gradient(to bottom, black 40%, transparent 95%)",
        }}
      >
        <div className="absolute inset-0 flex select-none items-center justify-center overflow-hidden">
          <span
            ref={bgTextRef}
            className="whitespace-nowrap font-black leading-none tracking-[-0.05em] text-white"
            style={{
              fontSize: "clamp(200px, 48vw, 800px)",
              WebkitTextFillColor: "#FFFFFF",
            }}
          >
            404
          </span>
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            ref={bgOvalRef}
            className="h-[22vh] origin-center rounded-full bg-white sm:h-[26vh] md:h-[50vh]"
            style={{ width: "clamp(120px, 20vw, 400px)" }}
          />
        </div>
      </div>

      {/* Centered character video */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{ marginTop: "calc(-6vh - 40px)" }}
      >
        <div className="relative h-[85vh] w-[120vw] sm:h-[70vh] sm:w-[70vw] md:h-[78vh] md:w-[62vw]">
          <video
            autoPlay
            loop
            muted
            playsInline
            src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260713_234424_b1332b69-2e69-4302-8dbc-40f86846afbd.mp4"
            className="pointer-events-none h-full w-full object-contain"
            style={{ mixBlendMode: "darken" }}
          />
        </div>
      </div>

      {/* Bottom message ONLY — zero nav, zero logo, zero back button */}
      <div className="relative z-30 mt-auto flex flex-col items-center px-4 pb-10 text-center sm:pb-16">
        <h1 className="text-xl font-semibold text-white sm:text-2xl md:text-[28px]">
          {heading}
        </h1>
        <p className="mt-2 max-w-md text-sm font-medium text-white/90 sm:text-base">
          {subtext}
        </p>
      </div>
    </div>
  );
}
