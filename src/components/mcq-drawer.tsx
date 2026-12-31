"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface McqItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: "Easy" | "Medium" | "Hard";
}

export function McqDrawer({
  role,
  questions,
  loading,
  onClose,
  onComplete,
}: {
  role: string;
  questions: McqItem[];
  loading: boolean;
  onClose: () => void;
  onComplete: (score: number, total: number) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const current = questions[idx];

  const handleChoose = (optIdx: number) => {
    if (selected !== null || !current) return;
    setSelected(optIdx);
    if (optIdx === current.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1);
      setSelected(null);
    } else {
      setFinished(true);
      onComplete(correctCount, questions.length);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#111827]">
            Quick Concept Check
          </h3>
          <p className="text-[11px] text-[#6B7280]">{role}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="h-5 w-5 animate-spin text-[#111827]" />
            <span>Preparing quick questions...</span>
          </div>
        ) : questions.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#6B7280]">
            No questions loaded yet.
          </div>
        ) : finished ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
              <Check className="h-6 w-6" />
            </div>
            <h4 className="mt-4 font-display text-lg font-semibold text-[#111827]">
              {correctCount} of {questions.length} correct
            </h4>
            <p className="mt-1.5 text-xs text-[#6B7280]">
              Great warm-up. Let&apos;s jump back into the conversation with Vellum.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#27272A]"
            >
              Back to Interview
            </button>
          </div>
        ) : current ? (
          <div className="mx-auto max-w-xl space-y-5">
            <div className="flex items-center justify-between text-xs text-[#6B7280]">
              <span>
                Question {idx + 1} of {questions.length}
              </span>
              <span className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] font-medium text-[#374151]">
                {current.difficulty}
              </span>
            </div>

            <p className="text-[16px] font-semibold leading-snug text-[#111827]">
              {current.question}
            </p>

            <div className="space-y-2.5">
              {current.options.map((opt, i) => {
                const isPicked = selected === i;
                const isCorrect = i === current.correctIndex;
                const revealed = selected !== null;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={revealed}
                    onClick={() => handleChoose(i)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors",
                      !revealed &&
                        "border-[#E5E7EB] bg-white text-[#1F2937] hover:border-[#111827] hover:bg-[#FAFAFA]",
                      revealed &&
                        isCorrect &&
                        "border-[#059669] bg-[#ECFDF5] text-[#065F46]",
                      revealed &&
                        isPicked &&
                        !isCorrect &&
                        "border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]",
                      revealed &&
                        !isPicked &&
                        !isCorrect &&
                        "border-[#E5E7EB] bg-[#F9FAFB] text-[#9CA3AF]"
                    )}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/25 font-mono text-[11px] font-semibold">
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                <p className="text-xs leading-relaxed text-[#374151]">
                  <strong className="text-[#111827]">
                    {selected === current.correctIndex ? "Correct. " : "Not quite. "}
                  </strong>
                  {current.explanation}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#27272A]"
                  >
                    {idx + 1 < questions.length ? "Next Question" : "Finish"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
