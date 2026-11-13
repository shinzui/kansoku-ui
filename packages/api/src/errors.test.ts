import { describe, expect, it } from "vitest"

import { isRetentionFeatureUnsupported, KansokuError } from "./errors"

const unsupported = (detail: string, status = 400) =>
  new KansokuError({
    status,
    code: "unsupported_query_parameter",
    title: "Bad Request",
    detail,
    retryable: false,
  })

describe("isRetentionFeatureUnsupported", () => {
  it("recognises kansoku's and the fake's wording for IR-20's parameters", () => {
    expect(isRetentionFeatureUnsupported(unsupported("unsupported query parameter: period"))).toBe(
      true,
    )
    expect(isRetentionFeatureUnsupported(unsupported("retention does not accept startEvent"))).toBe(
      true,
    )
    expect(
      isRetentionFeatureUnsupported(unsupported("retention does not accept returnFilter")),
    ).toBe(true)
  })

  it("is false for another parameter, another code or anything else", () => {
    expect(isRetentionFeatureUnsupported(unsupported("unsupported query parameter: nope"))).toBe(
      false,
    )
    expect(isRetentionFeatureUnsupported(unsupported("events does not accept periodic"))).toBe(
      false,
    )
    expect(
      isRetentionFeatureUnsupported(
        new KansokuError({
          status: 400,
          code: "invalid_query_parameter",
          title: "Bad Request",
          detail: "unknown period week",
          retryable: false,
        }),
      ),
    ).toBe(false)
    expect(isRetentionFeatureUnsupported(new Error("period"))).toBe(false)
  })
})
