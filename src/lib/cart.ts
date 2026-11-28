// カートの中身(仕様書 §5 F2)。
// 1行 = カテゴリー + 定価 + 割引後の単価(税込) + 数量 + 押した割引ボタン。商品や在庫とは結びつかない。

import { cartTotal } from './money'
import { MAX_QTY, type DiscountPercent, type RegisterCategory } from './categories'

export type CartLine = {
  /** カートの中で行を区別する id */
  id: string
  category: RegisterCategory
  /** 入力した定価(税込) */
  listPriceIncl: number
  /** 割引後の1点の金額(税込)。割引なしなら定価と同じ */
  unitPriceIncl: number
  qty: number
  /** 押した割引ボタン */
  discountPercent: DiscountPercent | null
}

export type CartAction =
  | { type: 'add'; line: CartLine }
  | { type: 'remove'; id: string }
  | { type: 'setQty'; id: string; qty: number }
  | { type: 'clear' }

const clampQty = (qty: number) => Math.min(MAX_QTY, Math.max(1, Math.trunc(qty)))

export function cartReducer(lines: CartLine[], action: CartAction): CartLine[] {
  switch (action.type) {
    case 'add':
      return [...lines, { ...action.line, qty: clampQty(action.line.qty) }]
    case 'remove':
      return lines.filter((l) => l.id !== action.id)
    case 'setQty':
      return lines.map((l) => (l.id === action.id ? { ...l, qty: clampQty(action.qty) } : l))
    case 'clear':
      return []
  }
}

/** カートの税込合計 */
export function cartLinesTotal(lines: CartLine[]): number {
  return cartTotal(lines)
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty, 0)
}
