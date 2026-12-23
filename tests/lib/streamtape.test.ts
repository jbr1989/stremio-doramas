import { describe, it, expect } from "vitest";
import { decodeStreamtapeRobotlink } from "../../src/lib/extractors";

// Fragmento real de streamtape.com/e/BbKoG7B4PYUy0xW (24/12/2026).
const HTML = `<div id="robotlink" style="display:none;">/streamtape.com/get_video?id=X</div>
<script>document.getElementById('robotlink').innerHTML = '//streamtape.'+ ('xcdcom/get_video?id=BbKoG7B4PYUy0xW&expires=1798139871&ip=F0uRKRWPEI9XKxR&token=PSimTydpfUDg').substring(2).substring(1);</script>`;

describe("decodeStreamtapeRobotlink", () => {
  it("deshace la ofuscación y devuelve get_video", () => {
    expect(decodeStreamtapeRobotlink(HTML)).toBe(
      "https://streamtape.com/get_video?id=BbKoG7B4PYUy0xW&expires=1798139871&ip=F0uRKRWPEI9XKxR&token=PSimTydpfUDg"
    );
  });
  it("null si no hay robotlink", () => {
    expect(decodeStreamtapeRobotlink("<html></html>")).toBeNull();
  });
});
