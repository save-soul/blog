---
title: sheetcore：零依赖、保真编辑 Excel 的双语言 OOXML 工具库
pubDatetime: 2026-12-31T01:09:00+08:00
description: 介绍 Go / Python 双版本 Excel 工具库 sheetcore：片段级原地编辑、零运行时依赖、对象式 API、工作表复制与跨簿合并、WPS 扩展兼容，以及公式重算、透视表、Chartsheet、SVG 与 DEVMODE 等能力与使用边界。
category: 开发
slug: sheetcore
tags:
  - Go语言
  - Python
  - Excel
  - xlsx
  - WPS
  - OOXML
  - 办公自动化
---

> ⚠️ **重要声明**：本库由 **AI 编写**。项目做过若干自动化测试（单元测试、OOXML 结构回归、与 openpyxl 的差分对照、Go / Python 双语言逐格对照等），但测试覆盖仍有限，不能替代针对真实业务数据的验证。**请充分测试后再使用，不建议直接用于生产环境。**

`sheetcore` 是一套 Go / Python 双实现的 `.xlsx` 工具库：不依赖 Microsoft Excel 或 WPS，Go 版无 CGO、只用标准库，Python 版也只用标准库（`openpyxl` 仅用于测试对照，不作为运行时依赖）。它要解决的不是「能不能生成一个 Excel」，而是一个更实际的问题：**改完一张已有表格之后，原来的样式、打印区域、条件格式、批注、图表，特别是 WPS 单元格内嵌图片，都还在。**

