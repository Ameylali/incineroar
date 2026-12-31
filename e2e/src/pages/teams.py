import re
from datetime import datetime

from playwright.sync_api import Page

from src.util.constants import NEXT_PUBLIC_APP_URL


class TeamsPage:
    def __init__(self, page: Page):
        self.page = page
        self.import_team_button = page.get_by_role(
            "button", name="plus-circle Import team"
        )
        self.row_action_edit_button = page.get_by_role("menuitem", name="Edit")
        self.row_action_delete_button = page.get_by_role("menuitem", name="Delete")
        self.row_action_copy_button = page.get_by_role(
            "menuitem", name="Copy Showdown paste"
        )
        self.copy_paste_button = page.get_by_role("button", name="Copy Showdown paste")
        self.copied_message = page.get_by_text("Team copied as a Showdown paste")
        dialog = page.get_by_role("dialog")
        self.confirm_delete_button = dialog.get_by_role("button", name="Delete")
        self.cancel_delete_button = dialog.get_by_role("button", name="Cancel")

        self.team_modal = {
            "name": self.page.get_by_role("textbox", name="Name"),
            "description": self.page.get_by_role("textbox", name="Description"),
            "format": self.page.get_by_role("textbox", name="Format"),
            "season": self.page.get_by_label("Import new team").get_by_text(
                str(datetime.now().year)
            ),
            "data": self.page.get_by_role("textbox", name="Data"),
            "tags": self.page.get_by_role("combobox", name="Tags"),
            "submit_button": self.page.get_by_role("button", name="Submit"),
            "save_changes_button": self.page.get_by_role("button", name="Save changes"),
            "cancel_changes_button": self.page.get_by_role("button", name="Cancel"),
            "new_version": self.page.get_by_role(
                "checkbox", name=re.compile("Save as a new version")
            ),
        }

    def navigate(self):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/teams")

    def row_actions_button(self, name: str):
        return self.page.get_by_role("row", name=name).get_by_role("button")

    def row_link(self, name: str):
        return self.page.get_by_role("link", name=name)

    def modal_season_option(self, year: str):
        return self.page.get_by_title(year)


class TeamPage:
    def __init__(self, page: Page):
        self.page = page
        self.versions_tab = page.get_by_role("tab", name="Versions")
        self.versions_panel = page.get_by_role("tabpanel", name="Versions")
        self.one_version_hint = self.versions_panel.get_by_text(
            "Changing the paste of this team saves a new version"
        )
        self.confirm_restore_button = page.get_by_role("dialog").get_by_role(
            "button", name="Restore"
        )

    def navigate(self, team_id: str):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/teams/{team_id}")

    def _header(self, version: int):
        # The exact label, as headers also name other versions ("+5 pts vs v1")
        return self.page.locator(".ant-collapse-header").filter(
            has=self.page.get_by_text(f"v{version}", exact=True)
        )

    def version_header(self, version: int):
        return self.versions_panel.locator(self._header(version))

    def version(self, version: int):
        return self.versions_panel.locator(".ant-collapse-item").filter(
            has=self._header(version)
        )

    def chart_point(self, version: int):
        return self.versions_panel.get_by_role(
            "figure", name="Win rate by version"
        ).get_by_role("button", name=re.compile(f"^v{version}: "))

    def show_paste_button(self, version: int):
        return self.version(version).get_by_role("button", name="Show paste")
