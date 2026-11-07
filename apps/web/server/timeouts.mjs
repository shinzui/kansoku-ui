/** Read once at startup, before creating the production listener. */
export function readServerTimeouts(env) {
  const value = env.KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS
  const keepAliveTimeout = value === undefined ? 95_000 : Number(value)
  if (
    (value !== undefined && !/^[0-9]+$/.test(value)) ||
    !Number.isInteger(keepAliveTimeout) ||
    keepAliveTimeout < 1_000 ||
    keepAliveTimeout > 295_000
  ) {
    throw new Error(
      "KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS must be decimal digits from 1000 through 295000 milliseconds",
    )
  }
  return { keepAliveTimeout, headersTimeout: keepAliveTimeout + 5_000 }
}
