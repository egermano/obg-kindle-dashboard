export class OperationError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  constructor(code: string, status = 503, retryable = false, cause?: unknown) {
    super(code, { cause });
    this.name = "OperationError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

// Never serialize arbitrary objects/messages: HTTP libraries may include tokens,
// URLs, response bodies and calendar titles in them. Keep stack frames and causes.
export function safeError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return { type: "UnknownError" };
  const providerError = ["WeatherProviderError", "OpenAIUsageError", "ZaiUsageError", "ClaudeUsageError", "ValidationError"].includes(error.constructor.name);
  const libraryCode = (error as Error & { code?: unknown }).code;
  const joseCode = typeof libraryCode === "string" && /^ERR_(?:JWT|JWS|JOSE|JWKS|JWE)_[A-Z0-9_]+$/.test(libraryCode)
    ? libraryCode : undefined;
  return {
    type: error instanceof OperationError ? "OperationError" : providerError ? error.constructor.name : "Error",
    code: error instanceof OperationError ? error.code : joseCode ?? "UNEXPECTED_ERROR",
    // These owned adapters only produce fixed validation messages or numeric
    // HTTP statuses, never provider-supplied strings or payloads.
    detail: providerError ? error.message : undefined,
    stack: error.stack?.split("\n").slice(1).filter((line) => /^\s+at /.test(line))
      .map((line) => line.replace(/https?:\/\/\S+/g, "[remote-frame]")),
    cause: depth < 3 && error.cause ? safeError(error.cause, depth + 1) : undefined,
  };
}
type Fields = {
  requestId?: string; runId?: string; provider?: string; stage?: string;
  durationMs?: number; attempt?: number; status?: number; count?: number;
  failed?: number; nextAlarm?: number; retryCount?: number; error?: unknown;
  calendarRef?: string; detail?: string;
};
export function log(event: string, fields: Fields = {}) {
  const { error, ...safe } = fields;
  const entry = JSON.stringify({ timestamp: new Date().toISOString(), event, ...safe,
    ...(error === undefined ? {} : { error: safeError(error) }) });
  if (error === undefined) console.info(entry);
  else console.error(entry);
}
