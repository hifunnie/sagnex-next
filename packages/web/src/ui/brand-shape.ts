/** 样-8：标志的形状，画在 32 × 32 里。页面里的标志和 public 里的图标都从这里来。 */
export const BRAND_SIZE = 32;
export const LEAF = "M7.4 24.6C6.1 16 11 7.4 24.8 7.2 24.6 21 16 25.9 7.4 24.6Z";

const SPINE = "M6.5 25.5Q13.5 18.5 20.8 11.4";
const FORK = "M12.7 19.3C12.2 15.3 13.4 12.5 16 10.6";
const TWIG = "M16.3 16.1C18.8 16.3 20.7 15.5 22.3 14";

/** 叶子上留白的叶脉。小图标少一根、粗一点，不然会糊。 */
export const VEINS = { full: [{ d: SPINE, width: 2.25 }, { d: FORK, width: 1.95 }, { d: TWIG, width: 1.75 }], small: [{ d: SPINE, width: 2.55 }, { d: FORK, width: 2.2 }] };

/** 没有底框时放大到差不多占满 */
export const BARE_SCALE = "translate(16 16) scale(1.24) translate(-16 -16)";
/** 底框 */
export const FRAME = { x: 0.7, y: 0.7, width: 30.6, height: 30.6, rx: 7.4 };
export const FRAME_LINE = 1.15;
