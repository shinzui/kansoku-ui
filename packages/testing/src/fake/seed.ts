const FNV_OFFSET = 0xcb_f2_9c_e4_84_22_23_25n
const FNV_PRIME = 0x1_00_00_00_01_b3n
const MASK = (1n << 64n) - 1n

/** 64-bit FNV-1a over the UTF-8 bytes of `text`. */
export function fnv1a64(text: string): bigint {
  let hash = FNV_OFFSET
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte)
    hash = (hash * FNV_PRIME) & MASK
  }
  return hash
}

/** The route, then parameters sorted by name with repeated values in received order. */
export function canonicalQuery(route: string, params: URLSearchParams): string {
  const names = [...new Set(params.keys())].toSorted()
  const pairs = names.flatMap((name) => params.getAll(name).map((value) => `${name}=${value}`))
  return `${route}?${pairs.join("&")}`
}

function splitmix64(state: bigint): bigint {
  let z = (state + 0x9e_37_79_b9_7f_4a_7c_15n) & MASK
  z = ((z ^ (z >> 30n)) * 0xbf_58_47_6d_1c_e4_e5_b9n) & MASK
  z = ((z ^ (z >> 27n)) * 0x94_d0_49_bb_13_31_11_ebn) & MASK
  return z ^ (z >> 31n)
}

const TWO_53 = 2 ** 53

/** A value in [0, 1) that depends only on the seed and the salts. */
export function rng(seed: bigint, ...salts: readonly (string | number)[]): number {
  const mixed = splitmix64(seed ^ fnv1a64(salts.join("\u0000")))
  return Number(mixed >> 11n) / TWO_53
}

/** A value in [low, high) from the same stream. */
export function between(
  low: number,
  high: number,
  seed: bigint,
  ...salts: readonly (string | number)[]
): number {
  return low + (high - low) * rng(seed, ...salts)
}
