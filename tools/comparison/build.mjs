import JSZip from "jszip";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadTopicLanguages } from "../../shared/topic-language-contract.mjs";
import { sha256Bytes } from "../../shared/topic-delivery.mjs";
import { topicLanguageBuildProof } from "../../scripts/topic-language-build-proof.mjs";
import { RELEASE_TOPIC_COPY, applyReleaseTopicCopy } from "../../src/topics/releaseTopicCopy.js";

const base = new URL("./", import.meta.url);
const root = new URL("../../", base);
const decks = new URL("public/decks/", root);
const manifestFile = new URL("topic.json", base);
const manifest = applyReleaseTopicCopy(JSON.parse(await readFile(manifestFile, "utf8")));
const contract = manifest.languageContract;
const coreName = `${manifest.meta.id}_v${manifest.meta.version}.zip`;
const zipOptions = { date: new Date("1980-01-01T00:00:00Z"), createFolders: false };
const encode = (zip) => zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
const readSource = (path) => readFile(new URL(path, base));
const writeJson = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + "\n");

const languages = {};
const packages = [];
for (const [language, descriptor] of Object.entries(contract.packages)) {
  const zip = new JSZip();
  zip.file(descriptor.file, await readSource(descriptor.file), zipOptions);
  const bytes = await encode(zip);
  const path = `languages/${manifest.meta.id}/${language}_v${descriptor.version}.zip`;
  descriptor.download = { url: `./decks/${path}`, bytes: bytes.length, sha256: await sha256Bytes(bytes) };
  const { packageId, version, modeIds, audio } = descriptor;
  languages[language] = { ...descriptor.download, language, packageId, version, modeIds, audio };
  packages.push({ output: new URL(path, decks), bytes });
}

contract.delivery.coreUrl = `./decks/${coreName}`;
manifest.meta.copyHash = createHash("sha256").update(JSON.stringify(RELEASE_TOPIC_COPY.comparison)).digest("hex").slice(0, 16);
const topic = await loadTopicLanguages(manifest, async (path) => (await readSource(path)).toString("utf8"));

execFileSync("npm", ["run", "build:renderer"], {
  cwd: fileURLToPath(root),
  env: { ...process.env, RENDERER: manifest.meta.renderer },
  stdio: "inherit",
});

const core = new JSZip();
const manifestJson = JSON.stringify(manifest, null, 2) + "\n";
core.file("topic.json", manifestJson, zipOptions);
const proof = await topicLanguageBuildProof(fileURLToPath(root), manifest.meta.renderer);
core.file("language-build.json", JSON.stringify(proof), zipOptions);
for (const path of ["media/avatar.svg", ...Object.values(contract.ui)]) {
  core.file(path, await readSource(path), zipOptions);
}
for (const [path, source] of [["renderer", "dist/renderer"], ["mirocard2.css", "dist/mirocard2.css"]]) {
  core.file(path, await readSource(source), zipOptions);
}
// These pictures have no text and are shared by all lesson languages.
for (const dir of ["media/scenes", "media/enough"]) {
  for (const name of (await readdir(new URL(`${dir}/`, base))).sort()) {
    const path = `${dir}/${name}`;
    core.file(path, await readSource(path), zipOptions);
  }
}
const bytes = await encode(core);
const catalogPath = new URL("catalog.json", decks);
const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
const entry = catalog.decks.find(({ id }) => id === manifest.meta.id);
Object.assign(entry, {
  version: manifest.meta.version,
  title: topic.meta.title,
  description: topic.meta.description,
  url: contract.delivery.coreUrl,
  materialLanguages: Object.keys(languages),
  languageDownload: {
    schemaVersion: 1,
    core: { url: contract.delivery.coreUrl, version: manifest.meta.version, bytes: bytes.length, sha256: await sha256Bytes(bytes) },
    languages,
  },
});
for (const { output, bytes: languageBytes } of packages) {
  await mkdir(new URL("./", output), { recursive: true });
  await writeFile(output, languageBytes);
}
await writeFile(manifestFile, manifestJson);
await writeFile(new URL(coreName, decks), bytes);
await writeFile(new URL("comparison.zip", base), bytes);
await writeJson(catalogPath, catalog);
console.log(`Built ${coreName} and ${Object.keys(languages).length} independent language archives`);
