# レジ帳簿 アーキテクチャ

- 更新:2026-11-28(v1.8:会計をカテゴリーと金額の入力に作り替え、支払いは現金のみ、商品管理は画面から外した。v1.9:会計の削除を追加。v1.10:iPad 横画面の高さ調整、テンキーの並び、レジ締めのメール。実機での確認はこれから)
- 仕様:[spec.md](spec.md)

図は Mermaid で書いています。GitHub ではそのまま図として表示されます。

---

## 1. 全体の構成

サーバーは画面のファイルを配るだけです。**データはお店の端末のブラウザの中(IndexedDB)にだけ保存し、外には送りません。**

```mermaid
flowchart LR
  dev["開発用の PC<br/>コードを書く"] -- "git push" --> gh["GitHub<br/>bang-prog/tyoubo"]
  gh -- "main にプッシュすると自動デプロイ" --> cf["Cloudflare Pages<br/>https://tyoubo.pages.dev/<br/>画面のファイルを配る"]

  subgraph device["お店の端末(iPhone)"]
    browser["ホーム画面のアプリ(PWA)<br/>レジ帳簿"]
    idb[("IndexedDB<br/>会計・返品・レジ締め・設定<br/>(商品・在庫のデータも残してある)")]
    sw[("サービスワーカーのキャッシュ<br/>画面のファイル・Excel の部品・フォント")]
    browser <--> idb
    browser <--> sw
  end

  cf -- "最初に開いたとき・新しい版があるときだけ" --> sw
  browser -- "Excel・バックアップ" --> files["端末のファイル<br/>ファイルアプリ・フォルダ"]
  dev -. "開発中の確認<br/>npm run dev:phone(同じ Wi-Fi)" .-> browser
```

| 部分 | 使っているもの | 状態 |
|---|---|---|
| 画面 | React + TypeScript(Vite でビルド) | 実装中 |
| データの保存 | IndexedDB(Dexie.js で操作) | 実装中 |
| 画面のファイルの配信 | Cloudflare Pages(無料プラン) | 公開済み |
| ホーム画面のアプリ・オフライン | vite-plugin-pwa(サービスワーカー) | 実装済み |
| Excel の出力 | ExcelJS | 実装中 |

### 新しい版の届き方(PWA)

会計の途中で画面が入れ替わらないように、新しい版は**自動では入れ替えず**、オーナーが「更新する」を押したときに入れ替えます。

```mermaid
sequenceDiagram
  autonumber
  actor dev as 開発(PC)
  participant cf as Cloudflare Pages
  participant sw as サービスワーカー(iPhone)
  participant app as レジ帳簿の画面
  actor owner as オーナー

  dev->>cf: main にプッシュ → 自動でビルドして公開
  sw->>cf: アプリを開いたとき・開いたままなら1時間ごとに確かめる
  cf-->>sw: 新しい版のファイル
  sw->>sw: 裏で保存しておく(今の画面はそのまま)
  sw-->>app: 新しい版がある
  app-->>owner: 「新しい版があります」(カートに商品があれば、消えることも書く)
  owner->>app: 会計が終わってから「更新する」
  app->>sw: 入れ替えて読み込み直す
  Note over sw,app: 電波がないときは、保存してある版でそのまま動く
```

---

## 2. コードの層

上の層は下の層を使いますが、下の層は上の層を知りません。計算(`src/lib`)は画面にもデータベースにも依存しないので、テストだけで正しさを確かめられます。

