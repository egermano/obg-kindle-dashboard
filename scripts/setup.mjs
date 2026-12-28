import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, rmSync, mkdtempSync, copyFileSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const upstream = "obg-kindle-dashboard";
const services = [
  ["apps/durable", "-state", "typescript"],
  ["apps/web", "", "opennextjs"],
];

export function targets(name, domain = "") {
  if (!/^[a-z][a-z0-9-]{1,29}[a-z0-9]$/.test(name) || name === upstream)
    throw Error("Escolha outro nome: 3 a 31 caracteres, letras minúsculas, números e hífens.");
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (domain && (!domain.includes(".") || domain.length > 253 || !domain.split(".").every(part => label.test(part))))
    throw Error("Informe apenas o domínio Web, sem protocolo, porta ou caminho.");
  return services.map(([dir, suffix, preset]) => ({ dir, name: name + suffix, preset, domain: suffix ? "" : domain }));
}

function prepare({ dir, name, preset, domain }) {
  const config = `${dir}/azion.config.mjs`;
  const metadata = `${dir}/azion/azion.json`;
  execFileSync("git", ["diff", "--quiet", "HEAD", "--", config, metadata]);
  const old = JSON.parse(readFileSync(metadata, "utf8"));
  const original = upstream + (preset === "typescript" ? "-state" : "");
  if (old.name !== original) throw Error(`Projeto já personalizado em ${dir}.`);
  let source = readFileSync(config, "utf8");
  if (!source.includes(`'${original}'`)) throw Error(`Configuração inesperada em ${dir}.`);
  if (preset === "opennextjs") {
    const domains = /domains:\s*\[[^\]]*\]/;
    if (!domains.test(source)) throw Error("Workload Web não encontrado.");
    source = source.replace(domains, `domains: ${domain ? `['${domain}']` : "[]"}`);
    source = source.replace(/prefix: '\d+'/g, "prefix: ''");
  }
  source = source.replaceAll(`'${original}'`, `'${name}'`);
  // O link acontece fora dos diretórios de publicação. Só gravamos após os dois links.
  const temp = mkdtempSync(resolve(dir, ".setup-"));
  try {
    copyFileSync(`${dir}/package.json`, `${temp}/package.json`);
    symlinkSync(resolve(dir, "node_modules"), `${temp}/node_modules`, "junction");
    writeFileSync(`${temp}/azion.config.mjs`, source);
    execFileSync("azion", ["link", "--name", name, "--preset", preset, "--package-manager", "pnpm", "--auto"],
      { cwd: temp, stdio: "inherit" });
    const json = readFileSync(`${temp}/azion/azion.json`, "utf8");
    const link = JSON.parse(json);
    if (link.name !== name || link.preset !== preset || link.application.id !== 0 ||
        link["not-first-run"] || link.function.length || link.workloads?.id || link.workloads?.url)
      throw Error(`Vínculo inesperado em ${dir}.`);
    return [[config, source], [metadata, json]];
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function setup([name, domain, ...extra]) {
  if (!name || extra.length) throw Error("Uso em clone novo: pnpm run setup nome-do-painel [domínio-web]");
  if (existsSync(".env.setup.local") || existsSync("azion-target.json"))
    throw Error("Instalação existente. Preserve os vínculos e as chaves.");
  const changes = targets(name, domain).flatMap(prepare);
  const secret = () => randomBytes(32).toString("hex");
  writeFileSync(".env.setup.local", `OBG_KD_API_KEY=${secret()}\nOBG_KD_DO_API_KEY=${secret()}\nOBG_KD_DASHBOARD_ID=default\nOBG_KD_STATE=durable-object:DashboardObject\n`,
    { mode: 0o600, flag: "wx" });
  for (const [path, contents] of changes) writeFileSync(path, contents);
  writeFileSync("azion-target.json", JSON.stringify({ name, domain: domain ?? "" }, null, 2) + "\n", { flag: "wx" });
  console.log("Configure os valores de .env.setup.local no runtime da Azion. Depois: pnpm run deploy state");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { setup(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
