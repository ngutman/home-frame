"""Optional headless test for the offline demo. Requires Playwright and Chrome."""

from pathlib import Path

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    for width, height in [(1280, 800), (800, 1280)]:
        page = browser.new_page(
            viewport={"width": width, "height": height}, offline=True
        )
        errors = []
        page.on("pageerror", lambda error, errors=errors: errors.append(str(error)))
        page.goto((Path(__file__).resolve().parents[1] / "build/demo.html").as_uri())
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
        assert page.locator("#live").inner_text() == "Live"
        assert page.locator("#frameo").is_hidden()
        assert page.locator("article").evaluate(
            "el=>el.getBoundingClientRect().bottom <= innerHeight && el.getBoundingClientRect().top>=0"
        )
        assert page.evaluate("Array.from(document.images).every(i=>i.naturalWidth>0)")
        assert not errors, errors
        print(width, height, "passed")
        page.close()
    browser.close()
