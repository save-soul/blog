---
title: Batch-Generating Word Documents from Excel with Python
pubDatetime: 2026-07-13T22:00:00+08:00
description: A detailed walkthrough of a Python desktop utility that generates Word documents from Excel data and a Word template. It supports both merged export and separate files per row, with complete source code and implementation details.
category: Development
tags:
  - Python
  - Office Automation
  - Tkinter
  - python-docx
  - Word
  - DOCX
  - Office
  - Batch Generation
---

In everyday office work, we often need to generate large batches of Word documents that share a layout but differ in content — contracts, certificates, notification letters, and the like. Manual copy-and-paste is slow and error-prone. This article introduces a desktop tool written in Python that reads rows from an Excel sheet, fills placeholders in a Word template, and produces the final documents automatically. It supports two output modes: **merge into a single Word file** (optionally with page breaks between documents) or **generate multiple separate Word files**, named from a designated filename column.

## 1. Overview

The tool builds its GUI with Python's built-in `tkinter`, reads `.xlsx` data with `openpyxl`, and processes Word documents with `python-docx` and `docxcompose`. The core flow:

1. Choose the Excel data file (column 1 is the filename column, used only in multi-file mode; placeholder columns start from column 2).
2. Choose the Word template file (placeholders are marked as `{{placeholder}}`).
3. Choose the output mode:
   - **Merge into one Word file**: documents generated from every row are concatenated in order, optionally separated by page breaks.
   - **Generate multiple separate Word files**: one `.docx` per row, named after column 1 of the Excel sheet (with illegal characters cleaned up).
4. Click **Start Generation**: replacement and saving run in a background thread so the UI stays responsive, with live log output.

## 2. Implementation details

### 2.1 Placeholder replacement

Placeholders in a Word template usually live in paragraphs or table cells. Two key functions handle them:

- `replace_text_in_paragraph(para, replace_dict)`: only performs replacement when the paragraph text **contains** a placeholder, avoiding damage to page breaks and other non-text elements. It concatenates all `run` texts into one string, performs all replacements, then assigns the result to the first `run` and clears the rest — preserving the paragraph's basic styling.
- `replace_text_in_doc(doc, replace_dict)`: walks all body paragraphs and all paragraphs inside table cells, calling the function above for a full-document replacement.

This "replace across the whole paragraph text at once" approach is more efficient than per-`run` replacement and avoids the failure case where a placeholder spans multiple `run`s.

### 2.2 Designing the two output modes

- **Merge mode (`merge`)**: generates a `Document` object per row; if page breaks are enabled and this is not the last document, appends a page break (`WD_BREAK.PAGE`) at the end; finally uses `docxcompose`'s `Composer` to combine all documents and save one file.
- **Multi-file mode (`multi`)**: likewise generates a `Document` per row, but uses the text from Excel's first column as the filename (cleaned by `sanitize_filename`) and saves directly with `doc.save()` into the chosen directory.

Separating the modes lets users pick the output form that fits their task.

### 2.3 Threading and UI interaction

Generation runs in a `threading.Thread` so long jobs never block the GUI. Log messages are dispatched back to the main thread via `root.after(0, ...)` to update the `ScrolledText` widget safely.

### 2.4 Safe filenames

Windows filenames cannot contain `\ / : * ? " < > |`. `sanitize_filename` replaces those characters with underscores and trims leading/trailing whitespace so saving succeeds.

## 3. How to use

1. **Prepare the Excel file**  
   The first row is the header; placeholder names begin in column 2 (e.g. `Name`, `Amount`, `Date`). Column 1 is used as the filename only in "multiple separate files" mode; in merge mode it can be left blank or ignored.  
   Example:

   | Filename | Name | Amount | Date |
   |----------|------|--------|------|
   | Alice Contract | Alice | 5000 | 2026-07-01 |
   | Bob Contract | Bob | 8000 | 2026-07-02 |

2. **Prepare the Word template**  
   Write the corresponding placeholder wherever dynamic content should appear, e.g. `{{Name}}`, `{{Amount}}`. Placeholders must match the Excel headers exactly.

3. **Run the program**  
   Select the Excel file and Word template, choose the output mode, pick the save location, and click **Start Generation**.

4. **Check the log**  
   The log area at the bottom shows progress, skipped blank rows, and the final result in real time.

## 4. Complete code

The full Python source below can be saved directly as a `.py` file and run. Install the required dependencies first:

```bash
pip install openpyxl python-docx docxcompose
```

