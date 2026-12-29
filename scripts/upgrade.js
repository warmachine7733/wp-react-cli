import fs from "fs-extra";
import path from "path";
import chalk from "chalk";
import { createHash } from "crypto";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const CLI_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE_DIR = path.join(CLI_DIR, "template");
const CLI_VERSION = fs.readJsonSync(path.join(CLI_DIR, "package.json")).version;

const WEBPACK_FILES = [
  "webpack/webpack.common.js",
  "webpack/webpack.dev.js",
  "webpack/webpack.prod.js",
];
// The webpack configs depend on each other, so they are replaced together or not at all
const CONFIG_GROUPS = [WEBPACK_FILES, [".babelrc"], ["tsconfig.json"]];
const CONFIG_FILES = CONFIG_GROUPS.flat();

// Configs shipped by versions up to 1.3.0, which did not record hashes in the project.
// Later versions do (see stampProject), so this list never needs to grow.
const LEGACY_HASHES = new Set([
  "3bc60d03007ec99a", "cc0b6915b19a47b1", "cebe88f82dbf8c83", "923818ba22f45fd1", // common
  "023e7d88d717671e", "a71801ac4220071b", "d3a4288112b00c17", // dev
  "72157044cca74d4e", // prod
  "7da766e79f06e73e", // .babelrc
  "534365a7462b675c", "dae305acd6b7d2a7", "0b8c1035d2e6c559", "07e606997b5ba776", // tsconfig
]);

const hash = (text) =>
  createHash("sha256").update(text.replace(/\r\n/g, "\n").trim()).digest("hex").slice(0, 16);

const hashFile = (file) => hash(fs.readFileSync(file, "utf8"));

/**
 * The template content for a project. Projects from before 1.3.0 import React in every file for
 * "jsx": "react"; switching them to "react-jsx" would turn those imports into unused-import errors.
 */
const templateContent = (file, root) => {
  const text = fs.readFileSync(path.join(TEMPLATE_DIR, file), "utf8");
  const existing = path.join(root, file);
  if (file !== "tsconfig.json" || !fs.existsSync(existing)) return text;
  return /"jsx":\s*"react"/.test(fs.readFileSync(existing, "utf8"))
    ? text.replace('"jsx": "react-jsx"', '"jsx": "react"')
    : text;
};

const parseVersion = (range) => {
  const match = /^[\^~]?(\d+)\.(\d+)\.(\d+)$/.exec(range);
  return match && match.slice(1).map(Number);
};

/** True only for plain versions, so tags, urls and complex ranges are never touched. */
const isOlder = (current, next) => {
  const a = parseVersion(current);
  const b = parseVersion(next);
  if (!a || !b) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i !== -1 && a[i] < b[i];
};

const isSupportedNode = () => {
  const [major, minor] = process.versions.node.split(".").map(Number);
  return (major === 22 && minor >= 18) || (major === 24 && minor >= 11) || major > 24;
};

/** Records which template files a project got, so a later upgrade can tell if they were edited. */
export const stampProject = (packageJson, hashes) => {
  packageJson.wpReactCli = { version: CLI_VERSION, files: hashes };
};

export const templateHashes = () =>
  Object.fromEntries(CONFIG_FILES.map((f) => [f, hashFile(path.join(TEMPLATE_DIR, f))]));

/** Hands over to the newest published CLI. Returns true if it ran. */
const runLatest = (args) => {
  if (process.env.WP_REACT_CLI_LATEST) return false;
  let latest;
  try {
    latest = execSync("npm view wp-react-cli version", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 15000,
    }).trim();
  } catch {
    console.log(chalk.yellow("Could not check npm for a newer version, using this one."));
    return false;
  }
  if (!isOlder(CLI_VERSION, latest)) return false;
  console.log(chalk.blue(`Using wp-react-cli ${latest} (installed: ${CLI_VERSION})...`));
  try {
    execSync(`npx --yes wp-react-cli@${latest} upgrade ${args}`, {
      stdio: "inherit",
      env: { ...process.env, WP_REACT_CLI_LATEST: "1" },
    });
  } catch {
    process.exitCode = 1;
  }
  return true;
};

