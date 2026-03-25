"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LANGUAGES = void 0;
exports.getLanguageByExtension = getLanguageByExtension;
exports.getLanguageByName = getLanguageByName;
exports.LANGUAGES = [
    { name: "TypeScript", extensions: [".ts", ".tsx"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "JavaScript", extensions: [".js", ".jsx", ".mjs", ".cjs"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Python", extensions: [".py", ".pyw"], lineComment: "#", blockCommentStart: '"""', blockCommentEnd: '"""' },
    { name: "Java", extensions: [".java"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "C", extensions: [".c", ".h"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "C++", extensions: [".cpp", ".cc", ".cxx", ".hpp", ".hxx"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "C#", extensions: [".cs"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Go", extensions: [".go"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Rust", extensions: [".rs"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Ruby", extensions: [".rb"], lineComment: "#", blockCommentStart: "=begin", blockCommentEnd: "=end" },
    { name: "PHP", extensions: [".php"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Swift", extensions: [".swift"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Kotlin", extensions: [".kt", ".kts"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Scala", extensions: [".scala"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Dart", extensions: [".dart"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Lua", extensions: [".lua"], lineComment: "--", blockCommentStart: "--[[", blockCommentEnd: "]]" },
    { name: "Perl", extensions: [".pl", ".pm"], lineComment: "#" },
    { name: "R", extensions: [".r", ".R"], lineComment: "#" },
    { name: "Shell", extensions: [".sh", ".bash", ".zsh"], lineComment: "#" },
    { name: "PowerShell", extensions: [".ps1", ".psm1"], lineComment: "#", blockCommentStart: "<#", blockCommentEnd: "#>" },
    { name: "HTML", extensions: [".html", ".htm"], blockCommentStart: "<!--", blockCommentEnd: "-->" },
    { name: "CSS", extensions: [".css"], blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "SCSS", extensions: [".scss", ".sass"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Less", extensions: [".less"], lineComment: "//", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Vue", extensions: [".vue"], lineComment: "//", blockCommentStart: "<!--", blockCommentEnd: "-->" },
    { name: "Svelte", extensions: [".svelte"], lineComment: "//", blockCommentStart: "<!--", blockCommentEnd: "-->" },
    { name: "SQL", extensions: [".sql"], lineComment: "--", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "YAML", extensions: [".yml", ".yaml"], lineComment: "#" },
    { name: "TOML", extensions: [".toml"], lineComment: "#" },
    { name: "JSON", extensions: [".json"] },
    { name: "XML", extensions: [".xml", ".xsl", ".xslt"], blockCommentStart: "<!--", blockCommentEnd: "-->" },
    { name: "Markdown", extensions: [".md", ".mdx"] },
    { name: "Dockerfile", extensions: [".dockerfile"], lineComment: "#" },
    { name: "Makefile", extensions: [".mk"], lineComment: "#" },
    { name: "Terraform", extensions: [".tf", ".tfvars"], lineComment: "#", blockCommentStart: "/*", blockCommentEnd: "*/" },
    { name: "Elixir", extensions: [".ex", ".exs"], lineComment: "#" },
    { name: "Erlang", extensions: [".erl", ".hrl"], lineComment: "%" },
    { name: "Haskell", extensions: [".hs"], lineComment: "--", blockCommentStart: "{-", blockCommentEnd: "-}" },
    { name: "OCaml", extensions: [".ml", ".mli"], blockCommentStart: "(*", blockCommentEnd: "*)" },
    { name: "Zig", extensions: [".zig"], lineComment: "//" },
    { name: "Nim", extensions: [".nim"], lineComment: "#" },
    { name: "V", extensions: [".v"], lineComment: "//" },
    { name: "Assembly", extensions: [".asm", ".s"], lineComment: ";" },
    { name: "Proto", extensions: [".proto"], lineComment: "//" },
    { name: "GraphQL", extensions: [".graphql", ".gql"], lineComment: "#" },
];
const extMap = new Map();
for (const lang of exports.LANGUAGES) {
    for (const ext of lang.extensions) {
        extMap.set(ext, lang);
    }
}
function getLanguageByExtension(ext) {
    return extMap.get(ext.toLowerCase());
}
function getLanguageByName(name) {
    const lower = name.toLowerCase();
    return exports.LANGUAGES.find(l => l.name.toLowerCase() === lower);
}
//# sourceMappingURL=languages.js.map