---
title: Excel批量工作表生成工具：用 sheetcore 双语言保真复制模板并替换数据
pubDatetime: 2026-12-31T02:45:00+08:00
slug: sheetcore-excel-batch-generator
description: 作为 openpyxl 旧文的续篇，用自研 sheetcore 重写配置表驱动的 Excel 批量生成工具，Python 与 Go 双版本实现单文件多工作表/多文件独立输出、智能占位符替换、零依赖内存监控与防冲突校验，并对比 openpyxl 说明保真与性能优势。
category: 开发
tags:
- Python
- Go语言
- sheetcore
- Excel
- xlsx
- WPS
- 办公自动化
- 批量生成
---

在日常数据处理中，我们经常需要根据一个模板工作表，替换其中的占位符并生成大量结构相同、内容各异的表格：各分公司的预算表、不同部门的考勤统计表、按日期拆分的销售明细。手动复制、重命名、逐个修改单元格既枯燥又容易出错。

本文是 [《Excel批量工作表生成工具：用Python高效复制模板并替换数据》](/posts/dev/excel表格批量生成工具/)（2026-07-14，基于 `openpyxl` + `psutil` + `tkinter`）的续篇，旧文保持原样，本文另起一篇。现在我们已经有了自研的 [`sheetcore`](https://github.com/save-soul/sheetcore)（Go 与 Python 双版本，PyPI 为 `sheetcore==0.3.0`），因此把同一套「配置表驱动 + 两种输出模式 + 占位符替换 + 内存保护 + 防冲突校验」用 sheetcore 完整重写为 **Python 与 Go 两个版本**，并顺带把内存监控也改成零第三方依赖实现。原有配置表格式与生成规则保持不变，旧脚本可以直接迁移。

> 说明：sheetcore 由 AI 编写，做过自动化测试但覆盖仍有限，请用真实业务数据充分测试后再使用，不建议直接用于生产环境。

## 1. 为什么要从 openpyxl 换到 sheetcore

| 维度 | openpyxl 原版 | sheetcore 新版 |
|---|---|---|
| 运行时依赖 | `openpyxl` + `psutil`（Python）+ `tkinter`（GUI） | Python 版仅需标准库 + `sheetcore`；Go 版零第三方依赖、无 CGO、单二进制 |
| 编辑模型 | 整簿解析成对象再重建，重写大量 XML | 片段级就地编辑，未触及的 zip part 原样搬运，命名空间前缀与扩展节点不丢 |
| 复制保真 | 复制单元格与常见样式，遇到不认识的扩展结构容易丢失 | 样式表去重、共享字符串内联、关系 `rId` / 打印区域 / 透视表 `cacheId` 自动重映射；保留 VML 批注、条件格式、WPS `DISPIMG` 单元格内嵌图片 |
| 多文件模式 | 每生成一行都要重新 `load_workbook` 全量解析源文件、删除其它表、再保存 | 源工作簿只 `Open` 一次，直接从内存部件映射跨簿搬运目标表，不重复解包源文件 |
| 内存监控 | 依赖 `psutil` | Python 用 `ctypes` / `/proc` 读进程常驻内存；Go 用 Windows API / `/proc` + `runtime`，均零依赖 |
| 写入安全 | 直接覆盖目标文件 | 目标文件损坏或打不开时拒绝覆盖，不会静默写成空工作簿；副本重名自动避让 |
| 语言与部署 | 仅 Python | Go / Python 语义对齐，同一套配置表既能跑脚本也能进容器与 CI |

**保真实测**：构造一个同时包含加粗样式、列宽、冻结窗格、浮动图片、WPS `DISPIMG` 单元格内嵌图片与 VML 批注的模板，两版在单文件与多文件模式下生成的产物都完整保留了 `xl/media/`、`xl/cellimages.xml`、`xl/comments*.xml`、`xl/drawings/vmlDrawing*.vml` 及原有样式；整格占位符替换为纯数字后仍为数值类型，而非字符串。`MEDIA_INDEPENDENT` 策略让每个副本拥有自己的图片副本，后续单独编辑或删除互不影响。

## 2. 配置表设计（与旧版完全兼容）

配置文件是包含 `配置` 工作表的 `.xlsx`，同一文件中还放一个或多个模板工作表，在需要动态填充的单元格中写入占位符文字（如 `分公司名称`、`金额`），占位符名称与配置表表头一致。

**单文件模式**（一个 Excel 内多个工作表）：

| 模板工作表 | 新工作表名 | 分公司名称 | 金额 | 日期 |
|---|---|---|---|---|
| 模板1 | 北京分公司 | 北京 | 1200 | 2026-01 |
| 模板1 | 上海分公司 | 上海 | 980 | 2026-02 |

**多文件模式**（每行配置生成一个独立 Excel 文件）：

| 模板工作表 | 输出文件名 | 工作表名 | 分公司名称 | 金额 | 日期 |
|---|---|---|---|---|---|
| 模板1 | 北京分公司 | 预算表 | 北京 | 1200 | 2026-01 |
| 模板1 | 上海分公司 | 预算表 | 上海 | 980 | 2026-02 |

- 第一列恒为模板工作表名；
- 单文件模式第二列为新工作表名、第三列起为占位符替换值；
- 多文件模式第二列为输出文件名（自动补 `.xlsx`）、第三列为输出文件内的工作表名、第四列起为占位符替换值。

## 3. 核心机制

1. **占位符索引与替换**：先用 `GetRows` / `get_rows` 扫描每个模板表一次，建立 `{模板表: {占位符: [单元格坐标列表]}}`，逐行配置直接按坐标改单元格，无需对每行重复全表扫描。若单元格内容整格等于占位符且替换值是纯数字，则写数值；否则做字符串内替换。
2. **防冲突校验**：`check_target_prefixes` 拒绝互为前缀的占位符（如 `日期` 与 `日期时间`）；`check_name_unique` 拒绝重复的工作表名或输出文件名；另外检查工作表名非法字符与 31 字符上限，清洗输出文件名中的 `\/:*?"<>|`。
3. **内存保护**：每处理 `MEMORY_CHECK_SHEETS`（100）张表或 `MEMORY_CHECK_FILES`（50）个文件检查一次进程常驻内存占系统物理内存的比例，超过 `MEMORY_THRESHOLD`（默认 50%）立即终止，避免内存溢出拖垮机器。
4. **复制语义**：`copy_sheet` / `CopySheet` 在单文件模式中直接追加到当前工作簿；`copy_sheet_to` / `CopySheetTo` 在多文件模式中把模板表搬入独立输出文件。两者都会自动处理样式去重、共享字符串与关联部件重映射。

## 4. Python 版完整实现

仅需 `pip install sheetcore`。运行参数与阈值都写在文件顶部，可直接改常量运行，也可 `from batch_gen import BatchGenerator` 在脚本或 tkinter 界面中调用。

```python
"""Excel 批量工作表生成工具 · sheetcore 版（纯标准库 + sheetcore，无 openpyxl / psutil）。

用法：直接改下方 INPUT_FILE / OUTPUT_PATH / MODE 后运行 `python batch_gen.py`；
也可 `from batch_gen import BatchGenerator` 在脚本或 tkinter GUI 中调用。
"""

from __future__ import annotations

import ctypes
import logging
import os
import sys
from typing import Callable

import sheetcore as sc

# ===== 运行参数与可配置项：直接改这里，无需控制台输入 =====
INPUT_FILE = "source.xlsx"
OUTPUT_PATH = "result.xlsx"        # single 模式为输出文件；multi 模式为输出目录
MODE = "single"                    # "single" = 单文件多工作表；"multi" = 多个独立文件
CONFIG_SHEET = "配置"
MEDIA_MODE = sc.MEDIA_INDEPENDENT  # 每个副本拥有独立图片副本；sc.MEDIA_SHARED 可减小体积
MEMORY_THRESHOLD = 50              # 进程常驻内存 / 系统物理内存 超过该百分比即终止（%）
MEMORY_CHECK_SHEETS = 100          # 单文件模式每隔多少张表检查一次内存
MEMORY_CHECK_FILES = 50            # 多文件模式每隔多少个文件检查一次内存
ILLEGAL_FILE_CHARS = '\\/:*?"<>|'
ILLEGAL_SHEET_CHARS = '\\/*?:[]'


# ===== 纯标准库内存监控（替代 psutil） =====
def system_memory() -> int:
    """系统物理内存字节数。"""
    if sys.platform == "win32":
        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]
        st = MEMORYSTATUSEX()
        st.dwLength = ctypes.sizeof(st)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st))
        return int(st.ullTotalPhys)
    if sys.platform == "darwin":
        size = ctypes.c_uint64()
        length = ctypes.c_size_t(ctypes.sizeof(size))
        ctypes.CDLL(None).sysctlbyname(b"hw.memsize", ctypes.byref(size), ctypes.byref(length), None, 0)
        return int(size.value)
    with open("/proc/meminfo", encoding="utf-8") as f:
        for line in f:
            if line.startswith("MemTotal:"):
                return int(line.split()[1]) * 1024
    return 8 * 1024 ** 3


def process_memory() -> int:
    """当前进程常驻内存字节数。"""
    if sys.platform == "win32":
        class PMC(ctypes.Structure):
            _fields_ = [
                ("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
                ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
            ]
        pmc = PMC()
        pmc.cb = ctypes.sizeof(pmc)
        ctypes.windll.psapi.GetProcessMemoryInfo(
            ctypes.windll.kernel32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb
        )
        return int(pmc.WorkingSetSize)
    if sys.platform == "darwin":
        import resource
        return int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss) * 1024
    with open("/proc/self/statm", encoding="utf-8") as f:
        return int(f.read().split()[1]) * os.sysconf("SC_PAGE_SIZE")


def col_name(num: int) -> str:
    """1 基列号转 Excel 列名。"""
    out = ""
    while num:
        num, rem = divmod(num - 1, 26)
        out = chr(ord("A") + rem) + out
    return out


def sanitize_filename(name: str) -> str:
    for ch in ILLEGAL_FILE_CHARS:
        name = name.replace(ch, "_")
    return name.strip()


def check_name_unique(names: list[str]) -> None:
    seen: set[str] = set()
    for name in names:
        if name in seen:
            raise ValueError(f"存在重复名称：{name}")
        seen.add(name)


def check_target_prefixes(targets: list[str]) -> None:
    valid = [t.strip() for t in targets if t.strip()]
    for i, a in enumerate(valid):
        for j, b in enumerate(valid):
            if i != j and b.startswith(a):
                raise ValueError(f"占位符存在前缀冲突：'{a}' 是 '{b}' 的前缀")


class BatchGenerator:
    """配置表驱动的批量生成器（对象式：源工作簿只打开一次）。"""

    def __init__(self, src: str, mode: str, threshold: int = MEMORY_THRESHOLD,
                 log: Callable[[str], None] = logging.info):
        self.src = src
        self.mode = mode
        self.threshold = threshold
        self.log = log
        self.total_mem = system_memory()
        self.data_offset = 2 if mode == "single" else 3
        self.book = sc.open_workbook(src)
        self.sheet_names = self.book.sheet_names
        if CONFIG_SHEET not in self.sheet_names:
            raise ValueError(f"未找到名为「{CONFIG_SHEET}」的工作表")
        self.rows = [[str(c) if c is not None else "" for c in row]
                     for row in self.book.sheet(CONFIG_SHEET).get_rows()]
        if len(self.rows) < 2:
            raise ValueError("配置表至少需要 2 行（表头 + 数据行）")
        self.targets = [t.strip() for t in self.rows[0][self.data_offset:] if t.strip()]
        self.index: dict[str, dict[str, list[str]]] = {}

    def check_memory(self) -> float:
        used = process_memory()
        pct = used / self.total_mem * 100
        if pct > self.threshold:
            raise RuntimeError(f"内存占用超出阈值：{used / 1048576:.2f} MB（{pct:.2f}% > {self.threshold}%）")
        return used / 1048576

    def load_config(self) -> list[list[str]]:
        """校验配置行、输出名称与占位符，并构建占位符坐标索引。"""
        valid: list[list[str]] = []
        names: list[str] = []
        min_cols = 2 if self.mode == "single" else 3
        for lineno, row in enumerate(self.rows[1:], start=2):
            if len(row) < min_cols or not row[1].strip():
                self.log(f"跳过无效配置行：第 {lineno} 行")
                continue
            if self.mode == "single":
                name = row[1].strip()
                if any(ch in name for ch in ILLEGAL_SHEET_CHARS) or len(name) > 31:
                    raise ValueError(f"第 {lineno} 行工作表名非法或超过 31 字符：{name}")
            else:
                name = sanitize_filename(row[1].strip()) + ".xlsx"
                sheet = row[2].strip()
                if any(ch in sheet for ch in ILLEGAL_SHEET_CHARS) or len(sheet) > 31:
                    raise ValueError(f"第 {lineno} 行工作表名非法或超过 31 字符：{sheet}")
            names.append(name)
            valid.append(row)
        if not valid:
            raise ValueError("没有有效的配置数据行")
        check_name_unique(names)
        check_target_prefixes(self.targets)

        # 为每个模板建立 {占位符: [单元格坐标]} 索引，只扫描模板表一次
        for tpl in {row[0].strip() for row in valid}:
            if tpl not in self.sheet_names:
                raise ValueError(f"模板工作表不存在：{tpl}")
            ws = self.book.sheet(tpl)
            found: dict[str, list[str]] = {t: [] for t in self.targets}
            for r_idx, row in enumerate(ws.get_rows(), start=1):
                for c_idx, val in enumerate(row, start=1):
                    if not val:
                        continue
                    for t in self.targets:
                        if t in val:
                            found[t].append(f"{col_name(c_idx)}{r_idx}")
            self.index[tpl] = found
        self.log(f"配置校验完成：{len(valid)} 条任务，{len(self.targets)} 个占位符")
        return valid

    def replace(self, ws, tpl: str, row: list[str]) -> None:
        """按索引替换单元格；整格等于占位符且值为纯数字时保留数值类型。"""
        found = self.index.get(tpl, {})
        for j, target in enumerate(self.targets):
            raw = row[self.data_offset + j] if self.data_offset + j < len(row) else ""
            for addr in found.get(target, []):
                cell = ws.cell(addr)
                old = cell.value
                text = "" if old is None else str(old)
                try:
                    num = float(raw)
                    if text == target:
                        cell.value = int(num) if num.is_integer() else num
                        continue
                except ValueError:
                    pass
                cell.value = text.replace(target, raw) if text else raw

    def run_single(self, valid: list[list[str]], out_path: str) -> None:
        total = len(valid)
        for i, row in enumerate(valid, start=1):
            tpl, new_name = row[0].strip(), row[1].strip()
            # CopySheet 自动处理样式去重、共享字符串内联与 rId/打印区域重映射
            actual = self.book.copy_sheet(tpl, new_name, media=MEDIA_MODE)
            self.replace(self.book.sheet(actual), tpl, row)
            if i % MEMORY_CHECK_SHEETS == 0:
                self.log(f"已处理 {i}/{total} 个工作表，内存 {self.check_memory():.2f} MB")
        for name in self.sheet_names:
            self.book.delete_sheet(name)
        self.book.save_as(out_path)
        self.log(f"全部完成，已保存：{out_path}")

    def run_multi(self, valid: list[list[str]], out_dir: str) -> None:
        os.makedirs(out_dir, exist_ok=True)
        total = len(valid)
        success = 0
        for i, row in enumerate(valid, start=1):
            tpl = row[0].strip()
            name = sanitize_filename(row[1].strip())
            sheet_name = row[2].strip()
            out_file = os.path.join(out_dir, name + ".xlsx")
            try:
                # copy_sheet_to 对已存在文件是「追加工作表」，先清理以复现整文件覆盖语义
                if os.path.exists(out_file):
                    os.remove(out_file)
                self.book.copy_sheet_to(out_file, tpl, sheet_name, media=MEDIA_MODE)
                dst = sc.open_workbook(out_file)
                try:
                    # 目标簿默认自带空白 Sheet1；只保留本次复制进来的表，并校正表名
                    actual = dst.sheet_names[-1]
                    for sname in list(dst.sheet_names):
                        if sname != actual:
                            dst.delete_sheet(sname)
                    if actual != sheet_name:
                        dst.rename_sheet(actual, sheet_name)
                    self.replace(dst.sheet(sheet_name), tpl, row)
                    dst.save()
                finally:
                    del dst
                success += 1
            except Exception as exc:
                self.log(f"生成失败 {name}.xlsx：{exc}")
            if i % MEMORY_CHECK_FILES == 0:
                self.log(f"已处理 {i}/{total} 个文件，内存 {self.check_memory():.2f} MB")
        self.log(f"生成完成：{success}/{total} 个文件，目录：{out_dir}")

    def run(self, out_path: str) -> None:
        valid = self.load_config()
        if self.mode == "single":
            self.run_single(valid, out_path)
        else:
            self.run_multi(valid, out_path)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
    if MODE not in ("single", "multi"):
        raise ValueError("MODE 只能是 single 或 multi")
    gen = BatchGenerator(INPUT_FILE, MODE, MEMORY_THRESHOLD, logging.info)
    gen.run(OUTPUT_PATH)


if __name__ == "__main__":
    main()
```

## 5. Go 版完整实现

Go 版使用 `go get github.com/save-soul/sheetcore`，不需要 CGO 和任何第三方包。核心类、校验规则与 Python 版一一对应；顶部变量即默认参数，同时支持 `-in` / `-out` / `-mode` 覆盖路径与模式。

```go
// Excel 批量工作表生成工具 · sheetcore Go 版（零第三方依赖，无 CGO）。
// 用法：go run batch_gen.go [-in source.xlsx] [-out result.xlsx] [-mode single|multi]
package main

import (
	"flag"
	"fmt"
	"log"
	"math"
	"os"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"unsafe"

	"github.com/save-soul/sheetcore"
)

// ===== 运行参数与可配置项：直接改这里，无需控制台输入 =====
var (
	inputFile    = "source.xlsx"
	outputPath   = "result.xlsx" // single 模式为输出文件；multi 模式为输出目录
	mode         = "single"      // "single" = 单文件多工作表；"multi" = 多个独立文件
	configSheet  = "配置"
	mediaMode    = sheetcore.MediaIndependent // 每个副本拥有独立图片副本
	memThreshold = 50  // 进程常驻内存 / 系统物理内存 超过该百分比即终止（%）
	checkSheets  = 100 // 单文件模式每隔多少张表检查一次内存
	checkFiles   = 50  // 多文件模式每隔多少个文件检查一次内存
)

const illegalSheetChars = `\/:*?:[]`

// ===== 零依赖内存监控 =====
func systemMemory() uint64 {
	if runtime.GOOS == "windows" {
		type memoryStatusEx struct {
			Length               uint32
			MemoryLoad           uint32
			TotalPhys            uint64
			AvailPhys            uint64
			TotalPageFile        uint64
			AvailPageFile        uint64
			TotalVirtual         uint64
			AvailVirtual         uint64
			AvailExtendedVirtual uint64
		}
		var st memoryStatusEx
		st.Length = uint32(unsafe.Sizeof(st))
		proc := syscall.NewLazyDLL("kernel32.dll").NewProc("GlobalMemoryStatusEx")
		if ret, _, _ := proc.Call(uintptr(unsafe.Pointer(&st))); ret != 0 {
			return st.TotalPhys
		}
	} else if runtime.GOOS == "linux" {
		if data, err := os.ReadFile("/proc/meminfo"); err == nil {
			for _, line := range strings.Split(string(data), "\n") {
				if strings.HasPrefix(line, "MemTotal:") {
					fields := strings.Fields(line)
					if kb, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
						return kb * 1024
					}
				}
			}
		}
	}
	return 8 * 1024 * 1024 * 1024
}

func processMemory() uint64 {
	if runtime.GOOS == "windows" {
		type processMemoryCounters struct {
			CB                         uint32
			PageFaultCount             uint32
			PeakWorkingSetSize         uintptr
			WorkingSetSize             uintptr
			QuotaPeakPagedPoolUsage    uintptr
			QuotaPagedPoolUsage        uintptr
			QuotaPeakNonPagedPoolUsage uintptr
			QuotaNonPagedPoolUsage     uintptr
			PagefileUsage              uintptr
			PeakPagefileUsage          uintptr
		}
		var pmc processMemoryCounters
		pmc.CB = uint32(unsafe.Sizeof(pmc))
		k32 := syscall.NewLazyDLL("kernel32.dll")
		psapi := syscall.NewLazyDLL("psapi.dll")
		handle, _, _ := k32.NewProc("GetCurrentProcess").Call()
		ret, _, _ := psapi.NewProc("GetProcessMemoryInfo").Call(
			handle, uintptr(unsafe.Pointer(&pmc)), uintptr(pmc.CB))
		if ret != 0 {
			return uint64(pmc.WorkingSetSize)
		}
	} else if runtime.GOOS == "linux" {
		if data, err := os.ReadFile("/proc/self/statm"); err == nil {
			fields := strings.Fields(string(data))
			if pages, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
				return pages * uint64(os.Getpagesize())
			}
		}
	}
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	return ms.HeapAlloc
}

func sanitizeFileName(name string) string {
	return strings.TrimSpace(strings.NewReplacer(
		`\`, "_", "/", "_", ":", "_", "*", "_", "?", "_",
		`"`, "_", "<", "_", ">", "_", "|", "_").Replace(name))
}

