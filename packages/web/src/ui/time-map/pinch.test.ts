import { expect, it } from "vitest";
import { Pinch } from "./pinch";

it("过去-9：两个手指分开就放大，一起移就移动，一个手指不算", () => {
  const pinch = new Pinch();
  pinch.down(1, { x: 0, y: 0 });
  expect(pinch.move(1, { x: 100, y: 100 })).toBeNull();
  pinch.down(2, { x: 200, y: 100 });
  expect(pinch.active).toBe(true);
  expect(pinch.move(2, { x: 300, y: 100 })).toEqual({ at: { x: 200, y: 100 }, by: { x: 50, y: 0 }, times: 2 });
  pinch.down(3, { x: 900, y: 900 });
  expect(pinch.move(3, { x: 0, y: 0 })).toMatchObject({ by: { x: 0, y: 0 }, times: 1 });
  pinch.up(3);
  pinch.up(2);
  expect(pinch.active).toBe(false);
  expect(pinch.move(9, { x: 0, y: 0 })).toBeNull();
});
