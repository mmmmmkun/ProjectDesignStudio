# <img src="./Source/icons/studio.png" width="36" alt=""> 项目编制工坊 · Project Design Studio

**简体中文** · [English](./README.en.md)　｜　[使用说明](./Docs/使用说明.md) · [版本下载](https://github.com/mmmmmkun/ProjectDesignStudio/releases) · [反馈与建议](https://github.com/mmmmmkun/ProjectDesignStudio/issues)

项目编制工坊是一款在 Windows 上使用的本地桌面工具。你可以用两级标签页组织项目，在表格里查看进度，点开文章格就能读写完整的设计说明。每个项目保存在一个 `.gdesign` 文件里。

![《星港旅记》的主动技能表。28 个技能中已有 13 个定稿，底栏显示整体进度。](./Docs/界面预览.png)

## 设计初衷

最初制作这款软件，是为了方便自己编制游戏内容，让我能够清楚地了解，哪些内容已经完成了设计，哪些还需要继续设计。

在使用过程中，我根据自身的需求不断调整和完善它的功能，逐渐发现它同样适用于游戏开发以外的工作。

每个人都有自己的工作方式，也有不同的项目管理需求。因此，我希望使用者能够根据自己的需要，自由地组织项目内容，方便地整理资料、检查进度，了解自己项目的整体情况。

也正因如此，我决定将这款软件开源分享给大家。

**希望它能够为大家的工作带来一些便利。**

## 从哪里开始

**运行 V1.01**　在 [Releases](https://github.com/mmmmmkun/ProjectDesignStudio/releases) 中查找 `ProjectDesignStudio-V1.01-Windows-x64.zip`。如果还没有可下载的程序包，可以按下文的步骤从源码构建。

完整解压程序包后，双击 `项目编制工坊.exe`。请保留随附的 `Templates`、`Examples`、`LICENSE` 和 `ThirdPartyNotices.txt`。

运行需要 Windows x64 和 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。日常使用无需安装开发工具或 Excel。当前程序未签名。

**先试试筛选**　按 `Ctrl+O` 打开 `Examples\星港旅记.gdesign`。如果想保留原件，请在编辑前按 `Ctrl+Shift+S` 另存副本，示例也会自动保存。

1. 进入「技能 → 主动技能」。原始示例有 28 个技能，底栏显示 13 个已定稿。
2. 点击「筛选」，设置「已定稿 → 否」，再点「应用筛选」。表格只显示剩下的 15 个技能。
3. 清除筛选，所有条目重新显示。你也可以用同样的方法查找尚未验收的需求或需要跟进的会议记录。

**建立自己的项目**　默认启动时可以直接填写空白项目。点击左上角项目名，选择「从模板创建项目」，就能从下列三套空表中选一套开始。首次按 `Ctrl+S` 选择保存位置。

| 随附模板 | 从哪张表开始 | 用它回答什么问题 |
| --- | --- | --- |
| 游戏内容编制 | 技能 → 主动技能 | 哪些技能还在调整，哪些已经定稿？ |
| 项目任务管理 | 项目任务 → 任务清单 | 哪些事项已过期，分别由谁负责？ |
| 产品需求管理 | 产品需求 → 需求池 | 下次交付有哪些需求还没通过验收？ |

例如筹备一场展览时，给「预计完成日期」设置「早于今天」，再加上「已完成 → 否」，就能列出逾期未完成的事项。点开「工作说明」可以查看每件事的具体要求。

![展览筹备清单按负责人、优先级、日期和完成状态记录工作，最后一列是工作说明。](./Docs/Overview.png)

[查看组合筛选](./Docs/Conditions.png) · [选择日期](./Docs/Date.png) · [从模板创建项目](./Docs/Templates.png)

## 按自己的习惯组织内容

- **自定义表格。** 两级标签页可以增减、改名和拖动排序。点击序号旁的「＋」添加列，可选描述、标签、数字、日期、布尔、文章和图片七种类型。表头随滚动保持可见，底栏统计最左侧布尔列的勾选进度。
- **标记与查找。** 给 20 种序号颜色和 36 个预制图标写上自己的注释。右键描述格或文章格添加图标，再按图标跨列筛选。要给标签单独配色，打开「编辑列」，点击标签名或色点。
- **调整列顺序。** 按住列标题，拖到另一列标题中央可交换两列，拖到列间的竖线处可插入。按 `Esc` 取消，松手后按 `Ctrl+Z` 撤销。
- **调整行顺序。** 清除搜索、筛选和排序后，按住序号拖到另一个序号中央即可交换两行，拖到行间即可插入。
- **在一行里写多篇长文。** 可以将「设计依据」和「测试记录」各设为一列。单击文章格，在独立窗口编辑标题和正文，支持常用 Markdown 格式、阅读预览和正文搜索。
- **复用表格。** 「保存为模板」将分类、列设置和标记注释保存为 `.gtemplate`，不含条目和图片。下一个项目可以沿用这套结构。
- **调整界面。** 从六套主题中选择配色，调整字号、行距和强调色。右上角「语言/Language」可切换简体中文和英文，已有项目内容保持原文。

[交换列](./Docs/ColumnSwap.png) · [插入列](./Docs/ColumnInsert.png) · [文章阅读窗口](./Docs/Article.png) · [标签配色](./Docs/TagColors.png) · [图标筛选](./Docs/IconFilter.png) · [外观设置](./Docs/外观设置.png)

## 保存、备份与分享

点击顶部保存状态即可打开「保存与备份」。首次保存到文件后，默认在提交编辑时立即保存。自动备份可单独设置，默认在首次改动前备份，之后有改动时每 5 分钟备份一次，最多保留 30 份。

备份默认放在项目文件旁的 `Backups` 子目录。你可以为当前项目指定其他目录。更改位置后，旧备份留在原处。「恢复备份」会创建独立副本。

**换电脑前先检查图片。** 从文件添加的 PNG、JPEG 图片默认使用外部链接。要把原图一起带走，请在「图片资源」中打包，保存并关闭项目，再复制 `.gdesign` 文件。打包会增大文件体积，也可以稍后解包。备份只包含已打包的原图。

### 与 Excel 交换数据

在目标二级标签页选择「Excel → 导出 Excel 模板」。导出的 `.xlsx` 包含这张表的全部条目，包括被筛选隐藏的行。

只填写常量，布尔值用「是」或「否」。保留表名、列顺序、序号和隐藏编号。文章标题和图片名只读，正文和原图留在项目中。回到原表选择「导入并检查」。如果表格结构不匹配，或单元格含有公式、看起来像公式的文本，工坊会拒绝导入。核对预览后点「备份并导入」，备份成功后才会写入。

更多操作见[中文使用说明](./Docs/使用说明.md)。

## 从源码构建

桌面端使用 Rust、Tauri 和 SQLite，界面使用 React。构建环境为 Windows x64、PowerShell 7、Node.js 24 与 npm、Rust MSVC 工具链、Visual Studio C++ Build Tools 和 Windows SDK。

在仓库根目录运行以下命令。首次构建需要联网下载 npm 和 Cargo 依赖。

```powershell
& .\Source\Build.ps1
```

脚本将 `项目编制工坊.exe`、`LICENSE` 和 `ThirdPartyNotices.txt` 放入 `Release` 目录，并复制模板和示例。目标目录中已有的同名模板和示例会保留。

<details>
<summary>源码目录与验证命令</summary>

| 路径 | 内容 |
| --- | --- |
| [Source/src](./Source/src) | 桌面窗口、项目文件、图片和备份 |
| [Source/web](./Source/web) | 表格、文章窗口、筛选和 Excel 模板 |
| [Source/Locales](./Source/Locales) | 简体中文与英文界面词典 |
| [Templates](./Templates) 和 [Examples](./Examples) | 三份模板和《星港旅记》示例 |
| [Tests](./Tests) | WebView2 交互测试与 Excel 往返测试 |

先完成正式构建，再从仓库根目录运行以下命令。验收程序使用专用的文件选择测试接口。测试项目与 WebView2 数据单独存放在 `Build` 下。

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

装有 Microsoft Excel 时，还可在 `Source` 目录运行 `& ..\Tests\ExcelRoundTrip.ps1`，验证实际工作簿的常量编辑和公式拦截。

</details>

## 许可

项目编制工坊采用 [MIT 许可证](./LICENSE)。你可以使用、修改和分发本项目，包括用于商业用途。请在软件的所有副本或实质性部分中保留版权声明和许可声明。

第三方依赖各自适用的许可证见[第三方依赖声明](./ThirdPartyNotices.txt)。

## 反馈与建议

欢迎在 [GitHub Issues](https://github.com/mmmmmkun/ProjectDesignStudio/issues) 分享使用场景和建议。报告问题时，请附上工坊版本、Windows 版本、操作步骤、预期结果和实际结果。如果需要示例，请用虚构内容复现，避免公开私人项目数据。
