import { build } from "esbuild"
import {
  mkdirSync,
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import { join, resolve } from "node:path"
const dir = resolve(process.argv[2] || "portable")
mkdirSync(dir, { recursive: true })
const buildInfo = await build({
  entryPoints: ["server.ts"],
  outfile: join(dir, "game.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  minify: true,
  metafile: true,
  external: ["bufferutil", "utf-8-validate"],
  banner: {
    js: "import {createRequire} from 'node:module'; import {fileURLToPath} from 'node:url'; import {dirname} from 'node:path'; const require=createRequire(import.meta.url),__filename=fileURLToPath(import.meta.url),__dirname=dirname(__filename);",
  },
})
for (const file of ["seed", "out"]) if (existsSync(file)) cpSync(file, join(dir, file), { recursive: true })
for (const file of ["Play On Call.cmd", "Stop On Call.cmd", "launcher.mjs", "README.md"])
  if (existsSync(file)) copyFileSync(file, join(dir, file))
const folders = new Set(
  Object.keys(buildInfo.metafile.inputs)
    .filter((f) => f.includes("node_modules/"))
    .map((f) => {
      const p = f.split("/")
      return p.slice(0, p[1].startsWith("@") ? 3 : 2).join("/")
    }),
)
for (const d of [
  "react",
  "react-dom",
  "three",
  "next",
  "lucide-react",
  "@fontsource-variable/inter",
  "@fontsource-variable/jetbrains-mono",
  "@fontsource/space-grotesk",
])
  folders.add("node_modules/" + d)

// The server metafile does not see the editor bundled into the browser app.
// Follow the installed lockfile graph, including nested versions when present.
const { packages } = JSON.parse(readFileSync("package-lock.json", "utf8"))
const editorFolders = new Set()
function addEditorNotices(folder) {
  if (editorFolders.has(folder)) return
  editorFolders.add(folder)
  folders.add(folder)
  for (const dep of Object.keys(packages[folder].dependencies || {})) {
    let parent = folder
    for (;;) {
      const candidate = (parent ? parent + "/" : "") + "node_modules/" + dep
      if (packages[candidate]) {
        addEditorNotices(candidate)
        break
      }
      if (!parent) throw Error("Missing locked editor dependency " + dep)
      parent = parent.slice(0, parent.lastIndexOf("node_modules/")).replace(/\/$/, "")
    }
  }
}
for (const dep of Object.keys(packages[""].dependencies))
  if (/^(peerjs$|codemirror$|@codemirror\/|@lezer\/)/.test(dep)) addEditorNotices("node_modules/" + dep)
let notices = ""
for (const folder of folders) {
  if (existsSync(folder)) {
    const license = readdirSync(folder).find((f) => /^licen[cs]e(\.txt|\.md)?$/i.test(f))
    if (license) {
      notices += folder + "\n\n" + readFileSync(join(folder, license), "utf8") + "\n\n"
      continue
    }
  }
  if (editorFolders.has(folder)) throw Error("Missing editor license in " + folder)
}
writeFileSync(join(dir, "THIRD-PARTY.txt"), notices)
