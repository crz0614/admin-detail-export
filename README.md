# Admin Detail Export / 后台详情导出台

Admin Detail Export is a local desktop helper for office operators who already have access to an admin list page. Many admin systems show only a few columns on the list, such as a name or an id. The rest of the fields appear only after opening that row's detail dialog. When the page has no export button, staff often open details one by one and copy the values into Excel.

This tool attaches to a Chrome or Edge window that **you** started and logged into. You demonstrate one detail click. The tool then follows that same kind of control for each list row, walks pagination, and writes the detail fields to a local `.xlsx` file.

It is a planning and export aid for authorized operators. It does not bypass login, captcha, or access control.

## What it does

- Connects to Chrome or Edge through Chrome DevTools Protocol (CDP) remote debugging.
- Uses the session you already created by logging in with your own account.
- Records one demonstrated detail click, then looks for the same kind of control on later rows.
- Prefers a control labeled `详情` or `Details` when a row has several actions.
- Walks list rows and pagination.
- Writes detail fields to Excel (`.xlsx`).
- Saves progress and can resume after an interruption.
- Retries a detail dialog that comes back empty.
- Records a failed row in the workbook and in a failure log. A blank row is never treated as success.
- Keeps exported data on this computer. There is no telemetry and no upload.

## Safety limits

The tool is only for data your own account is authorized to view and export.

It never clicks destructive or mutating controls, including:

- English: delete, authorize, view-authorization, add, withdraw, save, submit, approve
- Chinese: 删除, 授权, 查看授权, 新增, 撤回, 保存, 提交

If you demonstrate a dangerous control, the run stops. If a row has both `详情` and `查看授权`, the tool clicks `详情`.

The first version supports common list-plus-detail-dialog pages, including Element UI and Ant Design style tables and dialogs. Arbitrary sites are not guaranteed. Pages that navigate to a separate detail route, hide actions in canvas widgets, or require extra confirmation steps may not export correctly.

## Requirements

- Node.js 18 or newer
- Google Chrome or Microsoft Edge
- A list page your account can already open after you log in yourself

Modern Chrome and Edge ignore remote debugging on the default browser profile. The launcher therefore starts a **separate** profile directory. Log in inside that debugging window. The tool does not read cookies from your everyday browser profile and does not bypass authentication.

## Install

```bash
git clone <this-repository>
cd admin-detail-export
npm install
```

Replace `<this-repository>` with the clone URL of the copy you are using.

## Windows: double-click launcher

1. Install Node.js if `node` is not already on PATH.
2. Double-click `启动后台详情导出台.bat`.
3. Follow the Chinese prompts in that window.

The launcher checks for Node.js, installs local dependencies on the first run, starts Chrome or Edge with remote debugging, and then starts the export wizard.

## Command line (Windows, macOS, Linux)

Start the debugging browser:

```bash
node bin/ade.js browser
```

Log in with your own account in the window that opens, then open the list page.

Start the export and demonstrate one detail click:

```bash
node bin/ade.js export --out admin-detail-export.xlsx
```

When the tool asks, click one row's `详情` or `Details` control in the browser. After that demonstration, leave the browser alone until the run finishes.

Resume an interrupted run:

```bash
node bin/ade.js resume --out admin-detail-export.xlsx
```

Resume skips rows that already exported successfully. Previously failed rows are tried again. Completed successful rows are not written twice.

Other useful commands:

```bash
node bin/ade.js --help
node bin/ade.js demo
node bin/ade.js export --url "list-page-fragment" --cdp http://127.0.0.1:9222
```

`demo` starts the local fixture described below. It does not open any real admin site.

## How to demonstrate the detail click

1. Open the list page in the debugging browser.
2. Start `export` or the Windows wizard.
3. Click the detail control on any one row.
4. Wait. The tool reads that dialog, closes it with a close or cancel control, then repeats the same kind of click on the remaining rows.

The demonstration tells the tool which control is the detail action. It is not a request to click every visible button.

## Output files

For `--out admin-detail-export.xlsx` the tool writes:

| File | Purpose |
| --- | --- |
| `admin-detail-export.xlsx` | Detail sheet plus a failure sheet. Each row has `导出状态` (`成功` or `失败`). |
| `admin-detail-export.progress.json` | Resume state: completed row keys, demonstrated control, and field values. |
| `admin-detail-export.failures.json` | Failure log for rows whose detail stayed empty or never opened. |

