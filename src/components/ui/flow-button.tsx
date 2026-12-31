"use client";

import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function FlowButton({
  text = "Modern Button",
  onClick,
  type = "button",
  className,
}: {
  text?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={cn(
        "group relative flex cursor-pointer items-center justify-center gap-1 overflow-hidden rounded-[100px] border-[1.5px] border-[#333333]/30 bg-transparent px-8 py-2.5 text-[13px] font-semibold text-[#111111] transition-all duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:rounded-[12px] hover:border-transparent hover:text-white active:scale-[0.95]",
        className
      )}
    >
      {/* Left arrow (arr-2) */}
      <ArrowRight className="absolute left-[-25%] z-[9] h-4 w-4 fill-none stroke-[#111111] transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:left-4 group-hover:stroke-white" />

      {/* Text */}
      <span className="relative z-[1] -translate-x-2 transition-all duration-[800ms] ease-out group-hover:translate-x-2">
        {text}
      </span>

      {/* Expanding circle */}
      <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[#111111] opacity-0 transition-all duration-[800ms] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:h-[420px] group-hover:w-[420px] group-hover:opacity-100" />

      {/* Right arrow (arr-1) */}
      <ArrowRight className="absolute right-4 z-[9] h-4 w-4 fill-none stroke-[#111827] transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:right-[-25%] group-hover:stroke-white" />
    </button>
  );
}