func checkNameUnique(names []string) error {
	seen := map[string]bool{}
	for _, n := range names {
		if seen[n] {
			return fmt.Errorf("存在重复名称：%s", n)
		}
		seen[n] = true
	}
	return nil
}

func checkTargetPrefixes(targets []string) error {
	for i, a := range targets {
		for j, b := range targets {
			if i != j && strings.HasPrefix(b, a) {
				return fmt.Errorf("占位符存在前缀冲突：'%s' 是 '%s' 的前缀", a, b)
			}
		}
	}
	return nil
}

type Generator struct {
	src, mode      string
	totalMem       uint64
	book           *sheetcore.Book
	rows           [][]string
	targets        []string
	dataOffset     int
	index          map[string]map[string][]string
}

func cellOf(row []string, i int) string {
	if i < len(row) {
		return row[i]
	}
	return ""
}

func newGenerator(src, mode string) (*Generator, error) {
	if mode != "single" && mode != "multi" {
		return nil, fmt.Errorf("mode 只能是 single 或 multi")
	}
	book, err := sheetcore.Open(src)
	if err != nil {
		return nil, err
	}
	found := false
	for _, n := range book.SheetNames() {
		if n == configSheet {
			found = true
		}
	}
	if !found {
		return nil, fmt.Errorf("未找到名为「%s」的工作表", configSheet)
	}
	rows, err := sheetcore.GetRows(src, configSheet)
	if err != nil {
		return nil, err
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("配置表至少需要 2 行（表头 + 数据行）")
	}
	offset := 2
	if mode == "multi" {
		offset = 3
	}
	targets := []string{}
	for _, t := range rows[0][offset:] {
		if s := strings.TrimSpace(t); s != "" {
			targets = append(targets, s)
		}
	}
	return &Generator{
		src: src, mode: mode, totalMem: systemMemory(), book: book,
		rows: rows, targets: targets, dataOffset: offset,
		index: map[string]map[string][]string{},
	}, nil
}

