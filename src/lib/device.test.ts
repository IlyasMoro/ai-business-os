import { describe, expect, it } from "vitest";
import { deviceName, visitorIp } from "./device";

describe("deviceName", () => {
  it("names the browser and the system", () => {
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36 Edg/159.0")).toBe("Edge on Windows");
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iPhone");
    expect(deviceName("curl/8.0")).toBe("A program");
    expect(deviceName(null)).toBe("Unknown device");
  });
});

it("trusts the front door's address over one the visitor sent", () => {
  expect(visitorIp(new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "x-real-ip": "1.2.3.4" }))).toBe("1.2.3.4");
  expect(visitorIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.5.5.5" }))).toBe("1.2.3.4");
  expect(visitorIp(new Headers())).toBe("");
});
