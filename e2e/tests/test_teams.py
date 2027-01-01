import re

import pytest
from playwright.sync_api import Page, Request, expect

from src.models.team import Team
from src.models.tournament import Tournament
from src.models.user import User
from src.pages.login import LoginPage
from src.pages.teams import TeamPage, TeamsPage
from src.util.names import prefixed_name
from tests.conftest import MakeTeam, MakeTournament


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
        self.teams_page.modal_season_option("2026").click()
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


SPEED_TIERS_TEAM = """Garchomp @ Choice Scarf
Ability: Rough Skin
Level: 50
EVs: 252 Spe
Jolly Nature
- Protect

Metagross @ Metagrossite
Ability: Clear Body
Level: 50
EVs: 252 Spe
Jolly Nature
- Protect"""


SPEED_TIERS_TOURNAMENT = """[
  {
    "name": "player 1",
    "decklist": [
      {
        "id": "987",
        "name": "Flutter Mane",
        "teratype": "Fairy",
        "ability": "Protosynthesis",
        "item": "Choice Scarf",
        "badges": ["Moonblast"]
      },
      {
        "id": "641",
        "name": "Tornadus",
        "teratype": "Ghost",
        "ability": "Prankster",
        "item": "Covert Cloak",
        "badges": ["Tailwind"]
      }
    ]
  },
  {
    "name": "player 2",
    "decklist": [
      {
        "id": "987",
        "name": "Flutter Mane",
        "teratype": "Fairy",
        "ability": "Protosynthesis",
        "item": "Booster Energy",
        "badges": ["Moonblast"]
      }
    ]
  }
]"""


OTHER_FORMAT_TOURNAMENT = """[
  {
    "name": "player 1",
    "decklist": [
      {
        "id": "641",
        "name": "Tornadus",
        "teratype": "Ghost",
        "ability": "Prankster",
        "item": "Choice Scarf",
        "badges": ["Tailwind"]
      }
    ]
  }
]"""


