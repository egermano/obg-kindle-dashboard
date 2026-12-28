import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { targets } from "./setup.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
async function publish(service) {
  if (!["state", "web"].includes(service) || process.argv.length !== 3)
    throw Error("Uso: pnpm run deploy state ou pnpm run deploy web");
  const { name, domain } = read("azion-target.json");
  const [state, web] = targets(name, domain);
  const target = service === "state" ? state : web;
  const metadata = dir => read(`${dir}/azion/azion.json`);
  for (const item of [state, web]) {
    const link = metadata(item.dir);
    const { default: config } = await import(pathToFileURL(resolve(item.dir, "azion.config.mjs")));
    if (link.name !== item.name || link.preset !== item.preset ||
        config.functions[0].name !== item.name || config.workloads[0].name !== item.name ||
        JSON.stringify(config.workloads[0].domains ?? []) !== JSON.stringify(item.domain ? [item.domain] : []) ||
        (link["not-first-run"] && (link.function[0]?.name !== item.name || link.workloads.name !== item.name)))
      throw Error(`Vínculo incompatível em ${item.dir}. Revise os arquivos da instalação.`);
  }
  if (target === web && !metadata(state.dir).workloads?.url)
    throw Error("Publique State e configure OBG_KD_DO_URL antes de publicar Web.");
  execFileSync("azion", ["deploy", "--local"], { cwd: target.dir, stdio: "inherit" });
  const url = target.domain ? `https://${target.domain}` : metadata(target.dir).workloads?.url;
  if (!url) throw Error("Confira a origem HTTPS da Workload no console da Azion.");
  console.log(`Configure no runtime: ${target === state ? "OBG_KD_DO_URL" : "OBG_KD_PUBLIC_ORIGIN"}=${url}`);
}
publish(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
