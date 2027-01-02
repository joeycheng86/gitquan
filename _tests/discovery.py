"""Offline browser checks for the two discovery channels. Requires Playwright."""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright


URL = (Path(__file__).resolve().parents[1] / "index.html").as_uri()


def repo(name, topic="cli", stars=1000, private=False):
    return dict(name=name, full_name="demo/" + name, owner={"login": "demo"},
                private=private, topics=[topic], stargazers_count=stars)


def open_feed(browser, response, init=""):
    page = browser.new_page(viewport={"width": 320, "height": 740})
    calls = []

    def intercept(route):
        params = parse_qs(urlsplit(route.request.url).query)
        q, n = params["q"][0], int(params["page"][0])
        calls.append((q, n))
        data = response(q.split()[0].split(":")[-1], n, "stars:>5 " in q)
        if isinstance(data, int):
            route.fulfill(status=data, json={})
        else:
            items, total = data
            route.fulfill(json={"items": items, "total_count": total})

    page.set_default_timeout(5000)
    page.route("https://api.github.com/**", intercept)
    if init:
        page.add_init_script(init)
    page.goto(URL)
    page.wait_for_function("!state.loading")
    return page, calls


def click(page, selector):
    page.click(selector)
    page.wait_for_function("!state.loading")


def names(page):
    return set(page.locator(".card").evaluate_all("cards => cards.map(c => c.dataset.repo)"))


def sparse(browser):
    def respond(topic, n, _):
        return ([repo(topic)] if n == 1 else []), 1

    p, calls = open_feed(browser, respond)
    for count in (4, 6, 8):
        click(p, "#load-more")
        assert len(names(p)) == count
    assert len(calls) == 8 and all(n == 1 for _, n in calls)
    for _ in range(5):
        if not p.is_visible("#load-more"):
            break
        click(p, "#load-more")
    assert not p.is_visible("#load-more")
    print("PASS sparse topics: each starts on page 1, empty batch stops paging")
    p.close()


def repeated(browser):
    def respond(topic, n, _):
        return [repo(f"{topic}-{n}-{i}", topic) for i in range(30)], 90

    p, calls = open_feed(browser, respond)
    p.locator('.card[data-repo^="demo/cli-"] [data-action=fav]').first.click()
    p.wait_for_function("profile().get('cli') === 3")
    for _ in range(5):
        click(p, "#load-more")
    assert [n for q, n in calls if q.startswith("topic:cli archived:false stars:>20 ")] == [1, 2]
    print("PASS full query cursor: same topic and same star threshold resume on page 2")
    p.close()


def retry(browser):
    available = False

    def respond(topic, n, extra):
        if extra:
            return ([repo("recovered")], 1) if available else 500
        return [repo("seen")], 1

    p, calls = open_feed(browser, respond)
    click(p, "#refresh-list")
    assert names(p) == {"demo/seen"}
    assert "500" in p.inner_text("#status") and "没有新项目" in p.inner_text("#status")
    failed = next(call for call in calls[-2:] if "stars:>5 " in call[0])
    click(p, "[data-view=favorites]")
    click(p, "[data-view=discover]")
    available = True
    click(p, "#retry")
    assert calls[4:] == [failed] and names(p) == {"demo/recovered"}
    assert not p.is_visible("#retry")
    print("PASS partial HTTP 500 after filtering: keep cards, retry failed query after switching views")
    p.close()


def quota(browser):
    def respond(topic, n, extra):
        return [repo(f"{extra}-{i}") for i in range(30)], 30

    p, calls = open_feed(browser, respond, """
        Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    """)
    first = names(p)
    click(p, "#refresh-list")
    second = names(p)
    assert len(first) == len(second) == 30 and not first & second
    assert set(calls[:2]).isdisjoint(calls[2:]) and "刷新" in p.inner_text("#notice")
    click(p, "#refresh-list")
    assert not names(p) and not p.is_visible("#load-more")
    print("PASS blocked storage: two disjoint batches, rotating queries, warning and exhaustion")
    p.close()


def mixed(browser):
    def respond(topic, n, extra):
        # Shared candidates occur in both channels. Only the main channel has the 14-day case.
        items = [repo("day13"), repo("hidden", private=True), repo("shared")]
        if not extra:
            items.append(repo("day14"))
        items += [repo(topic + str(i), topic, 20000 if i < 5 else 1000) for i in range(26)]
        return items, len(items)

    p, _ = open_feed(browser, respond, """
        Math.random = () => 0.99;
        if (!localStorage.getItem('gitquan:history'))
          localStorage.setItem('gitquan:history', JSON.stringify([13,14].map(day =>
            ({full_name:'demo/day'+day, at:Date.now()-day*86400000}))));
    """)
    assert "demo/day14" in names(p)
    seen = set()
    for batch in range(3):
        if batch == 1:
            click(p, "#refresh-list")
        if batch == 2:
            p.reload()
            p.wait_for_function("!state.loading")
        current = names(p)
        assert len(current) == 30 and not current & (seen | {"demo/day13", "demo/hidden"})
        assert p.locator(".reason", has_text="探索").count() == 9
        assert p.locator(".reason", has_text="常青").count() == 3
        assert p.evaluate("document.documentElement.scrollWidth") <= 320
        seen.update(current)
    print("PASS 90 unique results, 14-day cutoff, visibility, channel mix, evergreen cap and 320px")
    p.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("EDGE_PATH") or None)
        for test in (sparse, repeated, retry, quota, mixed):
            test(browser)
        browser.close()
