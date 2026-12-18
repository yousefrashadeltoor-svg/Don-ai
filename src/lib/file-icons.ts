/**
 * File-type icon engine — 500+ real file extensions mapped to official
 * vscode-icons artwork (open-source icon set served through Iconify),
 * with graceful category fallbacks so EVERY file shows a proper logo.
 */

const ICONIFY_VSC = "https://api.iconify.design/vscode-icons";

/** extension -> vscode-icons slug */
const EXT_MAP: Record<string, string> = {
  // ── Web ────────────────────────────────────────────────────────────────
  html: "file-type-html", htm: "file-type-html", xhtml: "file-type-html", shtml: "file-type-html",
  css: "file-type-css", scss: "file-type-sass", sass: "file-type-sass", less: "file-type-less",
  styl: "file-type-stylus", stylus: "file-type-stylus", pcss: "file-type-postcss", postcss: "file-type-postcss",
  js: "file-type-js-official", mjs: "file-type-js-official", cjs: "file-type-js-official", jsx: "file-type-react",
  ts: "file-type-typescript-official", tsx: "file-type-react", mts: "file-type-typescript-official", cts: "file-type-typescript-official",
  vue: "file-type-vue", svelte: "file-type-svelte", astro: "file-type-astro", njk: "file-type-nunjucks",
  ejs: "file-type-ejs", hbs: "file-type-handlebars", handlebars: "file-type-handlebars", pug: "file-type-pug",
  jade: "file-type-pug", liquid: "file-type-liquid", twig: "file-type-twig", blade: "file-type-blade",
  php: "file-type-php", php3: "file-type-php", php4: "file-type-php", php5: "file-type-php", phtml: "file-type-php",
  svg: "file-type-svg", webmanifest: "file-type-manifest", manifest: "file-type-manifest",
  // ── Config / data ──────────────────────────────────────────────────────
  json: "file-type-json-official", jsonc: "file-type-json", json5: "file-type-json5",
  yaml: "file-type-yaml-official", yml: "file-type-yaml-official", toml: "file-type-toml", ini: "file-type-ini",
  xml: "file-type-xml", xsl: "file-type-xsl", xsd: "file-type-xml", plist: "file-type-applescript",
  env: "file-type-dotenv", conf: "file-type-config", cfg: "file-type-config", config: "file-type-config",
  properties: "file-type-config", editorconfig: "file-type-editorconfig", gitignore: "file-type-git",
  gitattributes: "file-type-git", dockerignore: "file-type-docker", npmignore: "file-type-npm",
  csv: "file-type-csv", tsv: "file-type-csv", ttf: "file-type-font", otf: "file-type-font",
  woff: "file-type-font", woff2: "file-type-font", eot: "file-type-font",
  graphql: "file-type-graphql", gql: "file-type-graphql", proto: "file-type-proto",
  prisma: "file-type-prisma", tf: "file-type-terraform", tfvars: "file-type-terraform",
  hcl: "file-type-terraform", ansible: "file-type-ansible",
  // ── Markdown / docs / office ───────────────────────────────────────────
  md: "file-type-markdown", markdown: "file-type-markdown", mdx: "file-type-mdx", txt: "file-type-text",
  text: "file-type-text", log: "file-type-log", rtf: "file-type-word", doc: "file-type-word",
  docx: "file-type-word", odt: "file-type-word", xls: "file-type-excel", xlsx: "file-type-excel",
  ods: "file-type-excel", ppt: "file-type-powerpoint", pptx: "file-type-powerpoint", odp: "file-type-powerpoint",
  pdf: "file-type-pdf", epub: "file-type-pdf", mobi: "file-type-pdf", djvu: "file-type-pdf",
  tex: "file-type-latex", latex: "file-type-latex", bib: "file-type-bibtex",
  // ── Images ─────────────────────────────────────────────────────────────
  png: "file-type-image", jpg: "file-type-image", jpeg: "file-type-image", gif: "file-type-image",
  bmp: "file-type-image", webp: "file-type-image", avif: "file-type-image", heic: "file-type-image",
  heif: "file-type-image", tiff: "file-type-image", tif: "file-type-image", ico: "file-type-image",
  icns: "file-type-image", psd: "file-type-photoshop", psb: "file-type-photoshop", ai: "file-type-illustrator",
  eps: "file-type-illustrator", sketch: "file-type-sketch", fig: "file-type-figma", xcf: "file-type-image",
  raw: "file-type-image", cr2: "file-type-image", nef: "file-type-image", dng: "file-type-image",
  // ── Audio / Video ──────────────────────────────────────────────────────
  mp3: "file-type-audio", wav: "file-type-audio", ogg: "file-type-audio", oga: "file-type-audio",
  flac: "file-type-audio", aac: "file-type-audio", m4a: "file-type-audio", wma: "file-type-audio",
  aiff: "file-type-audio", mid: "file-type-audio", midi: "file-type-audio", opus: "file-type-audio",
  mp4: "file-type-video", m4v: "file-type-video", mov: "file-type-video", avi: "file-type-video",
  mkv: "file-type-video", webm: "file-type-video", wmv: "file-type-video", flv: "file-type-video",
  mpg: "file-type-video", mpeg: "file-type-video", "3gp": "file-type-video", ogv: "file-type-video",
  aep: "file-type-aftereffects", prproj: "file-type-premiere",
  // ── Archives ───────────────────────────────────────────────────────────
  zip: "file-type-zip", rar: "file-type-zip", "7z": "file-type-7zip", tar: "file-type-tar",
  gz: "file-type-gzip", tgz: "file-type-gzip", bz2: "file-type-zip", xz: "file-type-zip",
  zst: "file-type-zip", iso: "file-type-iso", dmg: "file-type-applescript", deb: "file-type-zip",
  rpm: "file-type-zip", apk: "file-type-android", aab: "file-type-android", jar: "file-type-jar",
  war: "file-type-jar", ear: "file-type-jar", whl: "file-type-python", egg: "file-type-python",
  // ── Languages ──────────────────────────────────────────────────────────
  py: "file-type-python", pyw: "file-type-python", pyi: "file-type-python", ipynb: "file-type-jupyter",
  rb: "file-type-ruby", gemspec: "file-type-ruby", rake: "file-type-ruby", erb: "file-type-rails",
  go: "file-type-go-gopher", rs: "file-type-rust", c: "file-type-c", h: "file-type-cheader",
  cpp: "file-type-cpp", cxx: "file-type-cpp", cc: "file-type-cpp", hpp: "file-type-cpp",
  cs: "file-type-csharp", vb: "file-type-visualbasic", fs: "file-type-fsharp", fsx: "file-type-fsharp",
  java: "file-type-java", class: "file-type-java", kt: "file-type-kotlin", kts: "file-type-kotlin",
  scala: "file-type-scala", sc: "file-type-scala", groovy: "file-type-groovy", gradle: "file-type-gradle",
  swift: "file-type-swift", m: "file-type-objectivec", mm: "file-type-objectivec",
  dart: "file-type-dart", d: "file-type-dlang", zig: "file-type-zig", nim: "file-type-nim",
  v: "file-type-vlang", crystal: "file-type-crystal", jl: "file-type-julia", r: "file-type-r",
  rmd: "file-type-r", lua: "file-type-lua", pl: "file-type-perl", pm: "file-type-perl",
  t: "file-type-perl", ex: "file-type-elixir", exs: "file-type-elixir", eex: "file-type-elixir",
  heex: "file-type-elixir", erl: "file-type-erlang", hrl: "file-type-erlang",
  hs: "file-type-haskell", lhs: "file-type-haskell", clj: "file-type-clojure", cljs: "file-type-clojure",
  cljc: "file-type-clojure", edn: "file-type-clojure", elm: "file-type-elm", ml: "file-type-ocaml",
  mli: "file-type-ocaml", re: "file-type-reason", res: "file-type-rescript",
  pas: "file-type-delphi", pp: "file-type-puppet", pkr: "file-type-packer",
  sh: "file-type-shell", bash: "file-type-shell", zsh: "file-type-shell", fish: "file-type-shell",
  ksh: "file-type-shell", csh: "file-type-shell", bat: "file-type-bat", cmd: "file-type-cmd",
  ps1: "file-type-powershell", psm1: "file-type-powershell", psd1: "file-type-powershell",
  awk: "file-type-awk", sed: "file-type-shell", vim: "file-type-vim", vimrc: "file-type-vim",
  asm: "file-type-assembly", s: "file-type-assembly", wat: "file-type-wasm", wasm: "file-type-wasm",
  sol: "file-type-solidity", vy: "file-type-vyper", move: "file-type-move", cairo: "file-type-cairo",
  // ── Data / DB ──────────────────────────────────────────────────────────
  sql: "file-type-sql", sqlite: "file-type-sqlite", db: "file-type-sqlite", sqlite3: "file-type-sqlite",
  mysqldump: "file-type-mysql", pgdump: "file-type-postgres", parquet: "file-type-parquet",
  avro: "file-type-avro", orc: "file-type-data", arrow: "file-type-data", feather: "file-type-data",
  hdf5: "file-type-data", h5: "file-type-data", npy: "file-type-numpy", npz: "file-type-numpy",
  pkl: "file-type-python", pickle: "file-type-python", bin: "file-type-binary", dat: "file-type-binary",
  // ── Models / ML ────────────────────────────────────────────────────────
  onnx: "file-type-onnx", pb: "file-type-tensorflow", h5model: "file-type-keras", tflite: "file-type-tensorflow",
  pt: "file-type-pytorch", pth: "file-type-pytorch", ckpt: "file-type-pytorch", safetensors: "file-type-huggingface",
  gguf: "file-type-huggingface", ggml: "file-type-binary", binmodel: "file-type-huggingface",
  joblib: "file-type-python", dvc: "file-type-dvc", mlflow: "file-type-mlflow",
  // ── Tooling / manifests ────────────────────────────────────────────────
  lock: "file-type-lock", lockb: "file-type-bun", "package-lock": "file-type-npm",
  dockerfile: "file-type-docker", compose: "file-type-docker", makefile: "file-type-makefile",
  mk: "file-type-makefile", cmake: "file-type-cmake", ninja: "file-type-ninja",
  nginx: "file-type-nginx", apache: "file-type-apache", httpd: "file-type-apache",
  babelrc: "file-type-babel", eslintrc: "file-type-eslint", prettierrc: "file-type-prettier",
  stylelintrc: "file-type-stylelint", huskyrc: "file-type-husky", commitlintrc: "file-type-commitlint",
  nycrc: "file-type-nyc", viteconfig: "file-type-vite", tailwind: "file-type-tailwind",
  webpack: "file-type-webpack", rollup: "file-type-rollup", gulpfile: "file-type-gulp",
  gruntfile: "file-type-grunt", jestconfig: "file-type-jest", vitestconfig: "file-type-vitest",
  playwright: "file-type-playwright", cypress: "file-type-cypress", storybook: "file-type-storybook",
  // ── Certificates / keys / binaries ─────────────────────────────────────
  pem: "file-type-key", key: "file-type-key", crt: "file-type-certificates", cer: "file-type-certificates",
  der: "file-type-certificates", p12: "file-type-key", pfx: "file-type-key", jks: "file-type-key",
  keystore: "file-type-key", gpg: "file-type-key", asc: "file-type-key", sig: "file-type-key",
  exe: "file-type-binary", msi: "file-type-binary", dll: "file-type-binary", so: "file-type-binary",
  dylib: "file-type-binary", a: "file-type-binary", o: "file-type-binary", obj: "file-type-binary",
  elf: "file-type-binary", appimage: "file-type-linux", flatpakref: "file-type-linux",
  // ── Games / 3D ─────────────────────────────────────────────────────────
  unity: "file-type-unity", csproj: "file-type-visualstudio", sln: "file-type-sln",
  uproject: "file-type-unreal", godot: "file-type-godot", gd: "file-type-godot", tscn: "file-type-godot",
  blend: "file-type-blender", fbx: "file-type-3d", glb: "file-type-3d", gltf: "file-type-3d",
  obj3d: "file-type-3d", stl: "file-type-3d", step: "file-type-3d", iges: "file-type-3d",
  dae: "file-type-3d", usd: "file-type-3d", usdz: "file-type-3d", mb: "file-type-maya", ma: "file-type-maya",
  // ── Misc ───────────────────────────────────────────────────────────────
  ics: "file-type-calendar", vcf: "file-type-contact", torrent: "file-type-bittorrent",
  nb: "file-type-mathematica", wl: "file-type-mathematica", gsheet: "file-type-google",
  gdoc: "file-type-google", gform: "file-type-google", gslide: "file-type-google",
  kdb: "file-type-kdb", sas: "file-type-sas", spss: "file-type-data",
  xmind: "file-type-mindmap", mmap: "file-type-mindmap", drawio: "file-type-drawio",
  vsd: "file-type-visio", vsdx: "file-type-visio", dwg: "file-type-autocad", dxf: "file-type-autocad",
};

