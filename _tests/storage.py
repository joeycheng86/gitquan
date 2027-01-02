"""跨标签页保存回归。安装 playwright 和 Chromium，或用 EDGE_PATH 指定 Edge。"""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FILES = {f"/{name}": (ROOT / name).read_bytes()
         for name in ("index.html", "src/style.css", "src/app.js")}
FILES["/"] = FILES["/index.html"]


class Static(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path not in FILES:
            self.send_error(404)
            return
        data = FILES[path]
        types = {".js": "text/javascript", ".css": "text/css"}
        self.send_response(200)
        self.send_header("Content-Type", types.get(Path(path).suffix, "text/html") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), Static) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(executable_path=os.getenv("EDGE_PATH") or None)
            try:
                run(browser, f"http://127.0.0.1:{server.server_port}/")
            finally:
                browser.close()
        finally:
            server.shutdown()


def search(page):
    page.fill("#search-input", "sample")
    page.click("#search-btn")
    expect(page.locator("#view-title")).to_contain_text("sample")
    expect(page.locator("#cards .card")).to_have_count(2)


def button(page, name, action):
    return page.locator(f'#cards [data-repo="{name}/sample"] [data-action="{action}"]')


def run(browser, url):
    context = browser.new_context(service_workers="block")
    context.set_default_timeout(5000)
    errors = []
    repos = [dict(id=i, private=False, visibility="public", name="sample",
                  owner={"login": name}, full_name=f"{name}/sample",
                  topics=["sample"], stargazers_count=60, forks_count=4)
             for i, name in enumerate(("red", "blue"), 1)]

    def route(request):
        target = request.request.url
        if target.startswith(url):
            return request.continue_()
        if target.startswith("https://api.github.com/search/repositories?"):
            query = parse_qs(urlsplit(target).query)["q"][0]
            items = [repo for repo in repos if "user:" not in query
                     or "user:" + repo["owner"]["login"] in query]
            return request.fulfill(json={"items": items, "total_count": len(items)})
        request.abort()

    context.route("**/*", route)
    a, b = context.new_page(), context.new_page()
    for page in (a, b):
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(url)
        search(page)

    # 两页交错写入，语言切换不能清空另一页刚添加的收藏。
    button(a, "red", "fav").click()
    expect(button(a, "red", "fav")).to_contain_text("已收藏")
    b.click("#lang-toggle")
    expect(a.locator("#lang-toggle")).to_have_text("原文")
    expect(button(b, "red", "fav")).to_contain_text("已收藏")
    for action, label in (("like", "已赞"), ("follow", "已关注")):
        button(a, "red", action).click()
        expect(button(b, "red", action)).to_contain_text(label)
        button(b, "blue", action).click()
        expect(button(a, "blue", action)).to_contain_text(label)

    a.click('[data-view="favorites"]')
    expect(a.locator("#cards .card")).to_have_count(1)
    button(b, "blue", "fav").click()
    expect(a.locator("#cards .card")).to_have_count(2)
    button(a, "red", "fav").click()
    expect(button(b, "red", "fav")).to_contain_text("☆ 收藏")
    a.click('[data-view="following"]')
    expect(a.locator("#follow-bar")).to_contain_text("已关注 2 位")
    button(b, "red", "follow").click()
    expect(a.locator("#follow-bar")).to_contain_text("已关注 1 位")
    expect(a.locator("#follow-bar")).to_contain_text("blue")
    answers = iter(("示例分类", "#sample"))
    b.on("dialog", lambda dialog: dialog.accept(next(answers)))
    b.click("#add-category")
    expect(a.locator("#category-list")).to_contain_text("示例分类")

    for page in (a, b):
        page.reload()
        search(page)
        expect(page.locator("#lang-toggle")).to_have_text("原文")
        expect(page.locator("#category-list")).to_contain_text("示例分类")
        for name in ("red", "blue"):
            expect(button(page, name, "like")).to_contain_text("已赞")
        expect(button(page, "blue", "fav")).to_contain_text("已收藏")
        expect(button(page, "blue", "follow")).to_contain_text("已关注")
        expect(button(page, "red", "fav")).to_contain_text("☆ 收藏")
        expect(button(page, "red", "follow")).to_contain_text("关注作者")
    context.close()
    if errors:
        raise AssertionError(errors)
    print("PASS 跨页保存、收藏与关注列表同步、语言和分类、刷新恢复")


if __name__ == "__main__":
    main()