export const upgrade = ({ dryRun = false } = {}) => {
  const root = process.cwd();
  const at = (file) => path.join(root, file);
  const fail = (message) => {
    console.error(chalk.red(message));
    process.exitCode = 1;
  };

  if (!fs.existsSync(at("package.json")) || !fs.existsSync(at(WEBPACK_FILES[0]))) {
    return fail("This is not a wp-react-cli project. Run the command inside your project folder.");
  }
  if (runLatest(dryRun ? "--dry-run" : "")) return;
  if (!isSupportedNode()) {
    return fail(`Node.js 22.18+ (22.x) or 24.11+ is required. You have ${process.versions.node}.`);
  }

  const template = fs.readJsonSync(path.join(TEMPLATE_DIR, "package.json"));
  const original = fs.readFileSync(at("package.json"), "utf8");
  const project = JSON.parse(original);

  // 1. Dependencies: raise old ones, add new ones, leave everything else alone
  const packages = [];
  for (const type of ["dependencies", "devDependencies"]) {
    for (const [name, next] of Object.entries(template[type])) {
      const section = ["dependencies", "devDependencies"].find((s) => project[s]?.[name]);
      const current = section && project[section][name];
      if (current && !isOlder(current, next)) continue;
      (project[section ?? type] ??= {})[name] = next;
      packages.push(`${name} ${current ?? "(new)"} -> ${next}`);
    }
  }
  if (template.allowScripts) {
    const kept = Object.entries(project.allowScripts ?? {}).filter(
      ([key]) => !Object.keys(template.allowScripts).some((n) => key === n || key.startsWith(`${n}@`))
    );
    project.allowScripts = { ...Object.fromEntries(kept), ...template.allowScripts };
  }

  // 2. Config files: replace untouched ones, never overwrite edited ones
  const latest = Object.fromEntries(CONFIG_FILES.map((f) => [f, hash(templateContent(f, root))]));
  const recorded = project.wpReactCli?.files ?? {};
  const writes = []; // [template file, project file]
  const replaced = [];
  const edited = [];
  for (const group of CONFIG_GROUPS) {
    const changed = group.filter((f) => !fs.existsSync(at(f)) || hashFile(at(f)) !== latest[f]);
    const untouched = changed.every((f) => {
      if (!fs.existsSync(at(f))) return true;
      const current = hashFile(at(f));
      return current === recorded[f] || LEGACY_HASHES.has(current);
    });
    for (const f of changed) {
      // An edited file whose template has not changed since needs no attention
      if (!untouched && recorded[f] === latest[f]) continue;
      writes.push([f, untouched ? f : `${f}.new`]);
      (untouched ? replaced : edited).push(f);
    }
  }
  if (!fs.existsSync(at(".gitignore"))) {
    writes.push(["gitignore", ".gitignore"]);
    replaced.push(".gitignore");
  }
  if (!fs.existsSync(at("src/types.d.ts"))) {
    writes.push(["src/types.d.ts", "src/types.d.ts"]);
    replaced.push("src/types.d.ts");
  }

  const list = (title, items) =>
    items.length && console.log(`${chalk.blue(title)}\n${items.map((i) => `  ${i}`).join("\n")}`);

  if (!packages.length && !writes.length) {
    console.log(chalk.green("Already up to date."));
    const pending = CONFIG_FILES.filter((f) => fs.existsSync(at(`${f}.new`)));
    list("Still to merge:", pending.map((f) => `${f}.new`));
    return;
  }
  list("Packages:", packages);
  list("Config files to update:", replaced);
  list("Config files you edited (kept, new version saved next to them as .new):", edited);
  if (dryRun) {
    console.log(chalk.yellow("Dry run: nothing was changed."));
    return;
  }

  // 3. Apply, and put everything back if the install fails
  const backup = new Map();
  for (const file of ["package.json", "package-lock.json", ...writes.map(([, to]) => to)]) {
    backup.set(file, fs.existsSync(at(file)) ? fs.readFileSync(at(file)) : null);
  }
  try {
    stampProject(project, latest);
    const eol = original.includes("\r\n") ? "\r\n" : "\n";
    fs.writeFileSync(at("package.json"), `${JSON.stringify(project, null, 2)}\n`.replace(/\n/g, eol));
    for (const [from, to] of writes) fs.outputFileSync(at(to), templateContent(from, root));
    console.log(chalk.blue("Installing dependencies..."));
    execSync("npm install", { cwd: root, stdio: "inherit" });
  } catch (error) {
    for (const [file, content] of backup) {
      if (content === null) fs.removeSync(at(file));
      else fs.writeFileSync(at(file), content);
    }
    return fail(
      `Upgrade failed: ${error.message}\nYour files were restored. Run \`npm install\` to restore node_modules.`
    );
  }

  console.log(chalk.green(`Upgraded to the wp-react-cli ${CLI_VERSION} template.`));
  if (edited.length) {
    console.log(
      chalk.yellow("Merge the .new files into your own configs, then delete them. The build may fail until you do.")
    );
  }
  console.log("Check it with " + chalk.green("`npm run build`") + ".");
};
