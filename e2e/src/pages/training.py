import re
from typing import Union

from playwright.sync_api import Page

from src.util.constants import NEXT_PUBLIC_APP_URL


class TrainingsPage:
    def __init__(self, page: Page):
        self.page = page
        self.add_training_button = self.page.get_by_role(
            "button", name="plus-circle Add training"
        )
        self.new_battle_button = self.page.get_by_role(
            "button", name="plus-circle New battle"
        )
        self.row_action_edit_button = self.page.get_by_role("menuitem", name="Edit")
        self.row_action_delete_button = self.page.get_by_role("menuitem", name="Delete")
        dialog = self.page.get_by_role("dialog")
        self.confirm_delete_button = dialog.get_by_role("button", name="Delete")
        self.cancel_delete_button = dialog.get_by_role("button", name="Cancel")
        self.training_modal = {
            "name": self.page.get_by_role("textbox", name="Name"),
            "format": self.page.get_by_role("textbox", name="Format"),
            "season": self.page.locator("#createTraining_season"),
            "season-edit": self.page.locator("#editTraining_season"),
            "team": self.page.get_by_role("combobox", name="Team :"),
            "description": self.page.get_by_role("textbox", name="Description"),
            "submit": self.page.get_by_role("button", name="Submit"),
            "update": self.page.get_by_role("button", name="Update"),
            "cancel": self.page.get_by_role("button", name="Cancel"),
        }

    def navigate(self):
        return self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/training")

    def training_link(self, name: str):
        return self.page.get_by_role("link", name=name)

    def row_actions_button(self, name: str):
        return self.page.get_by_role("row", name=name).get_by_role("button")

    def modal_season_option(self, year: int):
        return self.page.get_by_title(str(year))

    def modal_team_option(self, name: str):
        return self.page.get_by_text(name)

    def modal_season_item(self, value: str):
        return self.page.get_by_label("Edit training").get_by_title(value)

    def modal_team_item(self, value: str):
        return self.page.get_by_title(value)

    def training_row_checkbox(self, training_name: str):
        """Get checkbox for a specific training row"""
        # Look for row that contains the training name and has Type=Training
        return self.page.locator(
            f"tr:has-text('{training_name}'):has-text('Training')"
        ).locator("label")

    def battle_row_checkbox(self, battle_name: str):
        """Get checkbox for a specific battle row"""
        # Look for row that contains the battle name and has Type=Battle
        return self.page.locator(
            f"tr:has-text('{battle_name}'):has-text('Battle')"
        ).locator("label")

    def bulk_analyze_button(self, count: int):
        """Get the bulk analyze button with specific count"""
        return self.page.get_by_role("button", name=f"Analyze {count} selected")

    def bulk_analyze_button_any(self):
        """Get any bulk analyze button (for checking visibility)"""
        return self.page.get_by_role("button", name=re.compile(r"Analyze \d+ selected"))


class DetailedTrainingPage:
    def __init__(self, page: Page):
        self.page = page
        self.add_battle_button = self.page.get_by_role(
            "button", name="plus-circle New battle"
        )
        self.import_battle_button = self.page.get_by_role(
            "button", name="plus-circle Import battle"
        )
        self.analyze_button = self.page.get_by_role(
            "button", name="radar-chart Analyze"
        )
        self.edit_button = self.page.get_by_role("button", name="edit Edit")
        self.training_tab = self.page.get_by_role("tab", name="Training")
        self.edit_action_button = self.page.get_by_role("menuitem", name="Edit", exact=True)
        self.quick_edit_action_button = self.page.get_by_role("menuitem", name="Quick edit", exact=True)
        self.delete_action_button = self.page.get_by_role("menuitem", name="Delete")
        self.training_modal = {
            "name": self.page.get_by_role("textbox", name="Name"),
            "format": self.page.get_by_role("textbox", name="Format"),
            "season": self.page.locator("#createTraining_season"),
            "season-edit": self.page.locator("#editTraining_season"),
            "description": self.page.get_by_role("textbox", name="Description"),
            "update": self.page.get_by_role("button", name="Update"),
        }
        self.import_modal = {
            "username": self.page.get_by_role("textbox", name="Username"),
            "file-picker": self.page.get_by_role(
                "button", name="inbox Click or drag files to"
            ),
            "links": self.page.get_by_role("textbox", name="Links"),
            "import": self.page.get_by_role("button", name="Import", exact=True),
        }

    def navigate(self, training_id: str):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/training/{training_id}")

    def battle_link(self, name: str):
        return self.page.get_by_role("link", name=name)

    def row_actions_button(self, name: str):
        return self.page.get_by_role("row", name=name).get_by_role("button")


