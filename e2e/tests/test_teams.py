import re

import pytest
from playwright.sync_api import Page, Request, expect

from src.models.team import Team
from src.models.training import Battle, Training
from src.models.user import User
from src.pages.login import LoginPage
from src.pages.teams import TeamPage, TeamsPage
from src.pages.training import BattlePage
from src.util.names import prefixed_name
from tests.conftest import MakeBattle, MakeTeam, MakeTraining


class TestTeams:
    teams: list[Team]
    user: User
    prefix: str

    @pytest.fixture(autouse=True, scope="class")
    def setup_data(self, random_user: User, make_team: MakeTeam, test_prefix: str):
        self.__class__.user = random_user
        self.__class__.prefix = test_prefix
        self.__class__.teams = [
            make_team(self.user, Team(prefixed_name("team 1"), 2025, "reg f", "regirock")),
            make_team(self.user, Team(prefixed_name("team 2"), 2025, "reg h", "regice")),
            make_team(
                self.user,
                Team(
                    prefixed_name("team 3"),
                    2025,
                    "reg j",
                    "registeel",
                    description="my test description",
                    tags=["tag1", "tag2"],
                ),
            ),
        ]

    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.teams_page = TeamsPage(page)
        login_page = LoginPage(page)
        login_page.login(self.user)

        expect(page).to_have_url(re.compile("/home"))

        self.teams_page.navigate()

    def test_import_team(self, page: Page):
        import_name = prefixed_name("import test")
        self.teams_page.import_team_button.click()
        self.teams_page.team_modal["name"].click()
        self.teams_page.team_modal["name"].fill(import_name)
        self.teams_page.team_modal["name"].press("Tab")
        self.teams_page.team_modal["description"].fill("description test")
        self.teams_page.team_modal["season"].click()
        self.teams_page.modal_season_option("2026")
        self.teams_page.team_modal["format"].click()
        self.teams_page.team_modal["format"].fill("reg f")
        page.locator(".ant-select-selection-overflow").click()
        self.teams_page.team_modal["tags"].fill("tag1")
        self.teams_page.team_modal["tags"].press("Enter")
        self.teams_page.team_modal["tags"].fill("tag2")
        self.teams_page.team_modal["tags"].press("Enter")
        self.teams_page.team_modal["data"].fill("mimikyu")
        self.teams_page.team_modal["submit_button"].click()

        expect(self.teams_page.row_link(import_name)).to_be_visible()

        self.teams_page.row_actions_button(import_name).click()
        self.teams_page.row_action_edit_button.click()

        expect(self.teams_page.team_modal["name"]).to_have_value(import_name)
        expect(self.teams_page.team_modal["description"]).to_have_value(
            "description test"
        )
        expect(page.get_by_title("2026")).to_be_visible()
        expect(self.teams_page.team_modal["format"]).to_have_value("reg f")
        expect(page.get_by_text("tag1")).to_be_visible()
        expect(page.get_by_text("tag2")).to_be_visible()
        expect(self.teams_page.team_modal["data"]).to_have_value("mimikyu")

        self.teams_page.team_modal["cancel_changes_button"].click()
        self.teams_page.row_actions_button(import_name).click()
        self.teams_page.row_action_delete_button.click()
        self.teams_page.confirm_delete_button.click()

        expect(self.teams_page.row_link(import_name)).not_to_be_visible()

    def test_edit_team(self):
        original_name = self.teams[0].name
        updated_name = prefixed_name("updated team 1")
        self.teams_page.row_actions_button(original_name).click()
        self.teams_page.row_action_edit_button.click()
        self.teams_page.team_modal["description"].dblclick()
        self.teams_page.team_modal["description"].fill("updated description")
        self.teams_page.team_modal["name"].click()
        self.teams_page.team_modal["name"].fill(updated_name)
        self.teams_page.team_modal["save_changes_button"].click()

        expect(self.teams_page.row_link(updated_name)).to_be_visible()

    def test_delete_team(self):
        delete_name = self.teams[1].name
        self.teams_page.row_actions_button(delete_name).click()
        self.teams_page.row_action_delete_button.click()
        self.teams_page.confirm_delete_button.click()

        expect(self.teams_page.row_link(delete_name)).not_to_be_visible()

    def test_cancel_delete_team(self):
        keep_name = self.teams[2].name
        self.teams_page.row_actions_button(keep_name).click()
        self.teams_page.row_action_delete_button.click()
        self.teams_page.cancel_delete_button.click()

        expect(self.teams_page.confirm_delete_button).not_to_be_visible()
        expect(self.teams_page.row_link(keep_name)).to_be_visible()

    def test_navigate_to_team(self, page: Page):
        navigate_name = self.teams[2].name
        self.teams_page.row_link(navigate_name).click()

        expect(page).to_have_url(re.compile(f"/teams/{self.teams[2].id}"))
        expect(page.get_by_text("registeel")).to_be_visible()
        expect(page.get_by_role("main")).to_contain_text("2025 - reg j")
        expect(page.get_by_role("main")).to_contain_text("my test description")
        expect(page.get_by_text("tag1")).to_be_visible()
        expect(page.get_by_text("tag2")).to_be_visible()

    def test_copy_team_paste(self, page: Page):
        page.context.grant_permissions(["clipboard-read", "clipboard-write"])
        copy_team = self.teams[2]
        self.teams_page.row_actions_button(copy_team.name).click()
        self.teams_page.row_action_copy_button.click()

        expect(self.teams_page.copied_message).to_be_visible()
        assert page.evaluate("navigator.clipboard.readText()") == copy_team.data

    def test_copy_team_paste_from_team_page(self, page: Page):
        page.context.grant_permissions(["clipboard-read", "clipboard-write"])
        copy_team = self.teams[2]
        self.teams_page.row_link(copy_team.name).click()
        self.teams_page.copy_paste_button.click()

        expect(self.teams_page.copied_message).to_be_visible()
        assert page.evaluate("navigator.clipboard.readText()") == copy_team.data


