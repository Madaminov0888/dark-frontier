"""Copies approved art into the app, sized for phones, and writes the asset manifest.

usage: python3 scripts/sync-art.py PROTOTYPE_SITE STYLE_SAMPLE_ASSETS

Needs Pillow. Run it again whenever a picture changes.
"""

import json
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).parent.parent / "apps/mini-app/public"

# Card effect -> picture name in the prototype. The other cards are named after their effect.
CARDS = {
    "shot": "gunshot", "dodge": "cover", "heal": "bandage-classic", "steal_near": "snatch",
    "draw_two": "supply", "mass_heal": "campfire-classic", "weapon_4": "rifle", "weapon_2": "revolver",
    "mustang": "mare", "scope": "spyglass", "barrel": "coffin-classic", "mass_shot_discard": "mass_shot_discard-classic",
}
CARDS |= {effect: effect for effect in (
    "force_discard", "duel", "draw_three", "shared_draft", "mass_shot",
    "jail", "dynamite", "weapon_rapid", "weapon_3", "weapon_5",
)}
CHARACTERS = {
    "draw_on_damage": "jonah", "reveal_second_draw": "drifter", "swap_shot_and_dodge": "widow",
    "steal_from_attacker": "silas", "draw_from_player": "fingers", "built_in_barrel": "undertaker",
    "choose_two_of_three": "solomon", "double_fate": "abel", "built_in_mustang": "dust",
    "draw_from_discard": "joss", "built_in_scope": "iris", "discard_two_to_heal": "wren",
    "double_dodge_needed": "gideon", "draw_when_empty": "magpie", "inherit_cards": "amos",
    "unlimited_shots": "wick", "draw_when_stopped": "mercy", "draw_for_fallen": "vane",
}
# Everything after the base set. Each expansion's pictures load only when a match uses them.
EXPANSION_CHARACTERS = {
    "ignore_diamonds": "caleb", "silence_gear": "delia", "draw_by_wounds": "hollis",
    "bleed_to_draw": "ransom", "two_for_shot": "lorne", "anything_dodges": "sabine",
    "heal_when_out": "ephraim", "draw_when_out": "cyrus", "gear_for_cards": "mateo",
    "draw_off_turn": "june", "draw_from_gear": "desmond", "draw_three_cards": "tam",
    "hold_ten": "barrow", "strong_heal": "otis", "copy_character": "sibyl",
    "clubs_shoot": "rosa", "sure_shot": "clay", "shot_hits_all": "viktor", "shoot_for_cards": "ada",
    "shoot_takers": "enoch", "sip_along": "milo", "dodge_tricks": "nathan", "draw_bare": "diego",
    "big_body": "augustus", "swap_hand": "lucky", "take_excess": "emmett", "two_faces": "zeke",
    "take_fate": "harlan", "repeat_card": "vernon", "cheat_death": "lazlo", "tribute": "bram",
    "tokens_for_card": "cale", "card_for_tokens": "marcus", "draw_when_dodged": "scarlet",
    "take_token": "walt", "shoot_back": "jo", "pay_shot": "chico", "ignore_high": "abigail",
    "four_tokens": "red",
    "many_cars": "boone", "pass_shot": "ellis", "draw_at_end": "jimmy", "draw_at_terminus": "paloma",
    "free_ride": "paco", "swap_at_terminus": "declan", "spare_one": "hale", "double_advance": "theo",
    "red_again": "gus", "card_for_nugget": "pieter", "buy_shot": "rafael", "buy_top": "tobin",
    "draw_on_beer": "celeste", "cheaper_goods": "lucinda", "buy_card": "saul", "nugget_on_damage": "ike",
    "punish_dodge": "raven", "cornered": "buck",
}
# Card effect -> the base card whose picture stands in until its own is drawn (cards/card-<effect>.webp).
EXPANSION_CARDS = {
    "dodge_draw": "dodge", "punch": "duel", "brawl": "duel", "rag_time": "steal_near",
    "springfield": "weapon_4", "tequila": "heal", "whisky": "heal", "binoculars": "scope",
    "hideout": "dodge", "bible": "dodge", "buffalo_rifle": "weapon_4", "can_can": "force_discard",
    "canteen": "heal", "conestoga": "draw_two", "derringer": "weapon_2", "howitzer": "mass_shot",
    "iron_plate": "dodge", "knife": "shot", "pepperbox": "weapon_2", "pony_express": "mustang",
    "sombrero": "dodge", "ten_gallon_hat": "dodge",
    "aim": "shot", "backfire": "dodge", "bandidos": "mass_shot", "bounty": "jail", "escape": "dodge",
    "fanning": "shot", "ghost": "jail", "last_call": "heal", "lemat": "weapon_2", "poker": "draw_two",
    "rattlesnake": "dynamite", "saved": "dodge", "shotgun": "weapon_2", "tomahawk": "shot",
    "tornado": "draw_two",
    "map": "draw_two", "refund": "draw_two", "strongbox": "draw_two", "dragoon": "weapon_3", "cactus": "heal", "evaded": "dodge", "full_steam": "draw_two",
    "knife_revolver": "shot", "money_bag": "draw_two", "most_wanted": "shot", "next_stop": "draw_two", "switch": "steal_near", "train_robbery": "shot", "water_tower": "draw_two",
    "baggage_car": "mustang", "caboose": "mustang", "cattle_truck": "mustang", "circus_wagon": "mustang", "coal_hopper": "mustang", "dining_car": "mustang", "express_car": "mustang", "ghost_car": "mustang",
    "lounge_car": "mustang", "lumber_flatcar": "mustang", "mail_car": "mustang", "observation_car": "mustang", "passenger_car": "mustang", "prisoner_car": "mustang", "private_car": "mustang", "sleeper_car": "mustang",
    "little_nip": "heal", "arrow": "shot", "caravan": "draw_two", "duck": "dodge",
    "flintlock": "weapon_2", "quick_shot": "shot", "reloading": "draw_two", "rust": "steal_near",
    "scout": "force_discard", "ace_up_sleeve": "draw_two", "bandolier": "shot", "beer_keg": "heal",
    "bell_tower": "scope", "bomb": "dynamite", "crate": "dodge", "lock_pick": "steal_near",
    "tumbleweed": "draw_two", "whip": "force_discard", "big_fifty": "weapon_5",
    "buntline": "weapon_2", "double_barrel": "weapon_2", "thunderer": "weapon_3",
    "ricochet_shot": "dodge", "bounty_poster": "jail", "misfire": "dynamite", "quickdraw_holster": "draw_two",
    "water_canteen": "heal", "sawed_off": "weapon_2", "bulletproof_vest": "dodge", "false_alarm": "dodge",
}
# Event cards. Their keys start with `event-`, because one shares its name with a playing card.
EVENTS = (
    "blessing", "curse", "ghost_town", "gold_fever", "hangover", "shootout", "daltons", "doctor",
    "reverend", "sermon", "thirst", "train_arrival", "high_noon",
    "abandoned_mine", "ambush", "blood_brothers", "dead_man", "hard_liquor", "lasso",
    "law_of_the_west", "peyote", "ranch", "ricochet", "russian_roulette", "sniper", "judge",
    "vendetta", "fistful_of_cards",
    "bone_orchard", "darling_valentine", "dorothy_rage", "gag", "helena_zontero", "lady_rose",
    "miss_susanna", "sacagaway", "showdown", "wild_west_show",
)
# Goods of the Gold Rush. Their keys start with `goods-` for the same reason.
GOODS = (
    "shot_glass", "bottle", "pardner", "gold_rush", "rhum", "union_pacific", "calumet", "gun_belt",
    "horseshoe", "pickaxe", "wanted", "gold_pan", "boots", "lucky_charm", "rucksack",
)
# The two sides of the locomotive.
ENGINES = ("ironhorse", "leland")
SCENES = {"town": "menu", "saloon": "lobby", "table": "game", "dusk": "results", "pack-canyon": "role"}
COVERS = {
    "dodge-city": "pack-base",
}
# Other expansions show one of their cards.
CARD_COVERS = {"valley-of-shadows": "ghost", "armed-dangerous": "thunderer"}
# Expansions of events show their last event.
EVENT_COVERS = {"high-noon": "high_noon", "fistful-of-cards": "fistful_of_cards", "wild-west-show": "wild_west_show"}
# The part of an 800x1000 portrait that holds the hat and face.
FACE = (100, 40, 700, 670)


