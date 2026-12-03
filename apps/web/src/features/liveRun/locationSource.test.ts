// The native background-GPS plugin's locations, turned into tracker fixes (D31).
import { describe, expect, it } from "vitest";
import { canTrackInBackground, errorFromPlugin, fixFromPlugin } from "./locationSource";

describe("fixFromPlugin", () => {
  it("maps a plugin location to a fix", () => {
    expect(fixFromPlugin({ latitude: 6.5244, longitude: 3.3792, accuracy: 8, time: 1_700_000_000_000 })).toEqual({
      lat: 6.5244,
      lng: 3.3792,
      acc: 8,
      t: 1_700_000_000_000,
    });
  });

  it("uses the current time when the plugin gives none", () => {
    expect(fixFromPlugin({ latitude: 1, longitude: 2, accuracy: 5, time: null }, 42)?.t).toBe(42);
  });

  it("treats a missing accuracy as too weak to trust", () => {
    expect(fixFromPlugin({ latitude: 1, longitude: 2, accuracy: Number.NaN, time: 1 })?.acc).toBe(999);
  });

  it("drops a location without coordinates", () => {
    expect(fixFromPlugin({ latitude: Number.NaN, longitude: 2, accuracy: 5, time: 1 })).toBeNull();
  });
});

describe("errorFromPlugin", () => {
  it("only a refused permission is final", () => {
    expect(errorFromPlugin("NOT_AUTHORIZED")).toBe("denied");
    expect(errorFromPlugin("SOMETHING_ELSE")).toBeNull();
    expect(errorFromPlugin(undefined)).toBeNull();
  });
});

describe("canTrackInBackground", () => {
  it("is off in a browser (and in tests)", () => {
    expect(canTrackInBackground()).toBe(false);
  });
});
