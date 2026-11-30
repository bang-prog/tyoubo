import { describe, expect, it } from 'vitest'
import { countedTotal, DENOMINATIONS, differenceOf, expectedCash, nextCountText } from './closing'

describe('countedTotal', () => {
  it('額面 × 枚数を足す', () => {
    expect(countedTotal({ '10000': 2, '1000': 5, '100': 3, '1': 4 })).toBe(25304)
  })

  it('全部の金種を1枚ずつ', () => {
    const all = Object.fromEntries(DENOMINATIONS.map((d) => [d.key, 1]))
    expect(countedTotal(all)).toBe(18666)
  })

  it('何も入れていなければ0円', () => {
    expect(countedTotal({})).toBe(0)
  })
})

describe('expectedCash', () => {
  it('準備金 + 現金売上 − 返金', () => {
    expect(expectedCash({ openingFloat: 30000, cashSales: 15940, refundsTotal: 1980 })).toBe(43960)
  })
})

describe('differenceOf', () => {
  it('ぴったり・多い・足りない', () => {
    expect(differenceOf(43960, 43960)).toEqual({ difference: 0, status: 'even' })
    expect(differenceOf(44000, 43960)).toEqual({ difference: 40, status: 'over' })
    expect(differenceOf(43860, 43960)).toEqual({ difference: -100, status: 'short' })
  })
})

describe('nextCountText(枚数を数字で入力する)', () => {
  it('タップした直後の最初の入力は、入っていた数字を置き換える', () => {
    expect(nextCountText('37', '375', true)).toBe('5')
    expect(nextCountText('37', '3712', true)).toBe('12')
  })

  it('置き換えの待ちでないときは、打った内容のまま(続けて打った数字は後ろに足される)', () => {
    expect(nextCountText('5', '51', false)).toBe('51')
    expect(nextCountText('37', '3', false)).toBe('3') // Backspace
    expect(nextCountText('', '8', true)).toBe('8') // 空の枠は置き換えるものがない
  })

  it('置き換えの待ちで文字だけを打っても、入っていた数字は消さない', () => {
    expect(nextCountText('37', '37a', true)).toBeNull()
  })

  it('数字以外は取り除き、上限(5桁)を超える分は入れない', () => {
    expect(nextCountText('', '1a2b', false)).toBe('12')
    expect(nextCountText('', '1234567', false)).toBe('12345')
  })
})
