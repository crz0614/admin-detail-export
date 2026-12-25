import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { launchDebuggableBrowser, defaultProfileDir, DEFAULT_PORT } from "./browser.js";
import { runExport } from "./export-run.js";
import { startFixtureServer } from "../fixture/server.js";

function printHelp() {
  console.log(`后台详情导出台 / Admin Detail Export

Usage:
  admin-detail-export wizard
  admin-detail-export browser [--port 9222]
  admin-detail-export export [--cdp http://127.0.0.1:9222] [--out details.xlsx] [--resume]
  admin-detail-export resume [--out details.xlsx]
  admin-detail-export demo

The operator logs in with their own account. This tool does not bypass login,
captcha, or access control. Exported files stay on this computer.
`);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--help" || token === "-h") args.help = true;
    else if (token === "--resume") args.resume = true;
    else if (token === "--silent") args.silent = true;
    else if (token.startsWith("--")) {
      const key = token.slice(2);
      const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      args[key] = value;
    } else {
      args._.push(token);
    }
  }
  return args;
}

async function ask(question) {
  const rl = readline.createInterface({ input, output });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

async function cmdBrowser(args) {
  const port = Number(args.port || DEFAULT_PORT);
  const launched = await launchDebuggableBrowser({
    port,
    profileDir: args.profile || defaultProfileDir(),
    executablePath: args.browser === true ? undefined : args.browser,
    headless: Boolean(args.headless),
  });
  console.log(`调试地址 / CDP: ${launched.cdpUrl}`);
  console.log(`独立配置目录 / profile: ${launched.profileDir}`);
  if (launched.launched) {
    console.log("已启动 Chrome/Edge。请在这个窗口里用你自己的账号登录后台。");
    console.log("Browser started. Log in with your own account in that window.");
  } else {
    console.log("检测到已有调试浏览器，将直接复用。");
  }
  return launched;
}

async function cmdExport(args) {
  const outPath = path.resolve(args.out || "admin-detail-export.xlsx");
  const result = await runExport({
    cdpUrl: args.cdp || `http://127.0.0.1:${args.port || DEFAULT_PORT}`,
    pageUrl: args.url,
    pageIndex: args.tab != null ? Number(args.tab) : undefined,
    outPath,
    resume: Boolean(args.resume),
    retries: args.retries ? Number(args.retries) : 3,
    silent: Boolean(args.silent),
    demoTimeoutMs: args["demo-timeout"] ? Number(args["demo-timeout"]) : undefined,
  });
  return result;
}

async function cmdWizard() {
  console.log("========================================");
  console.log("  后台详情导出台  Admin Detail Export");
  console.log("========================================");
  console.log("只导出你自己账号有权查看的数据。工具不会绕过登录或验证码。");
  console.log("Only export data your own account is allowed to view.");
  console.log("");

  await cmdBrowser({});
  console.log("");
  await ask("请在调试浏览器中登录并打开列表页，完成后回到这里按 Enter。 / After login and opening the list page, press Enter. ");

  const outPath = path.resolve("admin-detail-export.xlsx");
  await runExport({
    cdpUrl: `http://127.0.0.1:${DEFAULT_PORT}`,
    outPath,
    resume: false,
  });
}

async function cmdDemo() {
  const fixture = await startFixtureServer({ port: 4173 });
  console.log(`本地演示页 / Local demo: ${fixture.url}`);
  await cmdBrowser({});
  console.log("请在调试浏览器中打开上述演示页，然后运行：");
  console.log(`  node bin/ade.js export --url ${fixture.url}`);
  console.log("演示服务会保持运行。按 Ctrl+C 结束。");
  await new Promise(() => {});
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    printHelp();
    return;
  }
  const command = args._[0] || "wizard";
  if (command === "help") printHelp();
  else if (command === "browser") await cmdBrowser(args);
  else if (command === "export") await cmdExport(args);
  else if (command === "resume") await cmdExport({ ...args, resume: true });
  else if (command === "wizard") await cmdWizard(args);
  else if (command === "demo") await cmdDemo(args);
  else {
    printHelp();
    throw new Error(`Unknown command: ${command}`);
  }
}
