import re

import pytest
from playwright.sync_api import Page, expect

from src.models.user import User
from src.pages.home import HomePage
from src.pages.login import LoginPage
from src.util.constants import NEXT_PUBLIC_APP_URL

MISSING_ID = "0" * 24


@pytest.mark.parametrize(
    "section, path",
    [
        ("teams", f"teams/{MISSING_ID}"),
        ("metagame", f"metagame/{MISSING_ID}"),
        ("training", f"training/{MISSING_ID}"),
        ("training", f"training/{MISSING_ID}/analyze"),
        ("training", f"training/{MISSING_ID}/{MISSING_ID}"),
    ],
)
def test_missing_item(page: Page, random_user: User, section: str, path: str):
    LoginPage(page).login(random_user)
    expect(page).to_have_url(re.compile("/home"))

    page.goto(f"{NEXT_PUBLIC_APP_URL}/home/{path}")

    main = page.get_by_role("main")
    expect(
        main.get_by_text("It may have been deleted, or the link is wrong.")
    ).to_be_visible()
    expect(HomePage(page).teams_menu_item).to_be_visible()

    main.get_by_role("button", name=f"Back to {section}").click()
    expect(page).to_have_url(re.compile(f"/home/{section}$"))
