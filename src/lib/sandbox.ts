import vm from "node:vm";
import { isDeepStrictEqual } from "node:util";
import type { SandboxRunReport, SandboxTestCase, SandboxTestResult } from "./store";

const DEFAULT_TIMEOUT_MS = Number(process.env.SANDBOX_TIMEOUT_MS || 2500);

/**
 * Isolated JavaScript execution sandbox using node:vm with a locked-down context
 * (no require, no process, no fs, no fetch, strict per-test timeout).
 */
export function runCodeInSandbox({
  code,
  functionName,
  testCases,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: {
  code: string;
  functionName: string;
  testCases: SandboxTestCase[];
  timeoutMs?: number;
}): SandboxRunReport {
  const results: SandboxTestResult[] = [];
  const safeTimeout = Math.max(200, Math.min(timeoutMs, 5000));

  for (const tc of testCases) {
    const start = performance.now();
    try {
      // Frozen, minimal global sandbox without Node privileges
      const sandbox = Object.create(null) as Record<string, unknown>;
      sandbox.__input = structuredClone(tc.input);
      sandbox.__result = undefined;

      const context = vm.createContext(sandbox, {
        codeGeneration: { strings: false, wasm: false },
      });

      // Compile user code and invoke target function cleanly
      const script = new vm.Script(
        `
        "use strict";
        ${code}
        if (typeof ${functionName} !== "function") {
          throw new Error("Function '${functionName}' is not defined.");
        }
        __result = ${functionName}.apply(null, __input);
        `,
        { filename: "sandbox-candidate.js" }
      );

      script.runInContext(context, { timeout: safeTimeout });
      const actual = sandbox.__result;
      const passed = isDeepStrictEqual(actual, tc.expected);

      results.push({
        name: tc.name,
        input: tc.input,
        expected: tc.expected,
        actual,
        passed,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        ...(passed ? {} : { error: `Expected ${JSON.stringify(tc.expected)}, got ${JSON.stringify(actual)}` }),
      });
    } catch (err) {
      results.push({
        name: tc.name,
        input: tc.input,
        expected: tc.expected,
        passed: false,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    mode: "vm",
    passedCount,
    failedCount: results.length - passedCount,
    totalCount: results.length,
    allPassed: results.length > 0 && passedCount === results.length,
    results,
    executedAt: new Date().toISOString(),
  };
}
