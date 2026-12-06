from contextlib import closing
from math import isfinite
from pathlib import Path
import sys
from urllib.parse import quote, urlencode, urlsplit

from playwright.sync_api import sync_playwright

from .io import REPO, inside, read, require

sys.path.insert(0, str(REPO / "harness/py"))
from ga_harness.core.browser import open_browser, serve

DESKTOP, PHONE = dict(width=1280, height=800), dict(width=390, height=844)
STATE, READY, FONTS = (Path(__file__).with_name(f"{name}.js").read_text() for name in ("state", "ready", "fonts"))

def number(value):
    return type(value) in (int, float) and isfinite(value)

def text(value, limit):
    return isinstance(value, str) and 0 < len(value.encode("utf-16-le", "surrogatepass")) // 2 <= limit

def witness(value):
    require(isinstance(value, dict) and value.get("status") in ("playing", "won", "lost")
            and number(value.get("progress")) and 0 <= value["progress"] <= 1, "Invalid {status,progress} witness")
    return {key: value[key] for key in ("status", "progress")}

def recorded_moves(action):
    moves = action.get("moves", [])
    return [moves] if isinstance(moves, str) else moves

def read_replay(root, relative):
    replay = read(inside(root, relative))
    require(replay.get("seed") == 42, "Replay seed must be 42")
    paths = [replay.get("actions")] + ([replay["alternate"]] if replay.get("alternate") is not None else [])
    require(all(isinstance(path, list) and 1 <= len(path) <= 50 for path in paths), "Invalid replay length")
    require(len(paths[0]) >= 3, "At least three inputs are required")
    for action in [*(action for path in paths for action in path), replay.get("retry")]:
        require(isinstance(action, dict), "Invalid replay input")
        wait, moves = action.get("waitMs", 0), recorded_moves(action)
        require(number(wait) and int(wait) == wait and 0 <= wait <= 1000, "Invalid action delay")
        require(isinstance(moves, list) and len(moves) <= 8 and all(text(move, 120) for move in moves),
                "Invalid action move IDs")
        coordinates = all(number(action.get(key)) and 0 <= action[key] < 1 for key in ("x", "y"))
        click = action.get("type") == "click" and (text(action.get("selector"), 200) or coordinates)
        require(click or (action.get("type") == "key" and text(action.get("key"), 40)), "Invalid replay input")
    return replay

def act(page, action):
    if action["type"] == "key":
        page.keyboard.press(action["key"])
    elif selector := action.get("selector"):
        page.locator(selector).click(timeout=2500)
    else:
        size = page.viewport_size
        page.mouse.click(size["width"] * action["x"], size["height"] * action["y"])
    page.wait_for_timeout(action.get("waitMs", 120))
    return witness(page.evaluate(STATE))

def capture(root, meta, replay, directory):
    entry = quote(inside(root, meta["entry"]).relative_to(root).as_posix())
    directory.mkdir(parents=True, exist_ok=True)
    evidence = dict(openings={}, alternate=None, errors=[])

    def shot(page, name):
        page.screenshot(path=directory / f"{name}.png", timeout=5000)
        return f"{name}.png"

    def play(page, path, label):
        before, after, retry, input_error = witness(page.evaluate(STATE)), [], None, None
        cues = [(0, "after-first-input"), ((len(path) - 1) // 2, "mid-play")] if label == "main" else ()
        try:
            for index, action in enumerate(path):
                after.append(act(page, action))
                for step, name in cues:
                    if index == step:
                        shot(page, name)
        except Exception as error:
            input_error = str(error).partition("\n")[0]
        end = after[-1] if len(after) == len(path) else None
        if end and label == "alternate":
            shot(page, label)
        elif end and end["status"] != "playing" and label == "main":
            shot(page, "result")
            try:
                retry = act(page, replay["retry"])
                shot(page, "retry")
            except Exception as error:
                input_error = str(error).partition("\n")[0]
        return dict(before=before, after=after, end=end, retry=retry, inputError=input_error)

    def visit(label, viewport=DESKTOP, locale="en", path=None):
        mobile = dict(is_mobile=True, has_touch=True, device_scale_factor=1) if viewport is PHONE else {}

        def error(message):
            evidence["errors"].append(dict(label=label, message=str(message).split("\n", 1)[0]))

        def route_request(route):
            target = urlsplit(route.request.url)
            (route.continue_ if f"{target.scheme}://{target.netloc}" == server.base else route.abort)()

        try:
            with closing(browser.new_context(viewport=viewport, locale=locale, service_workers="block", **mobile)) as ctx:
                ctx.route("**/*", route_request)
                ctx.route_web_socket("**/*", lambda ws: ws.close())
                page = ctx.new_page()
                page.on("pageerror", error)
                page.on("crash", lambda _: error("The verification browser page crashed"))
                query = urlencode(dict(seed=replay["seed"], lang=locale))
                response = page.goto(f"{server.base}/{entry}?{query}", timeout=9000)
                require(response and response.ok, f"Browser document returned {response.status if response else 'no HTTP response'}")
                page.wait_for_function(READY, timeout=5000)
                page.evaluate(FONTS)
                page.wait_for_timeout(160)
                if path is not None:
                    return play(page, path, label)
                return dict(file=shot(page, f"opening-{label}"), state=witness(page.evaluate(STATE)),
                            lang=page.locator("html").get_attribute("lang"))
        except Exception as exc:
            error(exc)

    with serve(root) as server, sync_playwright() as pw, closing(open_browser(pw)) as browser:
        evidence["chromium"] = browser.version
        for device, viewport in (("desktop", DESKTOP), ("phone", PHONE)):
            for locale in ("en", "zh-CN"):
                label = f"{device}-{locale}"
                evidence["openings"][label] = visit(label, viewport, locale)
        evidence.update({label: visit(label, path=replay["actions"]) for label in ("main", "rerun")})
        if alternate := replay.get("alternate"):
            evidence["alternate"] = visit("alternate", path=alternate)
    main, rerun = evidence["main"], evidence["rerun"]
    evidence["deterministic"] = bool(main and rerun and main["end"] and rerun["end"]
                                     and all(main[key] == rerun[key] for key in ("before", "after")))
    return evidence