func (g *Generator) checkMemory() (float64, error) {
	used := processMemory()
	pct := float64(used) / float64(g.totalMem) * 100
	if pct > float64(memThreshold) {
		return 0, fmt.Errorf("内存占用超出阈值：%.2f MB（%.2f%% > %d%%）",
			float64(used)/1048576, pct, memThreshold)
	}
	return float64(used) / 1048576, nil
}

func (g *Generator) loadConfig() ([][]string, error) {
	valid := [][]string{}
	names := []string{}
	minCols := 2
	if g.mode == "multi" {
		minCols = 3
	}
	for i, row := range g.rows[1:] {
		lineno := i + 2
		if len(row) < minCols || strings.TrimSpace(row[1]) == "" {
			log.Printf("跳过无效配置行：第 %d 行", lineno)
			continue
		}
		var name string
		if g.mode == "single" {
			name = strings.TrimSpace(row[1])
			if strings.ContainsAny(name, illegalSheetChars) || len([]rune(name)) > 31 {
				return nil, fmt.Errorf("第 %d 行工作表名非法或超过 31 字符：%s", lineno, name)
			}
		} else {
			name = sanitizeFileName(strings.TrimSpace(row[1])) + ".xlsx"
			sheet := strings.TrimSpace(row[2])
			if strings.ContainsAny(sheet, illegalSheetChars) || len([]rune(sheet)) > 31 {
				return nil, fmt.Errorf("第 %d 行工作表名非法或超过 31 字符：%s", lineno, sheet)
			}
		}
		names = append(names, name)
		valid = append(valid, row)
	}
	if len(valid) == 0 {
		return nil, fmt.Errorf("没有有效的配置数据行")
	}
	if err := checkNameUnique(names); err != nil {
		return nil, err
	}
	if err := checkTargetPrefixes(g.targets); err != nil {
		return nil, err
	}

	// 为每个模板建立 {占位符: [单元格坐标]} 索引，只扫描模板表一次
	tplSet := map[string]bool{}
	for _, row := range valid {
		tplSet[strings.TrimSpace(row[0])] = true
	}
	existing := map[string]bool{}
	for _, n := range g.book.SheetNames() {
		existing[n] = true
	}
	for tpl := range tplSet {
		if !existing[tpl] {
			return nil, fmt.Errorf("模板工作表不存在：%s", tpl)
		}
		rows, err := sheetcore.GetRows(g.src, tpl)
		if err != nil {
			return nil, err
		}
		found := map[string][]string{}
		for _, t := range g.targets {
			found[t] = []string{}
		}
		for r, row := range rows {
			for c, val := range row {
				if val == "" {
					continue
				}
				col, err := sheetcore.ColumnNumberToName(c + 1)
				if err != nil {
					return nil, err
				}
				addr := fmt.Sprintf("%s%d", col, r+1)
				for _, t := range g.targets {
					if strings.Contains(val, t) {
						found[t] = append(found[t], addr)
					}
				}
			}
		}
		g.index[tpl] = found
	}
	log.Printf("配置校验完成：%d 条任务，%d 个占位符", len(valid), len(g.targets))
	return valid, nil
}

