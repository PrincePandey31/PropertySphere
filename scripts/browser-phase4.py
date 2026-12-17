import os
from getpass import getpass
from playwright.sync_api import sync_playwright

password = os.getenv("PROPERTY_DEMO_PASSWORD") or getpass("Shared demo password: ")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME_PATH"),headless=True)
    for role, heading in [("owner","Overview"),("admin","Overview"),("prospect","Find a home"),("broker","Inquiries"),("tenant","Leases"),("facility","Repairs")]:
        page = browser.new_page(viewport={"width":390 if role=="prospect" else 1280,"height":850})
        page.set_default_timeout(30000)
        page.goto("http://127.0.0.1:3086")
        page.fill('[name=email]',role+"@propertysphere.example")
        page.fill('[name=password]',password)
        page.locator("form button").click()
        try:
            page.locator("header h2").get_by_text(heading).wait_for(timeout=1000)
        except Exception:
            page.get_by_role("heading",name=heading,exact=True).wait_for()
        page.locator("article, main p[role=alert], main > p").first.wait_for()
        page.wait_for_function("!document.body.innerText.includes('Loading…')")
        assert not page.locator("main p[role=alert]").count(),page.inner_text("body")
        if role in ("owner","admin"):
            page.locator("progress").wait_for()
            print(page.locator(".hero").inner_text())
        if role=="prospect":
            for key,value in [("lat","22.7196"),("lon","75.8577"),("radius","5")]:
                page.fill('[name='+key+']',value)
            page.get_by_role("button",name="Search",exact=True).click()
            page.get_by_text("0 km",exact=False).first.wait_for()
            page.get_by_role("button",name="View details").first.click()
            page.get_by_text("Back to results").click()
        page.get_by_text("Sign out",exact=True).click()
        page.locator("[name=password]").wait_for()
        print("PASS",role,flush=True)
        page.close()
    browser.close()
