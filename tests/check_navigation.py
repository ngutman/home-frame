"""Run the real page on a synthetic album, with control over network delays."""

import mimetypes
from collections import Counter
from pathlib import Path
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ASSETS = Path(__file__).resolve().parents[1] / "android/assets"
keys = [f"{i:024x}" for i in range(60)]
requests = Counter()
held = []


def serve(route):
    path = urlsplit(route.request.url).path.lstrip("/")
    if path == "album":
        return route.fulfill(json=keys)
    if path == "status":
        return route.fulfill(json={})
    if path.startswith("photo/"):
        requests[path] += 1
        if len(requests) == 2:
            # Keep the next photo pending until the user has tapped past it.
            held.append(route)
            return
        path = "dawn.svg"
    file = ASSETS / path
    if not file.is_file():
        return route.fulfill(status=404)
    return route.fulfill(path=file, content_type=mimetypes.guess_type(path)[0])


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800}, has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", serve)

    def until(expression, arg=None, timeout=5000):
        deadline = monotonic() + timeout / 1000
        while not page.evaluate(expression, arg):
            assert monotonic() < deadline, (expression, errors)
            page.wait_for_timeout(20)

    page.goto("https://home.frame/index.html")
    until("displayed && photos.size === 8")
    first, second, third = page.evaluate("[current, bag.at(-1), bag.at(-2)]")
    assert held[0].request.url.endswith(second)
    page.touchscreen.tap(1100, 400)
    page.touchscreen.tap(1100, 400)
    until("s => displayed === s", arg=third)
    held[0].fulfill(path=ASSETS / "night.svg", content_type="image/svg+xml")
    until("workers === 0")
    assert page.evaluate("displayed") == third
    # The missing second photo is now available. Going backwards and forwards
    # should require no downloads, even with the browser HTTP cache disabled.
    before = requests.copy()
    for x, expected in [(100, second), (100, first), (1100, second), (1100, third)]:
        page.touchscreen.tap(x, 400)
        until("s => displayed === s", arg=expected, timeout=1000)
        assert page.locator("#front .slide.show").count() == 1
    assert requests == before
    assert max(requests.values()) == 1
    for _ in range(22):
        page.evaluate("advance(false)")
        until("workers === 0")
        assert page.evaluate("photos.size <= 15")
    # A new album must evict old blob URLs, history and pending work.
    keys[:] = ["f" * 24]
    page.evaluate("refresh()")
    until("s => displayed === s", arg="photo/" + keys[0])
    assert page.evaluate("photos.size") == 1
    assert page.evaluate("historyList.length + future.length") == 0
    assert not errors, errors
    print(
        "Rapid taps, cached navigation, bounded prefetch and album replacement passed"
    )
    browser.close()