func (g *Generator) replace(ws *sheetcore.WorkSheet, tpl string, row []string) error {
	found := g.index[tpl]
	for j, target := range g.targets {
		raw := cellOf(row, g.dataOffset+j)
		for _, addr := range found[target] {
			val, err := ws.GetCellValue(addr)
			if err != nil {
				return err
			}
			text := ""
			if val != nil {
				text = fmt.Sprint(val)
			}
			if num, err := strconv.ParseFloat(raw, 64); err == nil && text == target {
				if num == math.Trunc(num) && !math.IsInf(num, 0) {
					if err := ws.SetCellValue(addr, int(num)); err != nil {
						return err
					}
				} else if err := ws.SetCellValue(addr, num); err != nil {
					return err
				}
				continue
			}
			replaced := raw
			if text != "" {
				replaced = strings.ReplaceAll(text, target, raw)
			}
			if err := ws.SetCellValue(addr, replaced); err != nil {
				return err
			}
		}
	}
	return nil
}

func (g *Generator) runSingle(valid [][]string, outPath string) error {
	origSheets := g.book.SheetNames()
	for i, row := range valid {
		tpl := strings.TrimSpace(row[0])
		name := strings.TrimSpace(row[1])
		actual, err := g.book.CopySheet(tpl, name, sheetcore.WithMedia(mediaMode))
		if err != nil {
			return err
		}
		ws, err := g.book.MustSheet(actual)
		if err != nil {
			return err
		}
		if err := g.replace(ws, tpl, row); err != nil {
			return err
		}
		if (i+1)%checkSheets == 0 {
			mb, err := g.checkMemory()
			if err != nil {
				return err
			}
			log.Printf("已处理 %d/%d 个工作表，内存 %.2f MB", i+1, len(valid), mb)
		}
	}
	for _, name := range origSheets {
		if err := g.book.RemoveSheet(name); err != nil {
			return err
		}
	}
	if err := g.book.SaveAs(outPath); err != nil {
		return err
	}
	log.Printf("全部完成，已保存：%s", outPath)
	return nil
}

