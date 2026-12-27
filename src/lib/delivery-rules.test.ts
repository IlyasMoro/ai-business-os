import { describe, expect, it } from "vitest";
import { deliveryNumber, deviceName, leftToDeliver, readSignature } from "./delivery-rules";

describe("delivery notes", () => {
  it("knows what is left over several notes", () => {
    const items = [{ productId: "a", quantity: 6 }, { productId: "a", quantity: 4 }, { productId: "b", quantity: 1.5 }];
    const left = leftToDeliver(items, [
      { status: "DELIVERED", items: [{ productId: "a", quantity: 5, delivered: 3 }] },
      { status: "READY", items: [{ productId: "a", quantity: 2, delivered: null }] },
      { status: "FAILED", items: [{ productId: "b", quantity: 1.5, delivered: null }] },
    ]);
    expect(left.get("a")).toBe(5);
    expect(left.get("b")).toBe(1.5);
  });

  it("only takes a real PNG as signature", () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]);
    expect(readSignature(`data:image/png;base64,${png.toString("base64")}`)?.length).toBe(208);
    expect(readSignature(`data:image/png;base64,${Buffer.alloc(300).toString("base64")}`)).toBeNull();
    expect(readSignature("data:image/svg+xml;base64,AAAA")).toBeNull();
    expect(readSignature(`data:image/png;base64,${"A".repeat(400_000)}`)).toBeNull();
  });

  it("names the number and the device", () => {
    expect(deliveryNumber(7)).toBe("DN0007");
    expect(deviceName("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36")).toBe("Android phone");
    expect(deviceName("Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A) AppleWebKit")).toBe("SM-A155F");
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("iPhone");
  });
});