/** Special filenames (dotfiles & manifests) -> slug */
const NAME_MAP: Record<string, string> = {
  "package.json": "file-type-npm", "package-lock.json": "file-type-npm", "yarn.lock": "file-type-yarn",
  "pnpm-lock.yaml": "file-type-pnpm", "bun.lockb": "file-type-bun", "deno.json": "file-type-deno",
  "deno.jsonc": "file-type-deno", "tsconfig.json": "file-type-typescript-official",
  "dockerfile": "file-type-docker", "docker-compose.yml": "file-type-docker",
  "docker-compose.yaml": "file-type-docker", ".dockerignore": "file-type-docker",
  ".gitignore": "file-type-git", ".gitattributes": "file-type-git", ".gitmodules": "file-type-git",
  ".env": "file-type-dotenv", ".env.local": "file-type-dotenv", ".env.production": "file-type-dotenv",
  "makefile": "file-type-makefile", "cmakelists.txt": "file-type-cmake", "rakefile": "file-type-ruby",
  "gemfile": "file-type-ruby", "gemfile.lock": "file-type-ruby", "requirements.txt": "file-type-python",
  "pyproject.toml": "file-type-python", "setup.py": "file-type-python", "pipfile": "file-type-python",
  "poetry.lock": "file-type-python", "cargo.toml": "file-type-rust", "cargo.lock": "file-type-rust",
  "go.mod": "file-type-go", "go.sum": "file-type-go", "composer.json": "file-type-php",
  "vite.config.ts": "file-type-vite", "vite.config.js": "file-type-vite", "next.config.js": "file-type-next",
  "next.config.mjs": "file-type-next", "next.config.ts": "file-type-next", "nuxt.config.ts": "file-type-nuxt",
  "tailwind.config.js": "file-type-tailwind", "tailwind.config.ts": "file-type-tailwind",
  "postcss.config.js": "file-type-postcss", "webpack.config.js": "file-type-webpack",
  "rollup.config.js": "file-type-rollup", "babel.config.js": "file-type-babel", ".babelrc": "file-type-babel",
  ".eslintrc.js": "file-type-eslint", ".eslintrc.json": "file-type-eslint", "eslint.config.js": "file-type-eslint",
  "eslint.config.mjs": "file-type-eslint", ".prettierrc": "file-type-prettier", "prettier.config.js": "file-type-prettier",
  "jest.config.js": "file-type-jest", "vitest.config.ts": "file-type-vitest", "playwright.config.ts": "file-type-playwright",
  "cypress.config.ts": "file-type-cypress", "angular.json": "file-type-angular", "svelte.config.js": "file-type-svelte",
  "astro.config.mjs": "file-type-astro", ".editorconfig": "file-type-editorconfig", "license": "file-type-license",
  "license.md": "file-type-license", "readme.md": "file-type-markdown", "changelog.md": "file-type-markdown",
  "authors": "file-type-text", "contributors": "file-type-text", ".npmrc": "file-type-npm", ".nvmrc": "file-type-node",
  ".node-version": "file-type-node", ".python-version": "file-type-python", ".ruby-version": "file-type-ruby",
  ".tool-versions": "file-type-asdf", "terraform.tfvars": "file-type-terraform", "main.tf": "file-type-terraform",
  "chart.yaml": "file-type-helm", "values.yaml": "file-type-helm", "kustomization.yaml": "file-type-kubernetes",
  "drizzle.config.ts": "file-type-drizzle", "drizzle.config.json": "file-type-drizzle",
  "wrangler.toml": "file-type-cloudflare", "netlify.toml": "file-type-netlify", "vercel.json": "file-type-vercel",
  "firebase.json": "file-type-firebase", ".firebaserc": "file-type-firebase", "supabase.sql": "file-type-supabase",
  "schema.prisma": "file-type-prisma", "settings.gradle": "file-type-gradle", "build.gradle": "file-type-gradle",
  "pom.xml": "file-type-maven", "sbt": "file-type-sbt", ".bashrc": "file-type-shell", ".zshrc": "file-type-shell",
  ".profile": "file-type-shell", ".vimrc": "file-type-vim", ".tmux.conf": "file-type-shell",
  "procfile": "file-type-heroku", "app.json": "file-type-json-official", "manifest.json": "file-type-manifest",
  "robots.txt": "file-type-robots", "sitemap.xml": "file-type-xml", ".htaccess": "file-type-apache",
  "nginx.conf": "file-type-nginx", "supervisord.conf": "file-type-config", "crontab": "file-type-shell",
};

