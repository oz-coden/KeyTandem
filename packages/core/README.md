# @keytandem/core

Compare, validate and edit JSON, YAML, TOML, Java Properties and LANG files by key. This ESM package includes TypeScript declarations and works with browser bundlers. File I/O is up to the caller.

```sh
npm install @keytandem/core
```

```js
import { parse, align, check, presets } from '@keytandem/core'

const source = parse('{"welcome":"Hello {name}", "exit":"Exit"}', 'json')
const target = parse('welcome=こんにちは', 'lang')
const issues = check(align(source, target), presets.translation)
console.log(issues.map(({ rule, path }) => [rule, path]))
// placeholders on welcome, missing on exit
```

Paths are arrays of keys. A literal dot in a LANG or Properties key does not imply nesting. Use `setValue` for individual values or `openDocument` for repeated edits.

[API and examples](https://github.com/oz-coden/KeyTandem#core) · [CLI](https://github.com/oz-coden/KeyTandem/tree/main/packages/cli) · [Web editor](https://tools.oz-coden.com/keytandem/)

## License

[MIT](LICENSE)
