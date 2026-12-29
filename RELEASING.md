# npm への公開

`@keytandem/core` と `@keytandem/cli` は [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) を使用します。公開元は GitHub の `oz-coden/KeyTandem`、ワークフローは `npm-publish.yml` です。npm の長期トークンは不要です。

## 初回の設定

初回の 0.1.0 に限り、2 要素認証を有効にした npm の組織管理者が対話可能な端末で設定します。先に main の検証が成功したことを確認します。Node.js 24 系と Git を使用し、リポジトリのルートで実行します。

```sh
npm ci --ignore-scripts
npx --yes npm@11.21.3 run bootstrap:npm -- --apply
```

- `--apply` を省略すると npm の登録状況のみ確認します。設定時は npm の案内に従ってログインと認証を行います。
- [npm stage](https://docs.npmjs.com/cli/v11/commands/npm-stage/) で初回設定用のビルドを `0.1.0-bootstrap.0` として保留し、両方のパッケージに GitHub Actions からの公開権限を設定します。**bootstrap は承認しません。**
- 中断時には同じコマンドを再実行できます。別の保留版や異なる公開元を検出した場合は設定を変更せず停止します。既に正式版を公開済みならこの手順は不要です。
- `Publishers verified` が表示されたら、設定後 2 日以内に初回の正式公開を完了してください。期限が切れた場合は npm の Trusted Publisher 設定を確認してください。

## 正式版の公開

1. Core を更新した場合は CLI の依存指定も合わせます。CLI のバージョンに対応するタグを使います。初回は両方とも 0.1.0、タグは `v0.1.0` です。
2. main の「Verify and publish KeyTandem」で Linux・Windows・macOS のテストが成功したことを確認します。各 OS で配布物のインストールと動作も検証します。push・プルリクエスト・手動実行では npm に公開しません。
3. 検証済みの main 先頭コミットにタグを付けて、GitHub Release を正式公開します。この操作が npm 公開を開始します。プレリリースは公開対象外です。
4. Release の検証では未公開の版だけ `npm publish --dry-run` を実行し、公開済みの版は整合性を照合します。全 OS での成功後、Linux で検証したアーカイブを使用します。Core の反映を確認してから CLI の公開に進みます。
5. 初回は下記の確認後、npm の保留一覧で両パッケージの `0.1.0-bootstrap.0`（タグ `bootstrap`）だけを Reject します。

```sh
npm view @keytandem/core@latest version dist.integrity
npm view @keytandem/cli@latest version dist.integrity
npx --yes @keytandem/cli@0.1.0 --help
```

公開ログと各版のバージョン、整合性を照合します。上の CLI のバージョンは初回の例です。

## 反映待ちと再実行

公開ジョブの制限時間は 30 分です。各パッケージについて約 20 秒間隔で最長 10 分、対象バージョン、`latest`、アーカイブの取得を順に確認します。レジストリの `dist.integrity` と実際にダウンロードしたファイルの SHA-512 が検証済みの配布物と一致する必要があります。待機中は公開コマンドを再送しません。

タイムアウトした場合は上の `npm view` とログを照合し、同じ Release の失敗ジョブを再実行します。既に同じ配布物が登録されていれば再公開せずに反映を確認します。整合性が異なる場合や、より新しい版が `latest` の場合は停止します。タグや配布物を確認し、変更を公開する場合はバージョンを上げてください。
