import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/tauri";
import { useApp } from "../../state/app";
import { useForge } from "../../state/forge";
import { demoSpells, resetStores, rune } from "../../test/fixtures";
import { Forge } from "../Forge";

function draw() {
  const ref = createRef<HTMLCanvasElement>();
  render(<Forge canvasRef={ref} />);
  const canvas = ref.current!;
  fireEvent.pointerDown(canvas, { button: 0 });
  for (const { x, y } of rune.slice(1)) fireEvent.pointerMove(canvas, { clientX: x, clientY: y });
  return canvas;
}

describe("<Forge>", () => {
  beforeEach(() => {
    resetStores(demoSpells);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("samples a swish before release, checks the final point and never casts", async () => {
    const recognize = vi.spyOn(api, "testRecognize");
    const cast = vi.spyOn(api, "cast");
    const canvas = draw();
    expect(recognize).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.getByRole("status")).toHaveTextContent("Would match “Circle of Undo”");
    fireEvent.pointerMove(canvas, { clientX: 8, clientY: 6 });
    fireEvent.pointerUp(canvas);
    await act(() => vi.advanceTimersByTimeAsync(150));
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(recognize.mock.calls[1][0].at(-1)).toEqual([8, 6]);
    expect(cast).not.toHaveBeenCalled();
  });

  it("rechecks the same rune when strictness changes", async () => {
    const canvas = draw();
    await act(async () => fireEvent.pointerUp(canvas));
    expect(screen.getByRole("status")).toHaveTextContent("Would match");
    await act(async () => useApp.getState().setBook(await api.setThreshold(0.98)));
    expect(screen.getByRole("status")).toHaveTextContent("No match");
    await api.resetSettings();
  });

  it("ignores late results and cancels pending samples when cleared", async () => {
    const result = await api.testRecognize([]);
    let finish!: (r: typeof result) => void;
    const recognize = vi.spyOn(api, "testRecognize").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const canvas = draw();
    await act(() => vi.advanceTimersByTimeAsync(100));
    fireEvent.pointerMove(canvas, { clientX: 9, clientY: 1 });
    act(() => useForge.getState().clearRune());
    await act(async () => finish(result));
    await act(() => vi.advanceTimersByTimeAsync(150));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(recognize).toHaveBeenCalledTimes(1);
  });
});
