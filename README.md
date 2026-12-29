# KeyTandem

翻訳や設定ファイルをキーパスで照合する TypeScript ライブラリと読み取り専用 CLI です。JSON・YAML・TOML・Java Properties を組み合わせて検査できます。ファイル内の記述順が違っていても、同じキーを対応付けます。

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
import { parse, align, check, presets } from '@keytandem/core'

const left = parse('{"data.mode":"Normal"}', 'json')
const right = parse('data.mode=通常', 'properties')
const rows = align(left, right)
const diagnostics = check(rows, presets.translation)
```

- キーの順序を保つためマッピングは Map で表します。親ごとに共通キーを左の出現順で並べ、そのあとに左のみ、右のみのキーを配置します。`check(rows, presets.translation, 'right')` で行順を保ったまま検査方向を逆にできます。
- Properties の `data.mode` は単一キーです。TOML では `"data.mode"` が単一キー、`data.mode` は階層です。空のマッピングと配列はひとつの行として比較します。配列内の順序は区別します。
- 入力は UTF-8、ルートはマッピングです。重複キー、YAML の複数文書・エイリアス・非文字列キー、TOML の日時・配列テーブルには対応していません。数値は JavaScript の Number で扱い、非有限値と安全な範囲を超える整数は拒否します。小数の任意精度比較には対応していません。

## 開発状況

`packages/core` はブラウザでも利用でき、ファイル操作は `packages/cli` が担当します。現在は比較・検査までを提供します。元の書式を維持する部分編集、Web 画面、形式変換は今後の開発対象です。
