import { useEffect, useReducer, useRef, useState } from 'react'
import { CASH_KEYS, cashInputReducer, toAmount } from '../../lib/cashInput'
import {
  discountedPrice,
  DISCOUNT_PERCENTS,
  MAX_QTY,
  REGISTER_CATEGORIES,
  type DiscountPercent,
  type RegisterCategory,
} from '../../lib/categories'
import { formatYen } from '../../lib/money'
import styles from './CategoryEntry.module.css'

export type EnteredLine = {
  category: RegisterCategory
  /** 入力した定価 */
  listPriceIncl: number
  /** 割引後の1点の金額 */
  unitPriceIncl: number
  qty: number
  discountPercent: DiscountPercent | null
}

type Props = { onAdd: (line: EnteredLine) => void }

/**
 * 会計画面の入力部分(仕様書 §5 F2)。カテゴリーを選び、定価を入れ、押すなら割引ボタン、数量(最初は1)を決めて
 * 「会計に追加」を押す。割引ボタンを押すと、定価から割合を引いた金額になる。
 */
export default function CategoryEntry({ onAdd }: Props) {
  const [category, setCategory] = useState<RegisterCategory | null>(null)
  const [input, dispatch] = useReducer(cashInputReducer, '')
  const [discount, setDiscount] = useState<DiscountPercent | null>(null)
  const [qty, setQty] = useState(1)
  const entryRef = useRef<HTMLDivElement>(null)

  const listPrice = toAmount(input)
  /** 割引後の1点の金額 */
  const amount = discountedPrice(listPrice, discount)
  const canAdd = category !== null && amount > 0

  // スマホではカテゴリーを選ぶと入力欄が画面の外になるので、見える位置まで動かす
  useEffect(() => {
    if (category) entryRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [category])

  /** 入力の途中を消して、最初の状態に戻す(カートには触らない) */
  function clearEntry() {
    setCategory(null)
    dispatch({ type: 'clear' })
    setDiscount(null)
    setQty(1)
  }

  const touched = category !== null || input !== '' || discount !== null || qty !== 1

  function add() {
    if (!category || amount <= 0) return
    onAdd({ category, listPriceIncl: listPrice, unitPriceIncl: amount, qty, discountPercent: discount })
    // 次の入力に備えて空に戻す。カテゴリーも選び直す(前のカテゴリーのまま入れ間違えないように)
    clearEntry()
  }

  return (
    <div className={styles.entry}>
      <div className={styles.categories} role="group" aria-label="カテゴリー">
        {REGISTER_CATEGORIES.map((name, i) => (
          <button
            key={name}
            type="button"
            className={styles.category}
            data-tone={i % 6}
            aria-pressed={category === name}
            onClick={() => setCategory(name)}
          >
            {name}
          </button>
        ))}
      </div>

      <div ref={entryRef} className={`panel ${styles.panel}`}>
        <div className={styles.display}>
          <span className={styles.which}>{category ?? 'カテゴリーを選んでください'}</span>
          <span className={`num ${styles.amount}`} aria-live="polite" aria-label="定価">
            {formatYen(listPrice)}
          </span>
        </div>
        {/* 割引ボタンを押したら、割引後の金額に置き換える(高さが変わらないように、同じ場所に出す) */}
        <p className={styles.note} role={discount !== null ? 'status' : undefined}>
          {discount !== null ? (
            <>
              {discount}%引きで <b className="num">{formatYen(amount)}</b>(1円未満は切り捨て)
            </>
          ) : (
            '1点の定価(税込)を入れます。割引するときは、下の割引ボタンを押します'
          )}
        </p>

        <div className={styles.keys}>
          {CASH_KEYS.map((key) => (
            <button key={key} type="button" className={`num ${styles.key}`} onClick={() => dispatch({ type: 'press', key })}>
              {key}
            </button>
          ))}
          <button type="button" className={`${styles.key} ${styles.fn}`} onClick={() => dispatch({ type: 'backspace' })} aria-label="1文字消す">
            ⌫
          </button>
        </div>

        <div className={styles.options}>
        <div className={styles.row}>
          <span className={styles.rowLabel}>割引</span>
          <div className={styles.discounts} role="group" aria-label="割引">
            {DISCOUNT_PERCENTS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={discount === p}
                onClick={() => setDiscount(discount === p ? null : p)}
              >
                {p}%
              </button>
            ))}
          </div>
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>数量</span>
          <div className={styles.qty}>
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="数量を1つ減らす">
              −
            </button>
            <span className="num" aria-label="数量">
              {qty}
            </span>
            <button type="button" onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))} disabled={qty >= MAX_QTY} aria-label="数量を1つ増やす">
              ＋
            </button>
          </div>
        </div>
        </div>

        <div className={styles.footer}>
          <button type="button" className={`btn ${styles.clear}`} onClick={clearEntry} disabled={!touched}>
            入力を消す
          </button>
          <button type="button" className={`btn btn-primary ${styles.add}`} onClick={add} disabled={!canAdd}>
            会計に追加{canAdd && ` (${formatYen(amount * qty)})`}
          </button>
        </div>
      </div>
    </div>
  )
}
