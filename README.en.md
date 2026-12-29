# KeyTandem

[日本語](README.md) | English

KeyTandem is a TypeScript library and CLI for comparing and editing translation and configuration files by key path. Compare JSON, YAML, TOML, Java Properties and LANG files in any combination. A key still matches when it appears in a different position in each file.

## Try the web editor

[Open KeyTandem](https://tools.oz-coden.com/keytandem/). The editor has a Japanese interface and opens with a sample pair.

1. Select **欠落のみ** (missing keys) and click **＋ 追加** (add) to the right of `data.stop`.
2. Enter `停止` and confirm. The row disappears from the list because the key is now present.
3. Switch to **変数の不一致** (placeholder mismatches) and restore `{player}` in the translation of `messages.welcome`.
4. Click **保存** (save) in the right column to review the changes, select the format and download the file.

Opening your own files replaces the examples. The browser processes files locally. To keep a draft, use **作業を保存** (save project) before closing the tab. There is no autosave. You can also open just one file to convert it to another format.

## Installation

Use npm with Node.js 22.x starting at 22.13, or Node.js 24 or later.

| Package | Use |
| --- | --- |
| [@keytandem/core](https://www.npmjs.com/package/@keytandem/core) | JavaScript and TypeScript library that can be bundled for the browser |
| [@keytandem/cli](https://www.npmjs.com/package/@keytandem/cli) | Command-line tools for working with files. Installs the matching Core version automatically |

### Install from npm

Run these commands in your project and commit the lockfile.

```sh
npm install --save-dev @keytandem/cli
npx keytandem --help
```

For a one-off check, run `npx @keytandem/cli check en_us.json ja_jp.json`. For the library alone, run `npm install @keytandem/core` and see [Core](#core).

### Install local archives

To try a build before publication, copy the two matching archives into your project and install them together. For library use, only the first archive is needed.

```sh
npm install ./keytandem-core-0.1.0.tgz ./keytandem-cli-0.1.0.tgz
npx keytandem --help
```

See [Development and packaging](#development-and-packaging) to build the archives.

## Check translations in GitHub Actions

Run `npm install --save-dev --save-exact @keytandem/cli@0.1.0` from your project root and commit `package.json` and `package-lock.json`. Save the following workflow as `.github/workflows/translations.yml`. Replace the example paths with your source file first and your translation second.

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

Each pull request runs the CLI version in your lockfile. A missing key such as `data.stop`, a blank translation or a placeholder mismatch such as a missing `{player}` fails the job with exit code 1. Extra translation keys are informational. Unreadable files and syntax errors produce exit code 2.

## Resume translation work

The translation preset in the web editor counts string values in the reference file. Missing keys and blank strings count as untranslated. Type mismatches and unacknowledged source changes need review. The remaining entries count as translated, including translations identical to the source. The percentages measure coverage and cannot assess translation quality. Array elements and target-only keys are excluded.

- Filter by **未翻訳** (untranslated). In the translation column, select **確定して次へ** (confirm and next) or press Ctrl / ⌘ + Shift + Enter to move to the next untranslated key within the current search.
- Use **確認済みにする** (mark reviewed) after checking a source change. The acknowledgement applies only while the key path, previous source, current source and translation all match. Rule warnings remain visible.
- **作業を保存** downloads a `.keytandem` file containing the open documents, review records, rule settings and view filters. Confirm any edits first. Resume with **作業を開く** (open project). Undo history does not carry over. Project files contain plain text and may include sensitive settings. Use **保存** in a column to export a translation for distribution.

## Translation memory and glossary

With the translation preset, editing a translation shows suggestions from other keys with exactly the same source text. Blank translations and those awaiting review are excluded. Identical suggestions are grouped, sorted by frequency and shown with example keys. Choosing a suggestion replaces the contents of the input field. Confirm to apply the edit. Suggestions come from the open files and stay in the browser.

- **Inconsistent translations** are different nonblank translations of the same source string. Whitespace and case matter. This check defaults to a warning because context may justify different wording.
- **Glossary** entries map source terms to preferred translations. Click a term to insert its translation at the cursor or replace the selection. Filter by **用語の不一致** to see nonblank translations missing a preferred term.
- Matching is case-sensitive. Runs of ASCII letters, digits and underscores form words. Scanning starts on the left and takes the longest match at each position. With `Iron` and `Iron Ingot` in the glossary, only the latter applies to `Iron Ingot`. Neither matches `Ironwood`.
- The project file includes the glossary. Switching files or changing the reference preserves its direction. To reuse it in another project, export JSON from **用語集** (glossary), then load and apply it there.

Both the editor and the CLI accept the following `glossary.json`.

```json
{
  "Iron": "鉄",
  "Iron Ingot": "鉄インゴット"
}
```

```sh
npx keytandem check en_us.json ja_jp.json --glossary glossary.json --rule glossary=error
```

The CLI accepts a flat string map in any supported format as a glossary. The inconsistency check also works without a glossary.

## Run the bundled example

Run this in a project where the CLI is installed. When using your own files, pass the reference first and the target second.

```sh
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml
```

The sample intentionally has a missing key. The command exits with code 1 and prints the following report.

```text
error missing data.stop
info extra data.reload
warn placeholders messages.welcome
1 error, 1 warn, 1 info
```

Adding `stop` under `data` in the Japanese file resolves the error. The missing `{player}` in `messages.welcome` is a warning by default. You can raise its severity or use the configuration preset for other files.

```sh
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml --rule placeholders=error --format json
npx keytandem check old.toml new.yml --preset config --rule changed=error
```

## Compare the previous source, current source and translation

Choose **更新例を試す** (try the update example) to open three files. For your own files, open the current source and translation, select the current source as the reference, then use **旧原文を開く** (open previous source). The previous source is read-only. Changing the reference or reopening the reference file detaches it.

- **原文の差分** (source changes) lists additions, changes and deletions, including deleted keys already absent from the translation.
- **要確認** (needs review) flags changed source entries with an existing nonblank target value. In the sample, the respawn time changes from 5 to 10 seconds. Check the meaning and mark the change reviewed in the editor. The CLI bases its report solely on file contents.
- **改名候補** (possible renames) pairs a deletion with an addition when the same nonblank source text occurs exactly once under the same parent in each source version. The old translation must be present and nonblank, and the new key must be absent from the target. Check renames before filling missing keys, since even a new empty string makes the key ineligible.
- **訳を引き継ぐ** (carry translation) renames the old target key and keeps its translation under the new name. Use **戻す** (undo) to revert. Other additions and deletions require separate edits.

```sh
npx keytandem review node_modules/@keytandem/cli/dist/examples/update/old.yml node_modules/@keytandem/cli/dist/examples/update/new.yml node_modules/@keytandem/cli/dist/examples/update/ja.yml --format json
npx keytandem carry node_modules/@keytandem/cli/dist/examples/update/old.yml node_modules/@keytandem/cli/dist/examples/update/new.yml node_modules/@keytandem/cli/dist/examples/update/ja.yml --key game --key exit --output migrated.yml
```

`review` takes the previous source, current source and translation in that order. It prints text by default. With `--format json` it returns `counts` and `updates`. Diagnostics omit values. A successful report exits with code 0 even when changes need review. Run `check` for current missing keys and placeholder mismatches. `carry` revalidates a candidate at the specified **new key path** and writes a new file in the translation's format. An ineligible path or an existing output file produces exit code 2.

## Fill missing keys and create translation files

Select a reference in the editor and use **欠落を一括追加** (fill missing keys) to add all missing keys to the other file, regardless of filters. Undo reverts the entire operation. **翻訳ファイルを作成** (create translation file) starts a new file from the reference structure.

```sh
npx keytandem sync node_modules/@keytandem/cli/dist/examples/en_us.yml node_modules/@keytandem/cli/dist/examples/ja_jp.yml --output filled.yml
npx keytandem template node_modules/@keytandem/cli/dist/examples/en_us.yml --output ja.json
npx keytandem template node_modules/@keytandem/cli/dist/examples/en_us.yml --output draft.yml --fill copy
```

- `sync` takes the reference followed by the target and writes a new file in the target format. Existing translations, empty strings, nulls, target-only keys and values of a different type are preserved. Arrays are treated as single values.
- `template` selects the format by output extension. The new file has its own layout and omits source comments.
- The default `--fill empty` initializes new strings to the empty string while preserving numbers, booleans and nulls. `--fill copy` copies the source. Use `empty` to detect blank translations and `--rule identical=warn` to find unchanged text.
- An unsupported conversion or edit stops the operation before any partial result is written.

## Replace across a file

In **一括置換** (bulk replacement), check the target file and preview the changes before applying them. Undo reverts the whole operation. Replacement applies to string values in the selected file regardless of the current filter. It skips keys, comments and strings inside arrays. The operation stops if the edit cannot preserve the surrounding syntax safely.

```sh
npx keytandem replace node_modules/@keytandem/cli/dist/examples/update/ja.yml --find 開始 --with スタート
npx keytandem replace node_modules/@keytandem/cli/dist/examples/update/ja.yml --find '([0-9]+)秒' --with '$1 秒' --regex --output edited.yml
```

Omit `--output` for a preview of affected paths and counts. Matching is literal and case-sensitive by default. `--regex` uses JavaScript regular expressions with the `gu` flags and supports captures such as `$1` in the replacement. The web editor interrupts long-running replacements.

## Add, rename and delete keys

In **キーを追加** (add key), type a name containing dots as a single key. Use **階層を追加** (add level) to start another path segment. The **…** menu on each row lets you choose a file and a level to edit.

```sh
npx keytandem add node_modules/@keytandem/cli/dist/examples/ja_jp.yml --key data --key stop --text 停止 --output added.yml
npx keytandem rename added.yml --key data --key stop --to pause --output renamed.yml
npx keytandem delete renamed.yml --key data --key pause --output removed.yml
```

`add` requires an absent key. `rename` changes the final name within the same parent and rejects collisions. `--to a.b` specifies one name containing a dot. Renaming or deleting a parent affects its descendants. The CLI writes a new file in the original format and refuses to overwrite files.

## Set a value or add a missing key

`set` validates one change and writes a new file in the same format. This example adds the missing translation and repeats the check.

```sh
npx keytandem set node_modules/@keytandem/cli/dist/examples/ja_jp.yml --key data --key stop --text 停止 --output translated.yml
npx keytandem check node_modules/@keytandem/cli/dist/examples/en_us.yml translated.yml
```

The second command exits with code 0 because `data.stop` now exists. The placeholder warning for `messages.welcome` and the informational report for the extra `data.reload` remain.

| Option | Meaning |
| --- | --- |
| `--key data --key stop` | A nested `stop` under `data`. Missing parents are created as needed |
| `--key data.stop` | A single key containing a dot. Use this form for Properties and LANG |
| `--text true` | The string `true` |
| `--value true` | The boolean `true`. This option accepts JSON scalars |
| `--output translated.yml` | A new destination. Input files and existing files are protected |

An output path is required. Unsupported edits, type mismatches and existing destinations produce exit code 2. Shell history may contain command arguments. Use the Core API for sensitive values.

### LANG files

Legacy `.lang` files use UTF-8 with one `key=value` entry per line. The first `=` separates the key and value. Dots are part of a single key. Blank lines and comments starting with `#` are ignored. Spaces in values, backslashes and subsequent `=` signs are literal. There is no escape expansion or line continuation. Values with actual line breaks, nested structures, non-string values and keys containing `=` cannot be converted to LANG.

### Formatting and editing limits

- Setting an unchanged value returns the original text. Edits modify the relevant span and verify that the full result parses to the intended data. The UTF-8 BOM, existing line endings and comments and whitespace outside the edit are preserved.
- Existing scalar types must stay the same. Editing array elements and directly replacing mappings are unsupported.
- Editing a YAML block string produces a quoted string with escaped line breaks. Adding keys to multiline flow mappings is unsupported.
- TOML edits inside inline tables and adding null are unsupported. Properties accepts flat strings only. An edited continued value becomes one line. Keys spanning continuation lines cannot be edited.

## Convert formats

```sh
npx keytandem convert node_modules/@keytandem/cli/dist/examples/en_us.yml en_us.toml
```

The input and output extensions select the formats. The command converts one file and stops if the destination exists. Conversion between formats discards layout and comments. TOML tables follow ordinary keys. A same-format conversion validates the file and copies the original text.

- The converter parses the output and checks keys, types, values and array order before writing.
- Unsupported values such as null in TOML or nested and non-string values in Properties produce an error indicating the affected path.
- Integers and floating-point numbers share one numeric type. Input is rejected if its decimal value differs from the shortest decimal representation of the corresponding JavaScript `Number`.

## Check rules

| Rule | Detects | translation (default) | config |
| --- | --- | --- | --- |
| missing | Key absent from the target | error | error |
| extra | Key present only in the target | info | info |
| type | Type mismatch | warn | warn |
| changed | Different values of the same type | off | info |
| empty | Empty or whitespace-only translation | warn | off |
| identical | Identical nonempty strings | off | off |
| numbers | Different numbers or occurrence counts, ignoring order | warn | off |
| formatCodes | Different order or count of formatting codes following § | warn | off |
| lineBreaks | Different line break counts, with CRLF counted once | warn | off |
| inconsistent | Different translations for the same source text | warn | off |
| glossary | Missing preferred translation of a glossary term | warn | off |
| placeholders | Different named variables or format arguments | warn | off |

Repeat `--rule ID=LEVEL` to override the preset. String checks skip missing keys and type mismatches. The placeholder check also skips blank targets.

The numeric check ignores digits in format arguments, named variables and formatting codes. It normalizes full-width digits, comma thousands separators and trailing fractional zeros. A period marks the decimal point. Review numbers written as words and unit conversions manually.

### Placeholder matching

- Names such as `{player}` start with an ASCII letter or underscore. Counts matter and order is ignored.
- Arguments such as `%s`, `%d`, `%.2f` and `%1$s` are compared by argument number, conversion letter and occurrence count. Unnumbered arguments are numbered from 1 in order of appearance. Fixed widths and precision are ignored. `%%` consumes no argument.
- `%s × %d` matches `%2$d 個の %1$s`. The translation `%d 個の %s` switches argument types and triggers a warning.
- The checker recognizes `s S d i f e E g G x X o b B c C u` as conversion letters. It only checks supported patterns. Recognized unsupported expressions such as complex brace syntax or `%*s` produce `info unchecked`. Standalone percent signs are ordinary text.

`check` exits with code 0 if there are no errors, 1 if there is at least one error and 2 when an input or argument problem prevents the check. `--format json` writes `counts` and `diagnostics` to standard output. Diagnostics include `level`, `rule` and `path` (an array of keys) and omit configuration values. Input errors go to standard error.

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

### Data and paths

- Mappings use `Map` to preserve order. Within each parent, shared keys follow their order on the left, followed by left-only and then right-only keys. `check(rows, presets.translation, 'right')` reverses the reference direction and keeps the displayed row order.
- In Properties, `data.mode` is a single key. In TOML, `"data.mode"` is a single key and `data.mode` is nested. Each empty mapping or array occupies one row. Array order matters.
- Input must be UTF-8 with a mapping at the root. Duplicate keys, multiple YAML documents, YAML aliases, non-string keys, YAML sets (`!!set`), TOML dates and times, and arrays of TOML tables are unsupported. Numbers use JavaScript `Number`. Non-finite numbers and unsafe integers are rejected. Decimal comparison has limited precision.
- `formatForName(name)` infers a format from a filename. `formatPath(path)` formats a path for display. Keep the original path array for matching and editing.

### Translation checks

- `new TranslationMemory(rows, reference)` indexes rows by source text. `memory.suggestions(row)` returns translations from other keys and their counts. Call `memory.refresh(row)` after changing a target value. Rebuild the index after a structural or source change.
- Create a glossary with `Glossary.from(parse(text, 'json'))` and pass it to `check(rows, rules, reference, glossary)`.
- `inspectRow(row, rules, reference, memory, glossary)` returns matching conditions in `matches` and severity-filtered diagnostics in `findings`. This allows filtering even when a rule is off. For placeholder mismatches, `placeholders.missing` and `placeholders.extra` list the differences. Implicitly numbered format arguments are shown with explicit positions such as `%1$s`.
- `reviewUpdates(previous, current, target)` compares three maps. Each change includes `path`, `kind`, previous, current and target values, `needsReview` and an optional `rename` candidate. `carryTranslation(previous, current, source, format, path)` applies one rename to the target text.
- `translationState` classifies individual rows and `translationProgress` computes counts.

### Editing

- `openDocument(text, format)` creates an editable document. Call `doc.set(path, value)` to update it. `doc.text` holds the current output. Treat the parsed `doc.data` as read-only. JSON and LANG reuse position information for existing strings and new top-level strings.
- `createTranslation(reference, format, mode)` and `syncMissing(reference, source, format, mode)` take a parsed reference map. `source` is the target text. Use `'empty'` (default) or `'copy'` for `mode`.
- `addKey(source, format, path, value)`, `renameKey(source, format, path, newName)` and `deleteKey(source, format, path)` return reparsed and verified text.
- `replaceValues(source, format, find, replacement, regex)` returns verified `text` and the list of `changes`.

## Development and packaging

Run the following from the repository root.

```sh
npm ci
npm test
npm run pack:packages
```

The root is a private npm workspace. `npm run pack:packages` builds both packages and writes `keytandem-core-<version>.tgz` and `keytandem-cli-<version>.tgz` to the root. The CLI pins an exact Core version. Update its dependency when you update Core.

`npm test` runs the test suite and installs the archives in temporary projects. It verifies Core as a standalone ESM package, its TypeScript declarations and browser bundling. It also checks that the CLI loads Core as a dependency, runs the installed command and includes the examples. Use `npm run test:package` to test the archives alone.

After building, run `npm run keytandem -- check examples/en_us.yml examples/ja_jp.yml` to try the example from the repository. See [RELEASING.md](RELEASING.md) for the release procedure in Japanese.

## Project structure

`packages/core` runs in browsers and Node.js. `packages/cli` handles file access. Together they support comparison, validation, translation templates, filling missing keys, key operations, targeted scalar edits and format conversion. The [Tools repository](https://github.com/oz-coden/tools.oz-coden.com) maintains the web editor and bundles the npm release of `@keytandem/core` into both the editor and the replacement worker.

## License

[MIT](LICENSE)