- Go：[save-soul/sheetcore](https://github.com/save-soul/sheetcore)，`go get github.com/save-soul/sheetcore`
- Python：[save-soul/pysheetcore](https://github.com/save-soul/pysheetcore)，[PyPI `sheetcore`](https://pypi.org/project/sheetcore/)，`pip install sheetcore`
- 许可证：MIT

<!-- more -->

## 为什么需要它

做批量表格处理时，最头疼的往往不是业务逻辑，而是改完之后客户回一句「样式乱了」「打印区域没了」「WPS 里嵌在单元格里的图片不显示了」。常见库的做法是把整张表解析成对象模型再重新序列化，这个过程会重写大量 XML：遇到不认识的扩展节点、命名空间前缀或 MCE 兼容标记，很容易顺手改写或丢弃。

还有一层容易被忽略的问题是**接口粒度**。如果 API 只能一次传一个文件路径，连续做五步编辑就要解包、解析、改写、重压缩五次；不仅慢，多个任务基于同一份快照写入时还会互相覆盖。

`sheetcore` 把这两件事一起处理：

1. **片段级原地编辑**：`.xlsx` 本质是 ZIP 包里的 OOXML 部件集合。库只在目标部件中定位并替换需要改的那一段 XML，未触及的部件与属性原样带过去。
2. **对象式句柄**：打开一次把部件载入内存，在 `Book → Sheet → Cell/Range` 上连续编辑，最后 `Save` 一次写盘。改动都属于同一个工作簿快照。

### 为什么不用通用 XML 解析器往返

这不是「偏好字符串」的问题。Go 的 `encoding/xml` 往返会破坏 OOXML 的命名空间语义：

| 往返前的写法 | `encoding/xml` 往返后 |
| --- | --- |
| `<mc:AlternateContent>` | `<AlternateContent>`（前缀丢失） |
| `<x14:picture>` | `<picture>` |
| `mc:Ignorable="x14ac"` | 前缀被改名，`Ignorable` 指向的前缀不再存在 |

`mc:Ignorable` 的值本身就是**前缀名**，一旦前缀被改写，MCE（Markup Compatibility）降级机制直接失效，Excel / WPS 对文件的解释会改变。结构体 `Unmarshal + Marshal` 更糟：未在结构体中声明的元素会被整体丢弃。因此两版都采用字符串/正则精确编辑 XML 部件，代价是每个写入点必须自行转义——库用 `safeText` / `safeAttr` 统一出口，配合 AST 污点追踪测试保证不漏。

典型流程四步：打开 ZIP 建立部件与关系索引 → 定位目标工作表里的目标片段 → 就地替换，并在行列变动时顺带平移关联引用 → 写回时保持其余部件原样。

## 三层 API：对象式为主，便捷与流式各就各位

两版共享同一套底层原语和语义，接口分成三层。

### 1. 对象式（推荐）

打开一次，连续编辑，保存一次。Go 用 `Open` / `Create` 返回 `*Book`（别名 `*File`），Python 用 `open_workbook` / `create_workbook` 返回 `Book`：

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

    _ = s.InsertCols(3, 1)                       // 在第 3 列前插 1 列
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

`Book` 上还有 `SheetNames` / `NewSheet` / `RemoveSheet` / `RenameSheet` / `MoveSheet` / `CopySheet` / `CopySheetTo` / `Merge` / `SaveAs`；`WorkSheet` 把单元格、区域、行列、样式、冻结、批注、图表、保护等操作全部对象化。Python 版另提供 `Open`、`SetCellValue`、`InsertRows` 等 Go 风格驼峰别名，方便从 Go 迁移。

### 2. 文件级便捷函数（单步脚本友好）

包级函数每次调用自己带文件路径，适合「只做一件事」或封装 CLI：

```go
_ = sheetcore.SetCellValue("wb.xlsx", "Sheet1", "A1", "文本")
val, _ := sheetcore.GetCell("wb.xlsx", "Sheet1", "A1")
```

```python
sc.set_cell_value("wb.xlsx", "Sheet1", "A1", "文本")
val = sc.get_cell_value("wb.xlsx", "Sheet1", "A1")
```

要注意：它每次调用都会重新打开 ZIP、改写并保存。连续多步请改用对象式，否则既慢，又可能在并发或旧快照场景下互相覆盖。

### 3. 流式读写（大文件）

| 用途 | Go | Python |
| --- | --- | --- |
| 流式写 | `NewStreamWriter` / `StreamSheet.Append` | `StreamWriter` / `new_stream_writer` / `stream_writer` |
| 只读流式迭代 | `OpenReader` / `StreamRows` | `open_reader` / `stream_rows` |

流式写直接顺序追加 `<row>`，不反复重扫整份 XML，内存不随行数增长。约束与 openpyxl 的 `write_only` 类似：先声明 sheet 再写行、行必须顺序追加、样式要先 `AddStyle` / `add_style` 登记、多个 sheet 不能交错写。字符串以 `inlineStr` 内联输出（不做共享去重），文件略大。

### 整表读写与破坏性变更

| 需求 | Go | Python | 返回 / 接收 |
| --- | --- | --- | --- |
| 字符串矩阵（空单元格 `""`） | `GetRows` | `get_rows` | `[][]string` / `list[list[str]]` |
| 类型化整表（写入端的读取端） | `GetSheetData` | `get_sheet_data` | `[][]interface{}` / `list[list[Any]]` |
| 从 A1 整块写入 | `SetSheetData` | `set_sheet_data` | 二维类型化值 |
| 指定区域读写 | `GetRange` / `SetRange` | `get_range` / `set_range` | 读为字符串矩阵，写支持 `nil` 跳过与公式 |

Go 版 `GetSheetData` 做过**破坏性更新**：返回值由 `[][]string` 改为 `[][]interface{}`（`nil / string / bool / int / float64`），与 `SetSheetData` 和 Python `get_sheet_data` 对称。需要字符串矩阵请改用 `GetRows`。这项调整是刻意与 excelize 式的字符串语义分道扬镳——本库参考 Excelize 的设计，但**不追求兼容其 API**。

## 编辑能力全景

| 层次 | 覆盖能力 |
| --- | --- |
| 数据 | 自动类型推断、共享/内联字符串、数值、布尔、时间、公式与数组公式（`t="array"`）、`Cell` / `Range` / 整表二维读写 |
| 样式 | 字体、填充、四边与对角线边框、对齐、数字格式、命名样式、样式复制；`font / fill / border / cellXfs` 按内容去重并复用索引 |
| 行列与版式 | 行列插删、列宽行高、隐藏/显示、冻结窗格、合并/取消合并、大纲分组与折叠、查找替换、移动区域 |
| 图文要素 | 浮动图片、WPS 单元格内嵌图片、12 种图表、批注、超链接、下拉与通用数据验证、条件格式（10 种规则含 ColorScale / DataBar / IconSet）、结构化表格 |
| 结构与打印 | 工作表生命周期、跨簿复制与合并、页面设置、页眉页脚、打印区域与打印标题、分页符、工作表/工作簿保护、定义名称、文档核心属性 |

行列号均为 1 基；样式只设置传入的维度，未设置的维度沿用样式 0，不会顺手清掉已有样式。颜色一般为 ARGB，如 `FFFF0000`。

### 引用联动：改一行，关联对象自己跟上

在表格中间插入或删除行列时，只移动单元格是不够的。`sheetcore` 用自带的手写 tokenizer 解析公式，并同步平移这些关联对象：

- **公式引用**：相对引用随行列平移（第 2 行前插一行，`SUM(A1:A5)` → `SUM(A1:A6)`）；`$A$1` / `$A1` / `A$1` 的绝对维度不变；删除落入被删区间的引用改写为 `#REF!`；支持跨表与带空格表名（`'My Sheet'!A1`）；不识别 R1C1 时原样保留。
- **合并区域、批注锚点、浮动图片锚点**：`oneCellAnchor` / `twoCellAnchor` 同步偏移；若图片 `from` 锚点落在被删区间内，图片一并移除。
- **打印区域、打印标题、分页符**：`_xlnm.Print_Area` / `_xlnm.Print_Titles` 与 `rowBreaks / colBreaks` 同步调整。
- **条件格式与数据验证区域**、**列定义 `<col min/max>`**：跨插入点切分再扩展，删除时裁剪，相邻同属性段合并，避免重叠。

解析时跳过引号里的字符串字面量，不会把写着 `A1` 的普通文本误当成坐标改掉。此外还有表尾边界校验：插入位置最多为「当前最大行/列 + 1」，删除范围超过实际内容边界直接报错，避免误传大数字生成海量空行。

## 工作表复制与跨工作簿合并

这套库最初的核心需求，就是把「带图、带批注、带打印设置」的工作表搬到另一份文件，或把多个来源合成一张总表。对象式入口是 `Book.CopySheet` / `CopySheetTo` / `Merge`，两版也都有包级便捷函数 `CopySheet` / `MergeWorkbook`：

```go
b, _ := sheetcore.Open("summary.xlsx")
// 同工作簿内复制，返回新表名
newName, _ := b.CopySheet("Sheet1", "", sheetcore.WithSuffix("_副本"))
_ = newName
// 跨工作簿复制，独立媒体副本
_ = b.CopySheetTo("out.xlsx", "Sheet1", "",
    sheetcore.WithMedia(sheetcore.MediaIndependent))
// 把多个来源作为独立工作表合入当前工作簿
_ = b.Merge([]sheetcore.SourceRef{
    {Workbook: "1月.xlsx", Sheet: "数据A"},
    {Workbook: "2月.xlsx", Sheet: "数据B"},
})
_ = b.Save()
```

```python
import sheetcore as sc

b = sc.open_workbook("summary.xlsx")
new_name = b.copy_sheet("Sheet1", "", suffix="_副本")
b.copy_sheet_to("out.xlsx", "Sheet1", "", media=sc.MEDIA_INDEPENDENT)
b.merge([
    {"workbook": "1月.xlsx", "sheet": "数据A"},
    {"workbook": "2月.xlsx", "sheet": "数据B"},
])
b.save()
```

搬运分三步：**收集关联部件 → 语义重映射 → 安全写入**。难点集中在第二步，很多「复制完文件打不开」的事故都出在这里：

- `styles.xml` 按语义合并去重（`cellXfs` / `cellStyleXfs` / `dxfs` 及其引用的 `fontId/fillId/borderId/numFmtId`），并重映射单元格 `s`、`dxfId`、`xfId`，避免工作簿级索引悬空。
- 共享字符串内联化，减少跨文件引用负担。
- `sheet → drawing → chart → 嵌入工作簿` 等多级关系链递归搬运，下游部件落在规范目录，并重写 `rId`。
- 表格名（`id` / `name` / `displayName`）、打印区域、打印标题、`localSheetId` 以及透视表 `cacheId` 全部重新分配，避免工作簿级唯一约束冲突。
- 目标文件存在但无法解析（损坏 / 加密 / 非 xlsx）时直接返回错误、**拒绝覆盖**，不会静默用空工作簿替换用户数据。

媒体策略有两种：

| 策略 | Go / Python 常量 | 行为 |
| --- | --- | --- |
| 共享媒体（默认） | `MediaShared` / `MEDIA_SHARED` | 原表与副本指向同一个 `xl/media/imageN.png`，体积最小 |
| 独立媒体 | `MediaIndependent` / `MEDIA_INDEPENDENT` | 副本拥有独立图片文件，引用与关系重写，可单独编辑/删除 |

## WPS / Excel 兼容性与边界

国内表格里两类 WPS 扩展特别常见，两版都按原生结构处理：

- **VML 批注**：`add_comment` 同时写 `xl/comments/commentsN.xml` 与 `xl/drawings/vmlDrawingN.vml`（含 `<legacyDrawing>`、`shapeId`、`x:Row`/`x:Column` 与显式宽高），Excel 与 WPS 都能显示。
- **单元格内嵌图片**：`add_cell_picture` 采用 WPS 私有 `_xlfn.DISPIMG("ID_...",1)` + `xl/cellimages.xml` 五部件链，在 WPS 中随单元格移动和缩放；复制/合并时关联关系一起带走。`get_pictures` / `extract_picture` 提供只读的读取与导出，不回写源文件。

边界也要说清楚：`DISPIMG` 是 WPS 私有函数，**Microsoft Excel 不识别**，打开时该单元格显示 `=@_xlfn.DISPIMG(...)` 或 `#NAME?`，图片不渲染（图片二进制仍保留在包内，不丢失）。需要 Excel 显示图片请改用 `AddPicture` / `add_picture` 浮动图片，或在 WPS 中「切换为浮动图片」后另存。Excel 365/2024 的「放在单元格中」使用 `xl/metadata.xml` + `xl/richData/`，与 WPS 的 `cellimages.xml` 并不互通。

与 `openpyxl` 还有几处**有意的语义差异**，迁移代码时需要留意：

| 场景 | openpyxl | sheetcore |
| --- | --- | --- |
| 读取日期单元格（数值 + 日期格式） | 直接给 `datetime` | 返回原始 serial；Go 用 `Cell.GetTime()`、Python 用 `set_cell_time` / `time_cell` 显式转换 |
| 写公式缓存 | 不写缓存结果 | 可写 `<v>`，也可留空交给 Excel 重算 |
| 写空字符串 | 往返后变 `None` | 往返后仍是 `""` |
| 条件格式类型 | `cellIs` | 同（传 `cell` 会明确报错并提示） |
| 列宽范围 | 逐列展开 | 逐列展开（规范允许合并 `<col min/max>`，但部分消费方按稀疏字典处理） |

## 扩展能力：从重算到可视化

早期 README 列出的「做不到的部分」已逐项补齐。这些能力同样零运行时依赖（Python 侧数据分析中的 `pandas` 只是可选桥接）。

### 公式重算（显式调用）

`Recalculate` / `RecalculateSheet`（Python：`recalculate` / `recalculate_sheet`）把 `<f>` 解析为 AST → 构建依赖图（递归求值 + 循环引用检测）→ 写回 `<v>` 与 `t` 属性。内置 **50+ 常用确定性函数**（聚合、数学、逻辑、文本、条件统计、查找），`IF` / `IFERROR` 短路求值。遇到不支持的函数、命名区域或循环引用时**保留原缓存不覆盖**，并返回 `RecalcReport`（`Cells / Formulas / Rewritten / Skipped / Unsupported / Circular / Errors`）说明覆盖率。

```python
import sheetcore as sc
report = sc.recalculate("wb.xlsx")
print(report.rewritten, "/", report.formulas, report.unsupported)
```

它不是 Excel 全语义引擎：易失函数（`RAND` / `NOW` / `TODAY` / `OFFSET` / `INDIRECT`）、外部链接、动态数组、迭代计算不在范围内，这类需求仍应交给 Excel / LibreOffice。

### 图表高级特性与 Chartsheet

`AddChart` / `add_chart` 支持 12 种类型（柱/条/折线/饼/圆环/散点/面积/雷达/气泡/曲面及 3D）。进阶部分通过 `ChartOptions.Plots` 声明多个图表组形成**组合图**，`ChartPlot.Secondary` / `ChartSeries.Secondary` 启用**次坐标轴**，`ChartSeries.Trendline` 写 `<c:trendline>`，`ChartOptions.DataTable` 写 `<c:dTable>` 数据表；趋势线由 Excel 打开时拟合，库只写 OOXML 定义。单组且无高级特性时输出与旧版字节一致。

`AddChartsheet` / `add_chartsheet` 创建独立图表工作表（`xl/chartsheets/sheetN.xml` + drawing + chart 三层部件链），`IsChartsheet` / `is_chartsheet` 用于判定；对 chartsheet 调用 `Sheet()` 会给出明确错误。

### 数据透视表

`AddPivotTable` / `add_pivot_table` 生成 `pivotTable` + `pivotCacheDefinition` + `pivotCacheRecords` 完整定义链并按 `cacheId` 注册到 `<pivotCaches>`；`GetPivotTables` / `get_pivot_tables` 读出行/列/值/页字段与聚合方式。复制或合并含透视表的工作表时会自动重分配 `cacheId`，避免副本与源表共用 ID 导致 Excel 判文件损坏。**透视结果单元格仍由 Excel / WPS 打开时刷新**，纯离线不合成透视结果。

```python
sc.add_pivot_table("data.xlsx", sc.PivotOptions(
    source_sheet="Sheet1", source_ref="A1:D101",
    row_fields=["地区"], data_fields=["金额"], subtotal="sum",
))
```

`dest_sheet` 省略时默认放在源表，`dest_ref` 默认为 `E1`；若指定其他目标工作表，需先创建该表。

### 静态 SVG 预览

`ExportChartSVG` / `export_chart_svg` 从 chart 部件读取系列引用与工作表缓存值，输出静态 SVG（柱/条/折线/面积/饼/散点/气泡/雷达），**不改动原文件**；`ChartParts` / `chart_parts` 列出图表部件。它解决的是「不打开 Excel 也能看一眼图表长什么样」，交互式图表仍属前端显示层。

### 打印机 DEVMODE

`GetPrinterSettings` / `SetPrinterSettings` 保真读写与搬运二进制 DEVMODE，改页面设置不会丢 `r:id`。新增的 `NewPrinterSettings` / `new_printer_settings` 可离线合成 `dmDriverExtra=0` 的最小 DEVMODEW（220 字节公共结构 + 4 字节长度前缀），支持方向、纸张、份数、缩放、双面等。驱动私有段无法离线构造，需要完整 blob 时在 Windows 上用 `capture_devmode` 从系统驱动抓取，再用 `set_devmode` 写入。

### Python 侧数据分析

Python 版本身就是 Python，因此额外提供了基于标准库的 `DataView`：`read_table` / `Sheet.data()` 得到表格视图，支持 `filter`、`sort`、`head`、`column`、`summarize`、`group_by`、`to_csv`，另有 `from_csv` / `from_pandas` 桥接。`openpyxl` 与 `pandas` 都不是运行时依赖。

```python
import sheetcore as sc
view = sc.read_table("sales.xlsx", "Sheet1")
print(view.group_by("地区", {"金额": "sum"}))
print(view.summarize())
view.to_csv("summary.csv")
```

## 命令行工具

两版都带 CLI，子命令与参数基本对齐（Go 39 个，Python 40 个——多一个 `csvout`），位置参数与 flags 可以任意顺序书写，不必受 Go 标准库 `flag` 在首个位置参数停止解析的限制。

```bash
# Go
go build -o sheetcore ./cmd/sheetcore

# Python（pip 安装后直接有 sheetcore 可执行入口，也可用 python -m sheetcore cli）
pip install sheetcore

# 常用操作
sheetcore list wb.xlsx
sheetcore rangeset wb.xlsx Sheet1 A1 "姓名,年龄;张三,18;李四,20"
sheetcore setstyle wb.xlsx Sheet1 A1:C3 --bold --fill FFFFFF00 --align-h center
sheetcore copy input.xlsx output.xlsx Sheet1 --independent
sheetcore merge target.xlsx "src1.xlsx:数据A" "src2.xlsx:数据B"
sheetcore recalculate wb.xlsx
sheetcore chartsvg wb.xlsx 1 preview.svg
sheetcore chartsheet wb.xlsx 图表 --type barChart --values "Sheet1!$B$2:$B$7"
sheetcore pivot wb.xlsx --source-sheet Sheet1 --source-ref A1:D101 --rows 地区 --data 金额
sheetcore devmode wb.xlsx Sheet1 --orientation 2 --copies 2
```

## 性能与质量

常规对象式写入是精细编辑，每改一格都要在目标 sheet XML 里定位片段，适合中小规模的模板与报表改造。一次要生成几万行时请用流式写入：Go README 给出的实测是常规路径写 3000 行 × 4 列需 **4 分多钟**，流式写 20000 行约 **224 毫秒**。原则是「流式生成，再按需打开成 `Book` 做精细编辑」。

质量方面有几处值得说的设计：

- **差分测试**：以 `openpyxl` 作为外部 oracle，把两侧产物归一化为语义快照逐字段比对，并用它独立打开产物检查关联部件是否随表搬走。它抓出过一批单元测试全绿也发现不了的真 bug：多级关系链未递归搬运导致图表丢失、表格名重复导致文件打不开、条件格式/数据验证/填充图案枚举值未校验、`dxfId` / `xfId` 工作簿级索引悬空、Integer 属性写空串（`xfId=""`）等。Go 全量测试需显式加 `-timeout 30m`（差分用例会拉起 Python 子进程，约 10 分钟）；Python 测试套件覆盖 OOXML 结构回归、双语言逐格对照等。
- **单一写回点**：搬部件与重写 `rId` 必须在同一次写回中生效，避免调用方用旧副本覆盖掉关系重写（`TestPartTransportSingleWritePoint` 守卫）。
- **写入安全**：用户数据统一经 `safeText` / `safeAttr`，非法 XML 控制字符剔除，`regexp.QuoteMeta` 保护正则；`TestNoTaintedXMLWrite` 用 AST 污点追踪保证新增写入点默认受保护，`TestXMLInjectionResistance` 对抗 6 类注入载荷 × 12 个写入点。
- **内嵌测试夹具**：Go 的 `testfixtures/` 用 `go:embed` 打包，测试运行前自动物化，开箱即跑，无需预置样本文件。

在当前工作树实测：`go test -timeout 30m ./...` 通过（130 个顶层用例 + 62 个子测试 PASS，0 FAIL；35 个依赖外部环境的用例跳过）；`python -m unittest discover -s tests -p "test_*.py"` 通过（70 个用例，其中 10 个因缺少 Go 夹具 PNG 跳过）。具体跳过项与本机环境有关，以实际运行结果为准。

## 限制与选型建议

先把边界说准，选型才不踩坑：

| 场景 | 建议 |
| --- | --- |
| 模板填充、批量改单元格但绝不能丢样式/图片/打印设置 | **直接用 sheetcore**（对象式 API） |
| 多来源 xlsx 汇总合并、WPS 单元格内嵌图片与 VML 批注处理 | **直接用 sheetcore** |
| 服务端容器、离线脚本、CI / Shell 自动化 | **直接用 sheetcore**（零依赖 + CLI） |
| Excel 全语义重算（易失函数、动态数组、迭代计算）、透视结果刷新 | 交给 **Excel / LibreOffice** |
| 交互式图表渲染 | 由**前端图表库**承担，可接 sheetcore 导出的 SVG 或数据 |
| 特定打印机驱动的完整 DEVMODE | 在 **Windows** 上抓取后由 sheetcore 搬运 |

其他需要注意的细节：

- 工作表名最长 31 字符，不能含 `\ / ? * [ ] :`；`& < > "` 允许并自动转义。
- `SetRange` / 二维写入中的 `nil` 表示**跳过**该单元格，不是写空字符串；写空串请显式传 `""`。
- 条件格式类型用 `cellIs` 而非 `cell`，数据验证类型按枚举传；非法值会返回明确错误而不是产出坏文件。
- `ProtectSheet` / `protect_sheet` 历史上接收**已哈希**的密码，明文场景请用 `ProtectSheetWithPassword` / `protect_sheet_with_password`；`ProtectWorkbook` 接收明文。
- `ReplaceText` 在共享字符串、内联字符串与公式结果文本中查找替换，若新串包含旧串可能发生链式替换。
- `GetSheetData` 是 Go 的破坏性变更（返回类型化值），读字符串矩阵请用 `GetRows`。

## 版本状态与小结

当前发行版本：Go 版在 [save-soul/sheetcore](https://github.com/save-soul/sheetcore)；Python 版在 [save-soul/pysheetcore](https://github.com/save-soul/pysheetcore)，PyPI 上为 [`sheetcore==0.3.0`](https://pypi.org/project/sheetcore/0.3.0/)。本文所述公式重算、透视表、Chartsheet、高级图表、静态 SVG、最小 DEVMODE 与 Python 数据分析等扩展能力均已随 0.3.0 发布。

相比 Excelize，`sheetcore` 不追求大而全的 API 兼容，而是把力气花在**保真迁移 + 原地精确修改**上，并且在 WPS 内嵌图片、VML 批注、跨工作簿样式去重与引用联动这些细节上做得更深；相比 `openpyxl`，它是零依赖、双语言语义对齐、适合服务端与流水线的选择。

如果你的场景正好是「改完不能丢样式和图片」，欢迎试试，也欢迎提 issue 一起把保真编辑做得更稳。
