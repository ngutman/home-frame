"""Optional headless test for the offline demo. Requires Playwright and Chrome."""

from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    for width, height in [(1280, 800), (800, 1280)]:
        page = browser.new_page(
            viewport={"width": width, "height": height}, offline=True
        )
        errors = []
        page.on("pageerror", lambda error, errors=errors: errors.append(str(error)))
        page.goto((ROOT / "build/demo.html").as_uri())
        page.locator("#front .slide.show").wait_for(timeout=5000)

        def image(page=page):
            return page.locator("#front .slide.show").evaluate(
                "el => el.style.backgroundImage"
            )

        initial = image()
        page.mouse.click(width - 1, height / 2)
        page.wait_for_timeout(1200)
        assert image() != initial
        page.mouse.click(1, height / 2)
        page.wait_for_timeout(1200)
        assert image() == initial
        page.mouse.click(width / 2, height / 2)
        assert page.locator("#panel").is_visible()
        assert page.locator(".room").count() == 4
        assert page.locator(".device").count() == 4
        assert page.locator("#live").inner_text() == "Live"
        assert page.locator("#frameo").is_hidden()
        assert page.locator("#panel-clock").inner_text()
        assert "18°" in page.locator("#panel-weather").inner_text()
        page.wait_for_timeout(300)
        assert page.locator("footer").evaluate("el=>getComputedStyle(el).opacity") == "0"
        assert page.locator("article").evaluate(
            "el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0&&r.left>=0&&r.right<=innerWidth}"
        )
        # Close button stays anchored to the right side even when Frameo is hidden
        assert page.evaluate(
            "()=>{const a=document.querySelector('article').getBoundingClientRect();const c=document.getElementById('close').getBoundingClientRect();return a.right-c.right<48}"
        )
        # Primary touch controls are comfortably sized and stay within the card
        assert page.evaluate(
            "()=>{const a=document.querySelector('article').getBoundingClientRect();return Array.from(document.querySelectorAll('nav button, #close')).every(b=>{const r=b.getBoundingClientRect();return r.width>=60&&r.height>=60&&r.left>=a.left&&r.right<=a.right})}"
        )
        page.click("#show-licenses")
        notices = page.locator("#licenses pre")
        assert notices.is_visible()
        text = notices.text_content()
        for path in (
            "LICENSE",
            "node_modules/@fontsource-variable/manrope/LICENSE",
            "node_modules/lucide-static/LICENSE",
        ):
            assert (ROOT / path).read_text().strip() in text
        page.keyboard.press("Escape")
        assert notices.is_hidden() and page.locator("#panel").is_visible()
        # Pause / resume state updates panel badge and photo hint
        page.click("#pause")
        assert page.locator("#paused-badge").is_visible()
        assert page.locator("#pause").get_attribute("aria-pressed") == "true"
        page.click("#close")
        assert page.locator("#panel").is_hidden()
        assert page.locator("#pause-hint").is_visible()
        page.mouse.click(width / 2, height / 2)
        page.click("#pause")
        assert page.locator("#paused-badge").is_hidden()
        # Interval cycles and Fit toggles to Fill and closes panel
        before_interval = page.locator("#interval").inner_text()
        page.click("#interval")
        assert page.locator("#interval").inner_text() != before_interval
        page.click("#fit")
        assert page.locator("#panel").is_hidden()
        assert page.locator("#back").is_hidden()
        # Reopen and dismiss via backdrop click
        page.mouse.click(width / 2, height / 2)
        assert page.locator("#panel").is_visible()
        page.mouse.click(4, 4)
        assert page.locator("#panel").is_hidden()
        assert page.evaluate("Array.from(document.images).every(i=>i.naturalWidth>0)")
        assert not errors, errors
        print(width, height, "passed")
        page.close()
    browser.close()
