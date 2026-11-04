import { KansokuError, type SerializedKansokuError } from "@kansoku-ui/api"

/**
 * What a server function returns. Start serializes a thrown Error as its message only, which
 * would lose a problem document's `code`, `status`, and `retryable`, so failures cross the
 * boundary as data.
 */
export type KansokuResult<Data> =
  | { ok: true; data: Data }
  | { ok: false; error: SerializedKansokuError }

/** Unwraps a server function's result in the browser, rethrowing the original `KansokuError`. */
export function unwrap<Data>(result: KansokuResult<Data>): Data {
  if (result.ok) return result.data
  throw KansokuError.fromJSON(result.error)
}
