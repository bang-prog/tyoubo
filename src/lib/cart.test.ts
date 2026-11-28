import { describe, expect, it } from 'vitest'
import { cartCount, cartLinesTotal, cartReducer, type CartAction, type CartLine } from './cart'

const line = (id: string, unitPriceIncl: number, qty = 1): CartLine => ({
  id,
  category: '洋服',
  listPriceIncl: unitPriceIncl,
  unitPriceIncl,
  qty,
  discountPercent: null,
})
const run = (...actions: CartAction[]): CartLine[] => actions.reduce(cartReducer, [])

describe('cartReducer', () => {
  it('入れた順に行が増える(同じ金額でも別の行)', () => {
    const lines = run({ type: 'add', line: line('a', 3000) }, { type: 'add', line: line('b', 3000) })
    expect(lines.map((l) => l.id)).toEqual(['a', 'b'])
  })

  it('数量を変える。1〜99の範囲に収める', () => {
    const base = run({ type: 'add', line: line('a', 1000) })
    expect(cartReducer(base, { type: 'setQty', id: 'a', qty: 3 })[0].qty).toBe(3)
    expect(cartReducer(base, { type: 'setQty', id: 'a', qty: 0 })[0].qty).toBe(1)
    expect(cartReducer(base, { type: 'setQty', id: 'a', qty: 500 })[0].qty).toBe(99)
  })

  it('1行だけ消す・すべて取り消す', () => {
    const lines = run({ type: 'add', line: line('a', 1000) }, { type: 'add', line: line('b', 2000) })
    expect(cartReducer(lines, { type: 'remove', id: 'a' }).map((l) => l.id)).toEqual(['b'])
    expect(cartReducer(lines, { type: 'clear' })).toEqual([])
  })
})

describe('合計', () => {
  it('単価 × 数量の合計と、点数', () => {
    const lines = [line('a', 3000, 2), line('b', 990)]
    expect(cartLinesTotal(lines)).toBe(6990)
    expect(cartCount(lines)).toBe(3)
  })
})
