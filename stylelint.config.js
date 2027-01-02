const onlyTokens = (prefix, ...others) => [`/^var\\(--${prefix}-[\\w-]+\\)$/`, ...others];
const spacing = "/^((var\\(--(space-\\d+|width-drawer|(?:page|bar)-side)\\)|0|auto)\\s?)+$/";
/** 外边距还可以是负的，用来收回多留的内边距 */
const pullBack = "/^calc\\(-1 \\* var\\(--space-\\d+\\)\\)$/";

const USE_TOKENS = "请使用 design/tokens.css 里的名称";

export default {
  rules: {
    "color-no-hex": [true, { message: USE_TOKENS }],
    "color-named": ["never", { message: USE_TOKENS }],
    "function-disallowed-list": [
      ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color", "color-mix"],
      { message: USE_TOKENS },
    ],
    "declaration-property-value-disallowed-list": [{ "/.*/": ["/--base-/"] }, { message: "基础值只能在 tokens.css 里使用" }],
    "declaration-property-value-allowed-list": [
      {
        font: ["inherit"],
        "font-size": onlyTokens("size"),
        "font-weight": onlyTokens("weight"),
        "font-family": ["var(--font)"],
        "/radius$/": onlyTokens("radius", "0"),
        "box-shadow": ["/^((var\\(--(shadow-[\\w-]+|st-ring|st-picked)\\)|none)(, )?)+$/"],
        "/^padding/": [spacing],
        "/^margin/": [spacing, pullBack],
        "/gap$/": [spacing],
        "/^(transition|animation)/": ["/var\\(--speed[\\w-]*\\)/", "none", "paused"],
      },
      { message: USE_TOKENS },
    ],
    "declaration-no-important": true,
    "block-no-empty": true,
    "property-no-unknown": true,
    "declaration-block-no-duplicate-properties": true,
  },
  overrides: [
    {
      files: ["packages/web/src/design/tokens.css"],
      rules: {
        "color-no-hex": null,
        "function-disallowed-list": null,
        "declaration-property-value-disallowed-list": null,
      },
    },
    {
      files: ["packages/web/src/features/**/*.css"],
      rules: {
        "property-disallowed-list": [
          ["color", "opacity", "/^(background|font|border|outline|box-shadow|text-shadow|transition|animation|filter)/"],
          { message: "页面只负责摆放，外观请放到 design 或 ui" },
        ],
      },
    },
  ],
};