A failed row stays marked as failed. The tool does not fill a blank success row for it.

## Local demo fixture

`fixture/index.html` is a local admin-style page with fictional sample rows. The list is paginated. Each row has `详情`, plus nearby dangerous buttons `查看授权` and `删除`. The detail dialog contains extra fields that the list does not show.

One row returns an empty dialog on the first open and a full dialog on retry. One row always returns an empty dialog so the failure path can be checked.

```bash
npm run fixture
npm test
```

The automated tests start this fixture, attach over CDP, and check that:

- detail fields are exported
- pagination is followed
- the dangerous buttons are not clicked
- an empty detail is retried
- a failed row is recorded instead of being left as a silent blank success
- a resumed run does not duplicate completed rows

## Privacy

All exported data stays on the local machine. The tool talks only to the debugging browser on localhost and to the page you already opened. It does not include telemetry, analytics, or upload.

Do not point the tool at a system or an account you are not allowed to use. Do not share progress files or workbooks that contain workplace data.

## Known limits

- First-version support is aimed at list pages whose details open in a dialog.
- Element UI and Ant Design style markup are the main targets. Other table or dialog libraries may work when the structure is similar, and may fail when it is not.
- The debugging browser uses a separate profile, so you log in again in that window.
- The tool reads visible dialog text. It does not download attachments or call private APIs.
- Virtualized tables that keep only a few rows in the DOM may need a later version.

## License

MIT. See [LICENSE](LICENSE).

---

# 中文说明

后台详情导出台是一个本地办公辅助工具。很多管理后台的列表页只显示姓名、编号等少数几列，完整字段要点开该行的详情弹窗才能看到。如果页面没有导出按钮，同事只能逐条打开详情，再手工复制到 Excel。常见的浏览器表格导出扩展通常只能导出当前看得见的列表，导不出详情弹窗里的字段。

本工具连接到**你自己已经登录**的 Chrome 或 Edge（远程调试 / CDP）。你先示范点击一次详情，工具再按同样的控件逐行打开详情、翻页，并把字段写入本地 Excel。

它只辅助整理你有权查看的数据，用于授权操作人员做导出和核对。它不会绕过登录、验证码或权限控制。

## 功能

- 通过 CDP 连接你已登录的 Chrome / Edge
- 由你示范一次详情点击，后续各行跟随同类控件
- 同一行有多个按钮时，优先点击「详情」或 `Details`
- 遍历列表行和分页
- 导出 `.xlsx`
- 保存进度，中断后可续跑
- 详情为空时自动重试
- 失败行写入结果表和失败日志，不会把空白行当成成功
- 导出数据只留在本机，无遥测、不上传

## 安全限制

只导出你自己的账号有权查看和导出的数据。

工具不会点击会改数据或授权的控件，包括：删除、授权、查看授权、新增、撤回、保存、提交，以及 delete、authorize、view-authorization、add、withdraw、save、submit、approve。

如果示范时点到了上述危险按钮，本次运行会停止。若一行里同时有「详情」和「查看授权」，只会点「详情」。

第一版面向常见的「列表 + 详情弹窗」页面，包括 Element UI、Ant Design 风格的表格和弹窗。不保证任意网站都能导出。

## 安装与启动

需要 Node.js 18 或更高版本，以及 Chrome 或 Edge。

```bash
npm install
```

Windows 可直接双击 `启动后台详情导出台.bat`，按窗口里的中文提示操作。

其他系统：

```bash
node bin/ade.js browser
```

在打开的调试窗口里用你自己的账号登录，并进入列表页，然后：

```bash
node bin/ade.js export --out admin-detail-export.xlsx
```

按提示在浏览器中点击任意一行的「详情」作为示范。中断后续跑：

```bash
node bin/ade.js resume --out admin-detail-export.xlsx
```

新版 Chrome / Edge 不允许对默认用户目录开启远程调试，因此启动器会使用独立的配置目录。请在这个调试窗口里重新登录。工具不会盗用日常浏览器配置，也不会绕过登录。

## 本地演示与测试

仓库中的 `fixture/` 是本地演示页，数据为虚构示例，不是真实后台。运行：

```bash
npm test
```

## 隐私

导出结果、进度文件和失败日志都只写在本机。请勿把含有工作数据的表格或进度文件随意外发。
