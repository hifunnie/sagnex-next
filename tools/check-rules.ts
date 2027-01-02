import { globSync, readFileSync } from "node:fs";
import path from "node:path";

/** 核对：已经做完的阶段里，每条规则都要有名称带着它编号的测试；编号不能重复。 */

/** 每做完一个阶段，把它加进来。 */
const DONE_STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

/** “样-1 到 样-7” 展开成每一个编号。 */
function idsIn(text: string): string[] {
  const ids: string[] = [];
  const rest = text.replace(/([\u4e00-\u9fff]+)-(\d+) 到 \1-(\d+)/g, (_, name: string, from: string, to: string) => {
    for (let n = Number(from); n <= Number(to); n += 1) ids.push(`${name}-${n}`);
    return "";
  });
  return [...ids, ...Array.from(rest.matchAll(/[\u4e00-\u9fff]+-\d+/g), (match) => match[0])];
}

const table = read("docs/03-开发计划.md").split("### 每条规则排在哪个阶段")[1]?.split("\n## ")[0] ?? "";
/** 第一份文档里写明的全部编号：表格的第一格，以及“总-1”“流-0”这样单独写的。 */
const firstDoc = Array.from(
  read("docs/01-实体和操作.md").matchAll(/^(?:\| |- |\*\*)([\u4e00-\u9fff]+-\d+)(?= \||\u3000)/gm),
  (match) => match[1] ?? "",
);
/** 开发计划把第一份文档的全部规则排在这个阶段。 */
const RULES_STAGE = 2;

const wanted = Array.from(table.matchAll(/^\| (\d+) \| (.+) \|$/gm))
  .filter((row) => DONE_STAGES.includes(Number(row[1])))
  .flatMap((row) => (Number(row[1]) === RULES_STAGE ? firstDoc : idsIn(row[2] ?? "")));

const titles = globSync(["packages/*/src/**/*.test.ts", "e2e/**/*.test.ts"], { cwd: ROOT })
  .flatMap((file) => Array.from(read(file).matchAll(/\b(?:it|test|describe)(?:\.each\(.*\))?\(\s*["'`](.+?)["'`],/g), (match) => match[1] ?? ""));
const covered = new Set(titles.flatMap((title) => title.match(/[\u4e00-\u9fff]+-\d+/g) ?? []));

/** 同一份文档里，一个编号只能说一件事。 */
const repeated = globSync("docs/*.md", { cwd: ROOT }).flatMap((file) => {
  const ids = Array.from(read(file).matchAll(/^\| ([\u4e00-\u9fff]+-\d+) \|/gm), (match) => match[1] ?? "");
  return ids.filter((id, at) => ids.indexOf(id) !== at);
});
if (repeated.length > 0) {
  console.error(`这些编号用了两次：${repeated.join("、")}`);
  process.exit(1);
}

const missing = wanted.filter((id) => !covered.has(id));
if (firstDoc.length === 0 || wanted.length === 0 || missing.length > 0) {
  console.error(firstDoc.length === 0 || wanted.length === 0 ? "没有从文档里读到规则编号。" : `这些规则还没有测试：${missing.join("、")}`);
  process.exit(1);
}
console.log(`已核对 ${wanted.length} 条规则，都有对应的测试。`);
