import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addCategory, loadCatalog, saveProduct } from './catalog'
import { createCategorySale } from './categorySales'
import { createDB, type AppDB } from './db'
import { deleteSale } from './deleteSale'
import { loadLedger } from './ledger'
import { createRefund } from './refunds'
import { createSale } from './sales'

let db: AppDB
const at = new Date(2026, 10, 4, 14, 5, 9)

beforeEach(() => {
  db = createDB(`test-${crypto.randomUUID()}`)
})
afterEach(async () => {
  await db.delete()
})

const sell = (category: string, price: number, qty = 1) =>
  createCategorySale(db, { lines: [{ category, listPriceIncl: price, qty }], received: price * qty, expectedTotal: price * qty }, at)

describe('deleteSale', () => {
  it('会計・明細・返品を完全に消す。ほかの会計は残る', async () => {
    const a = await sell('洋服', 3000, 2)
    const b = await sell('小物', 990)
    await createRefund(db, { saleId: a.id, items: [{ saleItemId: a.items[0].id, qty: 1 }] }, at)

    expect(await deleteSale(db, a.id)).toEqual({ saleNo: a.saleNo, refundCount: 1 })

    expect(await db.sales.toArray()).toHaveLength(1)
    expect((await db.sales.toArray())[0].id).toBe(b.id)
    expect(await db.saleItems.toArray()).toHaveLength(1)
    expect(await db.refunds.count()).toBe(0)
    expect(await db.refundItems.count()).toBe(0)
  })

  it('帳簿の売上・カテゴリー別から消える', async () => {
    const a = await sell('洋服', 3000)
    await sell('小物', 990)
    await deleteSale(db, a.id)
    const ledger = await loadLedger(db, 'day', '2026-11', '2026-11-30')
    expect(ledger.total.salesIncl).toBe(990)
    expect(ledger.categories.map((c) => c.name)).toEqual(['小物'])
  })

  it('会計番号は、消した会計の番号をあとから振り直せる', async () => {
    const a = await sell('洋服', 1000)
    await deleteSale(db, a.id)
    expect((await sell('洋服', 1000)).saleNo).toBe('20261104-001')
  })

  it('存在しない会計はエラー', async () => {
    await expect(deleteSale(db, 'ない')).rejects.toThrow('見つかりません')
  })

  it('商品で記録した古い会計は、減らした在庫を戻す(返品で戻した分は除く)', async () => {
    const cat = await addCategory(db, 'トップス')
    await saveProduct(db, {
      name: 'シャツ',
      categoryId: cat,
      priceIncl: 1000,
      cost: 0,
      sizes: ['F'],
      colors: ['白'],
      stocks: [{ size: 'F', color: '白', stock: 10 }],
    })
    const variantId = (await loadCatalog(db)).products[0].variants[0].id
    const sale = await createSale(db, { lines: [{ variantId, qty: 4 }], received: 4000, expectedTotal: 4000 }, at)
    await createRefund(db, { saleId: sale.id, items: [{ saleItemId: sale.items[0].id, qty: 1 }] }, at)
    expect((await db.variants.get(variantId))!.stock).toBe(7) // 10 - 4 + 1(返品)
    await deleteSale(db, sale.id)
    expect((await db.variants.get(variantId))!.stock).toBe(10)
  })
})
