// Usage from work/relay: node make-guest.mjs "../guest-test/Join On Call.html"
// The page is a browser client only. All build outputs stay in memory until the
// single HTML file, with its dependencies and license texts, is ready.
import { build } from "esbuild"
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = dirname(fileURLToPath(import.meta.url))
const destination = process.argv[2]
if (!destination || !/\.html?$/i.test(destination) || process.argv.length !== 3) {
  throw Error("Provide one HTML output path for the On Call guest client.")
}
const output = resolve(destination)

// The normal layout supplies the fonts and base styles as side effects. There
// is no Next runtime in a file URL, so mount the same Home component directly.
const entry = [
  'import "./app/layout.tsx"',
  'import { createElement } from "react"',
  'import { createRoot } from "react-dom/client"',
  'import Home from "./app/page.tsx"',
  'createRoot(document.getElementById("on-call")).render(createElement(Home))',
].join("\n")

const shim = [
  'import { createElement, lazy, Suspense } from "react"',
  "export default function dynamic(load, options = {}) {",
  "  const Component = lazy(async () => {",
  "    const value = await load()",
  "    return { default: value.default ?? value }",
  "  })",
  "  return function Deferred(props) {",
  "    const fallback = options.loading ? createElement(options.loading) : null",
  "    return createElement(Suspense, {fallback}, createElement(Component, props))",
  "  }",
  "}",
].join("\n")

const [bundle, icon] = await Promise.all([
  build({
    absWorkingDir: root,
    stdin: { contents: entry, resolveDir: root, sourcefile: "guest-entry.js" },
    outfile: "guest.js",
    platform: "browser",
    target: "es2022",
    format: "iife",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_GUEST_ONLY": '"yes"' },
    bundle: true,
    write: false,
    minify: true,
    metafile: true,
    charset: "utf8",
    legalComments: "inline",
    supported: { "inline-script": true, "inline-style": true },
    loader: { ".woff2": "dataurl", ".woff": "dataurl", ".svg": "dataurl" },
    plugins: [
      {
        name: "guest-file",
        setup(builder) {
          builder.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: "dynamic", namespace: "guest" }))
          builder.onLoad({ filter: /.*/, namespace: "guest" }, () => ({ contents: shim, resolveDir: root }))
          builder.onResolve({ filter: /^\/coast\.svg$/ }, () => ({ path: join(root, "public", "coast.svg") }))
        },
      },
    ],
  }),
  readFile(join(root, "public", "relay.svg")),
])

const js = bundle.outputFiles.find((f) => f.path.endsWith(".js"))?.text
const css = bundle.outputFiles.find((f) => f.path.endsWith(".css"))?.text
const external = Object.values(bundle.metafile.outputs)
  .flatMap((file) => file.imports)
  .filter((item) => !item.path.startsWith("data:"))
if (!js || !css || bundle.outputFiles.length !== 2 || external.length) {
  throw Error(
    "Expected a single self-contained script and stylesheet. Outputs: " +
      Object.keys(bundle.metafile.outputs).join(", ") +
      ". Unbundled imports: " +
      external.map((item) => item.path.slice(0, 100)).join(", "),
  )
}
if (/<\/script\b/i.test(js) || /<\/style\b/i.test(css)) throw Error("Unsafe inline closing tag in bundle.")
if (
  !css.includes("@font-face") ||
  !css.includes("data:image/svg+xml") ||
  /url\(\s*['"]?(?!data:|#)[a-z/\.]/i.test(css)
) {
  throw Error("The guest stylesheet must embed every font and image.")
}

// Use actual browser bundle inputs. This includes nested package versions and
// transitive editor and networking libraries, without bundling server notices.
const folders = new Set()
for (const file of Object.values(bundle.metafile.outputs)) {
  for (const [name, part] of Object.entries(file.inputs)) {
    if (!part.bytesInOutput) continue
    const path = name.replaceAll("\\", "/")
    const at = path.lastIndexOf("node_modules/")
    if (at < 0) continue
    const head = path.slice(0, at + "node_modules/".length)
    const rest = path.slice(head.length).split("/")
    folders.add(head + rest.slice(0, rest[0].startsWith("@") ? 2 : 1).join("/"))
  }
}
const notices = await Promise.all(
  [...folders].sort().map(async (folder) => {
    const dir = join(root, folder)
    const [files, pkg] = await Promise.all([
      readdir(dir),
      readFile(join(dir, "package.json"), "utf8").then(JSON.parse),
    ])
    const names = files.filter((name) => /^(?:licen[cs]e|notice|ofl)(?:\.(?:txt|md))?$/i.test(name)).sort()
    if (!names.length) throw Error("Missing license file for " + pkg.name)
    const texts = await Promise.all(names.map((name) => readFile(join(dir, name), "utf8")))
    return [pkg.name + " " + pkg.version, ...texts.map((t) => t.trim())].join("\n\n")
  }),
)
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const html = [
  '<!doctype html><html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  "<title>Join On Call · Multiplayer guest</title>",
  '<link rel="icon" href="data:image/svg+xml;base64,' + icon.toString("base64") + '">',
  "<style>" + css + "</style>",
  "<style>#third-party-licenses{display:none}#third-party-licenses:target{display:block;position:fixed;inset:0;z-index:2147483647;overflow:auto;background:white;color:#162533;padding:32px}#third-party-licenses pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>",
  '</head><body><div id="on-call"></div>',
  "<noscript>Turn on JavaScript in a current browser to join an On Call room.</noscript>",
  '<section id="third-party-licenses"><a href="#">Back to On Call</a><h1>Third-party licenses</h1><pre>' +
    escape(notices.join("\n\n\n")) +
    "</pre></section>",
  "<script>" + js + "</script>",
  "</body></html>",
].join("\n")
await mkdir(dirname(output), { recursive: true })
await writeFile(output, html, "utf8")
console.log(
  "Guest client",
  output,
  "·",
  Buffer.byteLength(html),
  "bytes ·",
  notices.length,
  "package notices",
)
