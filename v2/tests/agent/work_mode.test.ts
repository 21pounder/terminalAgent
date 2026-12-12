import { expect, it, vi } from "vitest";
import { DEFAULT_WORK_MODE, toggleWorkMode } from "../../src/agent/work_mode.js";

it("starts in Build and refuses to switch modes until the current turn settles", () => {
  const state = { workMode: DEFAULT_WORK_MODE };
  const hasBackgroundWork = vi.fn(() => false);
  expect(state.workMode).toBe("build");
  expect(toggleWorkMode(state, false, hasBackgroundWork)).toBe("workMode.busy");
  expect(state.workMode).toBe("build");
  expect(hasBackgroundWork).not.toHaveBeenCalled();
});

it("blocks Plan while background work is running and preserves approval state on both switches", () => {
  const state = { workMode: DEFAULT_WORK_MODE, yolo: true };
  expect(toggleWorkMode(state, true, () => true)).toBe("workMode.background");
  expect(state.workMode).toBe("build");
  expect(toggleWorkMode(state, true, () => false)).toBe("workMode.plan");
  expect(state).toEqual({ workMode: "plan", yolo: true });
  expect(toggleWorkMode(state, true, () => false)).toBe("workMode.build");
  expect(state).toEqual({ workMode: "build", yolo: true });
});