def main() -> None:
    site, portraits = Path(sys.argv[1]) / "assets", Path(sys.argv[2])
    (OUT / "assets").mkdir(parents=True, exist_ok=True)
    assets: dict[str, dict[str, object]] = {}

    def save(key: str, image: Image.Image, category: str, use: str, quality: int = 80) -> None:
        path = f"assets/{key}.webp"
        image.save(OUT / path, quality=quality, method=5)
        assets[key] = {
            "path": path, "category": category, "width": image.width, "height": image.height,
            "format": "webp", "transparent": image.mode == "RGBA", "use": use,
            "source": "Original, drawn in code for this project",
        }

    for name, use in SCENES.items():
        save(name, Image.open(site / f"{name}.webp").convert("RGB"), "background", use)
    save("card-frame", Image.open(site / "card-frame.webp").convert("RGBA"), "frame", "cards", 85)
    for effect, name in CARDS.items():
        image = Image.open(site / f"card-{name}.webp").convert("RGB")
        image.thumbnail((480, 480))
        save(f"card-{effect}", image, "card", "cards")
    missing = []
    for effect, stand_in in EXPANSION_CARDS.items():
        found = portraits / "cards" / f"card-{effect}.webp"
        if not found.exists():
            missing.append(effect)
            found = site / f"card-{CARDS[stand_in]}.webp"
        image = Image.open(found).convert("RGB")
        image.thumbnail((480, 480))
        save(f"card-{effect}", image, "card", "cards")
        assets[f"card-{effect}"]["expansion"] = True
    if missing:
        print("Stand-in pictures for:", ", ".join(missing))
    for namespace, name in COVERS.items():
        image = Image.open(site / f"{name}.webp").convert("RGB")
        image.thumbnail((640, 640))
        save(f"pack-{namespace}", image, "cover", "lobby")
    for event in EVENTS:
        image = Image.open(portraits / "cards" / f"card-{event}.webp").convert("RGB")
        image.thumbnail((480, 480))
        save(f"event-{event}", image, "event", "table")
    for name in GOODS:
        image = Image.open(portraits / "cards" / f"card-{name}.webp").convert("RGB")
        image.thumbnail((480, 480))
        save(f"goods-{name}", image, "goods", "table")
    for name in ENGINES:
        image = Image.open(portraits / "cards" / f"card-{name}.webp").convert("RGB")
        image.thumbnail((480, 480))
        save(f"engine-{name}", image, "train", "table")
    assets["pack-train-robbery"] = {**assets["engine-ironhorse"], "category": "cover", "use": "lobby"}
    assets["pack-gold-rush"] = {**assets["goods-gold_rush"], "category": "cover", "use": "lobby"}
    for namespace, event in EVENT_COVERS.items():
        assets[f"pack-{namespace}"] = {**assets[f"event-{event}"], "category": "cover", "use": "lobby"}
    for namespace, card in CARD_COVERS.items():
        assets[f"pack-{namespace}"] = {**assets[f"card-{card}"], "category": "cover", "use": "lobby"}
        del assets[f"pack-{namespace}"]["expansion"]
    for effect, name in (CHARACTERS | EXPANSION_CHARACTERS).items():
        found = portraits / f"portrait-{name}.webp"
        if not found.exists():
            found = site / f"who-{name}.webp"
        image = Image.open(found).convert("RGB").resize((800, 1000))
        save(f"who-{effect}", image.resize((560, 700), Image.LANCZOS), "portrait", "character card")
        save(f"face-{effect}", image.crop(FACE).resize((240, 252), Image.LANCZOS), "portrait", "seats")

    # The two characters of each of our own expansions share its cover.
    for namespace, names in {"lantern-regulars": ("mercy", "vane"), "whatever-bruh": ("raven", "buck")}.items():
        cover = Image.new("RGB", (800, 1000))
        for i, name in enumerate(names):
            image = Image.open(portraits / f"portrait-{name}.webp").convert("RGB")
            cover.paste(image.resize((800, 1000)).crop((200, 0, 600, 1000)), (i * 400, 0))
        cover = cover.crop((0, 140, 800, 940)).resize((480, 480), Image.LANCZOS)
        save(f"pack-{namespace}", cover, "background", "lobby")

    # Pictures that other scripts made at their final size stay as they are.
    before = json.loads((OUT / "assets-manifest.json").read_text())["assets"]
    kept = {key: entry for key, entry in before.items() if key not in assets and (OUT / entry["path"]).exists()}
    assets |= kept

    text = json.dumps({"version": 1, "assets": assets}, indent=2)
    (OUT / "assets-manifest.json").write_text(text + "\n")


if __name__ == "__main__":
    main()
