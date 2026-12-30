"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import "@excalidraw/excalidraw/index.css";

const Excalidraw = dynamic(
  async () => (await import("@excalidraw/excalidraw")).Excalidraw,
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#FFFFFF] font-mono text-xs text-[#9CA3AF]">
        Loading whiteboard...
      </div>
    ),
  }
);

export interface BoardSummary {
  elementCount: number;
  shapes: { type: string; count: number }[];
  labels: string[];
  connectionCount: number;
  summaryText: string;
}

interface ExcalidrawEl {
  type?: string;
  text?: string;
  isDeleted?: boolean;
}

function summarizeElements(elements: readonly ExcalidrawEl[]): BoardSummary {
  const active = elements.filter((e) => !e.isDeleted);
  const shapeCounts = new Map<string, number>();
  const labels: string[] = [];
  let connectionCount = 0;

  for (const el of active) {
    const t = el.type || "unknown";
    if (t === "arrow" || t === "line") {
      connectionCount++;
    } else if (t === "text") {
      const cleaned = (el.text ?? "").trim();
      if (cleaned) labels.push(cleaned.slice(0, 80));
    } else {
      shapeCounts.set(t, (shapeCounts.get(t) ?? 0) + 1);
    }
  }

  const shapes = Array.from(shapeCounts.entries()).map(([type, count]) => ({
    type,
    count,
  }));

  const parts: string[] = [];
  if (shapes.length > 0) {
    parts.push(
      `Components: ${shapes.map((s) => `${s.count} ${s.type}(s)`).join(", ")}`
    );
  }
  if (connectionCount > 0) {
    parts.push(`Connections/arrows: ${connectionCount}`);
  }
  if (labels.length > 0) {
    parts.push(`Labels: ${labels.slice(0, 20).join(" | ")}`);
  }

  return {
    elementCount: active.length,
    shapes,
    labels: labels.slice(0, 30),
    connectionCount,
    summaryText:
      parts.length > 0
        ? parts.join(". ")
        : "Whiteboard is currently empty.",
  };
}

export function ExcalidrawPane({
  onBoardChange,
  onAnalyzeBoard,
  analyzing = false,
}: {
  failureModeSeeds?: string[];
  onBoardChange?: (summary: BoardSummary) => void;
  onAnalyzeBoard?: (summary: BoardSummary) => void;
  analyzing?: boolean;
}) {
  const [summary, setSummary] = useState<BoardSummary>({
    elementCount: 0,
    shapes: [],
    labels: [],
    connectionCount: 0,
    summaryText: "Whiteboard is currently empty.",
  });
  const lastHashRef = useRef("");

  const handleChange = useCallback(
    (elements: readonly ExcalidrawEl[]) => {
      const next = summarizeElements(elements);
      const hash = `${next.elementCount}|${next.connectionCount}|${next.labels.join(",")}`;
      if (hash !== lastHashRef.current) {
        lastHashRef.current = hash;
        setSummary(next);
        onBoardChange?.(next);
      }
    },
    [onBoardChange]
  );

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F7F6F3] px-3 py-2">
        <span className="text-xs text-[#6B7280]">
          {summary.elementCount} elements · {summary.connectionCount} links
        </span>
        {onAnalyzeBoard && (
          <button
            type="button"
            disabled={analyzing || summary.elementCount === 0}
            onClick={() => onAnalyzeBoard(summary)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2383E2] px-3 py-1 text-xs font-medium text-white hover:bg-[#1D70C2] disabled:opacity-40"
          >
            <Sparkles className="h-3 w-3" />
            <span>{analyzing ? "Evaluating..." : "Evaluate Board"}</span>
          </button>
        )}
      </div>

      <div className="hide-excalidraw-library relative min-h-0 flex-1 overflow-hidden bg-white">
        <Excalidraw
          theme="light"
          onChange={handleChange}
          UIOptions={{
            canvasActions: {
              loadScene: false,
              export: false,
              saveToActiveFile: false,
              changeViewBackgroundColor: false,
            },
          }}
        />
      </div>
    </div>
  );
}
