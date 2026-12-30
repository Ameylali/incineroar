from playwright.sync_api import Page

from src.util.constants import NEXT_PUBLIC_APP_URL


class AccountPage:
    def __init__(self, page: Page):
        self.page = page
        self.current_password_input = page.get_by_label("Current password")
        self.new_password_input = page.get_by_label("New password", exact=True)
        self.confirm_password_input = page.get_by_label("Confirm new password")
        self.update_password_button = page.get_by_role("button", name="Update password")
        self.changed_message = page.get_by_text("Password changed")
        self.incorrect_password_error = page.get_by_text(
            "Current password is incorrect"
        )

    def signed_in_as(self, username: str):
        return self.page.get_by_text(f"Signed in as {username}")

    def navigate(self):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/account")

    def change_password(self, current_password: str, new_password: str):
        self.current_password_input.fill(current_password)
        self.new_password_input.fill(new_password)
        self.confirm_password_input.fill(new_password)
        self.update_password_button.click()
