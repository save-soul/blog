---
title: "sheetcore: A Zero-Dependency, Fidelity-Preserving Bilingual OOXML Toolkit for Excel"
pubDatetime: 2026-12-31T01:09:00+08:00
description: An introduction to sheetcore, a dual Go/Python Excel toolkit offering fragment-level in-place editing, zero runtime dependencies, an object-oriented API, worksheet copying and cross-workbook merging, WPS extension compatibility, plus formula recalculation, pivot tables, chartsheets, SVG, and DEVMODE — with their capabilities and boundaries.
category: Development
slug: sheetcore
tags:
  - Go
  - Python
  - Excel
  - XLSX
  - WPS
  - OOXML
  - Office Automation
---

> ⚠️ **Important disclaimer**: This library was **written by AI**. The project has undergone several automated tests (unit tests, OOXML structural regressions, differential comparisons against `openpyxl`, cell-by-cell Go/Python parity checks, and more), but coverage remains limited and cannot replace validation against your real business data. **Test thoroughly before use; production use is not recommended.**

`sheetcore` is a dual Go / Python toolkit for `.xlsx` files: it does not depend on Microsoft Excel or WPS, the Go edition has no CGO and uses only the standard library, and the Python edition is likewise standard-library-only (`openpyxl` is used solely as a test oracle, never at runtime). The problem it addresses is not "can I generate an Excel file" but a more practical one: **after I edit an existing workbook, are the original styles, print areas, conditional formatting, comments, charts — and especially WPS in-cell images — still there?**

