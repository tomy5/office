import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recoveryTimer } from "@office/core/storage/browser";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("追加入力で退避を延期しても最初の変更から60秒後には記録する", () => {
  const flush = vi.fn();
  const timer = recoveryTimer(flush, 10_000, 60_000);
  for (let i = 0; i < 12; i++) {
    timer.schedule();
    vi.advanceTimersByTime(4_999);
    expect(flush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
  }
  expect(flush).toHaveBeenCalledTimes(1);
  timer.schedule();
  vi.advanceTimersByTime(10_000);
  expect(flush).toHaveBeenCalledTimes(2);
});

it("一定間隔の退避は入力中も実行し、破棄後は再記録しない", () => {
  const flush = vi.fn();
  const timer = recoveryTimer(flush, 800);
  timer.schedule();
  vi.advanceTimersByTime(700);
  timer.schedule();
  vi.advanceTimersByTime(100);
  expect(flush).toHaveBeenCalledTimes(1);
  timer.schedule();
  timer.cancel();
  vi.advanceTimersByTime(800);
  expect(flush).toHaveBeenCalledTimes(1);
});
