# @keytandem/cli

Check and edit translations and configuration files by key. Supports JSON, YAML, TOML, Java Properties and LANG. Requires Node.js 22.13+ on the 22.x line, or Node.js 24+.

```sh
npx @keytandem/cli check en_us.json ja_jp.json
```

For repeatable local and CI runs, install the CLI in your project and commit the lockfile. npm installs the matching Core dependency automatically.

```sh
npm install --save-dev @keytandem/cli
npx keytandem --help
npx keytandem check en_us.json ja_jp.json --format json
npx keytandem sync en_us.json ja_jp.json --output filled.json
```

The first file is the reference. A check returns 0 for no errors, 1 for findings at error level and 2 for invalid input or arguments. To see an intentional failure, run the check on the bundled examples.

```sh
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml
```

[Command reference](https://github.com/oz-coden/KeyTandem#readme) · [Core library](https://github.com/oz-coden/KeyTandem/tree/main/packages/core) · [Web editor](https://tools.oz-coden.com/keytandem/)

## License

[MIT](LICENSE)