```python
import os
import threading
import tkinter as tk
from tkinter import filedialog, scrolledtext
from openpyxl import load_workbook
from docx import Document
from docx.enum.text import WD_BREAK
from docxcompose.composer import Composer


def sanitize_filename(filename):
    """Strip illegal characters from filenames so saving never fails"""
    illegal_chars = '\\/:*?"<>|'
    for c in illegal_chars:
        filename = filename.replace(c, '_')
    return filename.strip()


def replace_text_in_paragraph(para, replace_dict):
    """Replace only when a paragraph contains a placeholder, preserving breaks and formatting"""
    full_text = ''.join(run.text for run in para.runs)

    has_placeholder = any(key in full_text for key in replace_dict.keys())
    if not has_placeholder:
        return

    for old_str, new_str in replace_dict.items():
        full_text = full_text.replace(old_str, new_str)

    if para.runs:
        para.runs[0].text = full_text
        for run in para.runs[1:]:
            run.text = ''


def replace_text_in_doc(doc, replace_dict):
    """Full-document replacement: body paragraphs + all table cells"""
    for para in doc.paragraphs:
        replace_text_in_paragraph(para, replace_dict)
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for para in cell.paragraphs:
                    replace_text_in_paragraph(para, replace_dict)


class DocxMergeApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Batch Word Generator from Excel")
        self.root.geometry("650x500")
        self.root.minsize(580, 450)

        self.excel_path = tk.StringVar()
        self.template_path = tk.StringVar()
        self.page_break_var = tk.BooleanVar(value=True)
        self.mode_var = tk.StringVar(value="merge")  # merge=single merged file, multi=separate files
        self._build_ui()

    def _build_ui(self):
        container = tk.Frame(self.root, padx=12, pady=12)
        container.pack(fill=tk.BOTH, expand=True)

        # Excel file picker
        tk.Label(container, text="Excel data file (.xlsx):").grid(row=0, column=0, sticky="w", pady=6)
        tk.Entry(container, textvariable=self.excel_path).grid(row=0, column=1, padx=6, pady=6, sticky="we")
        tk.Button(container, text="Browse", command=self.browse_excel, width=8).grid(row=0, column=2, pady=6)

        # Word template picker
        tk.Label(container, text="Word template (.docx):").grid(row=1, column=0, sticky="w", pady=6)
        tk.Entry(container, textvariable=self.template_path).grid(row=1, column=1, padx=6, pady=6, sticky="we")
        tk.Button(container, text="Browse", command=self.browse_template, width=8).grid(row=1, column=2, pady=6)

        # Output mode
        tk.Label(container, text="Output mode:").grid(row=2, column=0, sticky="w", pady=6)
        mode_frame = tk.Frame(container)
        mode_frame.grid(row=2, column=1, columnspan=2, sticky="w", padx=6)
        tk.Radiobutton(
            mode_frame, text="Merge into one Word file",
            variable=self.mode_var, value="merge",
            command=self._on_mode_change
        ).pack(side=tk.LEFT, padx=(0, 20))
        tk.Radiobutton(
            mode_frame, text="Generate separate Word files",
            variable=self.mode_var, value="multi",
            command=self._on_mode_change
        ).pack(side=tk.LEFT)

        # Page break option (merge mode only)
        self.page_break_check = tk.Checkbutton(
            container,
            text="Insert a page break between documents",
            variable=self.page_break_var
        )
        self.page_break_check.grid(row=3, column=0, columnspan=3, sticky="w", pady=4)

        # Generate button
        self.generate_btn = tk.Button(
            container, text="Start Generation",
            command=self.start_generate, height=2
        )
        self.generate_btn.grid(row=4, column=0, columnspan=3, pady=12, sticky="we")

        # Log area
        tk.Label(container, text="Log:").grid(row=5, column=0, sticky="w", pady=(0, 4))
        self.log_box = scrolledtext.ScrolledText(container, height=14, state="disabled", wrap=tk.WORD)
        self.log_box.grid(row=6, column=0, columnspan=3, sticky="nsew")

        # Responsive layout
        container.grid_columnconfigure(1, weight=1)
        container.grid_rowconfigure(6, weight=1)

    def _on_mode_change(self):
        """Update widget state when switching output modes"""
        if self.mode_var.get() == "merge":
            self.page_break_check.config(state="normal")
        else:
            self.page_break_check.config(state="disabled")

    def log(self, msg):
        def _write():
            self.log_box.config(state="normal")
            self.log_box.insert(tk.END, msg + "\n")
            self.log_box.see(tk.END)
            self.log_box.config(state="disabled")
        self.root.after(0, _write)

    def browse_excel(self):
        path = filedialog.askopenfilename(
            title="Select Excel data file",
            filetypes=[("Excel files", "*.xlsx")],
            initialdir=os.getcwd()
        )
        if path:
            self.excel_path.set(path)

    def browse_template(self):
        path = filedialog.askopenfilename(
            title="Select Word template",
            filetypes=[("Word documents", "*.docx")],
            initialdir=os.getcwd()
        )
        if path:
            self.template_path.set(path)

    def start_generate(self):
        excel = self.excel_path.get().strip()
        template = self.template_path.get().strip()
        mode = self.mode_var.get()

        if not excel or not os.path.isfile(excel):
            self.log("Please select a valid Excel file")
            return
        if not template or not os.path.isfile(template):
            self.log("Please select a valid Word template")
            return

        # Show the appropriate save dialog for the chosen mode
        if mode == "merge":
            base_name = os.path.splitext(os.path.basename(template))[0]
            save_path = filedialog.asksaveasfilename(
                defaultextension=".docx",
                filetypes=[("Word documents", "*.docx")],
                initialdir=os.path.dirname(excel),
                initialfile=f"{base_name}_result.docx",
                title="Save the merged Word file"
            )
            if not save_path:
                self.log("○ Save cancelled by user")
                return
        else:
            save_path = filedialog.askdirectory(
                title="Select an output directory for the Word files",
                initialdir=os.path.dirname(excel)
            )
            if not save_path:
                self.log("○ Directory selection cancelled by user")
                return

        self.generate_btn.config(state="disabled", text="Generating, please wait...")
        threading.Thread(
            target=self._run_task,
            args=(excel, template, save_path, mode),
            daemon=True
        ).start()

    def _run_task(self, excel_path, template_path, save_path, mode):
        try:
            self.log("▶ Reading Excel file")
            wb = load_workbook(excel_path, data_only=True)
            ws = wb.worksheets[0]
            rows = list(ws.iter_rows(values_only=True))
            wb.close()

            if len(rows) < 2:
                self.log("✖ Error: Excel needs at least 2 rows (header + data)")
                return

            # Unified rule: column 1 is the filename; placeholders start at column 2
            raw_headers = rows[0]
            headers = []
            col_indexes = []
            for idx in range(1, len(raw_headers)):
                h = raw_headers[idx]
                if h is not None and str(h).strip():
                    headers.append(str(h).strip())
                    col_indexes.append(idx)

            if not headers:
                self.log("✖ Error: no valid placeholder headers found (starting at column 2)")
                return
            self.log(f"✔ Found {len(headers)} placeholders and {len(rows)-1} data rows")

            # Collect valid data rows
            valid_rows = []
            for row_num, row in enumerate(rows[1:], start=2):
                if all(c is None or str(c).strip() == "" for c in row):
                    self.log(f"○ Skipping blank row {row_num}")
                    continue
                # In multi-file mode, skip rows without a filename
                if mode == "multi":
                    filename = str(row[0]).strip() if row[0] is not None else ""
                    if not filename:
                        self.log(f"○ Skipping row {row_num}: empty filename")
                        continue
                valid_rows.append(row)

            if not valid_rows:
                self.log("✖ Error: no valid data rows to generate")
                return

            # Dispatch by mode
            if mode == "merge":
                self._handle_merge_mode(valid_rows, headers, col_indexes, template_path, save_path)
            else:
                self._handle_multi_mode(valid_rows, headers, col_indexes, template_path, save_path)

        except Exception as e:
            self.log(f"✖ Runtime error: {str(e)}")
        finally:
            self.root.after(
                0,
                lambda: self.generate_btn.config(state="normal", text="Start Generation")
            )

    def _handle_merge_mode(self, valid_rows, headers, col_indexes, template_path, save_path):
        """Merge into a single Word file"""
        page_break = self.page_break_var.get()
        doc_list = []
        total = len(valid_rows)

        for i, row in enumerate(valid_rows):
            doc = Document(template_path)
            replace_dict = {}
            for h_idx, col_idx in enumerate(col_indexes):
                val = row[col_idx] if col_idx < len(row) else ""
                replace_dict[headers[h_idx]] = "" if val is None else str(val)

            replace_text_in_doc(doc, replace_dict)

            # Insert a page break when enabled and this is not the last document
            if page_break and i < total - 1:
                para = doc.add_paragraph()
                run = para.add_run()
                run.add_break(WD_BREAK.PAGE)

            doc_list.append(doc)

        self.log(f"▶ Merging {total} documents...")
        self.log(f"  Page breaks: {'on (between each document)' if page_break else 'off (continuous)'}")

        composer = Composer(doc_list[0])
        for doc in doc_list[1:]:
            composer.append(doc)

        composer.save(save_path)
        self.log(f"✔ Done! Merged file saved to:\n  {save_path}")

    def _handle_multi_mode(self, valid_rows, headers, col_indexes, template_path, save_dir):
        """Generate one independent Word file per row"""
        total = len(valid_rows)
        self.log(f"▶ Generating {total} separate Word files...")
        success_count = 0

        for row in valid_rows:
            filename_raw = str(row[0]).strip()
            filename = sanitize_filename(filename_raw) + ".docx"
            save_file = os.path.join(save_dir, filename)

            doc = Document(template_path)
            replace_dict = {}
            for h_idx, col_idx in enumerate(col_indexes):
                val = row[col_idx] if col_idx < len(row) else ""
                replace_dict[headers[h_idx]] = "" if val is None else str(val)

            replace_text_in_doc(doc, replace_dict)

            try:
                doc.save(save_file)
                success_count += 1
            except Exception as e:
                self.log(f"✖ Failed to save {filename}: {str(e)}")

        self.log(f"✔ Done! {success_count} files generated")
        self.log(f"  Output directory:\n  {save_dir}")


if __name__ == "__main__":
    root = tk.Tk()
    DocxMergeApp(root)
    root.mainloop()
```

## 5. Conclusion

Compact as it is, this tool covers a common real-world office need, with a clear structure that is easy to extend. You could add `.xls` support, customizable placeholder delimiters (such as `${field}$`), or PDF export. Hopefully it frees you from repetitive document generation so you can spend your time on work that matters more.
