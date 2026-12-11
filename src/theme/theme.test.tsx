import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  THEME_STORAGE_KEY,
  loadSavedTheme,
  resolveTheme,
  saveTheme,
} from "./theme";
import { ThemeProvider, useTheme } from "./ThemeProvider";
import { PROGRESS_STORAGE_KEY } from "../progress/progress-storage";

type Listener = () => void;

/** jsdom has no matchMedia; fake the OS colour-scheme setting. */
function mockSystemTheme(light: boolean) {
  const listeners = new Set<Listener>();
  const query = {
    matches: light,
    addEventListener: (_: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => query));
  return {
    change(nextLight: boolean) {
      query.matches = nextLight;
      listeners.forEach((listener) => listener());
    },
  };
}

function Probe() {
  const { theme, explicit, setTheme } = useTheme();
  return (
    <div>
      <p>
        {theme} {explicit ? "explicit" : "system"}
      </p>
      <button type="button" onClick={() => setTheme("high-noon")}>
        Choose High Noon
      </button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("theme preference rule", () => {
  it("follows a light OS setting when nothing is saved", () => {
    mockSystemTheme(true);
    expect(resolveTheme()).toBe("high-noon");
  });

  it("uses Midnight Watch for a dark OS setting or no preference", () => {
    mockSystemTheme(false);
    expect(resolveTheme()).toBe("midnight");
  });

  it("uses Midnight Watch when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(resolveTheme()).toBe("midnight");
  });

  it("lets a saved choice override the OS setting", () => {
    mockSystemTheme(true);
    saveTheme("midnight");
    expect(resolveTheme()).toBe("midnight");
  });

  it("stores the choice under its own key, not in learner progress", () => {
    saveTheme("high-noon");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("high-noon");
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
  });

  it("ignores unknown saved values", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    expect(loadSavedTheme()).toBeNull();
  });

  it("falls back to the OS setting when storage throws", () => {
    mockSystemTheme(true);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(saveTheme("midnight")).toBe(false);
    expect(resolveTheme()).toBe("high-noon");
  });
});

describe("ThemeProvider", () => {
  it("applies the resolved theme to <html>", () => {
    mockSystemTheme(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    expect(screen.getByText("high-noon system")).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("high-noon");
  });

  it("follows OS changes until the learner chooses, then keeps the choice", async () => {
    const os = mockSystemTheme(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    expect(document.documentElement.dataset.theme).toBe("midnight");

    act(() => os.change(true));
    expect(document.documentElement.dataset.theme).toBe("high-noon");

    act(() => os.change(false));
    act(() => screen.getByRole("button", { name: "Choose High Noon" }).click());
    expect(screen.getByText("high-noon explicit")).toBeInTheDocument();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("high-noon");

    act(() => os.change(false));
    expect(document.documentElement.dataset.theme).toBe("high-noon");
  });

  it("still switches for the visit when storage is unavailable", () => {
    mockSystemTheme(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    act(() => screen.getByRole("button", { name: "Choose High Noon" }).click());
    expect(document.documentElement.dataset.theme).toBe("high-noon");
  });
});
