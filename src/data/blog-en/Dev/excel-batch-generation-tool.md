---
title: "Batch Worksheet Generation in Excel: Copying Templates and Replacing Data with Python"
pubDatetime: 2026-07-14T10:00:00+08:00
description: A Python-based Excel batch generation tool driven by a configuration sheet. It rapidly creates multiple worksheets or standalone Excel files from a template worksheet, with smart placeholder replacement, memory monitoring, and conflict validation.
category: Development
tags:
  - Python
  - Office Automation
  - Tkinter
  - openpyxl
  - Excel
  - XLSX
  - Office
  - Batch Generation
---

In day-to-day data work, we often need to take a template worksheet, replace its placeholders, and produce many sheets with the same structure but different contents — budgets for each branch office, attendance summaries per department, or sales details split by date. Copying, renaming, and editing cells one by one is tedious and error-prone.

The **Excel Batch Worksheet Generator** introduced here solves exactly that. It describes generation rules through a "Config" sheet and supports two output modes:
- **Multiple worksheets in one Excel file**: every result becomes its own sheet inside a single workbook.
- **Multiple standalone Excel files**: each configuration row produces a separate `.xlsx` file, with a customizable sheet name inside each.

The tool includes memory monitoring to prevent large runs from freezing the system, plus thorough validation of sheet names, filenames, and placeholders for reliable generation.

## 1. Overview

The GUI is built with Python's standard `tkinter`, Excel files are handled by `openpyxl`, memory is watched with `psutil`, and `logging` provides a complete runtime log. Core workflow:

1. The user picks an Excel file containing a `Config` worksheet.
2. The program reads the config sheet and parses template worksheet names, output names, placeholders, and values.
3. It walks the config rows, copies the template worksheet each time, and replaces placeholders in the copy.
4. Depending on the mode, it saves either one multi-sheet workbook or a series of standalone Excel files.
5. Detailed logs are written throughout; errors stop the run immediately with a clear message.

## 2. Implementation details

### 2.1 Config sheet design

The workbook must contain a worksheet named `Config`. Its columns differ slightly by mode:

**Single-file mode** (multiple sheets in one workbook):
| Template Sheet | New Sheet Name | Placeholder A | Placeholder B | ... |
|---|---|---|---|---|
| Template1 | Beijing Branch | Beijing | 1200 | ... |
| Template1 | Shanghai Branch | Shanghai | 980 | ... |

**Multi-file mode** (one Excel file per config row):
| Template Sheet | Output Filename | Sheet Name | Placeholder A | Placeholder B | ... |
|---|---|---|---|---|---|
| Template1 | Beijing Branch | Budget | Beijing | 1200 | ... |
| Template1 | Shanghai Branch | Budget | Shanghai | 980 | ... |

- The first row defines placeholder identifiers; the program searches the template worksheet for cells containing those identifiers.
- Column 1 always holds the template sheet name. Column 2 is the new sheet name in single-file mode, or the output filename in multi-file mode.
- In multi-file mode, column 3 is the sheet name inside each output file; in single-file mode, replacement values begin directly at column 2.

### 2.2 Placeholder indexing and replacement

Replacement works by first building a **placeholder location index** for each template sheet, then processing rows against it:

- `build_cells` walks the config sheet and scans every cell of each referenced template sheet, recording the coordinates of cells containing each placeholder (e.g. `A1`, `B3`).
- The index is a `dict` of the form `{template_sheet: {placeholder: [cell addresses]}}`.
- `replace_in_sheet` looks up the cells via the index and substitutes the corresponding value from the config row. If a cell's content equals the placeholder exactly and the replacement is purely numeric, the numeric type is preserved; otherwise a string replacement is performed.

To make lookups efficient and avoid unintended substitutions, the program also implements a **placeholder prefix conflict check** (`check_target_prefixes`), rejecting cases where one placeholder is a prefix of another — such as `Date` alongside `DateTime` — which would cause partial-match errors.

### 2.3 Memory protection

Generating many worksheets or files can drive memory usage sharply upward. The tool uses `psutil` to monitor the current process in real time, with a configurable threshold (default 50%). After every batch (e.g. 100 sheets or 50 files), it checks whether RSS exceeds that percentage of total system memory and aborts immediately with a clear message if so, avoiding crashes or system stalls.

### 2.4 Implementing the two output modes

- **Single-file mode**: calls `copy_worksheet` on the already-open source workbook, appending each new sheet to it; at the end, deletes the original template and config sheets so only results remain, then saves one file.
- **Multi-file mode**: because each output needs a fresh template, it calls `load_workbook` on the source for every row, keeps only the target template sheet, deletes the others, performs replacement, and saves under a new name. To avoid global state interference, the main workbook is closed before entering multi-file mode and cleaned up afterward.

