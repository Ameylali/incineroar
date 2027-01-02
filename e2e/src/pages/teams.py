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
        self.matchups_tab = page.get_by_role("tab", name="Matchups")
        # Matchups opens on its Speed view
        self.speed_tier_rows = page.get_by_role(
            "tabpanel", name="Matchups"
        ).get_by_role("listitem")
        self.trick_room_switch = page.get_by_role(
            "switch", name="Trick Room: slowest first"
        )
        self.compare_select = page.get_by_role(
            "combobox", name="Pokémon to compare with"
        )
        self.compare_button = page.get_by_role("button", name="plus Compare")
        self.other_format_select = page.get_by_role(
            "combobox", name="Another format"
        )
        self.preview_toggle = page.get_by_text("Try changes to your team")
        self.reset_preview_button = page.get_by_role("button", name="undo Reset all")
        self.update_team_button = page.get_by_role("button", name="save Update team")
        self.confirm_update_button = page.get_by_role("button", name="Save version")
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

    def speed_group_checkbox(self, label: str, side: str = "your team"):
        return self.page.get_by_role(
            "checkbox", name=f"{label} for {side}", exact=True
        )

    def top_50_button(self, team_format: str):
        return self.page.get_by_role("button", name=f"plus Top 50 of {team_format}")

    def compare_option(self, species: str):
        return self.page.get_by_title(species, exact=True)

    def other_format_option(self, label: str):
        return self.page.get_by_title(label, exact=True)

    def preview_select(self, label: str):
        # A chosen value covers the search input, so click the whole select
        return self.page.locator(".ant-select").filter(
            has=self.page.get_by_role("combobox", name=label, exact=True)
        )

    def preview_option(self, label: str):
        return self.page.locator(".ant-select-dropdown:visible").get_by_title(
            label, exact=True
        )

    def stop_comparing_button(self, species: str, preset: str):
        return self.page.get_by_role(
            "button", name=f"Stop comparing with {species} ({preset})"
        )

    def _radio_label(self, name: str):
        # antd hides radio inputs, so click their labels
        return self.page.locator("label").filter(
            has=self.page.get_by_role("radio", name=name, exact=True)
        )

    def damage_view(self):
        return self.page.get_by_role("tab", name="Damage", exact=True)

    def damage_rows(self):
        return self.page.get_by_role("tabpanel", name="Matchups").locator(
            ".ant-list-item"
        )

    def damage_member(self, species: str):
        return self._radio_label(species)

    def calc_pair_button(self, member: str, rival: str):
        return self.page.get_by_role("button", name=f"Calc {member} vs {rival}")

    def matchup_calculator(self):
        # Each direction's results are cards inside this one
        return self.page.locator(".ant-card").filter(
            has=self.page.get_by_role("button", name="Close the calculator")
        )

    def matchup_result(self, attacker: str, defender: str, move: str):
        direction = (
            self.matchup_calculator()
            .locator(".ant-card")
            .filter(has=self.page.get_by_text(f"{attacker} → {defender}", exact=True))
        )
        return direction.get_by_role("listitem").filter(
            has=self.page.get_by_text(move, exact=True)
        )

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
