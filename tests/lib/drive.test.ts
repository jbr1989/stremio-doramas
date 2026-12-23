import { describe, expect, it } from "vitest";
import { driveConfirmFrom, driveFileId } from "../../src/lib/drive";

describe("Google Drive", () => {
  it("saca el id del preview", () => {
    expect(driveFileId("https://drive.google.com/file/d/1NQNDCYgBb9IBIo4jUCzIO5G3Pa4u8AnS/preview?usp=sharing")).toBe("1NQNDCYgBb9IBIo4jUCzIO5G3Pa4u8AnS");
    expect(driveFileId("https://example.com/file/d/1NQNDCYgBb9IBIo4jUCzIO5G3Pa4u8AnS")).toBeNull();
  });
  it("lee confirm y uuid del aviso de escaneo", () => {
    const html = '<form><input type="hidden" name="confirm" value="t"><input type="hidden" name="uuid" value="bb87-23de"></form>';
    expect(driveConfirmFrom(html)).toEqual({ confirm: "t", uuid: "bb87-23de" });
    expect(driveConfirmFrom("<html>sin formulario</html>")).toBeNull();
  });
});
