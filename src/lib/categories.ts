// 会計で選ぶ固定のカテゴリーと割引(仕様書 §5 F2)。
// カテゴリーは画面で増やしたり変えたりしない。名前は売上の記録にそのまま書き写す。

export const REGISTER_CATEGORIES = [
  'smilebird',
  'so',
  'SUNVALLEY',
  'Bliss Bunch',
  'Dgy',
  'スーパーデリバリー',
  '洋服',
  '小物',
  '小山産業',
  'Diu',
  'その他',
  '委託販売',
] as const

export type RegisterCategory = (typeof REGISTER_CATEGORIES)[number]

export function isRegisterCategory(value: unknown): value is RegisterCategory {
  return typeof value === 'string' && (REGISTER_CATEGORIES as readonly string[]).includes(value)
}

/** 割引のボタン。押すと、入力した定価からその割合を引く */
export const DISCOUNT_PERCENTS = [10, 20, 30, 50] as const
export type DiscountPercent = (typeof DISCOUNT_PERCENTS)[number]

export function isDiscountPercent(value: unknown): value is DiscountPercent {
  return typeof value === 'number' && (DISCOUNT_PERCENTS as readonly number[]).includes(value)
}

/** 割引後の1点の金額。1円未満は切り捨てる。割引なしなら定価のまま */
export function discountedPrice(listPriceIncl: number, percent: number | null | undefined): number {
  if (!percent) return listPriceIncl
  return Math.floor((listPriceIncl * (100 - percent)) / 100)
}

/** 1行あたりの数量の上限 */
export const MAX_QTY = 99