func (g *Generator) runMulti(valid [][]string, outDir string) error {
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return err
	}
	success := 0
	for i, row := range valid {
		tpl := strings.TrimSpace(row[0])
		name := sanitizeFileName(strings.TrimSpace(row[1])) + ".xlsx"
		sheetName := strings.TrimSpace(row[2])
		outFile := outDir + string(os.PathSeparator) + name
		err := func() error {
			// CopySheetTo 对已存在文件是「追加工作表」，先清理以复现整文件覆盖语义
			if _, err := os.Stat(outFile); err == nil {
				if err := os.Remove(outFile); err != nil {
					return err
				}
			}
			if err := g.book.CopySheetTo(outFile, tpl, sheetName, sheetcore.WithMedia(mediaMode)); err != nil {
				return err
			}
			dst, err := sheetcore.Open(outFile)
			if err != nil {
				return err
			}
			defer func() { _ = dst.Save() }()
			names := dst.SheetNames()
			actual := names[len(names)-1]
			for _, n := range names {
				if n != actual {
					if err := dst.RemoveSheet(n); err != nil {
						return err
					}
				}
			}
			if actual != sheetName {
				if err := dst.RenameSheet(actual, sheetName); err != nil {
					return err
				}
			}
			ws, err := dst.MustSheet(sheetName)
			if err != nil {
				return err
			}
			return g.replace(ws, tpl, row)
		}()
		// 单行失败不影响后续文件，日志中体现
		if err != nil {
			log.Printf("生成失败 %s：%v", name, err)
			continue
		}
		if (i+1)%checkFiles == 0 {
			mb, err := g.checkMemory()
			if err != nil {
				return err
			}
			log.Printf("已处理 %d/%d 个文件，内存 %.2f MB", i+1, len(valid), mb)
		}
		success++
	}
	log.Printf("生成完成：%d/%d 个文件，目录：%s", success, len(valid), outDir)
	return nil
}