```mermaid
flowchart TB
  subgraph ui["画面  src/pages・src/components"]
    shell["AppShell<br/>タブ・時計<br/>(スマホでは画面下のタブバー)"]
    reg["会計<br/>RegisterPage<br/>カテゴリー・金額・割引・数量"]
    prod["商品管理 ProductsPage<br/>(v1.8 から画面に出さない)"]
    rest["会計履歴・レジ締め・帳簿<br/>設定"]
    gate["PinGate<br/>暗証番号の入力画面"]
  end

  subgraph state["画面をまたいで持つ状態  src/state"]
    cartctx["CartProvider<br/>カートの中身"]
  end

  subgraph data["データの処理  src/db"]
    catalog["catalog.ts<br/>カテゴリー・商品・在庫<br/>(隠している)"]
    csales["categorySales.ts<br/>会計の保存(v1.8)"]
    dsale["deleteSale.ts<br/>会計の削除(v1.9)"]
    sales["sales.ts<br/>商品で記録する会計(隠している)<br/>会計番号を振る処理は共通"]
    settings["settings.ts<br/>設定"]
    keep["pin.ts・backup.ts・purge.ts<br/>暗証番号・バックアップ・古いデータの削除"]
    schema["db.ts<br/>テーブルの定義"]
  end

  subgraph lib["計算  src/lib(画面にも DB にも依存しない)"]
    money["money.ts<br/>税・お釣り"]
    cash["cashInput.ts<br/>電卓の入力"]
    cartlib["cart.ts<br/>カートの行・合計"]
    cats["categories.ts<br/>固定の12カテゴリー・割引・割引後の金額"]
    mail["closingMail.ts<br/>レジ締めのメールの文面・mailto:"]
    time["time.ts<br/>日時・営業日"]
    util["id.ts・pin.ts・storage.ts<br/>id・ハッシュ化・保存状態"]
    pay["payment.ts<br/>支払い方法<br/>(古いデータの表示用)"]
  end

  idb[("IndexedDB")]

  reg --> cartctx
  reg -- "会計の確定" --> csales
  prod -. "表示・保存(今は使わない)" .-> catalog
  ui --> lib
  cartctx --> cartlib
  cartlib --> cats
  csales --> cats
  catalog --> schema
  csales --> schema
  rest -- "会計の削除" --> dsale
  rest -- "レジ締めのメール" --> mail
  dsale --> schema
  csales -- "会計番号" --> sales
  sales --> schema
  settings --> schema
  rest -- "設定・削除" --> keep
  gate -- "PIN の確認" --> keep
  keep --> schema
  keep --> util
  csales -- "id を作る" --> util
  csales --> money
  csales --> time
  sales --> util
  sales --> money
  sales --> time
  sales --> pay
  schema --> idb
```

| フォルダ | 役割 | 主なファイル |
|---|---|---|
| `src/pages` | タブごとの画面 | `RegisterPage`、`HistoryPage`、`ClosingPage`、`LedgerPage`、`SettingsPage`(`ProductsPage` は残しているが、道もタブも外している) |
| `src/components` | 画面の部品 | `AppShell`、`Modal`、`PayDialog`(お預かりの電卓)、`ChangeDialog`(完了)、`register/*`(`CategoryEntry` = カテゴリーと金額の入力、`CartPanel` = カート)、`products/*`(今は使わない)、`pin/*`(暗証番号)、`settings/*`、`guide/*`(使い方の説明)、`install/*`(ホーム画面に追加の案内) |
| `src/state` | タブを切り替えても残す状態 | `CartProvider`(カート) |
| `src/db` | データの保存・読み込み。入力のチェックとトランザクションもここ | `db.ts`、`categorySales.ts`(会計の保存)、`deleteSale.ts`(会計の削除)、`catalog.ts`・`sales.ts`(商品で記録する古い形。今は使わない)、`settings.ts`、`pin.ts`、`backup.ts`、`purge.ts`、`errors.ts` |
| `src/lib` | 計算だけの関数 | `money.ts`、`cashInput.ts`、`cart.ts`、`categories.ts`(固定のカテゴリー・割引)、`closingMail.ts`(レジ締めのメールの文面と mailto:)、`time.ts`、`labels.ts`、`payment.ts`(支払い方法。古いデータの表示用)、`variantOptions.ts`(サイズと色の候補。今は使わない)、`id.ts`(id を作る)、`pin.ts`(ハッシュ化)、`storage.ts`(保存状態) |
| `src/styles` | 色・文字・共通の部品の見た目 | `global.css` |

**決まりごと**
- 画面から IndexedDB を直接さわらない。必ず `src/db` の関数を通す。
- 入力のチェックは `src/db` の関数の中で行う。どの画面から保存しても同じ決まりが守られる。
- 画面の表示は `useLiveQuery` で読む。保存するとデータベースが変わり、画面は自動で描き直される。
- 金額はすべて円単位の整数で扱う。

---

## 3. 画面の配置(スマホと PC)

使う端末は iPhone なので、**スマホの縦向き(幅 360〜430px)を基準**にしています(仕様書 §10.1)。画面の幅が **760px 以下**ならスマホの配置、それより広ければ PC・iPad の配置にします。切り替えは CSS(`@media (max-width: 760px)`)だけで行い、画面の部品は同じものを使います。

```mermaid
flowchart LR
  subgraph pc["PC・iPad(幅 761px 以上)"]
    direction TB
    pcHead["ヘッダー<br/>アプリ名・5つのタブ・時計"]
    pcMain["画面<br/>左右2列(一覧と明細、入力とカートなど)"]
    pcHead --- pcMain
  end

  subgraph phone["iPhone(幅 760px 以下)"]
    direction TB
    spHead["ヘッダー<br/>アプリ名・時計"]
    spMain["画面<br/>1列。一覧と明細は切り替えて全面に出す"]
    spTabs["タブバー(画面下に固定)<br/>アイコン付きの5つのタブ"]
    spHead --- spMain --- spTabs
  end
  pc ~~~ phone
```

