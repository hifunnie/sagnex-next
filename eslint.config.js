import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import { boundaries } from "./tools/boundaries.js";

const lines = (max) => ["error", { max, skipBlankLines: true, skipComments: true }];

const USE_UI = "请使用 ui 里的公共组件，不要在页面里自己画。";

/** 样-1、样-5：整个界面都不能直接写色值，也不用浏览器自带的下拉框和日期框。 */
const EVERYWHERE = [
  { selector: "Literal[value=/#[0-9a-fA-F]{3,8}\\b|rgba?\\(/]", message: "色值只能写在 design/tokens.css 里。" },
  { selector: "JSXOpeningElement[name.name=/^(select|datalist)$/]", message: "请使用 ui 里的 Picker。" },
  { selector: "JSXAttribute[name.name='type'][value.value=/^(date|time|datetime-local|month|week|color)$/]", message: "请使用 ui 里的 DateField。" },
];

export default defineConfig(
  { ignores: ["**/dist", "test-results", "coverage", "data"] },
  {
    files: ["**/*.{js,ts,tsx}"],
    extends: [tseslint.configs.recommended],
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: { "max-lines": ["error", 300], "max-lines-per-function": lines(60), complexity: ["error", 12] },
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}", "e2e/**/*.ts"],
    extends: [tseslint.configs.recommendedTypeCheckedOnly],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}"],
    plugins: { sagnex: { rules: { boundaries } } },
    rules: { "sagnex/boundaries": "error" },
  },
  {
    files: ["packages/web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat["recommended-latest"]],
    rules: {
      "no-restricted-syntax": ["error", ...EVERYWHERE],
      "no-restricted-globals": ["error", "alert", "confirm", "prompt"],
      "no-restricted-properties": ["error", ...["alert", "confirm", "prompt"].map((property) => ({ object: "window", property }))],
    },
  },
  { files: ["**/*.tsx"], rules: { "max-lines-per-function": lines(120) } },
  { files: ["**/*.test.ts", "e2e/**"], rules: { "max-lines-per-function": "off" } },
  {
    files: ["packages/web/src/features/**/*.tsx", "packages/web/src/app/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...EVERYWHERE,
        { selector: "JSXAttribute[name.name='style']", message: "外观只能在 design 和 ui 里定义。" },
        { selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea|dialog)$/]", message: USE_UI },
        { selector: "JSXAttribute[name.name='popover']", message: USE_UI },
      ],
    },
  },
);
