# KeyTandem

日本語 | [English](README.en.md)

翻訳や設定ファイルをキーパスで照合・部分編集する TypeScript ライブラリと CLI です。JSON・YAML・TOML・Java Properties・LANG を組み合わせて検査できます。ファイル内の記述順が違っていても、同じキーを対応付けます。

## ブラウザで試す

[KeyTandem を開く](https://tools.oz-coden.com/keytandem/)

1. サンプルの「欠落のみ」を選び、`data.stop` の右側で「＋ 追加」を押します。
2. 「停止」と入力して確定します。欠落が解消すると、絞り込み中の一覧からこの行が消えます。
3. 「変数の不一致」に切り替え、`messages.welcome` の訳に `{player}` を補います。
4. 右側の「保存」で変更箇所と出力形式を確認し、ダウンロードします。

手元のファイルを選択するとサンプルが置き換わります。入力はブラウザ内で処理し、下書きは自動保存しません。中断するときは「作業を保存」を使用してください。片方のファイルだけを開いて形式を変換することもできます。

## インストール

Node.js 22.13 以降の 22 系または 24 以降と npm を使用します。配布パッケージは用途に合わせて選べます。

| パッケージ | 用途 |
| --- | --- |
| [@keytandem/core](https://www.npmjs.com/package/@keytandem/core) | JavaScript・TypeScript から呼び出すライブラリ。ブラウザ向けにバンドル可能 |
| [@keytandem/cli](https://www.npmjs.com/package/@keytandem/cli) | ファイルを操作するコマンド。対応する Core を依存関係として自動的にインストール |

### npm レジストリからインストールする場合

公開済みのバージョンは次のコマンドで利用できます。CLI をプロジェクトで使う場合は、ロックファイルもバージョン管理に含めてください。

```sh
npm install --save-dev @keytandem/cli
npx keytandem --help
```

CLI を単発で実行する場合は `npx @keytandem/cli check en_us.json ja_jp.json` と指定します。ライブラリだけを使う場合は `npm install @keytandem/core` を実行し、[Core](#core) の例を参照してください。

### ローカルの配布ファイルを使う場合

公開前に試す場合は、対応する 2 ファイルをプロジェクトに置いて同時に指定します。Core だけを使う場合は 1 ファイル目だけで十分です。

```sh
npm install ./keytandem-core-0.1.0.tgz ./keytandem-cli-0.1.0.tgz
npx keytandem --help
```

配布ファイルの作り方は「開発とパッケージ作成」を参照してください。

## GitHub Actions で翻訳漏れを検出する

プロジェクトのルートで `npm install --save-dev --save-exact @keytandem/cli@0.1.0` を実行し、`package.json` と `package-lock.json` をコミットします。次の内容を `.github/workflows/translations.yml` に保存し、ファイルのパスを原文、翻訳の順に指定してください。

```yaml
name: Check translations
on: [pull_request]
permissions:
  contents: read

jobs:
  translations:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
          package-manager-cache: false
      - run: npm ci --ignore-scripts --include=dev
      - run: >-
          npm exec --offline -- keytandem check locales/en_us.json locales/ja_jp.json
          --rule empty=error --rule placeholders=error
```

この例では、プルリクエストごとにロックファイルの CLI を使います。`data.stop` の欠落、空欄、`{player}` などの変数の不一致があると終了コード 1 でジョブが失敗します。翻訳側だけにあるキーは情報として表示します。ファイルを開けない場合や構文エラーは終了コード 2 です。

## 翻訳を続ける

Web 版の翻訳プリセットでは、基準側の文字列を分母にし、欠落・空文字・空白だけの訳を「未翻訳」、型違いや未確認の原文変更を「要確認」、残りを「翻訳済み」として集計します。原文と同じ訳も入力済みとして数えます。訳の品質を保証する指標ではありません。配列の中身や対象だけのキーは除きます。

- 「未翻訳」で対象を絞り込み、翻訳側の「確定して次へ」または Ctrl / ⌘ + Shift + Enter で、検索範囲内の次の未翻訳キーへ移動できます。
- 原文の変更を確認したら「確認済みにする」を選びます。確認はキーパス・旧原文・新原文・訳が一致する間だけ有効です。検査ルールの警告は別途表示されます。
- 「作業を保存」で、開いているファイルの内容、確認済みの記録、検査設定、表示条件を `.keytandem` にまとめてダウンロードします。「作業を開く」で再開できます。入力中の値は先に確定してください。取り消し履歴は引き継ぎません。作業ファイルは平文なので、原文や設定に秘密情報が含まれる場合は取り扱いに注意してください。配布用の翻訳は各列の「保存」で書き出します。

## 翻訳メモリと用語集

翻訳プリセットで訳文の編集欄を開くと、同じ原文を持つ別のキーから既存訳を提案します。空欄・空白のみ・要確認の訳は候補から除外します。同じ訳をまとめて使用件数順に並べ、使用例のキーを表示します。候補を選ぶと入力欄全体が置き換わります。「確定」までは変更されません。候補は開いているファイルから作成し、外部に送信しません。

- **表記揺れ** は同じ原文に対して空白だけの訳を除く複数の異なる訳がある場合に表示します。大文字・小文字や空白も区別します。文脈によって訳が変わる場合もあるため、既定では警告です。
- **用語集** には原語と推奨訳を登録できます。編集欄の用語を押すとカーソル位置または選択範囲に推奨訳を挿入します。空ではない訳文に推奨訳が見つからない場合は「用語の不一致」で絞り込めます。
- 用語は大文字と小文字を区別し、ASCII 英数字とアンダースコアの連続を単語として扱います。左から探して同じ位置では最長の用語を採用します。例えば `Iron` と `Iron Ingot` が登録されているとき、`Iron Ingot` には後者だけを適用し、`Ironwood` にはどちらも適用しません。
- 用語集は作業ファイルに含まれます。ファイルや基準を切り替えても用語集の向きは変わりません。別の作業でも使うには「用語集」から JSON を保存し、次の作業で読み込んで適用します。

Web 版と CLI で共用できる `glossary.json` の例です。

```json
{
  "Iron": "鉄",
  "Iron Ingot": "鉄インゴット"
}
```

```sh
npx keytandem check en_us.json ja_jp.json --glossary glossary.json --rule glossary=error
```

CLI は対応形式の平坦な文字列マップを用語集として読み込めます。表記揺れは用語集がなくても検査します。

## サンプルを実行する

以下は同梱のサンプルを使った例です。インストール先のプロジェクトで実行してください。独自のファイルに置き換える場合は先頭に原文、次に翻訳を指定します。

```sh
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml
```

サンプルには意図的に不足があり、次の結果を出して終了コード 1 を返します。

```text
error missing data.stop
info extra data.reload
warn placeholders messages.welcome
1 error, 1 warn, 1 info
```

日本語側の data に stop を追加すると欠落が解消します。welcome の訳に含まれていない `{player}` は既定では警告です。次のように検査の重要度を上げられます。

```sh
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml --rule placeholders=error --format json
npx keytandem check old.toml new.yml --preset config --rule changed=error
```

## 旧原文・新原文・翻訳の比較

Web 版では「更新例を試す」で3ファイルの例を開けます。手元のファイルを使う場合は、新原文と翻訳を開き、新原文を基準にして「旧原文を開く」で以前の版を追加します。旧原文は読み取り専用です。基準を変更したり基準ファイルを開き直したりすると旧原文が外れます。

- 「原文の差分」で追加・変更・削除を確認できます。翻訳に残っていない削除済みキーも表示します。
- 「要確認」は原文が変わり、対象に空でも空白だけでもない値があるキーです。例では復活までの時間が5秒から10秒に変わっています。翻訳の正誤は自動で判定できないため、Web 版では「確認済みにする」で消し込みます。CLI の review はファイルの内容だけを判定します。
- 「改名候補」では、削除されたキーと追加されたキーで原文が完全に一致し、同じ親の中で旧版・新版に一度ずつしか出現しない場合に、旧キーにある訳を引き継げます。新キーが翻訳に存在する場合や、原文や旧キーの訳が空または空白だけの場合は候補になりません。先に「欠落を一括追加」で空文字を入れると候補から外れるため、改名を先に確認してください。
- 「訳を引き継ぐ」は対象ファイルの旧キーを改名します。対象の旧キーはなくなり、新キーに訳が残ります。「戻す」で取り消せます。通常の追加・削除は自動適用しません。

```sh
npx keytandem review node_modules/@keytandem/cli/dist/examples/update/old.yml node_modules/@keytandem/cli/dist/examples/update/new.yml node_modules/@keytandem/cli/dist/examples/update/ja.yml --format json
npx keytandem carry node_modules/@keytandem/cli/dist/examples/update/old.yml node_modules/@keytandem/cli/dist/examples/update/new.yml node_modules/@keytandem/cli/dist/examples/update/ja.yml --key game --key exit --output migrated.yml
```

`review` は旧原文、新原文、翻訳の順に指定します。既定はテキスト形式、`--format json` では `counts` と `updates` を返します。診断に値は含みません。候補があってもレポート作成に成功すれば終了コードは 0 です。現在の欠落や変数の検査には `check` を使います。`carry` は指定した**新しいキー**の候補を再検証し、翻訳と同形式の新規ファイルを出力します。候補がない場合や既存ファイルへの出力は終了コード 2 です。

## 一括補完と翻訳ファイルの作成

Web 版では基準を選び、「欠落を一括追加」で反対側のファイルを補完します。キー検索や絞り込みにかかわらず、対象はすべての欠落キーです。「戻す」で一括操作を取り消せます。「翻訳ファイルを作成」は基準の構造から新しいファイルを生成します。

```sh
npx keytandem sync node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml --output filled.yml
npx keytandem template node_modules/@keytandem/cli/dist/examples/en_us.yml --output ja.json
npx keytandem template node_modules/@keytandem/cli/dist/examples/en_us.yml --output draft.yml --fill copy
```

- `sync` の先頭は基準、次は補完対象です。対象と同じ形式の新しいファイルに書き出します。既存の訳、空文字、null、対象だけのキー、型の違う既存の値は変更しません。配列はひとつの値として扱います。
- `template` は出力先の拡張子で形式を選びます。書式やコメントは引き継ぎません。
- 既定の `--fill empty` は新しく生成する文字列を空にします。数値・真偽値・null は維持します。`--fill copy` は原文をそのまま使います。空欄は `empty`、原文のままの訳は `--rule identical=warn` で検出できます。
- 変換できない値や書き換えられない構文がある場合は処理を停止し、途中の結果を書き出しません。

## 一括置換

Web 版の「一括置換」で対象ファイルと変更内容を確認してから適用します。「戻す」でまとめて取り消せます。検索欄の絞り込みにかかわらず選択したファイルの文字列値を対象とし、キー名・コメント・配列内の文字列は置換しません。原文の書式を保持して安全に変更できない構文が含まれる場合は処理を停止します。

```sh
npx keytandem replace node_modules/@keytandem/cli/dist/examples/update/ja.yml --find 開始 --with スタート
npx keytandem replace node_modules/@keytandem/cli/dist/examples/update/ja.yml --find '([0-9]+)秒' --with '$1 秒' --regex --output edited.yml
```

CLI は出力先を省略すると変更予定のパスと件数のみを表示します。通常は大文字小文字を区別して文字列をそのまま置換します。正規表現は JavaScript の `gu` フラグを使用し、置換先で `$1` などのキャプチャを参照できます。Web 版では時間のかかる置換を中断します。

## キーの追加・名前変更・削除

Web 版の「キーを追加」では、ドットを含む名前をそのまま入力できます。「階層を追加」でパスを区切ります。行末の「…」では、編集するファイルと対象の階層を選べます。

```sh
npx keytandem add node_modules/@keytandem/cli/dist/examples/ja_jp.yml --key data --key stop --text 停止 --output added.yml
npx keytandem rename added.yml --key data --key stop --to pause --output renamed.yml
npx keytandem delete renamed.yml --key data --key pause --output removed.yml
```

`add` は既存のキーに書き込まず、`rename` は同じ親の中で最後のキー名だけを変更します。既存の名前との衝突はエラーです。`--to a.b` はドットを含む単一の名前です。親を削除・改名すると子孫も対象になります。出力は入力と同じ形式で、既存ファイルは上書きしません。

## 値の変更と不足キーの追加

`set` は 1 件の変更を検証し、同じ形式の新しいファイルを作成します。サンプルに不足していた訳文を補い、再検査する例です。

```sh
npx keytandem set node_modules/@keytandem/cli/dist/examples/ja_jp.yml --key data --key stop --text 停止 --output translated.yml
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml translated.yml
```

`data.stop` の欠落が解消し、終了コードは 0 になります。`messages.welcome` の変数不足の警告と、対象だけにある `data.reload` の情報は残ります。

| 指定 | 意味 |
|---|---|
| `--key data --key stop` | data の下の stop。必要に応じて親を作成 |
| `--key data.stop` | ドットを含む単一のキー。Properties はこの形で指定 |
| `--text true` | 文字列の true |
| `--value true` | 真偽値の true。`--value` は JSON のスカラー表記を受け付ける |
| `--output translated.yml` | 新規の出力先。入力自身や既存ファイルへの上書きは拒否 |

出力先は必須です。編集不能、型違い、既存の出力先などの場合は終了コード 2 を返します。値をコマンド引数に含めるとシェル履歴に残ることがあるため、秘密情報を扱う場合は Core API を利用してください。

### LANG ファイル

旧形式の翻訳ファイル向けに、UTF-8 の `.lang` を扱います。1 行に `key=value` を 1 件書き、最初の `=` で区切ります。ドットは単一キーの一部です。空行と `#` で始まるコメント行を読み飛ばし、値の空白、バックスラッシュ、2 個目以降の `=` をそのまま扱います。エスケープ展開や行継続は行いません。実際の改行を含む値、階層、文字列以外の値、`=` を含むキーには変換できません。

### 書式の扱いと制限

- 同じ値を指定した場合は元のテキストをそのまま返します。変更時は対象部分に限定して書き換え、再解析したデータ全体が意図した結果と一致することを確認します。UTF-8 BOM、既存の改行、未編集部分のコメント・空白を保持します。
- 既存のスカラーは型を維持します。配列の要素編集、マッピングの値の直接置換は未対応です。
- YAML のブロック文字列を変更すると、改行をエスケープした引用文字列になります。複数行のフローマッピングへのキー追加は未対応です。
- TOML のインラインテーブル内の編集や null の追加はできません。Properties は平坦な文字列のみを扱い、変更した継続行は 1 行にまとめます。継続行をまたぐキーの編集は未対応です。

## 形式変換

```sh
npx keytandem convert node_modules/@keytandem/cli/dist/examples/en_us.yml en_us.toml
```

入出力の拡張子から形式を選択します。1 ファイルだけを変換し、出力先が存在する場合は停止します。異なる形式への変換はコメントとレイアウトを引き継ぎません。TOML ではテーブルが通常のキーの後に並びます。同じ形式を指定すると、検証後に元のテキストをそのまま出力します。

- 出力を再解析し、キー、型、値、配列順を照合します。異なる結果が得られた場合は書き込みません。
- TOML の null、Properties の階層や文字列以外の値は変換できません。エラーには対象のパスを表示します。
- 数値は整数と浮動小数点数を共通の数値型として比較します。元の十進表記と Number の最短十進表記で値が違う場合は、入力時点で停止します。

## 検査の設定

| ルール | 対象 | translation（既定） | config |
|---|---|---|---|
| missing | 対象にないキー | error | error |
| extra | 対象だけにあるキー | info | info |
| type | 型の違い | warn | warn |
| changed | 同じ型の値の違い | off | info |
| empty | 空文字・空白だけの訳文 | warn | off |
| identical | 同じ空でない文字列 | off | off |
| numbers | 数値の違い（全角数字・桁区切り・小数の末尾のゼロを正規化し、順不同で個数も比較） | warn | off |
| formatCodes | § に続く装飾コードの順序や個数の違い | warn | off |
| lineBreaks | 改行数の違い（CRLF は 1 回） | warn | off |
| inconsistent | 同じ原文の訳の表記揺れ | warn | off |
| glossary | 登録した推奨訳の不足 | warn | off |
| placeholders | 名前付き変数・書式引数の違い | warn | off |

`--rule ID=LEVEL` は複数指定でき、プリセットより優先されます。欠落や型違いがある場合はその箇所で文字列検査を行いません。対象が空文字または空白だけの場合はプレースホルダーの検査を省きます。

数値検査は書式引数・名前付き変数・装飾コード内の数字を除きます。小数点はピリオド、桁区切りはカンマとして扱います。数詞への翻訳や単位換算は手動で確認してください。

### 変数の照合

- `{player}` のように ASCII の英字かアンダースコアで始まる名前を、順序を問わず個数も含めて比較します。
- `%s`、`%d`、`%.2f`、`%1$s` などは引数番号・変換文字・出現回数を照合します。番号なしの引数は出現順で 1 から数えます。固定の幅や精度は無視します。`%%` は引数を消費しません。
- `%s × %d` と `%2$d 個の %1$s` は一致します。`%d 個の %s` では引数の型が入れ替わるため警告が出ます。
- 書式言語全体の構文検証は行いません。変換文字は `s S d i f e E g G x X o b B c C u` です。未対応の波括弧表現や `%*s` などを認識した場合は `info unchecked` を返します。単独のパーセント記号などは通常の文字として扱います。

終了コードは error がなければ 0、1 件以上で 1、入力や引数の問題で検査できない場合は 2 です。`--format json` では標準出力に counts と diagnostics を返します。各診断は level、rule、path（キーの配列）を持ち、設定値を含みません。入力エラーは標準エラーに出ます。

## Core

```js
import { parse, align, check, presets, setValue, convert } from '@keytandem/core'

const left = parse('{"data.mode":"Normal"}', 'json')
const right = parse('data.mode=通常', 'properties')
const rows = align(left, right)
const diagnostics = check(rows, presets.translation)
const updated = setValue('data.mode=通常', 'properties', ['data.mode'], '標準')
const jsonText = convert(updated, 'properties', 'json')
```

- キーの順序を保つためマッピングは Map で表します。親ごとに共通キーを左の出現順で並べ、そのあとに左のみ、右のみのキーを配置します。`check(rows, presets.translation, 'right')` で行順を保ったまま検査方向を逆にできます。
- Properties の `data.mode` は単一キーです。TOML では `"data.mode"` が単一キー、`data.mode` は階層です。空のマッピングと配列はひとつの行として比較します。配列内の順序は区別します。
- 入力は UTF-8、ルートはマッピングです。重複キー、YAML の複数文書・エイリアス・非文字列キー・集合（`!!set`）、TOML の日時・配列テーブルには対応していません。数値は JavaScript の Number で扱い、非有限値と安全な範囲を超える整数は拒否します。小数の任意精度比較には対応していません。
- `formatForName(name)` はファイル名から形式を判定し、`formatPath(path)` はパスを表示用の文字列にします。キーの照合や編集には元の配列を使います。
- `openDocument(text, format)` で連続編集用の文書を開き、`doc.set(path, value)` で更新します。`doc.text` は現在の出力、`doc.data` は読み取り専用として扱う解析結果です。JSON・LANG の既存文字列とルート直下の文字列追加には位置情報を再利用します。
- `new TranslationMemory(rows, reference)` で同じ原文の行をまとめ、`memory.suggestions(row)` で他のキーの訳と件数を取得します。対象の値を変更したら `memory.refresh(row)`、構造や原文を変更したら索引を作り直します。
- `Glossary.from(parse(text, 'json'))` で用語集を作成し、`check(rows, rules, reference, glossary)` に渡します。
- `inspectRow(row, rules, reference, memory, glossary)` は該当する条件を `matches`、重要度を適用した診断を `findings` に返します。検査をオフにした条件でも絞り込みができます。変数が一致しない場合は `placeholders.missing` と `placeholders.extra` に不足・余分な変数を返します。番号なしの書式引数も `%1$s` のように番号付きで表示します。

- `reviewUpdates(previous, current, target)` は3つのマップから原文の差分を返します。各項目には `path`、`kind`、旧値・新値・対象の値、`needsReview`、候補があれば `rename` が含まれます。`carryTranslation(previous, current, source, format, path)` は対象のテキストに1件の改名を適用します。
- `createTranslation(reference, format, mode)` と `syncMissing(reference, source, format, mode)` は解析済みの基準マップを受け取ります。`source` は補完対象のテキストです。`mode` は `'empty'`（既定）または `'copy'` です。
- `addKey(source, format, path, value)`、`renameKey(source, format, path, newName)`、`deleteKey(source, format, path)` は再解析と検証を終えたテキストを返します。

- `replaceValues(source, format, find, replacement, regex)` は検証済みの `text` と変更した `changes` を返します。`translationState` と `translationProgress` は各行の判定と件数の集計に使用できます。

## 開発とパッケージ作成

リポジトリのルートで次を実行します。

```sh
npm ci
npm test
npm run pack:packages
```

ルートは非公開の npm ワークスペースです。`npm run pack:packages` は両方のパッケージをビルドし、ルートに `keytandem-core-<version>.tgz` と `keytandem-cli-<version>.tgz` を生成します。CLI は依存先の Core のバージョンを固定しています。Core を更新したときは CLI の依存指定も更新してください。

`npm test` は通常のテストに加え、一時ディレクトリに配布物をインストールし、Core 単体の ESM・型定義・ブラウザ用バンドルと、CLI からの Core の読み込み・コマンド実行・サンプルを検証します。配布物だけを検査する場合は `npm run test:package` を使います。

リポジトリ内でサンプルを試すときは、ビルド後に `npm run keytandem -- check examples/en_us.yml examples/ja_jp.yml` を実行します。

公開手順は [RELEASING.md](RELEASING.md) を参照してください。

## 開発状況

`packages/core` はブラウザでも利用でき、ファイル操作は `packages/cli` が担当します。現在は比較・検査・翻訳ファイル生成・一括補完・キー操作・スカラーの部分編集・形式変換に対応しています。Web 画面は [Tools](https://github.com/oz-coden/tools.oz-coden.com) で管理し、エディターと一括置換用の Worker に npm 版の `@keytandem/core` をビルド時に組み込んでいます。

## ライセンス

[MIT](LICENSE)