| 画面 | iPhone での配置 |
|---|---|
| 全体 | タブは画面下に固定し、親指で押せるようにする。ノッチとホームバーにはセーフエリアの余白をとる |
| 会計 | カテゴリーのボタンと電卓の入力欄を全面に出し、下に「合計 / 点数 / 会計へ」のバーを固定。「会計へ」でカートが下から開く |
| お預かりの電卓 | 縦1列。キーの高さを画面の高さ(dvh)に合わせ、スクロールせずに収める |
| 会計履歴 | 一覧から選ぶと明細を全面に開き、「一覧に戻る」で戻る。表は列を減らす |
| 帳簿 | 表は横スクロール。日付の列は左に残す。集計の数字は小さくまとめる |
| 入力欄 | 文字は 16px 以上(iPhone の Safari がタップしたときに画面を拡大しないように) |

スマホの会計は次の順に進みます。

```mermaid
stateDiagram-v2
  [*] --> カテゴリーを選ぶ
  カテゴリーを選ぶ --> 定価を入れる: カテゴリーのボタン
  定価を入れる --> 定価を入れる: 割引ボタン(10・20・30・50%)と数量
  定価を入れる --> カテゴリーを選ぶ: 会計に追加(カートに1行入る)
  カテゴリーを選ぶ --> カート: 下のバーの「会計へ」
  カート --> カテゴリーを選ぶ: 閉じる(別の行を足す)
  カート --> 電卓: 会計(お預かり金額を入力)
  電卓 --> カート: 戻る
  電卓 --> お釣り: 会計を確定
  お釣り --> カテゴリーを選ぶ: 次のお客様へ(カートは空に)
```

**開発中に iPhone で確かめるとき**:PC で `npm run dev:phone` を実行し、同じ Wi-Fi の iPhone から表示された `http://PC の IP アドレス:5173` を開きます。http で開くと暗証番号は使えません(https か localhost でしか使えない機能のため)。データの id は http でも作れるようにしてあります(`src/lib/id.ts`)。

---

## 4. データの構造

```mermaid
erDiagram
  categories ||--o{ products : "分類する(今は使わない)"
  products ||--|{ variants : "サイズ×色(今は使わない)"
  sales ||--|{ saleItems : "明細"
  variants ||--o{ saleItems : "古い会計だけ"
  sales ||--o{ refunds : "返品"
  refunds ||--|{ refundItems : "返品の明細"
  saleItems ||--o{ refundItems : "返品した明細"

  categories {
    string id PK
    string name
    number sortOrder
  }
  products {
    string id PK
    string categoryId FK
    string name
    number priceIncl "税込"
    number cost
    boolean isActive "false で削除済み"
  }
  variants {
    string id PK
    string productId FK
    string size
    string color
    number stock "マイナスもあり"
    boolean isActive
  }
  sales {
    string id PK
    string saleNo "YYYYMMDD-NNN"
    string businessDate
    number totalIncl
    number taxAmount
    number received
    number change
    string paymentMethod "v1.8 からは常に cash"
  }
  saleItems {
    string id PK
    string saleId FK
    string variantId FK "v1.8 の会計では空"
    string productName "会計時点の値。v1.8 ではカテゴリー名"
    string categoryName "売上の集計に使う"
    number listPriceIncl "定価(v1.8)"
    number discountPercent "10・20・30・50(v1.8)"
    number unitPriceIncl "割引後の単価"
    number qty
    number returnedQty
  }
  refunds {
    string id PK
    string saleId FK
    string businessDate "返品した日"
    number amountIncl
    string paymentMethod "元の会計と同じ"
  }
  refundItems {
    string id PK
    string refundId FK
    string saleItemId FK
    number qty
  }
  closings {
    string businessDate PK
    number openingFloat
    number countedTotal
    number difference
  }
  settings {
    string key PK
    any value
  }
```

- v1.8 から、会計は商品と結びつけず、明細(カートの1行)にカテゴリー名・定価・割引・割引後の単価を書き写す。カテゴリー別の売上は明細の `categoryName` で集計する。
- 商品・サイズ・色(`products`、`variants`、`categories`)は、画面から隠しているだけでデータは残している。商品は消さずに `isActive: false` にする(論理削除)。
- 新しい項目(`listPriceIncl`、`discountPercent`)は、なくてもよい項目として足しただけで、テーブルの形(Dexie のバージョン)は変えていない。
- 返品(`refunds`、`refundItems`)はステップ⑨、レジ締め(`closings`)はステップ⑩から使っている。

---

## 5. 会計の流れ(v1.8)

