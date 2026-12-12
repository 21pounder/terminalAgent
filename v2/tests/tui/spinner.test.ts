import { describe, expect, it } from "vitest";
import { snakeFrame } from "../../src/tui/spinner.js";
import { displayWidth } from "../../src/tui/width.js";

describe("snakeFrame", () => {
  it("runs a full clockwise loop in one terminal column", () => {
    const frames = Array.from({ length: 8 }, (_, tick) => snakeFrame(tick));
    expect(frames).toEqual(["⠇", "⠋", "⠙", "⠸", "⢰", "⣠", "⣄", "⡆"]);
    expect(snakeFrame(8)).toBe(frames[0]);
    expect(snakeFrame(9)).toBe(frames[1]);
    expect(frames.every((frame) => displayWidth(frame) === 1)).toBe(true);
  });
});
