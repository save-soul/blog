---
title: excelgo：纯 Go 实现的 Excel 保真复制与原地编辑库
pubDatetime: 2026-12-06T21:56:00+08:00
description: excelgo 是一个纯 Go 实现的 .xlsx 工具库，主打工作表保真复制、跨工作簿合并与原地编辑。本文梳理它的用途、特点、常用 API 和命令行工具，并说明与 excelize、openpyxl 的差异及已知限制。
category: 开发
slug: excelgo
tags:
- Go语言
- Excel
- xlsx
- Office
- 办公自动化
---

`excelgo` 是 [save-soul/excelgo](https://github.com/save-soul/excelgo) 开源的一个纯 Go `.xlsx` 工具库。它不依赖 Microsoft Excel、WPS 或 CGO，直接以 OOXML 包的方式读写工作簿，重点解决两件事：**把工作表连同样式、图片、图表、打印设置一起搬到另一个工作簿**，以及**在尽量不破坏原有内容的前提下原地编辑 Excel**。

<!-- more -->

## 它解决什么问题

日常用 Go 处理 Excel 时，常见痛点是：只要打开再保存，样式、图片、批注、打印区域就容易丢；想把某个工作表从 A 文件复制到 B 文件，往往只能自己拼 OOXML 部件。excelgo 的定位就是填这个坑：

- **纯 Go 实现**：不需要安装 Office，也不需要 CGO，Linux 服务器上可以直接跑。
- **保真复制**：工作表、图片、WPS 单元格内嵌图片、图表、批注、分页符、打印区域等一起迁移。
- **跨工作簿合并**：把多个源工作簿的工作表合并到目标工作簿，并做样式与索引表重映射、样式去重。
- **原地编辑**：只改需要改的部分，不把整个工作簿重新生成一遍。
- **两套 API**：既有一把梭的全局函数，也有 `file → sheet → cell` 的对象式链式调用，风格接近 `excelize`。
- **附带 CLI**：很多常见操作不用写代码，命令行就能完成。

## 安装

```bash
go get github.com/save-soul/excelgo
```

导入路径：

```go
import "github.com/save-soul/excelgo"
```

## 核心用法

### 工作表复制：同工作簿与跨工作簿

`Open` / `Create` 返回 `*excelgo.Book`，`*excelgo.File` 是它的别名。修改先缓存在内存里，调用 `Save` 或 `SaveAs` 才写回磁盘。

```go
package main

import (
    "log"

    "github.com/save-soul/excelgo"
)

func main() {
    f, err := excelgo.Open("./input.xlsx")
    if err != nil {
        log.Fatal(err)
    }

    // 跨工作簿复制：默认共享媒体
    if err := f.CopySheetTo("output.xlsx", "Sheet1", ""); err != nil {
        log.Fatal(err)
    }

    // 独立媒体：复制出的图片归新工作表所有，可独立编辑/删除
    if err := f.CopySheetTo("output2.xlsx", "Sheet1", "",
        excelgo.WithMedia(excelgo.MediaIndependent)); err != nil {
        log.Fatal(err)
    }

    // 同一工作簿内复制，sheetRef 也可以传 1 基索引
    if _, err := f.CopySheet("1", "", excelgo.WithSuffix("_copy")); err != nil {
        log.Fatal(err)
    }
    if err := f.Save(); err != nil {
        log.Fatal(err)
    }
}
```

媒体策略有两种：

| 策略 | 常量 | 行为 |
| --- | --- | --- |
| 共享媒体 | `excelgo.MediaShared` | 原表与复制表指向同一个 `xl/media/imageN.png`，文件更小，默认策略 |
| 独立媒体 | `excelgo.MediaIndependent` | 复制表拥有自己的图片文件，引用与关系被重写，互不影响 |

包级函数也能直接复制：

```go
excelgo.CopySheet("src.xlsx", "dst.xlsx", "Sheet1", "Summary")
excelgo.CopySheet("src.xlsx", "dst.xlsx", "Sheet1", "") // 默认后缀 Sheet1_copy
```

需要注意：`CopySheet` / `CopySheetTo` 只搬运指定的工作表，不会把源工作簿的其他工作表一起带过去；目标工作簿已有的工作表会保留，源工作簿不变。它不是整工作簿 merge，也不会把目标文件清空后重建。

### 跨工作簿合并

```go
f, err := excelgo.Open("summary.xlsx")
if err != nil {
    log.Fatal(err)
}
if err := f.Merge([]excelgo.SourceRef{
    {Workbook: "jan.xlsx", Sheet: "数据A"},
    {Workbook: "feb.xlsx", Sheet: "数据B"},
}); err != nil {
    log.Fatal(err)
}
if err := f.Save(); err != nil {
    log.Fatal(err)
}
```

等价的包级函数是：

```go
err := excelgo.MergeWorkbook("summary.xlsx", []excelgo.SourceRef{
    {Workbook: "jan.xlsx", Sheet: "Sheet1"},
    {Workbook: "feb.xlsx", Sheet: "data"},
}, excelgo.WithRename("汇总"))
```

合并时库会处理这些容易出错的细节：

- 合并 `styles.xml` 并重写单元格的样式索引 `s`，等价样式去重，避免样式数量膨胀。
- shared strings 内联化，减少跨文件引用负担。
- 迁移 drawing、media、comments、charts 等关系部件并重写 `rId`。
- 复制 `_xlnm.Print_Area`、`_xlnm.Print_Titles`、分页符、页面布局，并修正 `localSheetId` 和工作表名。

### 单元格与区域读写

```go
val, _ := excelgo.GetCell("wb.xlsx", "Sheet1", "A1")

_ = excelgo.SetCellValue("wb.xlsx", "Sheet1", "A1", "文本")
_ = excelgo.SetCellValue("wb.xlsx", "Sheet1", "A2", 123)
_ = excelgo.SetCellValue("wb.xlsx", "Sheet1", "A3", true)

_ = excelgo.SetCellStr("wb.xlsx", "Sheet1", "B1", "shared string")
_ = excelgo.SetCellInt("wb.xlsx", "Sheet1", "B2", 42)
_ = excelgo.SetCellFormula("wb.xlsx", "Sheet1", "B3", "A2*2", "246")
```

区域读写也支持：

```go
grid, _ := excelgo.GetRange("wb.xlsx", "Sheet1", "A1:C10")

_ = excelgo.SetRange("wb.xlsx", "Sheet1", "A1", [][]interface{}{
    {"姓名", "年龄", "分数"},
    {"张三", 18, 95.5},
    {"李四", 20, nil}, // nil 表示跳过该单元格
    {excelgo.CellFormula{Formula: "B2+C2", Result: "113.5"}},
})
```

`GetRange` 返回二维字符串数组，shared strings 会解析成真实文本，公式取缓存结果，空单元格返回空字符串。`SetRange` 的起点写单个单元格如 `A1` 时会自动按数据尺寸扩展；写成 `A1:C10` 时会校验边界。以 `=` 开头的字符串会按公式写入。

### 样式设置

```go
style := excelgo.Style{
    Font: &excelgo.FontStyle{
        Bold: true, Color: "FFFF0000", Size: 14, Name: "Microsoft YaHei",
    },
    Fill: &excelgo.FillStyle{Color: "FFFFFF00", PatternType: "solid"},
    Border: &excelgo.BorderStyle{
        Left: excelgo.BorderSide{Style: "thin", Color: "FF000000"},
    },
    Alignment: &excelgo.AlignmentStyle{Horizontal: "center", Vertical: "center", WrapText: true},
    NumFmt:    "0.00",
}

idx, _ := excelgo.SetCellStyleRange("wb.xlsx", "Sheet1", "A1:C3", style)
_ = idx
```

样式只设置需要修改的维度，未设置的维度继承 style 0，不会顺手清掉已有样式。颜色通常是 ARGB，例如 `FFFF0000`；`NumFmt` 会复用内置格式 id，自定义格式从 164 开始。`font / fill / border / cellXfs` 都会按内容去重，重复设置同一个样式会复用同一个索引。

### 行列插入删除与公式偏移

```go
_ = excelgo.InsertRows("wb.xlsx", "Sheet1", 3, 2) // 在第 3 行前插入 2 行
_ = excelgo.RemoveRows("wb.xlsx", "Sheet1", 3, 1) // 从第 3 行起删除 1 行
_ = excelgo.InsertCols("wb.xlsx", "Sheet1", 2, 1) // 在 B 列前插入 1 列
_ = excelgo.RemoveCols("wb.xlsx", "Sheet1", 2, 1)
```

库内置了一个手写 tokenizer，用来在 A1 引用风格下自动偏移公式：

- 插入行后 `A1+A2` 变成 `A2+A3`。
- 绝对引用 `$A$1`、`$A1`、`A$1` 不变。
- 删除范围内的引用变成 `#REF!`。
- 支持跨表和带空格的表名，例如 `'My Sheet'!A1`。
- 不支持 R1C1，检测到时保持原样。

行号列号都是 1 基。插入位置允许等于 `lastRow + 1`，再大就会报错，避免误传一个大数字后生成海量空行。删除范围超过实际内容边界同样报错。图片锚点也会随行列变化移动，如果 `from` 锚点落在被删除区域内，图片会被一并删除。

### 图片：浮动图片与单元格内嵌图片

```go
// 浮动图片：锚定单元格 + 像素偏移 + 缩放
_ = excelgo.AddPicture("wb.xlsx", "Sheet1", "photo.png", &excelgo.PictureOptions{
    ScaleX: 0.5, ScaleY: 0.5,
    Position: &excelgo.PicturePosition{Cell: "H1", ColOffset: 10, RowOffset: 5},
})

// WPS「图片嵌入单元格」：随单元格移动和缩放
_ = excelgo.AddCellPicture("wb.xlsx", "Sheet2", "B2", "photo.png")
```

前者写入 `xl/drawings/` 与 `xl/media/`；后者写入 `mc:AlternateContent / x14:picture`，并补齐相关命名空间，目标是 Excel 和 WPS 都能识别。字节切片版本分别是 `AddPictureFromBytes` 和 `AddCellPictureFromBytes`。

### 对象式 API：file → sheet → cell

如果需要对同一个工作簿做一连串操作，对象式 API 更顺手：

```go
b, err := excelgo.Open("wb.xlsx")
if err != nil {
    log.Fatal(err)
}
defer b.Save()

s, err := b.Sheet("Sheet1")
if err != nil {
    log.Fatal(err)
}

c := s.Cell("A1")
c.Set("hello")
c.SetFormula("A2*2", "150")
c.SetStyle(excelgo.Style{Font: &excelgo.FontStyle{Bold: true}})

r := s.Range("A1:C3")
r.Set([][]interface{}{
    {"姓名", "年龄", "分数"},
    {"张三", 18, 95.5},
    {"李四", 20, nil},
})
r.SetStyle(excelgo.Style{Fill: &excelgo.FillStyle{Color: "FFFFFF00", PatternType: "solid"}})

_ = s.FreezePanes("A2")    // 冻结首行
_ = s.AutoFilter("A1:C3")  // 自动筛选
_ = s.AddTable("A1:C3", "MyTable")
_ = s.AddComment("A1", "备注内容", "作者")
```

`WorkSheet` 上还有 `InsertRows` / `RemoveRows` / `SetColWidth` / `SetRowHeight` / `AddHyperlink` / `AddDataValidationList` / `SetConditionalFormat` / `Protect` / `GroupRows` / `Replace` 等方法，基本把全局函数都对象化了一遍。

### 命令行工具

```bash
go build -o excelgo ./cmd/excelgo
```

常用命令：

```bash
# 列出工作表
excelgo list wb.xlsx

# 复制工作表，--independent 表示图片独立
excelgo copy input.xlsx output.xlsx Sheet1 --independent

# 跨工作簿合并
excelgo merge target.xlsx "src1.xlsx:数据A" "src2.xlsx:数据B"

# 单元格读写
excelgo getcell wb.xlsx Sheet1 A1
excelgo setcell wb.xlsx Sheet1 A1 "hello"

# 区域读写，行用 ; 分隔，单元格用 , 分隔
excelgo rangeget wb.xlsx Sheet1 A1:C10
excelgo rangeset wb.xlsx Sheet1 A1 "姓名,年龄;张三,18"

# 样式、筛选、冻结、下拉框等
excelgo setstyle wb.xlsx Sheet1 A1:C3 --bold --fill FFFFFF00 --align-h center --wrap
excelgo freeze wb.xlsx Sheet1 A2
excelgo dropdown wb.xlsx Sheet1 A4 "张三,李四,王五"
```

一个贴心细节：带 flag 的子命令允许 flag 出现在位置参数前或后，不用受标准库 `flag` 在第一个位置参数后停止解析的限制。

### 大文件流式写入

普通写入路径每次写单元格都要重新扫描 sheet XML，数据量大时非常慢。excelgo 提供了类似 openpyxl `write_only` 的流式写入：

```go
w, _ := excelgo.NewStreamWriter("out.xlsx")
head, _ := w.AddStyle(excelgo.Style{Font: &excelgo.FontStyle{Bold: true}})
w.SetColWidth(1, 3, 18)

ws, _ := w.NewSheet("data")
ws.Append([]interface{}{
    excelgo.StreamCell{Value: "名称", Style: head}, "数量",
})
for i := 1; i <= 20000; i++ {
    ws.Append([]interface{}{fmt.Sprintf("item-%d", i), i})
}
w.Save()
```

README 给出的数据是：普通路径写 3000 行 × 4 列要 4 分钟以上，流式写 20000 行约 224 ms。限制也和 openpyxl 类似：必须先声明 sheet 再写行，行必须顺序追加，样式要提前用 `AddStyle` 注册，多个 sheet 不能交错写。

## 设计上值得注意的点

几个实现细节挺能体现这个库的取向：

- **关系链递归迁移**：OOXML 里 `sheet → drawing → chart → embedded workbook` 可能有多级关系，只处理第一层会留下悬空引用。库用 `copyDownstreamParts` 递归搬运，并把部件放到规范目录，比如 charts 必须在 `xl/charts/`。
- **单一写回点**：复制部件与重写 `rId` 必须一起生效。早期实现里调用方用旧副本覆盖，导致 `rId` 重写丢失；现在统一在重写完成后一次性写回，并有对应测试保护。
- **不用通用 XML parser round-trip**：`encoding/xml` 会丢掉 OOXML 的前缀语义，例如 `<mc:AlternateContent>` 变成 `<AlternateContent>`、`mc:Ignorable` 的前缀名被改写，进而让 MCE fallback 失效。库选择用字符串/正则方式精确编辑 XML，以保住 WPS 内嵌图片和命名空间。
- **XML 注入防护**：写入 XML 的用户数据统一走 `safeText` / `safeAttr`，进入正则的内容走 `regexp.QuoteMeta`，并有 AST 污点追踪测试和注入对抗测试。
- **差分测试**：用 openpyxl 作为外部 oracle，覆盖读写、样式、图片、图表、保护、组合文件等场景。跑全量测试要显式加超时：

```bash
go test -timeout 30m ./...
go test -run TestDiff ./...
```

## 限制与注意

- 工作表名称最多 31 个字符，不能包含 `\ / ? * [ ] :`；`& < > "` 可以，库会写入时转义。
- `SetRange` 里 `nil` 表示跳过单元格，不是写入空字符串；需要写空字符串请显式传 `""`。
- 条件格式类型要用 `cellIs`，不是 `cell`；数据验证类型也要按枚举传，写错会被 Excel / openpyxl 判为损坏。
- `ProtectSheet` 历史上接收的是已经 hash 的密码，明文场景建议用 `ProtectSheetWithPassword`；`ProtectWorkbook` 则接收明文。
- `ReplaceText` 在 shared strings、inline strings 和公式结果文本中查找替换，如果新串包含旧串，可能发生链式替换。
- 读取日期单元格时，openpyxl 返回 `datetime`，excelgo 的 `GetCellValue` 返回原始 serial，需要 `Cell.GetTime()` 转换。
- 仍不支持 pivot tables、chartsheets、趋势线、次坐标轴、组合图等高级图表能力，也不能合成打印机 DEVMODE 二进制设置。

## 小结

如果你的场景是「模板化导出报表」「把某个 sheet 从多个文件汇总到一起」「批量改单元格但绝不能弄丢样式和图片」，excelgo 比自己拼 OOXML 或简单 `Open` 再 `Save` 要靠谱得多。它和 excelize 的定位略有差别：excelize 更全面，excelgo 更偏**保真迁移 + 原地精确修改**，并且在 WPS 内嵌图片、跨工作簿样式去重这些细节上做得更深。

项目地址：<https://github.com/save-soul/excelgo>，MIT 许可证。