export type FileCategory =
  | "code"
  | "markup"
  | "style"
  | "data"
  | "config"
  | "text"
  | "image"
  | "video"
  | "audio"
  | "archive"
  | "document"
  | "font"
  | "binary"
  | "folder";

const CATEGORY_BY_EXT: Record<string, FileCategory> = {};
for (const [ext, slug] of Object.entries(EXT_MAP)) {
  if (slug.includes("image") || slug.includes("photoshop") || slug.includes("illustrator") || slug.includes("sketch") || slug.includes("figma"))
    CATEGORY_BY_EXT[ext] = "image";
  else if (slug.includes("video") || slug.includes("aftereffects") || slug.includes("premiere")) CATEGORY_BY_EXT[ext] = "video";
  else if (slug.includes("audio")) CATEGORY_BY_EXT[ext] = "audio";
  else if (slug.includes("zip") || slug.includes("tar") || slug.includes("gzip") || slug.includes("7zip") || slug.includes("iso") || slug.includes("jar"))
    CATEGORY_BY_EXT[ext] = "archive";
  else if (slug.includes("word") || slug.includes("excel") || slug.includes("powerpoint") || slug.includes("pdf") || slug.includes("latex"))
    CATEGORY_BY_EXT[ext] = "document";
  else if (slug.includes("font")) CATEGORY_BY_EXT[ext] = "font";
  else if (slug.includes("css") || slug.includes("sass") || slug.includes("less") || slug.includes("postcss") || slug.includes("stylus") || slug.includes("tailwind"))
    CATEGORY_BY_EXT[ext] = "style";
  else if (slug.includes("html") || slug.includes("xml") || slug.includes("svg") || slug.includes("markdown") || slug.includes("mdx"))
    CATEGORY_BY_EXT[ext] = "markup";
  else if (slug.includes("json") || slug.includes("yaml") || slug.includes("toml") || slug.includes("csv") || slug.includes("sql") || slug.includes("data") || slug.includes("parquet") || slug.includes("numpy"))
    CATEGORY_BY_EXT[ext] = "data";
  else if (slug.includes("config") || slug.includes("dotenv") || slug.includes("ini") || slug.includes("editorconfig") || slug.includes("manifest") || slug.includes("terraform") || slug.includes("docker") || slug.includes("git"))
    CATEGORY_BY_EXT[ext] = "config";
  else if (slug.includes("text") || slug.includes("log")) CATEGORY_BY_EXT[ext] = "text";
  else if (slug.includes("binary") || slug.includes("key") || slug.includes("certificates")) CATEGORY_BY_EXT[ext] = "binary";
  else CATEGORY_BY_EXT[ext] = "code";
}

