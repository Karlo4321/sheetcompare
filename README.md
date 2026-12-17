# SheetCompare

[Compare files](https://karlo4321.github.io/sheetcompare/) · [Try fictional prices](https://karlo4321.github.io/sheetcompare/#demo)

Check a supplier price list, inventory export or customer roster against an earlier copy. The browser does the work locally. No account, analytics scripts, external libraries or server-side processing.

1. Open index.html in a current desktop browser. Choose or drop the earlier and latest files. You can mix CSV and XLSX.
2. Confirm a unique, stable key such as SKU. Both tables must have the same header names, in any order.
3. Compare, filter the results and download all differences as CSV or Excel. A changed record can have multiple edited fields.

## Limits

Use one header row. UTF-8 CSV accepts commas or semicolons. XLSX uses the first visible worksheet and stored values, including cached formula results. It ignores styling and number formats. Dates may appear as serial numbers. For formatted identifiers and dates, use CSV exports. Password-protected and legacy XLS files are unsupported.

Maximum 5 MB per file, 50,000 data rows, 512 columns and 50,000 report lines. The Excel reader limits expanded components to 24 MB and 1.5 million cells. Excel reports use text cells. If a cell exceeds the Excel size limit, export CSV. CSV export prefixes formula-like text with an apostrophe.

The included demo has one new product, one discontinued product and two products with changes across three fields. Use fictional data in public issue reports.