```mermaid
sequenceDiagram
  actor owner as オーナー
  participant reg as 会計画面
  participant cart as カート(CartProvider)
  participant pay as 電卓画面
  participant cs as categorySales.ts
  participant idb as IndexedDB

  loop お客様が買うカテゴリーごと
    owner->>reg: カテゴリーを選び、定価を入力
    opt 割引するとき
      owner->>reg: 割引ボタン(10・20・30・50%)
      reg-->>owner: 割引後の金額を表示(1円未満は切り捨て)
    end
    owner->>reg: 数量(最初は1)→「会計に追加」
    reg->>cart: 1行を追加(カテゴリー・定価・割引後の単価・数量・割引)
  end
  owner->>pay: 「会計」→ お預かりを入力
  pay->>reg: 会計を確定
  reg->>cs: createCategorySale(各行の定価・割引・数量, お預かり, 画面の合計)
  cs->>idb: トランザクションを始める
  cs->>cs: カテゴリー・金額・数量・割引を確かめ、割引後の単価と合計を計算し直す
  alt 入力が正しくない・合計が違う・お預かりが足りない
    cs-->>reg: エラー(何も保存しない)
    reg-->>owner: 電卓画面にエラーを表示(カートは残す)
  else 問題なし
    cs->>idb: 会計番号を振る
    cs->>idb: 会計(現金)と明細を保存
    cs-->>reg: 保存した会計
    reg->>cart: カートを空にする
    reg-->>owner: お釣りと会計番号を表示
  end
  Note over reg,idb: 在庫は触らない。帳簿のカテゴリー別の売上は、明細のカテゴリー名で集計する
```

---

## 6. 実装の状況

| # | 機能 | 主なファイル | 状態 |
|---|---|---|---|
| 1 | プロジェクトの準備 | `package.json`、`vite.config.ts`、`eslint.config.js` | ✅ |
| 2 | 金額計算 | `src/lib/money.ts` | ✅ |
| 3 | 画面の枠 | `src/components/AppShell.tsx` | ✅ |
| 4 | 電卓画面 | `src/components/PayDialog.tsx`、`src/lib/cashInput.ts` | ✅ |
| 5 | データの土台 | `src/db/db.ts`、`src/db/types.ts`、`src/db/settings.ts` | ✅ |
| 6 | 商品管理 | `src/db/catalog.ts`、`src/components/products/*` | ✅ 実装済み。v1.8 から画面に出さない(コードは残してある) |
| 7 | 会計 | `src/db/sales.ts`、`src/lib/cart.ts`、`src/components/register/*` | ✅ v1.8 で作り替え(下の 15) |
| 8 | 会計履歴 | `src/db/history.ts`、`src/components/history/*` | ✅ |
| 9 | 返品 | `src/db/refunds.ts`、`SaleDetailPanel.tsx` | ✅ |
| 10 | レジ締め | `src/db/closings.ts`、`src/lib/closing.ts`、`src/components/closing/*` | ✅ |
| 11 | 帳簿と Excel 出力 | `src/db/ledger.ts`、`src/lib/ledgerExcel.ts`、`src/components/ledger/*` | ✅ |
| 12 | 設定(暗証番号、バックアップ、古いデータの削除) | `src/db/pin.ts`、`src/db/backup.ts`、`src/db/purge.ts`、`src/components/pin/*`、`src/components/settings/*`、`PurgeDialog.tsx` | ✅ |
| 13 | スマホ対応(仕様書 §10.1) | `AppShell`、各画面の `*.module.css`(幅 760px 以下の指定)、`src/lib/id.ts` | ✅ |
| 14 | PWA と実機での確認 | `vite.config.ts`、`public/_headers`、`public/*.png`、`UpdatePrompt.tsx`、`install/*`、`src/lib/install.ts` | 🔶 PWA は実装済み。iPhone の実機での確認はこれから |
| 15 | 会計の作り替え(v1.8):カテゴリーと定価の入力、割引、数量、現金のみ、商品管理を隠す | `src/db/categorySales.ts`、`src/lib/categories.ts`、`src/lib/cart.ts`、`src/components/register/CategoryEntry.tsx`、`CartPanel.tsx`、`RegisterPage.tsx` | ✅ |
| 17 | iPad 横画面の高さ調整、テンキーの並び、レジ締めのメール(v1.10) | `CategoryEntry.module.css`、`src/lib/cashInput.ts`、`src/lib/closingMail.ts`、`ClosingMail.tsx`、`SettingsPage.tsx` | ✅ |
| 16 | 会計の削除と、入力を消すボタン(v1.9) | `src/db/deleteSale.ts`、`SaleDetailPanel.tsx`、`HistoryPage.tsx`、`CategoryEntry.tsx` | ✅ |