Both modes share the same placeholder index and replacement logic; only the saving strategy and data column offsets differ.

### 2.5 Threading and logging

Generation runs in a worker thread so the GUI stays responsive. A custom `TextHandler` pushes `logging` records safely into the `ScrolledText` widget via `root.after(0, ...)`, and a global exception hook writes uncaught exceptions to the log instead of crashing abruptly.

## 3. How to use

### 3.1 Prepare the config file

1. Create an Excel file and name one worksheet `Config`.
2. In the same file, add one or more **template worksheets**, typing placeholder text (e.g. `BranchName`, `Amount`) into the cells to be filled dynamically. Placeholder names must match the config sheet headers.
3. Fill in the `Config` sheet following the structure above:
   - Row 1: headers (placeholders start at column 2 or 3 depending on the mode).
   - Subsequent rows: one generation task each — template sheet name, new name, and replacement values.

### 3.2 Run the program

```bash
# Install dependencies
pip install openpyxl psutil

# Run the script
python excel_batch_generator.py
```

1. Click **Browse** to choose the prepared Excel file.
2. Choose the output mode:
   - **Single Excel file (multiple sheets)**: results stay in one file, good for closely related data.
   - **Multiple standalone Excel files**: one file per config row, good for distribution to different people.
3. Set the memory threshold (default 50%; adjust for your machine).
4. Click **Generate and Save**, choose the destination, and watch the log area for live progress.

## 4. Complete code

Save the following as a `.py` file and run it. Make sure `openpyxl` and `psutil` are installed.

