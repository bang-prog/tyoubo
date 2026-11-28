import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createCategorySale } from './categorySales'
import { createDB, type AppDB } from './db'
import { ValidationError } from './errors'
import { loadLedger } from './ledger'
import { createRefund } from './refunds'

let db: AppDB
const at = new Date(2026, 10, 4, 14, 5, 9)

beforeEach(() => {
  db = createDB(`test-${crypto.randomUUID()}`)
})
afterEach(async () => {
  await db.delete()
})

describe('createCategorySale', () => {
  it('カテゴリーと金額と数量から会計を保存し、押した割引を記録する', async () => {
    const sale = await createCategorySale(
      db,
      {
        lines: [
          { category: '洋服', listPriceIncl: 3000, qty: 2, discountPercent: 20 },
          { category: '小物', listPriceIncl: 990, qty: 1 },
        ],
        received: 10000,
        expectedTotal: 5790,
      },
      at,
    )
    expect(sale).toMatchObject({
      saleNo: '20261104-001',
      totalIncl: 5790, // 洋服 3,000円の20%引き = 2,400円 × 2点 + 小物 990円
      taxAmount: 526, // floor(5790 × 10 / 110)
      received: 10000,
      change: 4210,
      paymentMethod: 'cash',
    })
    const items = await db.saleItems.where('saleId').equals(sale.id).sortBy('lineNo')
    expect(items.map((i) => [i.categoryName, i.listPriceIncl, i.unitPriceIncl, i.qty, i.lineTotal, i.discountPercent])).toEqual([
      ['洋服', 3000, 2400, 2, 4800, 20],
      ['小物', 990, 990, 1, 990, undefined],
    ])
  })

  it('割引後の金額は1円未満を切り捨てる', async () => {
    const sale = await createCategorySale(
      db,
      { lines: [{ category: 'so', listPriceIncl: 1990, qty: 1, discountPercent: 30 }], received: 2000, expectedTotal: 1393 },
      at,
    )
    expect(sale.items[0].unitPriceIncl).toBe(1393) // 1990 × 0.7 = 1393
    const odd = await createCategorySale(
      db,
      { lines: [{ category: 'so', listPriceIncl: 999, qty: 1, discountPercent: 10 }], received: 1000, expectedTotal: 899 },
      at,
    )
    expect(odd.items[0].unitPriceIncl).toBe(899) // 899.1 → 899
  })

  it('入力が正しくないときは保存しない', async () => {
    const ok = { category: '洋服', listPriceIncl: 1000, qty: 1 }
    const run = (line: object, received = 1000, expectedTotal = 1000) =>
      createCategorySale(db, { lines: [{ ...ok, ...line }], received, expectedTotal }, at)
    await expect(createCategorySale(db, { lines: [], received: 0, expectedTotal: 0 }, at)).rejects.toThrow(ValidationError)
    await expect(run({ category: 'ない店' })).rejects.toThrow('カテゴリー')
    await expect(run({ listPriceIncl: 0 }, 0, 0)).rejects.toThrow('金額')
    await expect(run({ qty: 0 })).rejects.toThrow('数量')
    await expect(run({ discountPercent: 15 })).rejects.toThrow('割引')
    await expect(run({ listPriceIncl: 1, discountPercent: 50 }, 0, 0)).rejects.toThrow('0円')
    await expect(run({}, 500)).rejects.toThrow('お預かりが足りません')
    await expect(run({}, 1000, 900)).rejects.toThrow('合計が変わりました')
    expect(await db.sales.count()).toBe(0)
  })

  it('返品は金額で記録でき、在庫は触らない', async () => {
    const sale = await createCategorySale(
      db,
      { lines: [{ category: '洋服', listPriceIncl: 3000, qty: 2 }], received: 6000, expectedTotal: 6000 },
      at,
    )
    const refund = await createRefund(db, { saleId: sale.id, items: [{ saleItemId: sale.items[0].id, qty: 1 }] }, at)
    expect(refund.amountIncl).toBe(3000)
    expect((await db.saleItems.get(sale.items[0].id))!.returnedQty).toBe(1)
  })

  it('帳簿のカテゴリー別に、店ごとの売上が入る', async () => {
    await createCategorySale(db, { lines: [{ category: 'smilebird', listPriceIncl: 2000, qty: 3 }], received: 6000, expectedTotal: 6000 }, at)
    await createCategorySale(
      db,
      {
        lines: [
          { category: 'smilebird', listPriceIncl: 1000, qty: 1, discountPercent: 50 },
          { category: '委託販売', listPriceIncl: 4000, qty: 1 },
        ],
        received: 5000,
        expectedTotal: 4500,
      },
      at,
    )
    const ledger = await loadLedger(db, 'day', '2026-11', '2026-11-30')
    expect(ledger.categories.map((c) => [c.name, c.qty, c.amountIncl])).toEqual([
      ['smilebird', 4, 6500],
      ['委託販売', 1, 4000],
    ])
  })
})