class AnalyzeTrainingPage:
    def __init__(self, page: Page):
        self.page = page
        self.matchups_tab = self.page.get_by_role("tab", name="Matchups")
        self.pokemon_tab = self.page.get_by_role("tab", name="Pokemon")
        self.key_actions_tab = self.page.get_by_role("tab", name="Key Actions")
        self.all_matches_tab = self.page.get_by_role("tab", name="Matchups")
        self.openings_tab = self.page.get_by_role("tab", name="Openings")
        self.usage_tab = self.page.get_by_role("tab", name="Usage")
        self.moves_tab = self.page.get_by_role("tab", name="Moves")
        self.kos_tab = self.page.get_by_role("tab", name="KOs")
        self.faints_tab = self.page.get_by_role("tab", name="Faints")
        self.switches_tab = self.page.get_by_role("tab", name="Switches")
        self.my_poke_key_actions_tab = self.page.get_by_role(
            "tab", name="My pokemon key actions"
        )
        self.rival_poke_key_actions_tab = self.page.get_by_role(
            "tab", name="Rival pokemon key actions"
        )

    def navigate(self, training_id: str):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/training/{training_id}/analyze")

    def expand_row(self, name: str):
        return self.page.get_by_role("row", name=name).get_by_label("Expand row")


class BulkAnalyticsPage(AnalyzeTrainingPage):
    def navigate(self, training_ids: str):
        """Navigate to bulk analytics page with multiple training IDs"""
        self.page.goto(
            f"{NEXT_PUBLIC_APP_URL}/home/training/analytics?ids={training_ids}"
        )


class BattlePage:
    def __init__(self, page: Page):
        self.page = page
        self.edit_button = self.page.get_by_role("button", name="edit")

        # Form fields
        self.battle_form = {
            "name": self.page.get_by_role("textbox", name="Name"),
            "result": self.page.get_by_role("combobox", name="result input"),
            "season": self.page.get_by_role("combobox", name="season select"),
            "format": self.page.get_by_role("textbox", name="format input"),
            "teams": self.page.get_by_role("combobox", name="teams select"),
            "notes": self.page.get_by_role("textbox", name="Notes"),
            "save": self.page.get_by_role("button", name="Save"),
        }

        # Turn and action controls
        self.add_tab_button = self.page.get_by_role("button", name="Add turn")
        self.add_action_button = self.page.get_by_role("button", name="plus Add action")

        # The teams the battle showed, and the damage calculator with them
        self.rival_team = self.page.get_by_role("list", name="Rival's team")
        self.calculator_panel = self.page.get_by_role(
            "button", name="Damage calculator"
        )
        # Edit mode's result cards have Notes buttons, so match the card title
        self.notes_card = self.page.locator(".ant-card").filter(
            has=self.page.locator(".ant-card-head-title").get_by_text(
                "Notes", exact=True
            )
        )

    def navigate(self, training_id: str, battle_id: str):
        self.page.goto(f"{NEXT_PUBLIC_APP_URL}/home/training/{training_id}/{battle_id}")

    def select_option(self, title: str, nth: Union[int, None] = None):
        selector = self.page.get_by_title(title)
        if nth is not None:
            selector = selector.nth(nth)
        return selector

    def get_action_field(self, turn_index: int, action_index: int, field: str):
        return self.page.locator(
            f"#editBattle_turns_{turn_index}_actions_{action_index}_{field}"
        )

    def get_action_player_field(self, turn_index: int, action_index: int):
        return self.get_action_field(turn_index, action_index, "player")

    def get_action_targets_field(self, turn_index: int, action_index: int):
        return self.get_action_field(turn_index, action_index, "targets")

    def get_action_combobox(self, name: str):
        return self.page.get_by_role("combobox", name=f"{name} input")

    def get_turn_action_type(self, label_name: str = "Turn"):
        return self.page.get_by_label(label_name).get_by_text("move")

    def turn_tab(self, number: int):
        """In edit mode, each turn is a tab"""
        return self.page.get_by_role("tab", name=f"Turn {number}", exact=True)

    def calc_move_button(self, move: str, user: str):
        return self.page.get_by_role(
            "button", name=f"Calc {move} from {user}", exact=True
        )

    def calc_select(self, label: str):
        # A chosen value covers the search input, so click the whole select
        return self.page.locator(".ant-select").filter(
            has=self.page.get_by_role("combobox", name=label, exact=True)
        )

    def calc_option(self, label: str):
        # The side's Pokémon come first, then any Pokémon
        return (
            self.page.locator(".ant-select-dropdown:visible")
            .get_by_title(label, exact=True)
            .first
        )

    def calc_result(self, attacker: str, defender: str, move: str):
        """A move's result, in the card of the direction it hits"""
        direction = self.page.locator(".ant-card").filter(
            has=self.page.get_by_text(f"{attacker} → {defender}", exact=True)
        )
        return direction.get_by_role("listitem").filter(
            has=self.page.get_by_text(move, exact=True)
        )

    def add_to_notes_button(self, move: str):
        return self.page.get_by_role("button", name=f"Add {move} to notes")
