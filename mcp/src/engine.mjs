import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmDir = path.join(__dirname, 'wasm');

let wasmModulePromise = null;

function installNodeHostStubs() {
  const g = globalThis;
  if (typeof g.sxc_host_request_input !== 'function') {
    g.sxc_host_request_input = () => '';
  }
  if (typeof g.webcpp_host_request_input !== 'function') {
    g.webcpp_host_request_input = g.sxc_host_request_input;
  }
  if (typeof g.sxc_host_delay !== 'function') {
    g.sxc_host_delay = () => {};
  }
  if (typeof g.webcpp_host_delay !== 'function') {
    g.webcpp_host_delay = g.sxc_host_delay;
  }
  if (typeof g.sxc_host_step_pause !== 'function') {
    g.sxc_host_step_pause = () => false;
  }
  if (typeof g.webcpp_host_step_pause !== 'function') {
    g.webcpp_host_step_pause = g.sxc_host_step_pause;
  }
  if (typeof g.sxc_host_load_asset !== 'function') {
    g.sxc_host_load_asset = () => JSON.stringify({ w: 100, h: 100, success: true });
  }
}

export async function loadWasmModule() {
  if (!wasmModulePromise) {
    wasmModulePromise = (async () => {
      installNodeHostStubs();
      const jsPath = path.join(wasmDir, 'suanxincpp_creative.js');
      const wasmPath = path.join(wasmDir, 'suanxincpp_creative_bg.wasm');
      const wasmBytes = fs.readFileSync(wasmPath);
      const mod = await import(pathToFileURL(jsPath).href);
      await mod.default({ module_or_path: wasmBytes });
      return mod;
    })().catch((err) => {
      wasmModulePromise = null;
      throw err;
    });
  }
  return wasmModulePromise;
}

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function normalizeMode(mode) {
  if (mode === 'csp' || mode === 'creative' || mode === 'auto') return mode;
  return 'auto';
}

function summarizeDraws(draws, includeDraws, maxDrawsSample) {
  const counts = {};
  for (const cmd of draws) {
    let key = 'Unknown';
    if (typeof cmd === 'string') {
      key = cmd;
    } else if (cmd && typeof cmd === 'object') {
      const k = Object.keys(cmd)[0];
      if (k) {
        key = k === 'HostSyscall' && cmd.HostSyscall?.action
          ? `HostSyscall:${cmd.HostSyscall.action}`
          : k;
      }
    }
    counts[key] = (counts[key] || 0) + 1;
  }
  const summary = {
    totalCommands: draws.length,
    byType: counts,
  };
  if (includeDraws) {
    summary.sample = draws.slice(0, maxDrawsSample);
    if (draws.length > maxDrawsSample) {
      summary.sampleTruncated = true;
    }
  }
  return summary;
}

