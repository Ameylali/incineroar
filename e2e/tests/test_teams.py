import re

import pytest
from playwright.sync_api import Page, Request, expect

from src.models.team import Team
from src.models.tournament import Tournament
from src.models.training import Battle, Training
from src.models.user import User
from src.pages.login import LoginPage
from src.pages.teams import TeamPage, TeamsPage
from src.pages.training import BattlePage
from src.util.names import prefixed_name
from tests.conftest import MakeBattle, MakeTeam, MakeTournament, MakeTraining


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
    # Updated by a test, so the others keep theirs
    updated_team: Team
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
        self.__class__.updated_team = make_team(
            self.user,
            Team(
                prefixed_name("speed tiers update"),
                2025,
                self.format,
                SPEED_TIERS_TEAM,
            ),
        )

    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.team_page = TeamPage(page)
        login_page = LoginPage(page)
        login_page.login(self.user)

        expect(page).to_have_url(re.compile("/home"))

        assert self.team.id is not None
        self.team_page.navigate(self.team.id)
        self.team_page.matchups_tab.click()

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

    def test_update_the_team_from_the_preview(self, page: Page):
        assert self.updated_team.id is not None
        self.team_page.navigate(self.updated_team.id)
        self.team_page.matchups_tab.click()
        for side in ("your team", "others"):
            x2_checkbox = self.team_page.speed_group_checkbox("×2", side)
            x2_checkbox.click()
            expect(x2_checkbox).not_to_be_checked()
        expect(self.team_page.speed_tier_rows).to_have_count(3, timeout=15_000)
        self.team_page.preview_toggle.click()
        expect(self.team_page.update_team_button).to_be_disabled()

        self.team_page.preview_select("garchomp item").click()
        self.team_page.preview_option("No item").click()
        self.team_page.update_team_button.click()
        self.team_page.confirm_update_button.click()

        # The team has the change, so the preview has none left
        expect(page.get_by_text("Team updated to v2")).to_be_visible()
        expect(self.team_page.speed_tier_rows).to_have_text(
            [
                re.compile(r"^178metagrossMega$"),
                re.compile(r"^169garchomp$"),
                re.compile(r"^134metagross$"),
            ]
        )
        expect(self.team_page.update_team_button).to_be_disabled()

        self.team_page.versions_tab.click()
        expect(self.team_page.version_header(2)).to_contain_text("Current")
        expect(self.team_page.version(2)).to_contain_text("Choice Scarf → none")
        self.team_page.version_header(2).click()
        self.team_page.show_paste_button(2).click()
        paste = self.team_page.version(2).locator("pre")
        expect(paste).to_contain_text("Garchomp\nAbility: Rough Skin")
        expect(paste).to_contain_text("Metagross @ Metagrossite")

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


DAMAGE_TEAM = """Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
EVs: 252 HP / 252 Atk / 4 SpD
Adamant Nature
- Fake Out
- Flare Blitz
- Knock Off
- Parting Shot

Garchomp @ Choice Scarf
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Stomping Tantrum
- Dragon Claw"""

# Half the teams bring Amoonguss, so Flutter Mane is the most used
DAMAGE_TOURNAMENT = """[
  {
    "name": "player 1",
    "decklist": [
      {
        "id": "987",
        "name": "Flutter Mane",
        "teratype": "Fairy",
        "ability": "Protosynthesis",
        "item": "Choice Specs",
        "badges": ["Moonblast", "Shadow Ball"]
      },
      {
        "id": "591",
        "name": "Amoonguss",
        "teratype": "Water",
        "ability": "Regenerator",
        "item": "Rocky Helmet",
        "badges": ["Spore", "Pollen Puff"]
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
        "item": "Choice Specs",
        "badges": ["Moonblast", "Dazzling Gleam"]
      }
    ]
  }
]"""


class TestTeamDamageMatchups:
    team: Team
    user: User
    # Only this run's tournament is in it, so its top 50 is known
    format: str

    @pytest.fixture(autouse=True, scope="class")
    def setup_data(
        self,
        random_user: User,
        random_admin: User,
        make_team: MakeTeam,
        make_tournament: MakeTournament,
    ):
        self.__class__.user = random_user
        self.__class__.format = prefixed_name("damage")
        make_tournament(
            random_admin,
            Tournament(
                prefixed_name("damage"),
                2025,
                self.format,
                DAMAGE_TOURNAMENT,
                source="pokedata",
            ),
        )
        self.__class__.team = make_team(
            self.user,
            Team(prefixed_name("damage"), 2025, self.format, DAMAGE_TEAM),
        )

    @pytest.fixture(autouse=True)
    def setup(self, page: Page):
        self.team_page = TeamPage(page)
        login_page = LoginPage(page)
        login_page.login(self.user)

        expect(page).to_have_url(re.compile("/home"))

        assert self.team.id is not None
        self.team_page.navigate(self.team.id)
        self.team_page.matchups_tab.click()
        self.team_page.damage_view().click()
        self.team_page.top_50_button(self.format).click()

    def test_damage_into_the_top_50(self):
        # The biggest threat first, at its strongest: Specs Flutter Mane
        expect(self.team_page.damage_rows()).to_have_text(
            [
                "flutter-maneChoice Specs100% of teams"
                "You hit: Flare Blitz 65.4–77.7%guaranteed 2HKO"
                "It hits: Moonblast 73.2–86.6%guaranteed 2HKO"
                "It moves first80 vs 205 Speed (Fastest)Calc",
                "amoongussRocky Helmet50% of teams"
                "You hit: Flare Blitz 84.1–100.4%6.3% chance to OHKO"
                "It hits: Pollen Puff 22.7–27.2%50% chance to 4HKO"
                "It moves first80 vs 90 Speed (Fastest)Calc",
            ],
            timeout=15_000,
        )

        self.team_page.damage_member("garchomp").click()

        # Each member uses its own best move, and its own Speed
        expect(self.team_page.damage_rows()).to_have_text(
            [
                "flutter-maneChoice Specs100% of teams"
                "You hit: Stomping Tantrum 41.3–48.7%guaranteed 3HKO"
                "It hits: Moonblast 170.4–201%guaranteed OHKO"
                "You move first253 vs 205 Speed (Fastest)Calc",
                "amoongussRocky Helmet50% of teams"
                "You hit: Dragon Claw 27.6–33%guaranteed 4HKO"
                "It hits: Pollen Puff 26.7–31.6%guaranteed 4HKO"
                "You move first253 vs 90 Speed (Fastest)Calc",
            ]
        )

    def test_calc_a_matchup(self):
        self.team_page.calc_pair_button("incineroar", "flutter-mane").click()

        calculator = self.team_page.matchup_calculator()
        expect(calculator).to_contain_text("incineroar vs flutter-mane", timeout=15_000)
        flare_blitz = self.team_page.matchup_result(
            "Incineroar", "flutter-mane", "Flare Blitz"
        )
        expect(flare_blitz).to_contain_text("65.4 – 77.7%")
        expect(flare_blitz).not_to_contain_text("on a critical hit")

        # The calculator tries scenarios the list doesn't, like a crit
        crit = flare_blitz.get_by_role("checkbox", name="Flare Blitz crits")
        crit.click()
        expect(crit).to_be_checked()
        expect(flare_blitz).to_contain_text("on a critical hit")

        calculator.get_by_role("button", name="Close the calculator").click()
        expect(calculator).not_to_be_visible()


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
