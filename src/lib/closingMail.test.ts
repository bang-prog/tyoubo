import { describe, expect, it } from 'vitest'
import { buildClosingMail, isEmailAddress, mailtoUrl, type ClosingMailInput } from './closingMail'

const input: ClosingMailInput = {
  businessDate: '2026-11-30',
  closing: { openingFloat: 30000, cashSales: 12000, refundsTotal: 1000, expected: 41000, countedTotal: 40900, difference: -100, memo: '両替あり' },
  day: { count: 3, salesIncl: 12000, salesTax: 1090, salesExcl: 10910, refundIncl: 1000, netIncl: 11000 },
  categories: [
    { name: '洋服', qty: 4, amountIncl: 9000 },
    { name: '小物', qty: 2, amountIncl: 3000 },
  ],
}

describe('buildClosingMail', () => {
  it('件名に日付と売上、本文に集計・カテゴリー別・レジの現金・過不足・メモを書く', () => {
    const { subject, body } = buildClosingMail(input)
    expect(subject).toBe('【レジ締め】2026-11-30 売上 ¥12,000')
    expect(body).toContain('2026年11月30日(月) のレジ締め')
    expect(body).toContain('会計: 3件')
    expect(body).toContain('洋服  4点  ¥9,000')
    expect(body).toContain('小物  2点  ¥3,000')
    expect(body).toContain('レジにあるはずの現金: ¥41,000')
    expect(body).toContain('数えた現金: ¥40,900')
    expect(body).toContain('過不足: −¥100(不足)')
    expect(body).toContain('メモ: 両替あり')
  })

  it('過不足なしのときと、メモ・売上がないとき', () => {
    const { body } = buildClosingMail({
      ...input,
      closing: { ...input.closing, difference: 0, memo: '' },
      categories: [],
    })
    expect(body).toContain('過不足: ±¥0(過不足なし)')
    expect(body).toContain('(売上なし)')
    expect(body).not.toContain('メモ:')
  })
})

describe('mailtoUrl', () => {
  it('宛先・件名・本文を URL に入れる。改行も含めて符号化する', () => {
    const url = mailtoUrl(' a@example.com ', { subject: '件名 1', body: '1行目\n2行目' })
    expect(url).toBe(`mailto:a@example.com?subject=${encodeURIComponent('件名 1')}&body=${encodeURIComponent('1行目\n2行目')}`)
    expect(url).toContain('%0A')
  })

  it('宛先が空でも作れる', () => {
    expect(mailtoUrl('', { subject: 's', body: 'b' })).toBe('mailto:?subject=s&body=b')
  })
})

describe('isEmailAddress', () => {
  it('メールアドレスの形かを調べる', () => {
    expect(isEmailAddress('owner@example.com')).toBe(true)
    expect(isEmailAddress('owner@example')).toBe(false)
    expect(isEmailAddress('owner example.com')).toBe(false)
    expect(isEmailAddress('')).toBe(false)
  })
})