func (g *Generator) run(out string) error {
	valid, err := g.loadConfig()
	if err != nil {
		return err
	}
	if g.mode == "single" {
		return g.runSingle(valid, out)
	}
	return g.runMulti(valid, out)
}

func main() {
	flag.StringVar(&inputFile, "in", inputFile, "包含配置表的源 xlsx")
	flag.StringVar(&outputPath, "out", outputPath, "输出文件（single）或输出目录（multi）")
	flag.StringVar(&mode, "mode", mode, "single 或 multi")
	flag.Parse()
	log.Printf("系统总内存：%.2f GB，阈值 %d%%", float64(systemMemory())/1073741824, memThreshold)
	g, err := newGenerator(inputFile, mode)
	if err != nil {
		log.Fatalf("运行失败：%v", err)
	}
	if err := g.run(outputPath); err != nil {
		log.Fatalf("运行失败：%v", err)
	}
}
```

## 6. 使用方法

```bash
# Python：改好 batch_gen.py 顶部的 INPUT_FILE / OUTPUT_PATH / MODE
pip install sheetcore
python batch_gen.py

# Go：直接改顶部变量，或通过 flag 覆盖
go get github.com/save-soul/sheetcore
go run batch_gen.go -in source.xlsx -out result.xlsx -mode single
go run batch_gen.go -in source.xlsx -out ./out_dir -mode multi
```

- `MODE = "single"`：`OUTPUT_PATH` 是结果文件路径，最终只保留生成的工作表，模板与配置表会被删除；
- `MODE = "multi"`：`OUTPUT_PATH` 是输出目录，每行配置产出一个独立 `.xlsx`，目录不存在时两版都会自动创建；
- 想保留原 tkinter 桌面界面，只需把旧 `ExcelBatchApp` 中加载与保存的逻辑替换为一行核心调用，其余界面、日志与线程代码可以照旧：

```python
gen = BatchGenerator(excel_path, mode, memory_threshold, logging.info)
gen.run(save_path)
```

## 7. 与 openpyxl 的行为差异与边界

把这两点讲清楚，才能放心替换旧脚本：

- **输出文件的覆盖语义**：`copy_sheet_to` / `CopySheetTo` 遇到已存在目标文件时是「追加工作表」，而旧版 openpyxl 每次 `save` 是整文件覆盖。因此两版脚本在写多文件输出前先删除同名旧文件，并在复制后删掉目标簿默认自带的空白 `Sheet1`、校正工作表名，保证每个输出文件只包含本次生成的目标表。
- **占位符扫描范围**：与旧版一致，只扫描单元格的文本值，不扫描图表标题、批注文本、页眉页脚或公式内部；替换采用全量 `replace`，若占位符与标签文字重合（例如标签「日期：」里也含「日期」），会被一并替换，写模板时要避免这类歧义，配合前缀冲突校验使用。
- **公式与高级对象**：生成副本后如需重算复杂公式，可显式调用 `recalculate`（Python）/ `Recalculate`（Go），或交给 Excel / LibreOffice；复制含透视表的工作表会自动重映射 `cacheId`，但不刷新透视结果。

## 8. 验证记录与结语

两版代码均在 `sheetcore 0.3.0` 上实测通过：Python `py_compile` 与两种模式生成均成功；Go `go vet` / `go build` 与两种模式生成均成功。用同一份含样式、浮动图片、WPS `DISPIMG` 内嵌图片、VML 批注的模板对照，两版输出的工作表名、替换值与数值类型一致，扩展部件齐全，占位符前缀冲突与重名校验也按预期拦截。

从 `openpyxl` 迁到 `sheetcore`，收益不只是少装两个 pip 包，更重要的是「改完以后该在的还在」：样式、打印设置、批注、图片和 WPS 扩展不会因为整簿重建而悄悄消失，而且同一套配置表可以同时驱动 Python 脚本与 Go 单二进制，方便从桌面小工具平滑搬到服务端批处理。
