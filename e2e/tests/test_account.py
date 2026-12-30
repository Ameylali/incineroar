import re
from typing import Generator

import pytest
from playwright.sync_api import Page, expect

from src.models.user import User
from src.pages.account import AccountPage
from src.pages.login import LoginPage
from src.util.api import APIError, IncineroarAPI, create_authenticated_api
from src.util.names import prefixed_name


class TestAccount:
    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.login_page = LoginPage(page)
        self.account_page = AccountPage(page)

    @pytest.fixture
    def new_user(self, page: Page) -> Generator[User, None, None]:
        """A new account, so that the seeded ones keep their passwords."""
        user = User(prefixed_name("pw"), "user", "first-password")
        self.login_page.navigate()
        self.login_page.sign_up_button.click()
        self.login_page.username_input.fill(user.username)
        self.login_page.password_input.fill(user.password)
        self.login_page.confirm_password_input.fill(user.password)
        self.login_page.sign_up_button.click()
        expect(self.login_page.sign_in_button).to_be_visible()

        yield user

        create_authenticated_api(user.username, user.password).delete_current_user()

    def test_change_password(self, page: Page, new_user: User):
        self.login_page.login(new_user)
        expect(page).to_have_url(re.compile("/home"))
        self.account_page.navigate()

        self.account_page.change_password("not-my-password", "second-password")
        expect(self.account_page.incorrect_password_error).to_be_visible()

        self.account_page.change_password(new_user.password, "second-password")
        expect(self.account_page.changed_message).to_be_visible()
        old_password, new_user.password = new_user.password, "second-password"

        with pytest.raises(APIError):
            IncineroarAPI().authenticate(new_user.username, old_password)
        assert IncineroarAPI().authenticate(new_user.username, new_user.password)