function sanitizeVarsSnapshot(vars) {
  if (!vars || typeof vars !== 'object') return {};
  const out = {};
  const entries = Object.entries(vars);
  const MAX_VARS = 64;
  const MAX_STR_LEN = 512;
  for (let i = 0; i < Math.min(entries.length, MAX_VARS); i++) {
    const [k, v] = entries[i];
    if (typeof v === 'string' && v.length > MAX_STR_LEN) {
      out[k] = `${v.slice(0, MAX_STR_LEN)}…[truncated ${v.length - MAX_STR_LEN} chars]`;
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Compile and statically lint C++ code without executing it.
 */
export async function checkSyntax(args = {}) {
  const code = typeof args.code === 'string' ? args.code : '';
  const mode = normalizeMode(args.mode);
  const maxDepth = clampInt(args.maxDepth, 1000, 1, 10000);
  const mod = await loadWasmModule();
  const engine = new mod.CreativeWasmEngine(maxDepth, mode);

  try {
    const compileRes = engine.compile(code, mode);
    const effectiveMode = typeof engine.get_effective_mode === 'function'
      ? engine.get_effective_mode()
      : mode;

    let lintWarnings = [];
    if (typeof engine.static_lint === 'function') {
      try {
        const lintRes = engine.static_lint(code);
        if (Array.isArray(lintRes)) lintWarnings = lintRes;
        else if (lintRes && Array.isArray(lintRes.warnings)) lintWarnings = lintRes.warnings;
      } catch (_e) {}
    }

    return {
      ok: Boolean(compileRes?.success),
      effectiveMode,
      error: compileRes?.success ? undefined : compileRes?.error,
      formattedError: compileRes?.success ? undefined : compileRes?.formatted_error,
      lintWarnings,
    };
  } finally {
    try {
      engine.free();
    } catch (_e) {}
  }
}

/**
 * Compile and deterministically execute C++ code with strict Rust-enforced
 * step, draw, output, and wall-time bounds (via TraceSession) and full host-hook capture.
 */
export async function runCpp(args = {}) {
  const code = typeof args.code === 'string' ? args.code : '';
  const mode = normalizeMode(args.mode);
  const stdin = typeof args.stdin === 'string' ? args.stdin : '';
  const maxDepth = clampInt(args.maxDepth, 1000, 1, 10000);
  const maxSteps = clampInt(args.maxSteps, 100000, 100, 500000);
  const maxWallTimeMs = clampInt(args.maxWallTimeMs, 2500, 100, 10000);
  const maxOutputChars = clampInt(args.maxOutputChars, 65536, 256, 262144);
  const includeDraws = Boolean(args.includeDraws);
  const maxDrawsSample = clampInt(args.maxDrawsSample, 50, 1, 200);
  const MAX_DRAWS = 50000;

  const mod = await loadWasmModule();
  const session = new mod.TraceSession(maxDepth, mode);

  let stdout = '';
  let stdoutTruncated = false;
  const allDraws = [];
  let drawsTruncated = false;

  const appendStdout = (chunk) => {
    if (typeof chunk !== 'string' || chunk.length === 0) return;
    if (stdout.length + chunk.length > maxOutputChars) {
      stdout += chunk.slice(0, Math.max(0, maxOutputChars - stdout.length));
      stdoutTruncated = true;
    } else {
      stdout += chunk;
    }
  };

  const appendDrawsArray = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return;
    for (const d of arr) {
      if (allDraws.length < MAX_DRAWS) {
        allDraws.push(d);
      } else {
        drawsTruncated = true;
        break;
      }
    }
  };

  const appendDrawsJson = (drawsJson) => {
    if (typeof drawsJson !== 'string' || drawsJson.length <= 2) return;
    try {
      appendDrawsArray(JSON.parse(drawsJson));
    } catch (_e) {}
  };

  const prevSxcDelay = globalThis.sxc_host_delay;
  const prevWebDelay = globalThis.webcpp_host_delay;
  const prevSxcInput = globalThis.sxc_host_request_input;
  const prevWebInput = globalThis.webcpp_host_request_input;
  const prevLoadAsset = globalThis.sxc_host_load_asset;

  const delayHook = (_ms, flushedStdout, flushedDrawsJson) => {
    appendStdout(flushedStdout);
    appendDrawsJson(flushedDrawsJson);
  };
  const inputHook = (flushedStdout, flushedDrawsJson) => {
    appendStdout(flushedStdout);
    appendDrawsJson(flushedDrawsJson);
    return '';
  };
  const loadAssetHook = (_kind, _rawPath, _id, flushedStdout, flushedDrawsJson) => {
    appendStdout(flushedStdout);
    appendDrawsJson(flushedDrawsJson);
    return JSON.stringify({ w: 100, h: 100, success: true });
  };

  globalThis.sxc_host_delay = delayHook;
  globalThis.webcpp_host_delay = delayHook;
  globalThis.sxc_host_request_input = inputHook;
  globalThis.webcpp_host_request_input = inputHook;
  globalThis.sxc_host_load_asset = loadAssetHook;

  try {
    const startTime = Date.now();
    // Sentinel watch var avoids cloning every local variable on every step during run_cpp
    const initRes = session.init(code, stdin, ['__sxc_no_watch__'], {
      maxSteps,
      maxDraws: MAX_DRAWS,
      maxOutputChars,
      maxWallTimeMs,
      eofPolicy: 'eof',
    });

    if (initRes?.status === 'error') {
      return {
        status: 'compile_error',
        mode,
        error: initRes.error,
        formattedError: initRes.formattedError || initRes.error?.message,
      };
    }

    let executedSteps = 0;
    let finalStatus = 'step_limit_exceeded';
    let exitCode = undefined;
    let limitReason = undefined;
    let runtimeError = undefined;
    let formattedError = undefined;

    for (let i = 0; i <= maxSteps; i++) {
      if (Date.now() - startTime > maxWallTimeMs) {
        finalStatus = 'timeout';
        formattedError = `Execution stopped after ${maxWallTimeMs}ms wall-time limit.`;
        break;
      }

      const res = session.next();
      if (res?.status === 'step') {
        executedSteps++;
        const s = res.step;
        appendStdout(s.stdoutAfter);
        appendDrawsArray(s.drawsAfter);
      } else if (res?.status === 'finished') {
        finalStatus = 'finished';
        exitCode = res.exitCode ?? 0;
        if (typeof res.stdout === 'string' && res.stdout.length > stdout.length) {
          appendStdout(res.stdout.slice(stdout.length));
        }
        break;
      } else if (res?.status === 'limit_exceeded') {
        limitReason = res.reason || 'steps';
        if (limitReason === 'wall_time') {
          finalStatus = 'timeout';
          formattedError = `Execution stopped after ${maxWallTimeMs}ms wall-time limit.`;
        } else if (limitReason === 'steps') {
          finalStatus = 'step_limit_exceeded';
          formattedError = `Execution reached maxSteps (${maxSteps}) safety guard.`;
        } else {
          finalStatus = 'limit_exceeded';
          formattedError = `Execution reached safety guard (${limitReason}).`;
        }
        if (typeof res.stdout === 'string' && res.stdout.length > stdout.length) {
          appendStdout(res.stdout.slice(stdout.length));
        }
        break;
      } else if (res?.status === 'needs_input') {
        finalStatus = 'needs_input';
        break;
      } else if (res?.status === 'error') {
        finalStatus = 'runtime_error';
        runtimeError = res.error;
        formattedError = res.formattedError || res.error?.message;
        break;
      } else {
        break;
      }
    }

    const drawsSummary = summarizeDraws(allDraws, includeDraws, maxDrawsSample);
    if (drawsTruncated) drawsSummary.truncated = true;

    return {
      status: finalStatus,
      mode,
      exitCode: finalStatus === 'finished' ? exitCode : undefined,
      executedSteps,
      limitReason,
      stdout,
      stdoutTruncated: stdoutTruncated || undefined,
      draws: drawsSummary,
      elapsedMs: Date.now() - startTime,
      error: runtimeError,
      formattedError,
    };
  } finally {
    globalThis.sxc_host_delay = prevSxcDelay;
    globalThis.webcpp_host_delay = prevWebDelay;
    globalThis.sxc_host_request_input = prevSxcInput;
    globalThis.webcpp_host_request_input = prevWebInput;
    globalThis.sxc_host_load_asset = prevLoadAsset;
    try {
      session.free();
    } catch (_e) {}
  }
}

/**
 * Step-by-step execution trace with per-step variable snapshots via TraceSession.
 */
export async function traceCpp(args = {}) {
  const code = typeof args.code === 'string' ? args.code : '';
  const mode = normalizeMode(args.mode);
  const stdin = typeof args.stdin === 'string' ? args.stdin : '';
  const maxDepth = clampInt(args.maxDepth, 1000, 1, 10000);
  const maxSteps = clampInt(args.maxSteps, 120, 1, 2000);
  const maxWallTimeMs = clampInt(args.maxWallTimeMs, 2500, 100, 10000);
  const maxOutputChars = clampInt(args.maxOutputChars, 65536, 256, 262144);
  const eofPolicy = args.eofPolicy === 'eof' ? 'eof' : 'pause';
  const watchVars = Array.isArray(args.watchVars)
    ? args.watchVars.filter((v) => typeof v === 'string' && v.trim().length > 0)
    : null;

  const mod = await loadWasmModule();
  const session = new mod.TraceSession(maxDepth, mode);

  try {
    const initRes = session.init(code, stdin, watchVars, {
      maxSteps,
      maxDraws: 20000,
      maxOutputChars,
      maxWallTimeMs,
      eofPolicy,
    });

    if (initRes?.status === 'error') {
      return {
        status: 'compile_error',
        error: initRes.error,
        formattedError: initRes.formattedError || initRes.error?.message,
      };
    }

    const startTime = Date.now();
    const steps = [];
    let totalStdout = '';
    let finalStatus = 'step_limit_exceeded';
    let exitCode = undefined;
    let inputLine = undefined;
    let reason = undefined;
    let error = undefined;
    let formattedError = undefined;

    // Loop up to maxSteps + 1 so a program finishing right at maxSteps receives its terminal 'finished' result
    for (let i = 0; i <= maxSteps; i++) {
      if (Date.now() - startTime > maxWallTimeMs) {
        finalStatus = 'timeout';
        formattedError = `Trace stopped after ${maxWallTimeMs}ms wall-time limit.`;
        break;
      }

      const res = session.next();
      if (res?.status === 'step') {
        const s = res.step;
        if (typeof s.stdoutAfter === 'string' && s.stdoutAfter.length > 0) {
          totalStdout += s.stdoutAfter;
        }
        steps.push({
          index: s.index,
          line: s.line,
          stepKind: s.stepKind,
          functionName: s.functionName || 'main',
          callDepth: s.callDepth ?? 0,
          vars: sanitizeVarsSnapshot(s.varsAfter),
          stdoutDelta: s.stdoutAfter || '',
          drawCount: Array.isArray(s.drawsAfter) ? s.drawsAfter.length : 0,
        });
      } else if (res?.status === 'finished') {
        finalStatus = 'finished';
        exitCode = res.exitCode ?? 0;
        if (typeof res.stdout === 'string' && res.stdout.length >= totalStdout.length) {
          totalStdout = res.stdout;
        }
        break;
      } else if (res?.status === 'needs_input') {
        finalStatus = 'needs_input';
        inputLine = res.inputLine;
        break;
      } else if (res?.status === 'limit_exceeded') {
        finalStatus = 'limit_exceeded';
        reason = res.reason;
        if (typeof res.stdout === 'string' && res.stdout.length >= totalStdout.length) {
          totalStdout = res.stdout;
        }
        break;
      } else if (res?.status === 'error') {
        finalStatus = 'runtime_error';
        error = res.error;
        formattedError = res.formattedError || res.error?.message;
        break;
      } else {
        break;
      }
    }

    return {
      status: finalStatus,
      stepCount: steps.length,
      exitCode,
      inputLine,
      reason,
      totalStdout,
      steps,
      error,
      formattedError,
    };
  } finally {
    try {
      session.free();
    } catch (_e) {}
  }
}
