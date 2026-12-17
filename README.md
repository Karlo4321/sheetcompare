# SheetCompare

Compare two CSV exports locally in your browser. Open index.html and choose **Try sample prices** to preview a change report.

1. Select the earlier and latest UTF-8 CSV files (up to 5 MB each).
2. Pick a column with a unique, nonempty ID in each file.
3. Compare the rows and export the changes.

Both files need the same column names. Column order and row order can differ. The tool trims spaces around IDs, compares other values as text, and shows up to 300 differences on screen. The CSV export includes all differences. New and removed rows are shown as arrays in the earlier file's column order.

There is no backend. Input files are processed on your device.