class TestTeamSpeedTiers:
    team: Team
    user: User
    # Only this run's tournaments are in them, so their top 50 is known
    format: str
    other_format: str

    @pytest.fixture(autouse=True, scope="class")
    def setup_data(
        self,
        random_user: User,
        random_admin: User,
        make_team: MakeTeam,
        make_tournament: MakeTournament,
    ):
        self.__class__.user = random_user
        self.__class__.format = prefixed_name("speed")
        self.__class__.other_format = prefixed_name("other speed")
        make_tournament(
            random_admin,
            Tournament(
                prefixed_name("speed tiers"),
                2025,
                self.format,
                SPEED_TIERS_TOURNAMENT,
                source="pokedata",
            ),
        )
        make_tournament(
            random_admin,
            Tournament(
                prefixed_name("other speed tiers"),
                2025,
                self.other_format,
                OTHER_FORMAT_TOURNAMENT,
                source="pokedata",
            ),
        )
        self.__class__.team = make_team(
            self.user,
            Team(prefixed_name("speed tiers"), 2025, self.format, SPEED_TIERS_TEAM),
        )

    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.team_page = TeamPage(page)
        login_page = LoginPage(page)
        login_page.login(self.user)

        expect(page).to_have_url(re.compile("/home"))

        assert self.team.id is not None
        self.team_page.navigate(self.team.id)
        self.team_page.speed_tiers_tab.click()

    def test_speed_tiers(self):
        # The base stats come from PokéAPI, so the first load can be slow
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^507garchompChoice Scarf×2: Tailwind, \+2$"),
                re.compile(r"^356metagrossMega×2: Tailwind, \+2$"),
                re.compile(r"^268metagross×2: Tailwind, \+2$"),
                re.compile(r"^253garchompChoice Scarf$"),
                re.compile(r"^178metagrossMega$"),
                re.compile(r"^134metagross$"),
            ],
            timeout=15_000,
        )

    def test_compare_speed_tiers(self):
        # The checkboxes are controlled, so wait for each to re-render
        for side in ("your team", "others"):
            x2_checkbox = self.team_page.speed_group_checkbox("×2", side)
            x2_checkbox.click()
            expect(x2_checkbox).not_to_be_checked()
        self.team_page.compare_select.fill("flutter-mane")
        self.team_page.compare_option("flutter-mane").click()
        self.team_page.compare_button.click()

        # The team stands out from the Pokémon it's compared with
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^253garchompYour teamChoice Scarf$"),
                re.compile(r"^205flutter-maneFastest$"),
                re.compile(r"^178metagrossYour teamMega$"),
                re.compile(r"^134metagrossYour team$"),
            ],
            timeout=15_000,
        )

        self.team_page.trick_room_switch.click()

        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^134metagrossYour team$"),
                re.compile(r"^178metagrossYour teamMega$"),
                re.compile(r"^205flutter-maneFastest$"),
                re.compile(r"^253garchompYour teamChoice Scarf$"),
            ]
        )

        self.team_page.stop_comparing_button("flutter-mane", "Fastest").click()

        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^134metagross$"),
                re.compile(r"^178metagrossMega$"),
                re.compile(r"^253garchompChoice Scarf$"),
            ]
        )

    def test_outspeed_top_50_under_tailwind(self, page: Page):
        # Tailwind on the team's side only
        x2_checkbox = self.team_page.speed_group_checkbox("×2", "others")
        x2_checkbox.click()
        expect(x2_checkbox).not_to_be_checked()
        self.team_page.top_50_button(self.format).click()

        expect(
            page.get_by_text(
                f"The 2 most used Pokémon in {self.format} on 2 teams from 1 tournament"
            )
        ).to_be_visible()
        # Booster Energy only activates Protosynthesis, so it's no build.
        # Tournaments name Pokémon as PokéAPI does
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^507garchompYour teamChoice Scarf×2: Tailwind, \+2$"),
                re.compile(r"^356metagrossYour teamMega×2: Tailwind, \+2$"),
                re.compile(
                    r"^307flutter-maneFastestProtosynthesis50% of teamsChoice Scarf$"
                ),
                re.compile(r"^268metagrossYour team×2: Tailwind, \+2$"),
                re.compile(r"^253garchompYour teamChoice Scarf$"),
                re.compile(r"^205flutter-maneFastestProtosynthesis50% of teams$"),
                re.compile(r"^179tornadus-incarnateFastest50% of teams$"),
                re.compile(r"^178metagrossYour teamMega$"),
                re.compile(r"^134metagrossYour team$"),
            ],
            timeout=15_000,
        )

    def test_preview_changes_to_the_team(self, page: Page):
        for side in ("your team", "others"):
            x2_checkbox = self.team_page.speed_group_checkbox("×2", side)
            x2_checkbox.click()
            expect(x2_checkbox).not_to_be_checked()
        expect(self.team_page.speed_tier_rows).to_have_count(3, timeout=15_000)
        self.team_page.preview_toggle.click()

        self.team_page.preview_select("garchomp item").click()
        self.team_page.preview_option("No item").click()
        self.team_page.preview_select("metagross nature").click()
        page.keyboard.type("brave")
        self.team_page.preview_option("Brave (+Atk, −Spe)").click()

        # Nothing is saved: the ladder moves, and each set says what it was
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^169garchompEdited$"),
                re.compile(r"^145metagrossMegaEdited$"),
                re.compile(r"^109metagrossEdited$"),
            ]
        )
        expect(page.get_by_text("(was 253)")).to_be_visible()
        expect(page.get_by_text("(was 178)")).to_be_visible()

        self.team_page.reset_preview_button.click()

        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^253garchompChoice Scarf$"),
                re.compile(r"^178metagrossMega$"),
                re.compile(r"^134metagross$"),
            ]
        )

    def test_compare_with_top_50_of_another_format(self, page: Page):
        for side in ("your team", "others"):
            x2_checkbox = self.team_page.speed_group_checkbox("×2", side)
            x2_checkbox.click()
            expect(x2_checkbox).not_to_be_checked()
        self.team_page.other_format_select.fill(self.other_format)
        self.team_page.other_format_option(
            f"{self.other_format} · 1 tournament"
        ).click()
        self.team_page.top_50_button(self.other_format).click()

        expect(
            page.get_by_text(
                f"The 1 most used Pokémon in {self.other_format} on 1 team from 1 tournament"
            )
        ).to_be_visible()
        # Its rows are tagged with the format
        other_format = re.escape(self.other_format)
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(
                    rf"^268tornadus-incarnateFastest{other_format}100% of teamsChoice Scarf$"
                ),
                re.compile(r"^253garchompYour teamChoice Scarf$"),
                re.compile(r"^178metagrossYour teamMega$"),
                re.compile(r"^134metagrossYour team$"),
            ],
            timeout=15_000,
        )
        expect(self.team_page.top_50_button(self.other_format)).to_be_disabled()