- Go: [save-soul/sheetcore](https://github.com/save-soul/sheetcore), `go get github.com/save-soul/sheetcore`
- Python: [save-soul/pysheetcore](https://github.com/save-soul/pysheetcore), [PyPI `sheetcore`](https://pypi.org/project/sheetcore/), `pip install sheetcore`
- License: MIT

<!-- more -->

## Why it exists

In batch spreadsheet processing, the hardest part is rarely the business logic — it's the client coming back after the run to say "the styles are messed up," "the print area is gone," or "images embedded in cells no longer show in WPS." Common libraries parse the whole workbook into an object model and re-serialize it, rewriting large amounts of XML along the way. Unfamiliar extension nodes, namespace prefixes, or MCE compatibility markup are easily rewritten or dropped.

A second, easily overlooked problem is **API granularity**. If an API only accepts a file path per operation, five consecutive edits mean unpacking, parsing, rewriting, and re-zipping five times — slow, and concurrent tasks writing from the same snapshot overwrite one another.

`sheetcore` solves both together:

1. **Fragment-level in-place editing**: an `.xlsx` is essentially a collection of OOXML parts inside a ZIP. The library locates and replaces only the XML fragment that needs changing in the target part; untouched parts and attributes pass through verbatim.
2. **Object-style handles**: open once to load parts into memory, edit continuously through `Book → Sheet → Cell/Range`, then `Save` once. All changes belong to the same workbook snapshot.

### Why not round-trip through a general XML parser?

This isn't a matter of preferring strings. Go's `encoding/xml` round-trip breaks OOXML namespace semantics:

| Before round-trip | After `encoding/xml` round-trip |
| --- | --- |
| `<mc:AlternateContent>` | `<AlternateContent>` (prefix lost) |
| `<x14:picture>` | `<picture>` |
| `mc:Ignorable="x14ac"` | prefix renamed; the prefix referenced by `Ignorable` no longer exists |

The value of `mc:Ignorable` is itself a **prefix name**; once prefixes are rewritten, MCE (Markup Compatibility) fallback breaks and Excel / WPS interpret the file differently. Struct `Unmarshal + Marshal` is worse: elements not declared in the struct are discarded outright. Both editions therefore use exact string/regex editing of XML parts, at the cost that every write site must escape its own input — the library funnels all writes through `safeText` / `safeAttr`, guarded by AST taint-tracking tests.

The typical four-step flow: open the ZIP and index parts and relationships → locate the target fragment in the target worksheet → replace in place, shifting related references when rows or columns change → write back while leaving all other parts untouched.

## Three API layers: object-oriented first, with convenience and streaming alongside

Both editions share the same underlying primitives and semantics, exposed in three layers.

### 1. Object-oriented (recommended)

Open once, edit continuously, save once. In Go, `Open` / `Create` return `*Book` (alias `*File`); in Python, `open_workbook` / `create_workbook` return `Book`:

```go file="main.go"
package main

import (
    "log"
    "github.com/save-soul/sheetcore"
)

func main() {
    b, err := sheetcore.Open("template.xlsx")
    if err != nil { log.Fatal(err) }
    s, err := b.MustSheet("Sheet1")
    if err != nil { log.Fatal(err) }

    _ = s.InsertCols(3, 1)                       // insert one column before column 3
    _ = s.SetCellValue("A1", 42)
    _ = s.SetCellFormula("B1", "A1*2", "84")
    _, _ = s.Cell("A1").SetStyle(sheetcore.Style{
        Font: &sheetcore.FontStyle{Bold: true},
    })
    if err := b.Save(); err != nil { log.Fatal(err) }
}
```

```python file="demo.py"
import sheetcore as sc

b = sc.open_workbook("template.xlsx")
s = b.sheet("Sheet1")
s.insert_cols(3, 1)
s.set_cell_value("A1", 42)
s.set_cell_formula("B1", "A1*2", "84")
s.set_cell_style("A1", sc.Style(font=sc.FontStyle(bold=True)))
b.save()
```

`Book` also offers `SheetNames` / `NewSheet` / `RemoveSheet` / `RenameSheet` / `MoveSheet` / `CopySheet` / `CopySheetTo` / `Merge` / `SaveAs`; `WorkSheet` exposes cells, ranges, rows and columns, styles, freeze panes, comments, charts, and protection as objects. The Python edition additionally provides Go-style camelCase aliases such as `Open`, `SetCellValue`, and `InsertRows` to ease migration from Go.

### 2. File-level convenience functions (friendly to one-shot scripts)

Package-level functions take a file path on each call, suiting "do one thing" scripts or CLI wrappers:

```go
_ = sheetcore.SetCellValue("wb.xlsx", "Sheet1", "A1", "text")
val, _ := sheetcore.GetCell("wb.xlsx", "Sheet1", "A1")
```

```python
sc.set_cell_value("wb.xlsx", "Sheet1", "A1", "text")
val = sc.get_cell_value("wb.xlsx", "Sheet1", "A1")
```

Be aware that each call re-opens the ZIP, rewrites, and saves. For multiple steps, use the object-oriented API — otherwise it is slower and risks overwriting across concurrent or stale-snapshot scenarios.

### 3. Streaming read/write (large files)

| Purpose | Go | Python |
| --- | --- | --- |
| Streaming write | `NewStreamWriter` / `StreamSheet.Append` | `StreamWriter` / `new_stream_writer` / `stream_writer` |
| Read-only streaming iteration | `OpenReader` / `StreamRows` | `open_reader` / `stream_rows` |

Streaming writes append `<row>` elements sequentially without rescanning the whole XML, so memory does not grow with row count. Constraints resemble openpyxl's `write_only`: declare sheets before writing rows, append rows in order, register styles up front with `AddStyle` / `add_style`, and do not interleave multiple sheets. Strings are emitted inline as `inlineStr` (no shared-string deduplication), making files slightly larger.

### Whole-sheet I/O and a breaking change

| Need | Go | Python | Return / accept |
| --- | --- | --- | --- |
| String matrix (empty cells `""`) | `GetRows` | `get_rows` | `[][]string` / `list[list[str]]` |
| Typed whole sheet (counterpart of the writer) | `GetSheetData` | `get_sheet_data` | `[][]interface{}` / `list[list[Any]]` |
| Write a 2D block from A1 | `SetSheetData` | `set_sheet_data` | 2D typed values |
| Read / write a specific range | `GetRange` / `SetRange` | `get_range` / `set_range` | Reads as string matrix; writes support `nil` to skip and formulas |

Go's `GetSheetData` introduced a **breaking change**: the return type changed from `[][]string` to `[][]interface{}` (`nil / string / bool / int / float64`), making it symmetric with `SetSheetData` and Python's `get_sheet_data`. Use `GetRows` if you need a string matrix. This is a deliberate departure from Excelize-style string semantics — the library takes inspiration from Excelize's design but **does not aim for API compatibility**.

## Editing capabilities at a glance

| Layer | Coverage |
| --- | --- |
| Data | Automatic type inference, shared/inline strings, numbers, booleans, dates, formulas and array formulas (`t="array"`), `Cell` / `Range` / whole-sheet 2D I/O |
| Styles | Fonts, fills, four-side and diagonal borders, alignment, number formats, named styles, style copying; `font / fill / border / cellXfs` deduplicated by content with index reuse |
| Rows, columns & layout | Row/column insert and delete, widths and heights, hide/show, freeze panes, merge/unmerge, outline grouping and collapsing, find/replace, moving ranges |
| Visual elements | Floating images, WPS in-cell images, 12 chart types, comments, hyperlinks, dropdown and general data validation, conditional formatting (10 rule types including ColorScale / DataBar / IconSet), structured tables |
| Structure & printing | Worksheet lifecycle, cross-workbook copy and merge, page setup, headers and footers, print areas and titles, page breaks, sheet/workbook protection, defined names, core document properties |

Row and column numbers are 1-based; style settings touch only the dimensions provided, leaving unset dimensions at style 0 rather than clearing existing styles. Colors are generally ARGB, e.g. `FFFF0000`.

### Reference linkage: edit one row, related objects follow

Inserting or deleting rows and columns in the middle of a sheet is not just about moving cells. `sheetcore` parses formulas with a hand-written tokenizer and shifts related objects in sync:

- **Formula references**: relative references shift with rows/columns (insert a row before row 2: `SUM(A1:A5)` → `SUM(A1:A6)`); absolute dimensions in `$A$1` / `$A1` / `A$1` stay fixed; references falling inside a deleted range become `#REF!`; cross-sheet and quoted sheet names (`'My Sheet'!A1`) are supported; unrecognized R1C1 is preserved verbatim.
- **Merged ranges, comment anchors, floating-image anchors**: `oneCellAnchor` / `twoCellAnchor` shift together; if an image's `from` anchor falls inside a deleted range, the image is removed as well.
- **Print areas, print titles, page breaks**: `_xlnm.Print_Area` / `_xlnm.Print_Titles` and `rowBreaks / colBreaks` are adjusted accordingly.
- **Conditional formatting and data-validation ranges**, **column definitions `<col min/max>`**: split and expand across insertion points, trimmed on deletion, with adjacent identical segments coalesced to avoid overlap.

Parsing skips string literals inside quotes, so ordinary text containing `A1` is never mistaken for a coordinate. There are also boundary checks: insertion is capped at "current maximum row/column + 1," and deletion beyond the actual content boundary returns an error, preventing accidental generation of huge blank ranges from a mistyped number.

## Worksheet copying and cross-workbook merging

The original core requirement was to move a worksheet "with images, comments, and print settings" into another file, or combine several sources into a summary sheet. The object-oriented entry points are `Book.CopySheet` / `CopySheetTo` / `Merge`, with package-level convenience functions `CopySheet` / `MergeWorkbook` in both editions:

```go
b, _ := sheetcore.Open("summary.xlsx")
// Copy within the same workbook; returns the new sheet name
newName, _ := b.CopySheet("Sheet1", "", sheetcore.WithSuffix("_copy"))
_ = newName
// Copy across workbooks with an independent media copy
_ = b.CopySheetTo("out.xlsx", "Sheet1", "",
    sheetcore.WithMedia(sheetcore.MediaIndependent))
// Merge multiple sources as separate sheets into the current workbook
_ = b.Merge([]sheetcore.SourceRef{
    {Workbook: "jan.xlsx", Sheet: "DataA"},
    {Workbook: "feb.xlsx", Sheet: "DataB"},
})
_ = b.Save()
```

```python
import sheetcore as sc

b = sc.open_workbook("summary.xlsx")
new_name = b.copy_sheet("Sheet1", "", suffix="_copy")
b.copy_sheet_to("out.xlsx", "Sheet1", "", media=sc.MEDIA_INDEPENDENT)
b.merge([
    {"workbook": "jan.xlsx", "sheet": "DataA"},
    {"workbook": "feb.xlsx", "sheet": "DataB"},
])
b.save()
```

Transport happens in three phases: **collect related parts → remap semantics → write safely**. The hard part is phase two, where most "copied file won't open" failures occur:

- `styles.xml` is merged and deduplicated semantically (`cellXfs` / `cellStyleXfs` / `dxfs` and their referenced `fontId/fillId/borderId/numFmtId`), with cell `s`, `dxfId`, and `xfId` remapped so no workbook-level index dangles.
- Shared strings are inlined to reduce cross-file reference burden.
- Multi-level relationship chains such as `sheet → drawing → chart → embedded workbook` are transported recursively, with downstream parts placed in canonical directories and `rId`s rewritten.
- Table names (`id` / `name` / `displayName`), print areas, print titles, `localSheetId`, and pivot-table `cacheId` are all reassigned to avoid workbook-level uniqueness conflicts.
- If the target file exists but cannot be parsed (corrupt / encrypted / not xlsx), the library returns an error and **refuses to overwrite**, never silently replacing user data with an empty workbook.

Two media strategies:

| Strategy | Go / Python constant | Behavior |
| --- | --- | --- |
| Shared media (default) | `MediaShared` / `MEDIA_SHARED` | Source and copy point to the same `xl/media/imageN.png`; smallest size |
| Independent media | `MediaIndependent` / `MEDIA_INDEPENDENT` | Copy owns its own image files with rewritten references and relationships; can be edited or deleted independently |

## WPS / Excel compatibility and boundaries

Two WPS extensions are especially common in Chinese spreadsheets; both editions handle them as native structures:

- **VML comments**: `add_comment` writes both `xl/comments/commentsN.xml` and `xl/drawings/vmlDrawingN.vml` (including `<legacyDrawing>`, `shapeId`, `x:Row`/`x:Column`, and explicit dimensions), so both Excel and WPS display them.
- **In-cell images**: `add_cell_picture` implements WPS's private `_xlfn.DISPIMG("ID_...",1)` plus the five-part `xl/cellimages.xml` chain; images move and scale with cells in WPS, and relationships travel with the sheet during copy/merge. `get_pictures` / `extract_picture` provide read-only access and export without modifying the source.

The boundaries matter too: `DISPIMG` is a **WPS-private function that Microsoft Excel does not recognize**. In Excel the cell shows `=@_xlfn.DISPIMG(...)` or `#NAME?` and the image does not render (the image bytes remain in the package, so nothing is lost). For Excel display, use `AddPicture` / `add_picture` floating images, or convert to a floating image in WPS before saving. Excel 365/2024's "Place in Cell" uses `xl/metadata.xml` + `xl/richData/`, which is not interoperable with WPS's `cellimages.xml`.

There are also several **intentional semantic differences** from `openpyxl` worth noting when migrating code:

| Case | openpyxl | sheetcore |
| --- | --- | --- |
| Reading a date cell (number + date format) | Returns `datetime` directly | Returns the raw serial; Go uses `Cell.GetTime()`, Python uses `set_cell_time` / `time_cell` for explicit conversion |
| Writing a formula cache | Does not write cached result | Can write `<v>`, or leave it empty for Excel to recalculate |
| Writing an empty string | Becomes `None` after round-trip | Remains `""` after round-trip |
| Conditional formatting type | `cellIs` | Same (passing `cell` returns a clear error) |
| Column width ranges | Expanded per column | Expanded per column (the spec allows merged `<col min/max>`, but some consumers treat it as a sparse dict) |

## Extended capabilities: from recalculation to visualization

Items listed as "not yet supported" in the early README have been filled in one by one. These capabilities likewise have zero runtime dependencies (`pandas` in Python-side data analysis is only an optional bridge).

### Formula recalculation (explicit)

`Recalculate` / `RecalculateSheet` (Python: `recalculate` / `recalculate_sheet`) parses `<f>` into an AST → builds a dependency graph (recursive evaluation with cycle detection) → writes back `<v>` and the `t` attribute. It ships **50+ common deterministic functions** (aggregation, math, logic, text, conditional counts, lookups), with short-circuit evaluation for `IF` / `IFERROR`. When it meets an unsupported function, defined name, or circular reference, it **keeps the existing cached value untouched** and returns a `RecalcReport` (`Cells / Formulas / Rewritten / Skipped / Unsupported / Circular / Errors`) describing coverage.

```python
import sheetcore as sc
report = sc.recalculate("wb.xlsx")
print(report.rewritten, "/", report.formulas, report.unsupported)
```

This is not a full Excel semantics engine: volatile functions (`RAND` / `NOW` / `TODAY` / `OFFSET` / `INDIRECT`), external links, dynamic arrays, and iterative calculation are out of scope; use Excel / LibreOffice for those.

### Advanced chart features and Chartsheet

`AddChart` / `add_chart` supports 12 chart types (column / bar / line / pie / doughnut / scatter / area / radar / bubble / surface plus 3D). Advanced options use `ChartOptions.Plots` to declare multiple plot groups for **combo charts**, `ChartPlot.Secondary` / `ChartSeries.Secondary` for **secondary axes**, `ChartSeries.Trendline` for `<c:trendline>`, and `ChartOptions.DataTable` for `<c:dTable>`; trendlines are fitted by Excel on open, while the library writes only the OOXML definition. A single group with no advanced options produces byte-identical output to earlier versions.

`AddChartsheet` / `add_chartsheet` creates a standalone chart sheet (`xl/chartsheets/sheetN.xml` + drawing + chart part chain); `IsChartsheet` / `is_chartsheet` detects one, and calling `Sheet()` on a chartsheet gives a clear error.

### Pivot tables

`AddPivotTable` / `add_pivot_table` generates the full `pivotTable` + `pivotCacheDefinition` + `pivotCacheRecords` chain and registers it in `<pivotCaches>` by `cacheId`; `GetPivotTables` / `get_pivot_tables` reads row/column/value/page fields and aggregation methods. Copying or merging a sheet containing pivot tables automatically reassigns `cacheId` so source and copy cannot share an ID and corrupt the file in Excel. **Pivot result cells are still refreshed by Excel / WPS on open**; the library does not synthesize pivot results offline.

```python
sc.add_pivot_table("data.xlsx", sc.PivotOptions(
    source_sheet="Sheet1", source_ref="A1:D101",
    row_fields=["Region"], data_fields=["Amount"], subtotal="sum",
))
```

When `dest_sheet` is omitted, the pivot is placed on the source sheet; `dest_ref` defaults to `E1`; if you specify another destination sheet, create it first.

### Static SVG previews

`ExportChartSVG` / `export_chart_svg` reads series references and cached worksheet values from a chart part and outputs a static SVG (column / bar / line / area / pie / scatter / bubble / radar) **without modifying the source file**; `ChartParts` / `chart_parts` lists chart parts. It answers "what does this chart look like?" without opening Excel; interactive charts remain a front-end display concern.

### Printer DEVMODE

`GetPrinterSettings` / `SetPrinterSettings` read, write, and transport the binary DEVMODE with fidelity so page-setup changes don't lose `r:id`. The new `NewPrinterSettings` / `new_printer_settings` can synthesize a minimal `dmDriverExtra=0` DEVMODEW offline (220-byte common structure + 4-byte length prefix), supporting orientation, paper size, copies, scaling, duplex, and more. Driver-private sections cannot be built offline; for a complete blob, capture it from the system driver on Windows with `capture_devmode` and write it using `set_devmode`.

### Python-side data analysis

Because the Python edition is Python, it also offers a standard-library `DataView`: `read_table` / `Sheet.data()` return a table view with `filter`, `sort`, `head`, `column`, `summarize`, `group_by`, and `to_csv`, plus `from_csv` / `from_pandas` bridges. Neither `openpyxl` nor `pandas` is a runtime dependency.

```python
import sheetcore as sc
view = sc.read_table("sales.xlsx", "Sheet1")
print(view.group_by("Region", {"Amount": "sum"}))
print(view.summarize())
view.to_csv("summary.csv")
```

## Command-line tools

Both editions ship a CLI with largely aligned subcommands and flags (39 in Go, 40 in Python — the extra one being `csvout`). Positional arguments and flags can appear in any order, avoiding the Go standard `flag` package's limitation of stopping at the first positional argument.

```bash
# Go
go build -o sheetcore ./cmd/sheetcore

# Python (pip install provides the sheetcore executable; python -m sheetcore cli also works)
pip install sheetcore

# Common operations
sheetcore list wb.xlsx
sheetcore rangeset wb.xlsx Sheet1 A1 "Name,Age;Alice,18;Bob,20"
sheetcore setstyle wb.xlsx Sheet1 A1:C3 --bold --fill FFFFFF00 --align-h center
sheetcore copy input.xlsx output.xlsx Sheet1 --independent
sheetcore merge target.xlsx "src1.xlsx:DataA" "src2.xlsx:DataB"
sheetcore recalculate wb.xlsx
sheetcore chartsvg wb.xlsx 1 preview.svg
sheetcore chartsheet wb.xlsx Chart --type barChart --values "Sheet1!$B$2:$B$7"
sheetcore pivot wb.xlsx --source-sheet Sheet1 --source-ref A1:D101 --rows Region --data Amount
sheetcore devmode wb.xlsx Sheet1 --orientation 2 --copies 2
```

## Performance and quality

Regular object-oriented writes are precision edits: each cell change locates a fragment in the target sheet XML, suiting small and medium template/report modifications. For tens of thousands of rows, use streaming writes: measurements in the Go README show **over four minutes** for 3,000 rows × 4 columns on the regular path versus about **224 ms** for 20,000 rows in streaming mode. The rule of thumb: **generate with streaming, then open as a `Book` for targeted fine-grained edits.**

A few quality-related designs are worth calling out:

- **Differential testing**: using `openpyxl` as an external oracle, outputs from both editions are normalized into semantic snapshots and compared field by field, and the oracle opens the results independently to verify related parts travelled with the sheet. This caught real bugs that all-green unit tests missed: multi-level relationship chains not transported recursively (lost charts), duplicate table names preventing the file from opening, unvalidated enum values in conditional formatting / data validation / fill patterns, dangling `dxfId` / `xfId` workbook-level indexes, empty strings written into Integer attributes (`xfId=""`), and more. Go's full suite needs an explicit `-timeout 30m` (differential cases spawn Python subprocesses, roughly 10 minutes); the Python suite covers OOXML structural regressions and cross-language cell-by-cell parity.
- **Single write-back point**: part transport and `rId` rewriting must happen in one write-back, preventing callers from overwriting relationship rewrites with stale copies (guarded by `TestPartTransportSingleWritePoint`).
- **Write safety**: all user data goes through `safeText` / `safeAttr`, illegal XML control characters are stripped, and `regexp.QuoteMeta` guards regex input; `TestNoTaintedXMLWrite` uses AST taint tracking to ensure new write sites are protected by default, and `TestXMLInjectionResistance` tests 6 injection payload classes × 12 write sites.
- **Embedded test fixtures**: Go's `testfixtures/` are bundled with `go:embed` and materialized automatically before tests, so the suite runs out of the box with no sample files to prepare.

Measured on the current working tree: `go test -timeout 30m ./...` passes (130 top-level cases + 62 subtests PASS, 0 FAIL; 35 cases requiring external environment skipped); `python -m unittest discover -s tests -p "test_*.py"` passes (70 cases, 10 skipped due to missing Go fixture PNGs). Exact skips depend on the local environment.

## Limitations and selection advice

Define the boundaries first so you don't pick the wrong tool:

| Scenario | Recommendation |
| --- | --- |
| Template filling, batch cell edits where styles/images/print settings must never be lost | **Use sheetcore directly** (object-oriented API) |
| Aggregating multiple xlsx sources, WPS in-cell images, VML comments | **Use sheetcore directly** |
| Server-side containers, offline scripts, CI / Shell automation | **Use sheetcore directly** (zero dependencies + CLI) |
| Full Excel recalculation (volatile functions, dynamic arrays, iterative calculation), pivot result refresh | Use **Excel / LibreOffice** |
| Interactive chart rendering | Use a **front-end chart library**, optionally fed by sheetcore's SVG or data |
| Complete DEVMODE for a specific printer driver | **Capture on Windows**, then transport with sheetcore |

Other details to keep in mind:

- Sheet names are limited to 31 characters and cannot contain `\ / ? * [ ] :`; `& < > "` are allowed and escaped automatically.
- `nil` in `SetRange` / 2D writes means **skip** that cell, not write an empty string; pass `""` explicitly for an empty string.
- Use `cellIs` rather than `cell` for conditional formatting types, and enum values for data validation; invalid values return a clear error instead of producing a corrupt file.
- `ProtectSheet` / `protect_sheet` historically takes an **already hashed** password; for plain text use `ProtectSheetWithPassword` / `protect_sheet_with_password`. `ProtectWorkbook` takes plain text.
- `ReplaceText` searches and replaces in shared strings, inline strings, and formula result text; chained replacement can occur if the new string contains the old one.
- `GetSheetData` is a breaking change in Go (typed return values); use `GetRows` for a string matrix.

## Release status and summary

Current releases: Go at [save-soul/sheetcore](https://github.com/save-soul/sheetcore); Python at [save-soul/pysheetcore](https://github.com/save-soul/pysheetcore), published as [`sheetcore==0.3.0`](https://pypi.org/project/sheetcore/0.3.0/) on PyPI. All extended capabilities described here — formula recalculation, pivot tables, chartsheets, advanced charts, static SVG, minimal DEVMODE, and Python data analysis — shipped in 0.3.0.

Compared with Excelize, `sheetcore` does not chase broad API compatibility; it focuses on **fidelity-preserving migration + precise in-place modification**, going deeper on WPS in-cell images, VML comments, cross-workbook style deduplication, and reference linkage. Compared with `openpyxl`, it is zero-dependency, semantically aligned across two languages, and well suited to servers and pipelines.

If your scenario is precisely "I can't lose styles or images when I edit," give it a try — issues and contributions are welcome as we make fidelity-preserving editing more robust.
