# <img src="./Source/icons/studio.png" width="36" alt=""> Project Design Studio

[简体中文](./README.md) · **English** · [Quick start](./Docs/QuickStart.md) · [Releases](https://github.com/mmmmmkun/ProjectDesignStudio/releases) · [Feedback](https://github.com/mmmmmkun/ProjectDesignStudio/issues)

Project Design Studio is a Windows desktop app for organizing project work. Group your sheets under two levels of tabs, track progress in a table, and open an article cell to read or write the full design notes. Each project lives in a local `.gdesign` file.

![The sample project's active skills in the English interface. The progress bar shows that 13 of 28 designs are final.](./Docs/English.png)

## Why I built it

I originally built Project Design Studio to help me plan the content of my own game. I wanted to see at a glance which designs were finished and which still needed work.

As I adapted the app to my own workflow, I realized it could be useful outside game development, too.

Everyone has a different way of working. I wanted you to be able to organize a project on your own terms, keep your notes together, and see how the whole project is coming along.

That’s why I decided to open source the project.

**I hope it makes your work a little easier.**

## Getting started

**Run V1.01.** Look for `ProjectDesignStudio-V1.01-Windows-x64.zip` on the [Releases page](https://github.com/mmmmmkun/ProjectDesignStudio/releases). If a Windows package isn't available yet, see the build instructions below.

Extract the whole archive and run `项目编制工坊.exe`. Keep `Templates`, `Examples`, `LICENSE`, and `ThirdPartyNotices.txt` alongside the executable. The app requires Windows x64 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). You can run it without developer tools or Excel. The current build is unsigned.

**Switch to English.** Select **语言/Language → English** in the title bar. The interface changes language, while project content stays as written. The bundled templates and sample use Chinese names. Choose **New blank project** after switching languages to start with English column names.

**Try a filter.** Press `Ctrl+O` and open `Examples\星港旅记.gdesign`. Autosave applies to the sample too. To keep the original intact, press `Ctrl+Shift+S` to save a copy before editing.

1. Open **技能 → 主动技能** (Skills → Active Skills). The original sample has 28 entries. The footer shows that 13 designs are final.
2. Choose **Filter**, set **已定稿** (Final) to **No**, and select **Apply filters**. The sheet now shows the 15 designs that still need work.
3. Clear the filter to see every entry again. The same approach works for requirements awaiting approval or meeting notes that need follow-up.

**Start your own project.** The app opens a blank project by default. To use a template, click the project name in the upper left and choose **New project from template**. Press `Ctrl+S` to choose where to save your project.

| Bundled template | Start here | What you can check |
| --- | --- | --- |
| 游戏内容编制 · Game design | Skills → Active Skills | Which skills still need design work? |
| 项目任务管理 · Project tasks | Project Tasks → Task List | Which tasks are overdue and who owns them? |
| 产品需求管理 · Product requirements | Product Requirements → Backlog | Which requirements still need approval for the next delivery? |

For example, when planning an exhibition, filter the due date (预计完成日期) to **Before → Today** and set the completion field (已完成) to **No**. You’ll see the unfinished tasks that are overdue. Open the notes (工作说明) for an individual task to read the brief.

![An exhibition checklist with owners, priorities, dates, completion checkboxes, and a brief for each task.](./Docs/Overview.png)

[Combined filters](./Docs/Conditions.png) · [Date picker](./Docs/Date.png) · [Template picker](./Docs/Templates.png)

## Make the workspace your own

- **Customize each sheet.** Add, rename, or reorder tabs at either level. Click **+** beside the row numbers to add a Text, Tags, Number, Date, Boolean, Article, or Image column. Headers stay visible as you scroll. The footer tracks the first Boolean column from the left.
- **Mark and find entries.** Give your own meanings to 20 row colors and 36 built-in icons. Right-click a text or article cell to add an icon, then filter across columns to find it. To color an individual tag, choose **Edit column** and click its name or color dot.
- **Reorder columns.** Drag a header onto the center of another header to swap columns, or drop it at the vertical line between headers to insert it there. Press `Esc` to cancel or `Ctrl+Z` to undo.
- **Reorder rows.** Clear any search, filters, and sorting. Drag a row number onto the center of another to swap them, or drop it between rows to insert. Press `Ctrl+Z` to undo.
- **Keep several articles on one row.** Give design decisions and test notes their own Article columns. Click a cell to edit the title and body in a separate window with basic Markdown formatting, a reading view, and text search.
- **Reuse a layout.** Save a `.gtemplate` to keep the tabs, column settings, and notes for colors and icons. Entries and images stay in the original project.
- **Adjust the interface.** Choose from six themes and customize the font size, row spacing, and accent color. Use **语言/Language** to switch between English and Simplified Chinese.

[Swap columns](./Docs/ColumnSwap.png) · [Insert a column by dragging](./Docs/ColumnInsert.png) · [Article reader](./Docs/Article.png) · [Tag colors](./Docs/TagColors.png) · [Icon filters](./Docs/IconFilter.png) · [Appearance](./Docs/外观设置.png)

## Save, back up, and share

Click the save status in the title bar to open **Save and backup**. By default, once you choose a file location, the app saves each edit as soon as you confirm it. Backups have their own settings. By default, the app takes a snapshot before the first change and then every five minutes if there are changes. It keeps up to 30 copies.

Backups go into a `Backups` folder beside the project. You can choose a different location for each project. Existing backups stay where they are. **Restore backup** creates a separate copy.

**Check images before moving a project.** PNG and JPEG files are linked by default. To take the originals with you, pack them under **Images**, save and close the project, then copy the `.gdesign` file. Packing increases the file size. You can unpack images later. Backups include original image files only when packed.

### Exchange data with Excel

Choose **Excel → Export Excel template** on the sheet you want to edit. The `.xlsx` workbook includes every entry on that sheet, even rows hidden by a filter.

Enter constant values only. Keep the sheet name, column order, row numbers, and hidden IDs intact. Use `是` (Yes) and `否` (No) for Boolean cells. Article titles and image names are read-only. Article bodies and original images stay in the project.

Return to the same sheet and choose **Import and validate**. The app rejects structural changes, formulas, and text that looks like a formula. Review the changes and select **Back up and import**. The import proceeds only after a successful backup.

See the [English quick start](./Docs/QuickStart.md) for more details.

## Build from source

The desktop app uses Rust, Tauri, and SQLite with a React interface. To build on Windows x64, use PowerShell 7, Node.js 24 with npm, the Rust MSVC toolchain, Visual Studio C++ Build Tools, and the Windows SDK.

Run this command from the repository root. The first build needs internet access to download npm and Cargo dependencies.

```powershell
& .\Source\Build.ps1
```

The script places `项目编制工坊.exe`, `LICENSE`, and `ThirdPartyNotices.txt` in `Release`. It also copies templates and examples, preserving any files with the same names at the destination.

<details>
<summary>Source layout and test commands</summary>

| Path | Contents |
| --- | --- |
| [Source/src](./Source/src) | Desktop windows, project files, images, and backups |
| [Source/web](./Source/web) | Tables, article editor, filters, and Excel templates |
| [Source/Locales](./Source/Locales) | Simplified Chinese and English interface strings |
| [Templates](./Templates) and [Examples](./Examples) | Three templates and the 星港旅记 sample project |
| [Tests](./Tests) | WebView2 interaction tests and Excel round-trip tests |

Complete the release build first, then run these commands from the repository root. The acceptance build uses a dedicated file-picker test interface. Test projects and WebView2 data stay under `Build`.

```powershell
& .\Source\Build.ps1 -Acceptance
node .\Tests\project.cjs
node .\Tests\columns.cjs
node .\Tests\column-drag.cjs
node .\Tests\templates.cjs
node .\Tests\templates.cjs --release
node .\Tests\workshop.cjs
node .\Tests\saving.cjs
node .\Tests\creation.cjs
node .\Tests\language.cjs
node .\Tests\project.cjs --release
node .\Tests\columns.cjs --release
node .\Tests\column-drag.cjs --release
node .\Tests\large.cjs --release
node .\Tests\saving.cjs --release
node .\Tests\creation.cjs --release
node .\Tests\language.cjs --release
cargo test --manifest-path .\Source\Cargo.toml --locked --release
```

If Microsoft Excel is installed, you can also run `& ..\Tests\ExcelRoundTrip.ps1` from `Source` to test constant edits and formula rejection in an actual workbook.

</details>

## License

Project Design Studio is available under the [MIT License](./LICENSE). You may use, modify, and distribute the software, including for commercial purposes. Keep the copyright and permission notices in all copies or substantial portions of the software.

Bundled dependencies retain their own licenses. See the [third-party notices](./ThirdPartyNotices.txt).

## Feedback

Share suggestions and examples of how you use the app in [GitHub Issues](https://github.com/mmmmmkun/ProjectDesignStudio/issues). For bug reports, include your app and Windows versions, steps to reproduce the problem, and what you expected and observed. Use fictional data in examples to keep private project details out of public reports.
