// 確定した会計の削除(仕様書 §5 F3)。取り消した記録は残さず、完全に消す。

import type { AppDB } from './db'
import { ValidationError } from './errors'

/**
 * 会計を完全に消す。会計、明細、この会計への返品と返品の明細をまとめて1つのトランザクションで消す。
 * 商品で記録した古い会計(variantId がある明細)は、減らした在庫を戻す(返品で戻した分は、もう戻っているので除く)。
 * 保存済みのレジ締めの値(締めた時点の売上)は変えない。
 */
export async function deleteSale(db: AppDB, saleId: string): Promise<{ saleNo: string; refundCount: number }> {
  return db.transaction(
    'rw',
    [db.sales, db.saleItems, db.refunds, db.refundItems, db.variants],
    async () => {
      const sale = await db.sales.get(saleId)
      if (!sale) throw new ValidationError('この会計は見つかりません(すでに削除されています)')

      const items = await db.saleItems.where('saleId').equals(saleId).toArray()
      const refunds = await db.refunds.where('saleId').equals(saleId).toArray()

      for (const item of items) {
        const notReturned = item.qty - item.returnedQty
        if (!item.variantId || notReturned <= 0) continue
        const variant = await db.variants.get(item.variantId)
        if (variant) await db.variants.update(variant.id, { stock: variant.stock + notReturned })
      }

      if (refunds.length > 0) await db.refundItems.where('refundId').anyOf(refunds.map((r) => r.id)).delete()
      await db.refunds.where('saleId').equals(saleId).delete()
      await db.saleItems.where('saleId').equals(saleId).delete()
      await db.sales.delete(saleId)
      return { saleNo: sale.saleNo, refundCount: refunds.length }
    },
  )
}
