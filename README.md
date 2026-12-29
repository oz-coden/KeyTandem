# KeyTandem

翻訳や設定ファイルをキーパスで照合・部分編集する TypeScript ライブラリと CLI です。JSON・YAML・TOML・Java Properties を組み合わせて検査できます。ファイル内の記述順が違っていても、同じキーを対応付けます。

## ブラウザで試す

[KeyTandem を開く](https://tools.oz-coden.com/keytandem/)

1. サンプルの「欠落のみ」を選び、`data.stop` の右側で「＋ 追加」を押します。
2. 「停止」と入力して確定します。欠落が解消すると、絞り込み中の一覧からこの行が消えます。
3. 「変数の不一致」に切り替え、`messages.welcome` の訳に `{player}` を補います。
4. 右側の「保存」で変更箇所と出力形式を確認し、ダウンロードします。

手元のファイルを選択するとサンプルが置き換わります。入力はブラウザ内で処理し、下書きは自動保存しません。片方のファイルだけを開いて形式を変換することもできます。

## サンプルを実行する

Node.js 22.13 以降の 22 系または 24 以降と npm を使用します。リポジトリのルートで実行してください。npm への公開前のため、ローカルでビルドします。

```sh
npm ci
npm test
node packages/cli/dist/index.js check examples/en_us.yml examples/ja_jp.yml
```

先頭が基準、次が検査対象です。サンプルには意図的に不足があり、次の結果を出して終了コード 1 を返します。

```text
error missing data.stop
info extra data.reload
warn placeholders messages.welcome
1 error, 1 warn, 1 info
```

日本語側の data に stop を追加すると欠落が解消します。welcome の訳に含まれていない `{player}` は既定では警告です。次のように検査の重要度を上げられます。

```sh
node packages/cli/dist/index.js check examples/en_us.yml examples/ja_jp.yml --rule placeholders=error --format json
node packages/cli/dist/index.js check old.toml new.yml --preset config --rule changed=error
```

## 値の変更と不足キーの追加

`set` は 1 件の変更を検証し、同じ形式の新しいファイルを作成します。サンプルに不足していた訳文を補い、再検査する例です。

```sh
node packages/cli/dist/index.js set examples/ja_jp.yml --key data --key stop --text 停止 --output translated.yml
node packages/cli/dist/index.js check examples/en_us.yml translated.yml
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

### 書式の扱いと制限

- 同じ値を指定した場合は元のテキストをそのまま返します。変更時は対象部分に限定して書き換え、再解析したデータ全体が意図した結果と一致することを確認します。UTF-8 BOM、既存の改行、未編集部分のコメント・空白を保持します。
- 既存のスカラーは型を維持します。配列の要素編集、マッピングの置換、キー削除は未対応です。
- YAML のブロック文字列を変更すると、改行をエスケープした引用文字列になります。複数行のフローマッピングへのキー追加は未対応です。
- TOML のインラインテーブル内の編集や null の追加はできません。Properties は平坦な文字列のみを扱い、変更した継続行は 1 行にまとめます。継続行をまたぐキーの編集は未対応です。

## 形式変換

```sh
node packages/cli/dist/index.js convert examples/en_us.yml en_us.toml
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
| empty | 空の訳文 | warn | off |
| identical | 同じ空でない文字列 | off | off |
| placeholders | 名前付き変数の違い | warn | off |

`--rule ID=LEVEL` は複数指定でき、プリセットより優先されます。欠落や型違いがある場合はその箇所で文字列検査を行いません。対象が空文字の場合はプレースホルダーの検査を省きます。

プレースホルダーは `{player}` のような ASCII の英字またはアンダースコアで始まり、英数字とアンダースコアが続く名前です。順序を無視して名前と個数を照合します。未対応の波括弧表現があるときは `info unchecked` を返します。printf 形式は検査しません。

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
- `inspectRow(row, rules, reference)` は該当する条件を `matches`、重要度を適用した診断を `findings` に返します。検査をオフにした条件でも絞り込みができます。

## 開発状況

`packages/core` はブラウザでも利用でき、ファイル操作は `packages/cli` が担当します。現在は比較・検査・スカラーの部分編集・形式変換に対応しています。Web 画面は [Tools](https://github.com/oz-coden/tools.oz-coden.com) で管理します。
