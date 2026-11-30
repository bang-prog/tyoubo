// レジ締めの報告メール(仕様書 §5 F4)。メールアプリを開くための宛先・件名・本文を作る。
// 送信そのものは、メールアプリでオーナーが押す。このアプリは売上のデータを外に送らない。

import { formatYen } from './money'
import { formatBusinessDate } from './time'

export type ClosingMailInput = {
  businessDate: string
  /** 保存したレジ締め */
  closing: {
    openingFloat: number
    cashSales: number
    refundsTotal: number
    expected: number
    countedTotal: number
    difference: number
    memo: string
  }
  /** その日の集計 */
  day: { count: number; salesIncl: number; salesTax: number; salesExcl: number; refundIncl: number; netIncl: number }
  /** カテゴリー別の売上 */
  categories: { name: string; qty: number; amountIncl: number }[]
}

const signed = (n: number) => (n === 0 ? '±¥0' : `${n > 0 ? '+' : '−'}${formatYen(Math.abs(n))}`)

/** 件名と本文を作る。 */
export function buildClosingMail(input: ClosingMailInput): { subject: string; body: string } {
  const { businessDate, closing, day, categories } = input
  const status = closing.difference === 0 ? '過不足なし' : closing.difference > 0 ? '過剰' : '不足'
  const lines = [
    `${formatBusinessDate(businessDate)} のレジ締め`,
    '',
    `会計: ${day.count}件`,
    `売上(税込): ${formatYen(day.salesIncl)}`,
    `  税抜 ${formatYen(day.salesExcl)} / うち消費税 ${formatYen(day.salesTax)}`,
    `返金: ${formatYen(day.refundIncl)}`,
    `差引売上: ${formatYen(day.netIncl)}`,
    '',
    '【カテゴリー別の売上】',
    ...(categories.length === 0
      ? ['(売上なし)']
      : categories.map((c) => `${c.name}  ${c.qty}点  ${formatYen(c.amountIncl)}`)),
    '',
    '【レジの現金】',
    `釣り銭準備金: ${formatYen(closing.openingFloat)}`,
    `現金の売上: ${formatYen(closing.cashSales)}`,
    `現金の返金: ${formatYen(closing.refundsTotal)}`,
    `レジにあるはずの現金: ${formatYen(closing.expected)}`,
    `数えた現金: ${formatYen(closing.countedTotal)}`,
    `過不足: ${signed(closing.difference)}(${status})`,
  ]
  if (closing.memo) lines.push(`メモ: ${closing.memo}`)
  return {
    subject: `【レジ締め】${businessDate} 売上 ${formatYen(day.salesIncl)}`,
    body: lines.join('\n'),
  }
}

/** メールアプリを開く mailto: の URL。宛先が空でも作れる(メールアプリで宛先を入れる) */
export function mailtoUrl(to: string, mail: { subject: string; body: string }): string {
  return `mailto:${to.trim()}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`
}

/** 宛先として使えるメールアドレスか(空は使えない) */
export function isEmailAddress(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

