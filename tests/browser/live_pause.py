"""Opt-in LIVE regression. Supply a signed-in Playwright QA page and a real clip.

Runs at 1x and writes one LIVE result and one log to the local QA account.
The expected count is the saved VIDEO reference for the same clip.
"""
from urllib.parse import urlsplit


def verify_pause(page, clip, exercise, expected, pause_ms=1800):
    origin = "https://127.0.0.1:3100"
    sessions, logs = [], []

    def record(response):
        if response.request.method == "POST":
            path = urlsplit(response.url).path
            if path == "/api/v1/pose/live-sessions":
                sessions.append(response.status)
            if path == "/api/v1/progress/logs":
                logs.append(response)

    page.on("response", record)
    try:
        page.goto(f"{origin}/app/tap-ai?exercise={exercise}", wait_until="domcontentloaded")
        page.get_by_role("radio", name="Tải video", exact=True).click()
        page.locator("input[type=file]").first.set_input_files(str(clip))
        video = page.locator("video").first
        page.wait_for_function("document.querySelector('video')?.readyState >= 2")
        page.get_by_role("button", name="Phân tích (Space)", exact=True).first.click()
        assert video.evaluate("v => v.playbackRate") == 1
        page.wait_for_timeout(pause_ms)
        page.keyboard.press("Space")
        page.wait_for_timeout(250)
        position = video.evaluate("v => v.currentTime")
        assert position > 0 and video.evaluate("v => v.paused && !v.ended")
        page.wait_for_timeout(1100)
        assert video.evaluate("v => v.currentTime") == position
        page.keyboard.press("Space")
        page.wait_for_function("document.querySelector('video').ended", timeout=30000)
        for _ in range(900):
            if logs:
                break
            page.wait_for_timeout(200)
        assert sessions == [201], sessions
        assert [response.status for response in logs] == [201]
        log = logs[0].json()
        ref = log["aiSummary"]["poseResultId"]
        assert log["aiSummary"]["source"] == "LIVE"
        pose = page.request.get(f"{origin}/api/v1/pose/results/{ref}").json()
        assert pose["repCount"] == log["aiSummary"]["repCount"] == expected
        assert sum(s["repetitions"] for s in log["sets"]) == expected
        assert page.locator("p[aria-live=polite] span").first.text_content() == str(expected)
        return dict(position=position, sessions=sessions, logs=len(logs), count=pose["repCount"])
    finally:
        page.remove_listener("response", record)