VERSIONS_PASTE = """Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
- Fake Out
- Parting Shot"""

GOGGLES_PASTE = VERSIONS_PASTE.replace("Sitrus Berry", "Safety Goggles")


class TestTeamVersions:
    user: User
    teams: dict[str, Team]
    training: Training
    chart_training: Training
    battle: Battle

    @pytest.fixture(autouse=True, scope="class")
    def setup_data(
        self,
        random_user: User,
        make_team: MakeTeam,
        make_training: MakeTraining,
        make_battle: MakeBattle,
    ):
        self.__class__.user = random_user
        self.__class__.teams = {
            key: make_team(
                self.user,
                Team(prefixed_name(f"versions {key}"), 2025, "reg h", VERSIONS_PASTE),
            )
            for key in ("new", "restore", "fix", "chart")
        }
        self.__class__.training = make_training(
            self.user,
            Training(
                prefixed_name("versions training"),
                season=2025,
                format="reg h",
                team_id=self.teams["new"].id,
            ),
        )
        self.__class__.chart_training = make_training(
            self.user,
            Training(
                prefixed_name("versions chart training"),
                season=2025,
                format="reg h",
                team_id=self.teams["chart"].id,
            ),
        )
        assert self.training.id is not None
        self.__class__.battle = make_battle(
            self.user,
            self.training.id,
            Battle(prefixed_name("versions battle"), "", result="win"),
        )

    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.teams_page = TeamsPage(page)
        self.team_page = TeamPage(page)
        login_page = LoginPage(page)
        login_page.login(self.user)

        expect(page).to_have_url(re.compile("/home"))

    def save_paste(self, team: Team, paste: str, new_version: bool = True):
        self.teams_page.navigate()
        self.teams_page.row_actions_button(team.name).click()
        self.teams_page.row_action_edit_button.click()
        self.teams_page.team_modal["data"].fill(paste)
        new_version_checkbox = self.teams_page.team_modal["new_version"]
        expect(new_version_checkbox).to_be_checked()
        if not new_version:
            new_version_checkbox.click()
            expect(new_version_checkbox).not_to_be_checked()
        self.teams_page.team_modal["save_changes_button"].click()
        expect(self.teams_page.team_modal["save_changes_button"]).not_to_be_visible()

        assert team.id is not None
        self.team_page.navigate(team.id)
        self.team_page.versions_tab.click()

    def test_save_changed_paste_as_new_version(self, page: Page):
        team = self.teams["new"]
        self.save_paste(team, GOGGLES_PASTE)

        expect(self.team_page.version_header(2)).to_contain_text("Current")
        expect(self.team_page.version_header(2)).to_contain_text("No battles")
        expect(self.team_page.version(2)).to_contain_text(
            "Sitrus Berry → Safety Goggles"
        )
        expect(self.team_page.version_header(1)).to_contain_text("100% wins")
        expect(self.team_page.version_header(1)).to_contain_text("1W 0L · 1 battle")

        # The battle keeps the version it was played with
        assert self.training.id is not None and self.battle.id is not None
        battle_page = BattlePage(page)
        battle_page.navigate(self.training.id, self.battle.id)
        expect(page.get_by_role("main")).to_contain_text(f"Team: {team.name} · v1")
        battle_page.edit_button.click()
        selected_version = page.get_by_title("v1", exact=True)
        expect(selected_version).to_be_visible()
        selected_version.click()
        expect(page.get_by_title("v2 (current)", exact=True)).to_be_visible()

    def test_restore_version(self, page: Page):
        self.save_paste(self.teams["restore"], GOGGLES_PASTE)

        self.team_page.version_header(1).click()
        self.team_page.version(1).get_by_role("button", name="Restore").click()
        self.team_page.confirm_restore_button.click()

        expect(page.get_by_text("v1 is the current paste again")).to_be_visible()
        expect(self.team_page.version_header(3)).to_contain_text("Current")
        expect(self.team_page.version(3)).to_contain_text(
            "Safety Goggles → Sitrus Berry"
        )

    def test_change_paste_of_current_version(self):
        self.save_paste(self.teams["fix"], GOGGLES_PASTE, new_version=False)

        expect(self.team_page.one_version_hint).to_be_visible()
        expect(self.team_page.version_header(1)).to_contain_text("Current")
        self.team_page.show_paste_button(1).click()
        expect(self.team_page.version(1).locator("pre")).to_contain_text(
            "Incineroar @ Safety Goggles"
        )

    def test_chart_opens_a_version(self, page: Page, make_battle: MakeBattle):
        assert self.chart_training.id is not None
        make_battle(
            self.user,
            self.chart_training.id,
            Battle(prefixed_name("chart v1 battle"), "", result="loose"),
        )
        self.save_paste(self.teams["chart"], GOGGLES_PASTE)
        make_battle(
            self.user,
            self.chart_training.id,
            Battle(prefixed_name("chart v2 battle"), "", result="win"),
        )
        page.reload()
        self.team_page.versions_tab.click()

        expect(self.team_page.chart_point(1)).to_have_accessible_name(
            "v1: 0% wins, 0W 1L, 1 battle"
        )
        expect(self.team_page.chart_point(2)).to_have_accessible_name(
            "v2: 100% wins, 1W 0L, 1 battle"
        )
        expect(self.team_page.version_header(1)).to_have_attribute(
            "aria-expanded", "false"
        )
        self.team_page.chart_point(1).click()
        expect(self.team_page.version_header(1)).to_have_attribute(
            "aria-expanded", "true"
        )
        expect(self.team_page.version_header(1)).to_be_focused()