```python
import sys
import os

import logging
import psutil
import threading
import tkinter as tk
from tkinter import filedialog, scrolledtext, messagebox
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from typing import Dict, List


def sanitize_filename(filename):
    """Strip illegal characters from filenames so saving never fails"""
    illegal_chars = '\\/:*?"<>|'
    for c in illegal_chars:
        filename = filename.replace(c, '_')
    return filename.strip()


class TextHandler(logging.Handler):
    """Redirect logs to the GUI text widget, thread-safely"""
    def __init__(self, text_widget):
        super().__init__()
        self.text_widget = text_widget
        self.setFormatter(logging.Formatter(
            '%(asctime)s - %(levelname)s - %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        ))

    def emit(self, record):
        msg = self.format(record)
        def append():
            self.text_widget.config(state="normal")
            self.text_widget.insert(tk.END, msg + "\n")
            self.text_widget.see(tk.END)
            self.text_widget.config(state="disabled")
        self.text_widget.after(0, append)


class ExcelBatchApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Excel Batch Worksheet Generator")
        self.root.geometry("680x520")
        self.root.minsize(600, 460)

        # UI-bound variables
        self.excel_path = tk.StringVar()
        self.memory_threshold = tk.IntVar(value=50)
        self.mode_var = tk.StringVar(value="single")  # single=multi-sheet file, multi=separate files

        # Runtime global state
        self.origin_wb = None
        self.target_index: Dict[str, Dict[str, List[str]]] = {}
        self.memory_total = 8 * 1024 * 1024 * 1024

        self._build_ui()
        self._setup_logging()
        self._install_global_exception_handler()

    def _install_global_exception_handler(self):
        """Catch unhandled exceptions to avoid abrupt crashes"""
        def handle_exception(exc_type, exc_value, exc_traceback):
            err_msg = f"Uncaught exception: {exc_type.__name__}: {exc_value}"
            logging.error(err_msg)
        sys.excepthook = handle_exception

    def _build_ui(self):
        container = tk.Frame(self.root, padx=12, pady=12)
        container.pack(fill=tk.BOTH, expand=True)

        # Row 1: Excel config file picker
        tk.Label(container, text="Excel config file (.xlsx):").grid(row=0, column=0, sticky="w", pady=6)
        tk.Entry(container, textvariable=self.excel_path).grid(row=0, column=1, padx=6, pady=6, sticky="we")
        tk.Button(container, text="Browse", command=self.browse_excel, width=8).grid(row=0, column=2, pady=6)

        # Row 2: Output mode
        tk.Label(container, text="Output mode:").grid(row=1, column=0, sticky="w", pady=6)
        mode_frame = tk.Frame(container)
        mode_frame.grid(row=1, column=1, columnspan=2, sticky="w", padx=6)
        tk.Radiobutton(
            mode_frame, text="Single Excel file (multiple sheets)",
            variable=self.mode_var, value="single"
        ).pack(side=tk.LEFT, padx=(0, 20))
        tk.Radiobutton(
            mode_frame, text="Multiple standalone Excel files",
            variable=self.mode_var, value="multi"
        ).pack(side=tk.LEFT)

        # Row 3: Memory threshold
        tk.Label(container, text="Memory threshold (%):").grid(row=2, column=0, sticky="w", pady=6)
        tk.Entry(container, textvariable=self.memory_threshold, width=10).grid(row=2, column=1, padx=6, pady=6, sticky="w")
        tk.Label(container, text="Aborts automatically above the threshold", fg="gray").grid(row=2, column=1, padx=(80, 0), sticky="w")

        # Row 4: Generate button
        self.generate_btn = tk.Button(
            container, text="Generate and Save",
            command=self.start_process, height=2
        )
        self.generate_btn.grid(row=3, column=0, columnspan=3, pady=16, sticky="we")

        # Row 5: Log title
        tk.Label(container, text="Log:").grid(row=4, column=0, sticky="w", pady=(0, 4))

        # Row 6: Log area
        self.log_box = scrolledtext.ScrolledText(container, height=18, state="disabled", wrap=tk.WORD)
        self.log_box.grid(row=5, column=0, columnspan=3, sticky="nsew")

        # Responsive layout
        container.grid_columnconfigure(1, weight=1)
        container.grid_rowconfigure(5, weight=1)

    def _setup_logging(self):
        """Route log output to the GUI text widget"""
        root_logger = logging.getLogger()
        root_logger.setLevel(logging.INFO)
        root_logger.handlers.clear()
        root_logger.addHandler(TextHandler(self.log_box))

    # ========== Core business logic ==========
    def check_name_unique(self, name_list: List[str]) -> bool:
        """Check for duplicate names"""
        seen = set()
        for name in name_list:
            if name in seen:
                return False
            seen.add(name)
        return True

    def build_cells(self, configs: List[List[str]], targets: List[str]):
        """Build an index of target cells for the placeholder list of the active mode"""
        for i, config in enumerate(configs):
            if i == 0:
                continue
            template_sheet = config[0]
            if template_sheet not in self.origin_wb.sheetnames:
                raise RuntimeError(f"Template worksheet not found: {template_sheet}")

            ws = self.origin_wb[template_sheet]
            if template_sheet not in self.target_index:
                self.target_index[template_sheet] = {}

            # Scan for each placeholder separately
            for target in targets:
                if not target.strip():
                    continue
                cell_addrs = []
                for row_idx, row in enumerate(ws.iter_rows(values_only=True), 1):
                    for col_idx, cell_value in enumerate(row, 1):
                        if cell_value and target in str(cell_value):
                            coord = f"{get_column_letter(col_idx)}{row_idx}"
                            cell_addrs.append(coord)
                self.target_index[template_sheet][target] = cell_addrs

    def check_target_prefixes(self, targets: List[str]):
        """Check for placeholder prefix conflicts and filter out blanks"""
        valid_targets = [t.strip() for t in targets if t.strip()]
        for i in range(len(valid_targets)):
            for j in range(len(valid_targets)):
                if i != j and valid_targets[j].startswith(valid_targets[i]):
                    raise RuntimeError(
                        f"Placeholder prefix conflict: '{valid_targets[i]}' is a prefix of '{valid_targets[j]}'"
                    )

    def check_memory_usage(self) -> float:
        """Check memory usage and abort if above the threshold"""
        process = psutil.Process(os.getpid())
        mem_info = process.memory_info()
        used_mb = mem_info.rss / 1024 / 1024

        if mem_info.rss > self.memory_total * self.memory_threshold.get() / 100:
            raise RuntimeError(
                f"Memory threshold exceeded: {mem_info.rss / self.memory_total * 100:.2f}% used "
                f"(threshold {self.memory_threshold.get()}%)"
            )
        return used_mb

    def init_memory(self):
        """Initialize total system memory"""
        mem = psutil.virtual_memory()
        self.memory_total = mem.total
        logging.info(f"Total system memory: {self.memory_total / 1024 / 1024 / 1024:.2f}GB")

    def replace_in_sheet(self, ws, template_name, targets, row_data, offset=2):
        """Replace placeholders in a worksheet; offset sets the first data column"""
        for j in range(len(targets)):
            target = targets[j].strip()
            if not target:
                continue
            if template_name not in self.target_index:
                continue
            if target not in self.target_index[template_name]:
                continue

            addrs = self.target_index[template_name][target]
            data_idx = j + offset
            new_value = row_data[data_idx] if data_idx < len(row_data) else ""
            for cell_addr in addrs:
                try:
                    cell = ws[cell_addr]
                    value = str(cell.value) if cell.value is not None else ""

                    # Keep numeric values as numbers
                    try:
                        f = float(new_value)
                        if value == target:
                            cell.value = f
                            continue
                    except ValueError:
                        pass

                    # String replacement
                    cell.value = value.replace(target, new_value) if value else new_value
                except Exception as e:
                    logging.warning(f"Failed to process cell {cell_addr}: {str(e)}")

    # ========== UI interaction ==========
    def browse_excel(self):
        path = filedialog.askopenfilename(
            title="Select Excel file containing the config sheet",
            filetypes=[("Excel files", "*.xlsx")],
            initialdir=os.getcwd()
        )
        if path:
            self.excel_path.set(path)

    def start_process(self):
        excel_path = self.excel_path.get().strip()
        mode = self.mode_var.get()

        # Basic validation
        if not excel_path or not os.path.isfile(excel_path):
            messagebox.showwarning("Notice", "Please select a valid Excel file first")
            return

        mem_val = self.memory_threshold.get()
        if mem_val <= 0 or mem_val > 100:
            messagebox.showwarning("Notice", "Memory threshold must be an integer between 1 and 100")
            return

        # Appropriate save dialog per mode
        if mode == "single":
            base_name = os.path.splitext(os.path.basename(excel_path))[0]
            save_path = filedialog.asksaveasfilename(
                defaultextension=".xlsx",
                filetypes=[("Excel files", "*.xlsx")],
                initialdir=os.path.dirname(excel_path),
                initialfile=f"{base_name}_result.xlsx",
                title="Save the generated Excel file"
            )
            if not save_path:
                logging.info("Save cancelled by user")
                return
        else:
            save_path = filedialog.askdirectory(
                title="Select an output directory for the Excel files",
                initialdir=os.path.dirname(excel_path)
            )
            if not save_path:
                logging.info("Directory selection cancelled by user")
                return

        # Disable button to prevent duplicate clicks
        self.generate_btn.config(state="disabled", text="Generating, please wait...")

        # Clear previous logs
        self.log_box.config(state="normal")
        self.log_box.delete("1.0", tk.END)
        self.log_box.config(state="disabled")

        # Run the expensive task in a worker thread
        threading.Thread(
            target=self._run_task,
            args=(excel_path, save_path, mode),
            daemon=True
        ).start()

    def _run_task(self, excel_path, save_path, mode):
        try:
            # Reset runtime state
            self.origin_wb = None
            self.target_index = {}

            logging.info("Starting initialization...")
            self.init_memory()
            logging.info(f"Memory threshold: {self.memory_threshold.get()}%")

            # Open the source workbook to read config and build the index
            self.origin_wb = load_workbook(excel_path)
            logging.info(f"Loaded source file: {os.path.basename(excel_path)}")

            # Read the Config sheet
            if "Config" not in self.origin_wb.sheetnames:
                raise RuntimeError("Worksheet named 'Config' not found")

            config_ws = self.origin_wb["Config"]
            configs = []
            for row in config_ws.iter_rows(values_only=True):
                configs.append([str(cell) if cell is not None else "" for cell in row])

            if len(configs) < 2:
                raise RuntimeError("Config sheet needs at least 2 rows (header + data)")

            old_sheets = self.origin_wb.sheetnames.copy()
            header_row = configs[0]

            # Slice the placeholder list according to the mode
            if mode == "single":
                # header: 0 template, 1 new sheet name, 2+ placeholders
                targets = header_row[2:]
                data_offset = 2
            else:
                # header: 0 template, 1 filename, 2 sheet name, 3+ placeholders
                targets = header_row[3:]
                data_offset = 3

            # Validate config rows per mode
            valid_configs = []
            name_check_list = []
            if mode == "single":
                for i, row in enumerate(configs[1:], start=2):
                    if len(row) < 2 or not row[1].strip():
                        logging.warning(f"Skipping invalid config row {i}")
                        continue
                    name_check_list.append(row[1].strip())
                    valid_configs.append(row)
            else:
                for i, row in enumerate(configs[1:], start=2):
                    if len(row) < 3 or not row[1].strip():
                        logging.warning(f"Skipping invalid config row {i}: empty filename")
                        continue
                    safe_fname = sanitize_filename(row[1].strip())
                    name_check_list.append(safe_fname)
                    valid_configs.append(row)

            if not valid_configs:
                raise RuntimeError("No valid config rows found")

            # Uniqueness check
            if not self.check_name_unique(name_check_list):
                raise RuntimeError("Validation failed: duplicate names (sheet or output filename)")

            # Placeholder prefix check with the correct list for this mode
            if targets:
                self.check_target_prefixes(targets)

            logging.info("Validating config and building cell index...")
            self.build_cells(configs, targets)
            logging.info("Config validation complete")

            # Dispatch by mode
            if mode == "single":
                self._handle_single_mode(valid_configs, targets, old_sheets, save_path, data_offset)
            else:
                # Close the main workbook before opening copies in a loop
                self.origin_wb.close()
                self.origin_wb = None
                self._handle_multi_mode(excel_path, valid_configs, targets, save_path, data_offset)

        except RuntimeError as e:
            logging.error(f"Run failed: {str(e)}")
        except Exception as e:
            logging.error(f"Unexpected error: {str(e)}")
        finally:
            if self.origin_wb:
                self.origin_wb.close()
            self.root.after(
                0,
                lambda: self.generate_btn.config(state="normal", text="Generate and Save")
            )

    def _handle_single_mode(self, valid_configs, targets, old_sheets, save_path, data_offset):
        """Multiple sheets in one file.
        Config row: [template sheet, new sheet name, value1, value2...]
        """
        logging.info("Generating worksheets in batch...")
        total = len(valid_configs)

        for i, row in enumerate(valid_configs):
            template_sheet_name = row[0]
            new_sheet_name = row[1].strip()

            if template_sheet_name not in self.origin_wb.sheetnames:
                raise RuntimeError(f"Template worksheet not found: {template_sheet_name}")

            template_ws = self.origin_wb[template_sheet_name]
            new_ws = self.origin_wb.copy_worksheet(template_ws)
            new_ws.title = new_sheet_name

            self.replace_in_sheet(new_ws, template_sheet_name, targets, row, offset=data_offset)

            if (i + 1) % 100 == 0:
                current_mem = self.check_memory_usage()
                logging.info(f"Processed {i+1}/{total} sheets, memory: {current_mem:.2f}MB")

        final_mem = self.check_memory_usage()
        logging.info(f"All sheets generated, memory: {final_mem:.2f}MB")

        logging.info("Removing original config and template sheets...")
        for sheet_name in old_sheets:
            try:
                self.origin_wb.remove(self.origin_wb[sheet_name])
            except Exception as e:
                logging.warning(f"Failed to remove sheet {sheet_name}: {str(e)}")

        logging.info("Saving file...")
        self.origin_wb.save(save_path)
        logging.info(f"✅ All done! File saved to:\n  {save_path}")

    def _handle_multi_mode(self, excel_path, valid_configs, targets, save_dir, data_offset):
        """One standalone Excel file per config row.
        Config row:
        row[0] template sheet name
        row[1] output filename
        row[2] sheet name inside the output file
        row[3:] placeholder replacement values
        """
        total = len(valid_configs)
        logging.info(f"▶ Generating {total} standalone Excel files...")
        success_count = 0

        for i, row in enumerate(valid_configs):
            template_sheet_name = row[0].strip()
            file_name_raw = row[1].strip()
            sheet_name_raw = row[2].strip()

            file_name = sanitize_filename(file_name_raw) + ".xlsx"
            save_file = os.path.join(save_dir, file_name)

            wb = None
            try:
                if not template_sheet_name:
                    raise Exception("Column 1 (template sheet name) cannot be empty")
                wb = load_workbook(excel_path)

                if template_sheet_name not in wb.sheetnames:
                    raise Exception(f"Template worksheet not found: {template_sheet_name}")
                ws = wb[template_sheet_name]

                # Remove all other sheets, keeping only the template
                for sheet_name in wb.sheetnames.copy():
                    if sheet_name != template_sheet_name:
                        wb.remove(wb[sheet_name])

                ws.title = sheet_name_raw
                self.replace_in_sheet(ws, template_sheet_name, targets, row, offset=data_offset)

                wb.save(save_file)
                success_count += 1

            except Exception as e:
                logging.warning(f"Failed to generate {file_name}: {str(e)}")
            finally:
                if wb:
                    wb.close()

            if (i + 1) % 50 == 0:
                current_mem = self.check_memory_usage()
                logging.info(f"Processed {i+1}/{total} files, memory: {current_mem:.2f}MB")

        logging.info(f"✔ Done! {success_count}/{total} files generated")
        logging.info(f"  Output directory:\n  {save_dir}")


if __name__ == "__main__":
    root = tk.Tk()
    ExcelBatchApp(root)
    root.mainloop()
```

## 5. Conclusion

This tool automates the repetitive "copy – rename – edit" cycle and is especially useful when many variant sheets must be derived from one template. A simple configuration sheet defines the generation logic, while memory protection and conflict checks keep it stable even across hundreds of files.