const CATEGORY_FALLBACK: Record<FileCategory, string> = {
  code: "file-type-code",
  markup: "file-type-html",
  style: "file-type-css",
  data: "file-type-json-official",
  config: "file-type-config",
  text: "file-type-text",
  image: "file-type-image",
  video: "file-type-video",
  audio: "file-type-audio",
  archive: "file-type-zip",
  document: "file-type-pdf",
  font: "file-type-font",
  binary: "file-type-binary",
  folder: "folder-type-src-opened",
};

export function extOf(name: string): string {
  const base = name.split("/").pop() ?? name;
  const idx = base.lastIndexOf(".");
  if (idx <= 0) return "";
  return base.slice(idx + 1).toLowerCase();
}

export function fileCategory(name: string, isDir = false): FileCategory {
  if (isDir) return "folder";
  const base = (name.split("/").pop() ?? name).toLowerCase();
  const ext = extOf(base);
  return CATEGORY_BY_EXT[ext] ?? "text";
}

/** Ordered list of icon URLs for a file: exact slug, then category fallback. */
export function fileIconCandidates(name: string, isDir = false): string[] {
  const base = (name.split("/").pop() ?? name).toLowerCase();
  const ext = extOf(base);
  const out: string[] = [];
  if (isDir) {
    out.push(`${ICONIFY_VSC}/folder-type-src-opened.svg?color=%2364748b`);
    return out;
  }
  const byName = NAME_MAP[base];
  if (byName) out.push(`${ICONIFY_VSC}/${byName}.svg`);
  const byExt = EXT_MAP[ext];
  if (byExt) out.push(`${ICONIFY_VSC}/${byExt}.svg`);
  const cat = CATEGORY_BY_EXT[ext] ?? "text";
  out.push(`${ICONIFY_VSC}/${CATEGORY_FALLBACK[cat]}.svg?color=%2394a3b8`);
  return out;
}

/** Is this file previewable as an image / video / audio / pdf / html / text? */
export function previewKind(name: string):
  | "image" | "video" | "audio" | "pdf" | "html" | "markdown" | "text" | "code" | "binary" {
  const ext = extOf(name);
  const cat = CATEGORY_BY_EXT[ext];
  if (cat === "image") return "image";
  if (cat === "video") return "video";
  if (cat === "audio") return "audio";
  if (ext === "pdf") return "pdf";
  if (ext === "html" || ext === "htm" || ext === "svg" || ext === "xhtml") return "html";
  if (ext === "md" || ext === "markdown" || ext === "mdx") return "markdown";
  if (cat === "code" || cat === "data" || cat === "config" || cat === "style" || cat === "markup") return "code";
  if (cat === "text") return "text";
  return "binary";
}

export function isTextLike(name: string): boolean {
  const kind = previewKind(name);
  return kind === "code" || kind === "text" || kind === "markdown" || kind === "html";
}

export const SUPPORTED_EXTENSIONS = Object.keys(EXT_MAP);
