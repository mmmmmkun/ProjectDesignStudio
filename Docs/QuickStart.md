# Project Design Studio V1.01

[Project overview](../README.en.md) · [中文使用说明](使用说明.md)

Project Design Studio is a local Windows x64 editor for tasks, requirements, game design and notes. Run `项目编制工坊.exe` with Microsoft Edge WebView2 Runtime installed. Keep [LICENSE](../LICENSE) and [ThirdPartyNotices.txt](../ThirdPartyNotices.txt) alongside the executable. You only need developer tools to build the application from source.

## Start a project

Use **语言/Language → English**. This changes the interface and leaves your writing intact. The sample and bundled templates contain Chinese content. Choose **New blank project** in the project menu for English column names.

On launch you get a blank project. Press Ctrl+S to choose where to save it. An untitled project takes its name from the file. Use **Preferences → General** to reopen your last project on startup or change the template folder. It defaults to `Templates` next to the executable. Existing templates stay in their original folders. The app uses the local user folder if the selected location is unavailable.

Click the project name and choose **New project from template**. Select a template and click **Create project**, or use **Browse other templates** to pick a .gtemplate file. Edit the untitled project immediately and choose a destination on the first Ctrl+S. The original template stays unchanged.

Use Ctrl+O to open `Examples\星港旅记.gdesign` directly. Autosave applies to the sample too. Press Ctrl+Shift+S before editing to keep the original intact. Restoring a backup or migrating an old format still requires a separate destination.

![English interface](English.png)

1. Click the project title in the upper left to manage files. Ctrl+N creates a blank project, Ctrl+O opens a file and Ctrl+Shift+S creates a separate working copy. Try new features on a copy when using an older project. Older builds may not recognize Date and Article columns or the new icons.
2. Use the two rows of tabs to organize groups and sheets. Add columns with the **+** beside the row numbers. Click a heading to set the name and type or insert a column on either side. Drag a header edge to resize. The last column can leave space on the right. The footer counts the first Boolean column.
3. Click a row number to choose one of 20 colors. Right-click a text or article cell to choose from 36 icons and edit project-wide notes. **Filter → Icon → All columns** finds a mark anywhere in the current sheet. You can restrict the search to a specific column or include icon colors.
4. Add as many Article columns as needed. Click a cell to open its title and body in a separate window. The table stays visible and pauses editing until you close the article. Converting a text column keeps the original text as the body and preserves existing icons.
5. Use the toolbar to format headings, emphasis, lists and separators. Switch to reading mode to preview the supported Markdown syntax. Ctrl+F searches the body. Use Enter or Shift+Enter to navigate. Regular close returns edits to the main window. **Save and close** and Ctrl+S save the entire project.

## Edit a column and color its tags

Click a header and choose **Edit column**. The dialog shows the current type. Select **Change** to see the available conversions. A lock means this column has data that must be kept in its current type.

For a Tags column, click a tag name or its colored dot to preview one of 20 colors. Use **Automatic** to restore the default. Save your changes to apply the color to the table, dropdown and filter. Each column keeps its own colors, including in templates. Excel exchanges the tag values only.

## Reorder columns and rows, and manage deadlines

- Drag a column header onto the center of another header to swap the two columns. Drop it at the vertical line to insert it before or after a column. Hold near the left or right edge of the scrollable headers to scroll. Press Esc to cancel or Ctrl+Z to undo. Column widths, types, icons and values move together. You can move columns while searching, filtering or sorting.
  [Swap preview](ColumnSwap.png) · [Insertion preview](ColumnInsert.png)
- Drag one number onto the center of another to swap the two rows. Drop on the line between rows to insert. Hover near the top or bottom to scroll. Press Esc to cancel or Ctrl+Z to undo. Clear any active search, filter and sort first.
- An empty Date cell suggests today. Confirm to store the date or cancel to leave it blank. You can also set a column to fill today's date when adding a row.
- Filter by an exact date, dates before or after a given day, an inclusive range, a month or a year. Combine a deadline before today with an unchecked completion column to see overdue tasks. Weeks start on Monday. The next and past seven days both exclude today.

## Save, back up and share

- Click the save status in the title bar for **Save and backup**. Changes save immediately by default. You can select a delay or disable autosave. Press Ctrl+S to save now. If you close or switch projects with pending edits, the app asks how to handle them.
- Backups work independently. The default is a snapshot before the first change and then every five minutes if changes exist. Up to 30 copies are kept in a project folder under `Backups` beside the project. A custom destination applies to this project on this computer. Prior copies stay where they were. **Restore backup** creates a separate file.
- Each project is a `.gdesign` file. Pack linked PNG and JPEG images before moving a project or sharing a complete copy. Linked images are references to files on disk. Backups contain the originals of packed images only.
- Export a workbook from the current sheet. Preserve sheet and column names, hidden IDs, existing rows and row numbers. Use YYYY-MM-DD text or whole Excel dates. Use constants only, keep the Boolean values 是 and 否, and separate tags with 、. Image names and article titles are read-only. Article bodies stay in the project. Review changes before confirming. The app requires a backup before applying the import.

Only open projects you trust. If a save fails, keep the window open, check folder permissions and free space, or save a separate copy. Avoid editing the same file in two applications.
