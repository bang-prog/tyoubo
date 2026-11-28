// カテゴリーと金額を入力する会計の保存(仕様書 §5 F2、§9)。v1.8 から会計画面はこちらを使う。
// 商品や在庫とは結びつかない。1行 = カテゴリー + 定価(税込) + 数量 + 押した割引ボタン。割引後の単価はここで計算する。

import { discountedPrice, isDiscountPercent, isRegisterCategory, MAX_QTY } from '../lib/categories'
import { newId } from '../lib/id'
import { calcChange, cartTotal, lineTotal, MAX_RECEIVED, taxOf } from '../lib/money'
import { businessDateOf, nowIso } from '../lib/time'
import type { AppDB } from './db'
import { ValidationError } from './errors'
import { nextSaleNo } from './sales'
import { getSetting } from './settings'
import type { Sale, SaleItem } from './types'

export type CategoryLineInput = {
  category: string
  /** 1点の定価(税込)。割引ボタンを押したときは、ここから割合を引く */
  listPriceIncl: number
  qty: number
  /** 押した割引ボタン。なければ省略か null */
  discountPercent?: number | null
}

export type CreateCategorySaleInput = {
  lines: CategoryLineInput[]
  /** お預かり(現金) */
  received: number
  /** 画面に表示していた合計。保存の直前に計算し直した合計と違えば保存しない */
  expectedTotal: number
}

/**
 * 会計を確定する。支払いは現金だけ。会計と明細を1つのトランザクションで保存する。
 * 割引後の単価は定価から計算し直す(1円未満は切り捨て)。売上の集計は明細のカテゴリー名で行うので、名前を書き写して保存する。
 */
export async function createCategorySale(
  db: AppDB,
  input: CreateCategorySaleInput,
  at = new Date(),
): Promise<Sale & { items: SaleItem[] }> {
  if (input.lines.length === 0) throw new ValidationError('会計に入れたものがありません')
  for (const line of input.lines) {
    if (!isRegisterCategory(line.category)) throw new ValidationError('カテゴリーが正しくありません')
    if (!Number.isSafeInteger(line.listPriceIncl) || line.listPriceIncl < 1 || line.listPriceIncl > MAX_RECEIVED) {
      throw new ValidationError('金額が正しくありません')
    }
    if (!Number.isSafeInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY) {
      throw new ValidationError('数量が正しくありません')
    }
    if (line.discountPercent != null && !isDiscountPercent(line.discountPercent)) {
      throw new ValidationError('割引が正しくありません')
    }
    if (discountedPrice(line.listPriceIncl, line.discountPercent) < 1) {
      throw new ValidationError('割引後の金額が0円になります')
    }
  }
  if (!Number.isSafeInteger(input.received) || input.received < 0 || input.received > MAX_RECEIVED) {
    throw new ValidationError('お預かりの金額が正しくありません')
  }

  return db.transaction('rw', [db.sales, db.saleItems, db.settings], async () => {
    const saleId = newId()
    const items: SaleItem[] = input.lines.map((line, lineNo) => {
      const unitPriceIncl = discountedPrice(line.listPriceIncl, line.discountPercent)
      return {
        id: newId(),
        saleId,
        lineNo,
        // 商品とは結びつかないので空にする(返品でも在庫は触らない)
        variantId: '',
        productName: line.category,
        categoryName: line.category,
        size: '',
        color: '',
        unitPriceIncl,
        listPriceIncl: line.listPriceIncl,
        qty: line.qty,
        lineTotal: lineTotal({ unitPriceIncl, qty: line.qty }),
        returnedQty: 0,
        ...(line.discountPercent != null ? { discountPercent: line.discountPercent } : {}),
      }
    })

    const totalIncl = cartTotal(items)
    if (totalIncl !== input.expectedTotal) {
      throw new ValidationError('合計が変わりました。カートの合計を確認してください')
    }
    const result = calcChange(input.received, totalIncl)
    if (!result.ok) throw new ValidationError('お預かりが足りません')

    const taxAmount = taxOf(totalIncl, await getSetting(db, 'taxRate'))
    const businessDate = businessDateOf(at)
    const sale: Sale = {
      id: saleId,
      saleNo: await nextSaleNo(db, businessDate),
      businessDate,
      soldAt: nowIso(at),
      totalIncl,
      taxAmount,
      totalExcl: totalIncl - taxAmount,
      received: input.received,
      change: result.change,
      paymentMethod: 'cash',
    }

    await db.sales.add(sale)
    await db.saleItems.bulkAdd(items)
    return { ...sale, items }
  })
}
