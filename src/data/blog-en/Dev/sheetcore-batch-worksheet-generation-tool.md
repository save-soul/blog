---
title: "Batch Worksheet Generation in Excel: Fidelity-Preserving Template Copying and Data Replacement with Dual-Language sheetcore"
pubDatetime: 2026-12-31T02:45:00+08:00
slug: sheetcore-batch-worksheet-generation-tool
description: A sequel to the earlier openpyxl article, this piece rewrites the configuration-driven Excel batch generator with our own sheetcore library in both Python and Go. It covers single-file multi-sheet and multi-file independent output, smart placeholder replacement, zero-dependency memory monitoring, and conflict validation, comparing against openpyxl to explain the gains in fidelity and performance.
category: Development
tags:
  - Python
  - Go
  - sheetcore
  - Excel
  - XLSX
  - WPS
  - Office Automation
  - Batch Generation
---

In day-to-day data work, we often need to take a template worksheet, replace its placeholders, and produce many sheets with the same structure but different contents — budgets for each branch office, attendance summaries per department, or sales details split by date. Copying, renaming, and editing cells one by one is tedious and error-prone.

This article is a sequel to [Batch Worksheet Generation in Excel: Copying Templates and Replacing Data with Python](/en/posts/dev/excel-batch-generation-tool/) (2026-07-14, built on `openpyxl` + `psutil` + `tkinter`). The original post remains untouched; this one starts fresh. We now have our own [`sheetcore`](https://github.com/save-soul/sheetcore) library (available in both Go and Python, published on PyPI as `sheetcore==0.3.0`), so the entire pipeline — **configuration-driven generation, two output modes, placeholder replacement, memory protection, and conflict validation** — has been rewritten with sheetcore into **two implementations: Python and Go**. Memory monitoring was also reworked to need zero third-party dependencies. The existing configuration sheet format and generation rules are unchanged, so old scripts can migrate directly.

> Note: sheetcore was written with AI assistance. It has been automatically tested, but coverage is still limited — please validate thoroughly with real business data before relying on it, and avoid direct production use.

## 1. Why move from openpyxl to sheetcore

| Dimension | Original openpyxl version | New sheetcore version |
|---|---|---|
| Runtime dependencies | `openpyxl` + `psutil` (Python) + `tkinter` (GUI) | Python needs only the standard library + `sheetcore`; Go needs zero third-party packages, no CGO, and builds to a single binary |
| Editing model | Parse the whole workbook into objects and rebuild it, rewriting large amounts of XML | Fragment-level in-place editing; untouched zip parts are copied verbatim, so namespace prefixes and extension nodes survive |
| Copy fidelity | Copies cells and common styles, but easily loses unfamiliar extension structures | Deduplicates styles, inlines shared strings, and automatically remaps relationship `rId`s, print areas, and pivot table `cacheId`s; preserves VML comments, conditional formatting, and WPS `DISPIMG` inline cell images |
| Multi-file mode | For every config row: `load_workbook` the entire source, delete other sheets, and save again | Opens the source workbook once, then moves target sheets across workbooks directly from in-memory part maps — no repeated unpacking |
| Memory monitoring | Relies on `psutil` | Python reads resident memory via `ctypes` / `/proc`; Go uses Windows API / `/proc` + `runtime` — both dependency-free |
| Write safety | Overwrites the destination directly | Refuses to overwrite a corrupted or unreadable destination rather than silently writing an empty workbook; automatically avoids duplicate filenames |
| Language & deployment | Python only | Go and Python stay semantically aligned; the same config sheet can drive a desktop script or run in containers and CI |

**Fidelity test**: we built a template containing bold styles, column widths, frozen panes, floating images, WPS `DISPIMG` cell-embedded images, and VML comments. Outputs from both implementations in both single-file and multi-file modes preserved `xl/media/`, `xl/cellimages.xml`, `xl/comments*.xml`, `xl/drawings/vmlDrawing*.vml`, and all original styles. Replacing a whole-cell placeholder with a plain number kept the cell numeric rather than turning it into a string. The `MEDIA_INDEPENDENT` strategy gives each copy its own image parts, so later edits or deletions never affect the others.

## 2. Configuration sheet design

The config file is an `.xlsx` containing a `Config` worksheet, together with one or more template worksheets. Type placeholder text (such as `BranchName`, `Amount`, or `Date`) into cells that should be filled dynamically; placeholder names must match the config sheet's column headers.

**Single-file mode** (multiple worksheets in one Excel file):

| Template Sheet | New Sheet Name | BranchName | Amount | Date |
|---|---|---|---|---|
| Template1 | Beijing Branch | Beijing | 1200 | 2026-01 |
| Template1 | Shanghai Branch | Shanghai | 980 | 2026-02 |

**Multi-file mode** (one standalone Excel file per config row):

| Template Sheet | Output Filename | Sheet Name | BranchName | Amount | Date |
|---|---|---|---|---|---|
| Template1 | Beijing Branch | Budget | Beijing | 1200 | 2026-01 |
| Template1 | Shanghai Branch | Budget | Shanghai | 980 | 2026-02 |

- Column 1 is always the template worksheet name.
- In single-file mode, column 2 is the new worksheet name and placeholder values start at column 3.
- In multi-file mode, column 2 is the output filename (`.xlsx` appended automatically), column 3 is the worksheet name inside that file, and placeholder values start at column 4.

## 3. Core mechanisms

1. **Placeholder indexing and replacement**: scan each template sheet once with `GetRows` / `get_rows` to build `{template sheet: {placeholder: [cell addresses]}}`. Each config row then writes directly by address, with no repeated full-sheet scans. If a cell's entire content equals a placeholder and its replacement is a pure number, write a numeric value; otherwise perform in-string replacement.
2. **Conflict validation**: `check_target_prefixes` rejects placeholders that are prefixes of one another (e.g. `Date` and `DateTime`); `check_name_unique` rejects duplicate worksheet names or output filenames. Sheet names are also checked for illegal characters and the 31-character limit, and `\/:*?"<>|` is sanitized out of output filenames.
3. **Memory protection**: after every `MEMORY_CHECK_SHEETS` (100) sheets or `MEMORY_CHECK_FILES` (50) files, check the process's resident memory as a share of system physical memory; abort immediately if it exceeds `MEMORY_THRESHOLD` (50% by default) so an out-of-memory run cannot bring down the machine.
4. **Copy semantics**: `copy_sheet` / `CopySheet` appends directly to the current workbook in single-file mode; `copy_sheet_to` / `CopySheetTo` moves the template into an independent output file in multi-file mode. Both automatically handle style deduplication, shared strings, and remapping of related parts.

## 4. Complete Python implementation

Only `pip install sheetcore` is required. Runtime parameters and thresholds live at the top of the file: change the constants and run, or `from batch_gen import BatchGenerator` to call it from another script or a tkinter GUI.

```python
"""Excel batch worksheet generator · sheetcore edition (standard library + sheetcore only, no openpyxl / psutil).

Usage: edit INPUT_FILE / OUTPUT_PATH / MODE below and run `python batch_gen.py`;
or `from batch_gen import BatchGenerator` to call it from a script or tkinter GUI.
"""

from __future__ import annotations

import ctypes
import logging
import os
import sys
from typing import Callable

import sheetcore as sc

# ===== Runtime parameters and configurable options: edit here, no console input =====
INPUT_FILE = "source.xlsx"
OUTPUT_PATH = "result.xlsx"        # output file in single mode; output directory in multi mode
MODE = "single"                    # "single" = multiple sheets in one file; "multi" = separate files
CONFIG_SHEET = "Config"
MEDIA_MODE = sc.MEDIA_INDEPENDENT  # each copy gets its own image parts; sc.MEDIA_SHARED saves space
MEMORY_THRESHOLD = 50              # abort when resident memory / physical memory exceeds this percentage
MEMORY_CHECK_SHEETS = 100          # check memory every N sheets in single mode
MEMORY_CHECK_FILES = 50            # check memory every N files in multi mode
ILLEGAL_FILE_CHARS = '\\/:*?"<>|'
ILLEGAL_SHEET_CHARS = '\\/*?:[]'


# ===== Standard-library-only memory monitoring (replaces psutil) =====
def system_memory() -> int:
    """Total physical memory in bytes."""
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
    """Resident memory of the current process in bytes."""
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
    """Convert a 1-based column number to an Excel column letter."""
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
            raise ValueError(f"Duplicate name: {name}")
        seen.add(name)


def check_target_prefixes(targets: list[str]) -> None:
    valid = [t.strip() for t in targets if t.strip()]
    for i, a in enumerate(valid):
        for j, b in enumerate(valid):
            if i != j and b.startswith(a):
                raise ValueError(f"Placeholder prefix conflict: '{a}' is a prefix of '{b}'")


class BatchGenerator:
    """Config-sheet-driven batch generator (object-based: opens the source workbook once)."""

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
            raise ValueError(f"Worksheet named '{CONFIG_SHEET}' not found")
        self.rows = [[str(c) if c is not None else "" for c in row]
                     for row in self.book.sheet(CONFIG_SHEET).get_rows()]
        if len(self.rows) < 2:
            raise ValueError("Config sheet needs at least 2 rows (header + data)")
        self.targets = [t.strip() for t in self.rows[0][self.data_offset:] if t.strip()]
        self.index: dict[str, dict[str, list[str]]] = {}

    def check_memory(self) -> float:
        used = process_memory()
        pct = used / self.total_mem * 100
        if pct > self.threshold:
            raise RuntimeError(f"Memory threshold exceeded: {used / 1048576:.2f} MB ({pct:.2f}% > {self.threshold}%)")
        return used / 1048576

    def load_config(self) -> list[list[str]]:
        """Validate config rows, output names, and placeholders; build the placeholder index."""
        valid: list[list[str]] = []
        names: list[str] = []
        min_cols = 2 if self.mode == "single" else 3
        for lineno, row in enumerate(self.rows[1:], start=2):
            if len(row) < min_cols or not row[1].strip():
                self.log(f"Skipping invalid config row: line {lineno}")
                continue
            if self.mode == "single":
                name = row[1].strip()
                if any(ch in name for ch in ILLEGAL_SHEET_CHARS) or len(name) > 31:
                    raise ValueError(f"Line {lineno}: illegal sheet name or longer than 31 characters: {name}")
            else:
                name = sanitize_filename(row[1].strip()) + ".xlsx"
                sheet = row[2].strip()
                if any(ch in sheet for ch in ILLEGAL_SHEET_CHARS) or len(sheet) > 31:
                    raise ValueError(f"Line {lineno}: illegal sheet name or longer than 31 characters: {sheet}")
            names.append(name)
            valid.append(row)
        if not valid:
            raise ValueError("No valid config data rows")
        check_name_unique(names)
        check_target_prefixes(self.targets)

        # Build {placeholder: [cell addresses]} for each template, scanning each sheet only once
        for tpl in {row[0].strip() for row in valid}:
            if tpl not in self.sheet_names:
                raise ValueError(f"Template worksheet not found: {tpl}")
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
        self.log(f"Config validated: {len(valid)} tasks, {len(self.targets)} placeholders")
        return valid

    def replace(self, ws, tpl: str, row: list[str]) -> None:
        """Replace cells by index; keep numeric type when a whole cell equals a numeric placeholder."""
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
            # CopySheet handles style deduplication, shared string inlining, and rId / print area remapping
            actual = self.book.copy_sheet(tpl, new_name, media=MEDIA_MODE)
            self.replace(self.book.sheet(actual), tpl, row)
            if i % MEMORY_CHECK_SHEETS == 0:
                self.log(f"Processed {i}/{total} sheets, memory {self.check_memory():.2f} MB")
        for name in self.sheet_names:
            self.book.delete_sheet(name)
        self.book.save_as(out_path)
        self.log(f"All done, saved: {out_path}")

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
                # copy_sheet_to appends to an existing file; remove it first to reproduce whole-file overwrite
                if os.path.exists(out_file):
                    os.remove(out_file)
                self.book.copy_sheet_to(out_file, tpl, sheet_name, media=MEDIA_MODE)
                dst = sc.open_workbook(out_file)
                try:
                    # The destination workbook starts with a blank Sheet1; keep only the copied sheet and fix its name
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
                self.log(f"Failed to generate {name}.xlsx: {exc}")
            if i % MEMORY_CHECK_FILES == 0:
                self.log(f"Processed {i}/{total} files, memory {self.check_memory():.2f} MB")
        self.log(f"Generation complete: {success}/{total} files, directory: {out_dir}")

    def run(self, out_path: str) -> None:
        valid = self.load_config()
        if self.mode == "single":
            self.run_single(valid, out_path)
        else:
            self.run_multi(valid, out_path)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
    if MODE not in ("single", "multi"):
        raise ValueError("MODE must be 'single' or 'multi'")
    gen = BatchGenerator(INPUT_FILE, MODE, MEMORY_THRESHOLD, logging.info)
    gen.run(OUTPUT_PATH)


if __name__ == "__main__":
    main()
```

## 5. Complete Go implementation

The Go version uses `go get github.com/save-soul/sheetcore` and needs neither CGO nor any third-party package. Its core classes and validation rules correspond one-to-one with the Python version; top-level variables are the default parameters, and `-in` / `-out` / `-mode` can override paths and mode.

```go
// Excel batch worksheet generator · sheetcore Go edition (zero third-party dependencies, no CGO).
// Usage: go run batch_gen.go [-in source.xlsx] [-out result.xlsx] [-mode single|multi]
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

// ===== Runtime parameters and configurable options: edit here, no console input =====
var (
	inputFile    = "source.xlsx"
	outputPath   = "result.xlsx" // output file in single mode; output directory in multi mode
	mode         = "single"      // "single" = multiple sheets in one file; "multi" = separate files
	configSheet  = "Config"
	mediaMode    = sheetcore.MediaIndependent // each copy gets its own image parts
	memThreshold = 50  // abort when resident memory / physical memory exceeds this percentage
	checkSheets  = 100 // check memory every N sheets in single mode
	checkFiles   = 50  // check memory every N files in multi mode
)

const illegalSheetChars = `\/:*?:[]`

// ===== Dependency-free memory monitoring =====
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
			return fmt.Errorf("duplicate name: %s", n)
		}
		seen[n] = true
	}
	return nil
}

func checkTargetPrefixes(targets []string) error {
	for i, a := range targets {
		for j, b := range targets {
			if i != j && strings.HasPrefix(b, a) {
				return fmt.Errorf("placeholder prefix conflict: '%s' is a prefix of '%s'", a, b)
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
		return nil, fmt.Errorf("mode must be 'single' or 'multi'")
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
		return nil, fmt.Errorf("worksheet named '%s' not found", configSheet)
	}
	rows, err := sheetcore.GetRows(src, configSheet)
	if err != nil {
		return nil, err
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("config sheet needs at least 2 rows (header + data)")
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
		return 0, fmt.Errorf("memory threshold exceeded: %.2f MB (%.2f%% > %d%%)",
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
			log.Printf("Skipping invalid config row: line %d", lineno)
			continue
		}
		var name string
		if g.mode == "single" {
			name = strings.TrimSpace(row[1])
			if strings.ContainsAny(name, illegalSheetChars) || len([]rune(name)) > 31 {
				return nil, fmt.Errorf("line %d: illegal sheet name or longer than 31 characters: %s", lineno, name)
			}
		} else {
			name = sanitizeFileName(strings.TrimSpace(row[1])) + ".xlsx"
			sheet := strings.TrimSpace(row[2])
			if strings.ContainsAny(sheet, illegalSheetChars) || len([]rune(sheet)) > 31 {
				return nil, fmt.Errorf("line %d: illegal sheet name or longer than 31 characters: %s", lineno, sheet)
			}
		}
		names = append(names, name)
		valid = append(valid, row)
	}
	if len(valid) == 0 {
		return nil, fmt.Errorf("no valid config data rows")
	}
	if err := checkNameUnique(names); err != nil {
		return nil, err
	}
	if err := checkTargetPrefixes(g.targets); err != nil {
		return nil, err
	}

	// Build {placeholder: [cell addresses]} for each template, scanning each sheet only once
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
			return nil, fmt.Errorf("template worksheet not found: %s", tpl)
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
	log.Printf("Config validated: %d tasks, %d placeholders", len(valid), len(g.targets))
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
			log.Printf("Processed %d/%d sheets, memory %.2f MB", i+1, len(valid), mb)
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
	log.Printf("All done, saved: %s", outPath)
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
			// CopySheetTo appends to an existing file; remove it first to reproduce whole-file overwrite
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
		// A single failed row must not stop subsequent files; record it in the log
		if err != nil {
			log.Printf("Failed to generate %s: %v", name, err)
			continue
		}
		if (i+1)%checkFiles == 0 {
			mb, err := g.checkMemory()
			if err != nil {
				return err
			}
			log.Printf("Processed %d/%d files, memory %.2f MB", i+1, len(valid), mb)
		}
		success++
	}
	log.Printf("Generation complete: %d/%d files, directory: %s", success, len(valid), outDir)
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
	flag.StringVar(&inputFile, "in", inputFile, "source xlsx containing the config sheet")
	flag.StringVar(&outputPath, "out", outputPath, "output file (single) or output directory (multi)")
	flag.StringVar(&mode, "mode", mode, "single or multi")
	flag.Parse()
	log.Printf("Total system memory: %.2f GB, threshold %d%%", float64(systemMemory())/1073741824, memThreshold)
	g, err := newGenerator(inputFile, mode)
	if err != nil {
		log.Fatalf("Run failed: %v", err)
	}
	if err := g.run(outputPath); err != nil {
		log.Fatalf("Run failed: %v", err)
	}
}
```

## 6. How to use

```bash
# Python: edit INPUT_FILE / OUTPUT_PATH / MODE at the top of batch_gen.py
pip install sheetcore
python batch_gen.py

# Go: edit the top-level variables, or override them with flags
go get github.com/save-soul/sheetcore
go run batch_gen.go -in source.xlsx -out result.xlsx -mode single
go run batch_gen.go -in source.xlsx -out ./out_dir -mode multi
```

- `MODE = "single"`: `OUTPUT_PATH` is the resulting file path. Only generated sheets remain; the template and config sheets are removed.
- `MODE = "multi"`: `OUTPUT_PATH` is an output directory. Each config row produces one standalone `.xlsx`; both implementations create the directory if it does not exist.
- To keep the original tkinter desktop GUI, simply replace the loading and saving logic in the old `ExcelBatchApp` with a single core call — the rest of the interface, logging, and threading code can stay as it is:

```python
gen = BatchGenerator(excel_path, mode, memory_threshold, logging.info)
gen.run(save_path)
```

## 7. Behavioral differences and boundaries compared with openpyxl

Being clear about these two points makes it safe to replace the old script:

- **Overwrite semantics**: `copy_sheet_to` / `CopySheetTo` *appends a worksheet* when the destination file already exists, whereas the old openpyxl `save` overwrote the whole file. Both scripts therefore delete any existing same-named file before multi-file output, and after copying remove the destination's default blank `Sheet1` and correct the sheet name so each output file contains only the sheet generated in that pass.
- **Placeholder scan scope**: as in the old version, only cell text values are scanned — not chart titles, comment text, headers/footers, or formula bodies. Replacement uses full `replace`, so if a placeholder also appears in a label (e.g. `Date` inside the label `Date:`), that text will be replaced too; avoid such ambiguity when writing templates, and use the prefix-conflict validation together with it.
- **Formulas and advanced objects**: if complex formulas need recalculation after copying, call `recalculate` (Python) / `Recalculate` (Go) explicitly, or let Excel / LibreOffice handle it. Copying a sheet with a pivot table remaps `cacheId` automatically but does not refresh the pivot results.

## 8. Verification notes and closing thoughts

Both implementations were tested against `sheetcore 0.3.0`: Python `py_compile` and generation in both modes succeeded; Go `go vet`, `go build`, and generation in both modes succeeded. Using the same template with styles, floating images, WPS `DISPIMG` embedded images, and VML comments, both versions produced identical sheet names, replacement values, and numeric types, with all extension parts intact; placeholder prefix conflicts and duplicate-name checks also blocked bad input as expected.

Moving from `openpyxl` to `sheetcore` buys more than dropping two pip packages — the real gain is that **what was there stays there after editing**: styles, print settings, comments, images, and WPS extensions no longer quietly vanish during a full-workbook rebuild. And because one config sheet can drive both a Python script and a Go single binary, migrating from a desktop utility to server-side batch processing becomes a smooth path.
