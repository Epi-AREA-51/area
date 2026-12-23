import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useLastValue } from "./motion";

describe("useLastValue", () => {
  it("keeps what a dialog shows while it closes, then takes the next value", () => {
    const { result, rerender } = renderHook(({ value }) => useLastValue(value), {
      initialProps: { value: null as string | null },
    });
    expect(result.current).toBeNull();

    rerender({ value: "first" });
    rerender({ value: null });
    expect(result.current).toBe("first");

    rerender({ value: "second" });
    expect(result.current).toBe("second");
  });
});
