// Session-only counters. Never record exceptions, request data, identifiers or stack traces.
const empty = () => ({ screenErrors: 0, readTimeouts: 0, retries: 0, recovered: 0, invalidResponses: 0 });
let counts = empty();

export function recordEvent(event: keyof typeof counts) {
  counts[event]++;
}

export function diagnostics() {
  return { ...counts };
}

export function resetDiagnostics() {
  counts = empty();
}
