# Changelog

For every version pushed live, append:

version: <version>
agent: <push to live agent name>
change: <summary>

version: v2.5.116
agent: Claude
change: Status message: a past day under goal shows a plate, not a smile.

version: v2.5.115
agent: Claude
change: Status messages: one rule for every mode replaces "that's okay", "right on target" and the 3-day nudge. The pill says how the day went (on target up to 10% over, a bit over 10-25%, well over above 25%) and how the week is going (7-day average, over above 10%, low below 15%). Tapping shows the day, the week and one next step, and names the nutrient furthest off. Past days keep their message. Amber instead of red.

version: v2.5.114
agent: Claude
change: Smart suggestion: in Fat loss, 3 or more days in a row over the goal (more than 50 kcal, today included) now shows "Over 3 days in a row" instead of "that's okay". Single days, Maintain and Muscle build are unchanged. Mode guide: each mode has one line on when to use it, and How it works opens with length, pace and when to switch.

version: v2.5.113
agent: Claude
change: Gemini chain: gemini-3.5-flash-lite moved from last to first (the old first model missed some calls while Google was busy); the other three keep their order. Full probe 29 Dec 2026: gemini-3.5-flash-lite 5/5, 977 ms median; gemini-3-flash-preview 4/5, 1288 ms (one 503); gemini-3.1-flash-lite 4/5, 1242 ms (one timeout); gemini-3.5-flash 1/5, 28118 ms (four 503). Re-check with a 25 s limit: gemini-3.5-flash-lite 10/10, 1645 ms; gemini-3-flash-preview 9/10, 1275 ms (one 429); gemini-3.1-flash-lite 5/5, 1180 ms; gemini-3.5-flash 2/5, 13348 ms.

version: v2.5.112
agent: Claude
change: Gemini chain: third model gemini-2.5-flash replaced by gemini-3.1-flash-lite (Google answers 404 "no longer available to new users"). Full probe 27 Dec 2026: gemini-2.5-flash 0/5 (404); gemini-3.1-flash-lite 5/5, 1228 ms median; first model gemini-3-flash-preview 5/5, 1202 ms. Order otherwise unchanged.

version: v2.5.111
agent: Claude
change: Gemini chain: gemini-3-flash-preview moved to first, gemini-3.5-flash is now second (it became slow and timed out). Full probe 26 Dec 2026: gemini-3-flash-preview 5/5, 1195 ms median; gemini-3.5-flash 4/5, 18738 ms median, 1 timeout; gemini-3.5-flash-lite 4/5, 2747 ms (one 503); gemini-2.5-flash 0/5 (404, closed to new users; still third, to be replaced next).

version: v2.5.110
agent: Claude
change: Gemini chain: last backup gemini-2.5-flash-lite replaced by gemini-3.5-flash-lite (Google now answers 404 "no longer available to new users" and names this replacement). Probe 26 Dec 2026: gemini-2.5-flash-lite 0/5 (404); gemini-3.5-flash-lite 5/5, 1918 ms median. Order otherwise unchanged. New static check: the model lists in the Kcal app, the server and the old home app must match.

version: v2.5.109
agent: Claude
change: Recipe view: the Cup · Grams · Both buttons become one Grams switch. Off = amounts as typed (cups, spoons and grams mixed); on = grams wherever known.

version: v2.5.108
agent: Claude
change: Recipes: cups and spoons ↔ grams. Type either way; the other unit shows on the right of each line (≈ from a standard cup-weight table, ~ from the AI estimate when the food is not in the table). Recipe view: Cup · Grams · Both switch (remembered), raw total and ≈ g each. Library / My foods matches now also work for cup / tbsp / tsp amounts of foods in the table.

version: v2.5.107
agent: Claude
change: Subway: Cookies tab in the builder (Breakfast · All day · Cookies). Chocolate Chip 228, Double Chocolate Chip 212, Raspberry Cheesecake 204, White Chip Macadamia Nut 245, Cookie & Cream 165 kcal (45 g each). Tap adds one, up to 3, then off. Official Subway Singapore values (Aug 2026 guide; Cookie & Cream: Oct 2025 product guide). Also found by typing the cookie name.

version: v2.5.106
agent: Claude
change: Subway: Wondersub added (Subway Singapore's bread-free sub, limited time from Oct 2026): 2 roasted chicken breast patties, cheese slice, up to 3 veggies (default lettuce, tomato, cucumber), any sauce. No size or bread choice. Official Subway Singapore component values.

version: v2.5.105
agent: Claude
change: Healthy facts redesign. Tabs by what you swap: Protein · Oils · Grains · Sugars · Fruit · Vitamins, per usual portion (1 tbsp oil, 30 g flour, a bowl of rice, 100 g meat, 1 tsp sugar). Every row gets the same 3 checks with fixed rules: 🔥 Fat loss (protein + fibre per 100 kcal, kcal-dense), ❤️ LDL (sat fat, FDA high = 4 g), 🩸 Blood sugar (carbs per 1 g fibre, GI for sweeteners); most ✓ first. Fat shows as a bar, red = sat fat. One story line on top; rules under each table. Almond flour now reads honestly: ! fat loss (kcal-dense), ✓ LDL, ✓ blood sugar. Added tofu, Greek yogurt, eggs, oils, guava, apple, banana; the "Hidden sat fat" list stays under Oils.

version: v2.5.104
agent: Claude
change: Goal info card (the i next to Daily target / Mode): new "A healthy day · in order" card with your numbers: calories ±10% (judge by the week), protein at goal or over (up to ~20% over is fine), fat between a floor (20% of kcal) and goal with low sat fat, fibre goal, carbs fill the rest (clean first, sugar under limit). Plus: being a little under is fine, big gaps aren't; leftover fat can go to clean carb within kcal (1 g fat ≈ 2¼ g carbs).

version: v2.5.103
agent: Claude
change: Smart suggestion follows the day: the fat tip shows only when fat is what's tight (75%+ used) and a meal is still ahead. Eat out options show only before dinner (not from 8 pm or once a 150+ kcal meal is logged after 5 pm), only with 250+ kcal left, and only restaurant picks (not your own foods). In the evening the protein idea is a bite (Greek yogurt, egg whites, edamame, soy milk, bite-sized). No brief while asking you to log a meal.

version: v2.5.102
agent: Claude
change: Healthy facts: Flours tab is now Carb: rice (cooked) and flours (almond, chickpea, oat, whole wheat, green banana, plain white), ranked cleanest first by carbs per 1 g fibre (10 : 1 or less = teal). Protein tab sorted by protein, most first. Fat tab gets a Fat column next to Sat fat (still sorted by sat fat).

version: v2.5.101
agent: Claude
change: Smart suggestion: under the card, a short brief: one protein idea sized to close the gap (prawns, fish, lean pork, chicken, Greek yogurt, eggs, egg whites, tofu, edamame, soy milk; only ones that fit the kcal and fat left), one fat swap tip, and "Eat out options" with one pick. Each open shows a different food, tip and pick (back from Healthy facts keeps them). Protein / Fat buttons open that Healthy facts tab. The older idea lists are under "More ideas".

version: v2.5.100
agent: Claude
change: Healthy facts: tabs reordered Protein · Fat · Flours · Sugar · Berries · Vitamins (opens on Protein); "Meat" is now "Protein"; a line explains raw vs cooked (100 g cooked ≈ 130 g raw, cooked chicken breast ≈ 30 g protein per 100 g).

version: v2.5.99
agent: Claude
change: Colie Cafe* is now a build-your-own bowl like Grains & Co: base, protein (pick 1), sides (1–3), toppings (up to 5), dressing (tap again for ½). Components from the real order: Slow-Cooked Chicken 100 g 150 kcal, Garden Green 9, Edamame 30 g 36, Broccoli 30 g 11, Pickled Purple Cabbage 12, Sesame 11, Black Olive 12, Furikake 8, Seaweed Flakes 3, Ebiko 7, Balsamic Orange ~25 ml 80 (½ = 40). The full order = 339 kcal.

version: v2.5.98
agent: Claude
change: Restaurants: Colie Cafe* (estimated from a real order). Chicken Bowl (BYOB Regular, greens base; weighed 100 g slow-cooked chicken, 30 g broccoli, 30 g edamame) 260 kcal · P 37.5 · F 7.5 · C 12 · Su 4 · Fb 5; Balsamic Orange Dressing (~25 ml cup) 80 kcal, ticked separately.

version: v2.5.97
agent: Claude
change: Recipes: optional "Total weight after cooking" (g); the recipe then shows grams per piece and Save to My foods stores "1 piece (45 g)", so the food can be logged by pieces or grams. Logged items from a food saved by the piece keep their count and can be edited by the piece (whole pieces above 1, quarters at 1 and below; grams per piece shown when known). Older items like "Blondies 2 pieces" are read from their name.

version: v2.5.96
agent: Claude
change: Log meal: My foods, My recipes and Restaurants are now three equal tiles (with counts) under the photo buttons; the My foods dropdown on an empty box is gone (it covered them). Typed results show where they come from (My food / Restaurant / Library). New food: Save goes back at once and the cloud write follows (it waited for the network before, which could look like a hang); a tap outside no longer drops a new food. My recipes header uses the same "＋ New" pill as My foods (no wrap).

version: v2.5.95
agent: Claude
change: Recipe editor: each ingredient has a ⠿ handle; drag it to move the ingredient (order is saved). Home Weight row shows only the weight logged on that day, or "No log yet" (no more "kg to go" there; the goal bar stays in the Weight sheet).

version: v2.5.94
agent: Claude
change: New food: "＋ New" in My foods, and a "＋ Save … as my food" row under Log meal and recipe-ingredient suggestions when the name isn't saved yet. The form can read a nutrition label from a photo (numbers and kcal kept as printed) or take typed numbers; after saving, Log meal goes straight to the amount and the recipe row uses the new food. Recipes: an amount typed at the end ("CED peanut butter 65g") shows first in bold and is used for the saved-food match; each ingredient shows its kcal and source (My foods / Library / AI). Zero-kcal sweeteners (erythritol, allulose, monk fruit, stevia, Lakanto…) are no longer turned into ~4 kcal per g of carbs by the kcal check (prompt kcal-3.9: new "swt" grams).

version: v2.5.93
agent: Claude
change: Label kcal no longer "corrected" for European-style labels. EU / UK / AU / MY labels print carbohydrate without fibre (kcal = 4P + 4C + 2Fb + 9F); the app's kcal-vs-macros check assumed carbs include fibre and replaced e.g. Cirio chickpeas 229 kcal with 150. The check now accepts either style; prompt kcal-3.8: keep the label's kcal as printed, self-check only own estimates.

version: v2.5.92
agent: Claude
change: Healthy facts: new Meat tab comparing chicken breast, chicken thigh, pork lean, pork belly, beef lean, mince (~20% fat), lamb, salmon, mackerel, prawn, squid and octopus per 100 g raw: kcal, protein, fat, saturated fat, cholesterol (USDA SR Legacy). Carbs left out (all ~0).

version: v2.5.91
agent: Claude
change: Krua Thai Mookata: Soup section, first item S02-2(S) Spicy Clear White Tom Yum Soup Chicken (275 kcal), from the owner's real order (130 g chicken, 60 g mushrooms, 100 ml broth, aromatics left).

version: v2.5.90
agent: Claude
change: Krua Thai Mookata* gets an asterisk in the Restaurants list and menu title; the menu opens with "*Estimated from menu photos, for a healthy way of ordering and eating." Menus can carry an optional intro line.

version: v2.5.89
agent: Claude
change: Krua Thai Mookata: Single plate section (18 rice dishes, R01-1 to R23), owner-supplied estimates with the cooked rice weight in the name; tag "less oil · ¼ dip · no skin, crispy kept". The logged entry's note now lists each section's assumptions on its own line.

version: v2.5.88
agent: Claude
change: Krua Thai Mookata: Noodles section (12 dishes, N01–N15, BN01-1), owner-supplied estimates; name shows the cooked-noodle weight. Section footnotes shortened to tags (no peanuts · dressing left / ¼ dip · no skin / 50 ml soup · ¼ dip · less oil · no skin); the full wording is in the logged entry's note.

version: v2.5.87
agent: Claude
change: Krua Thai section headers: the assumption (peanuts skipped…, ¼ of the dipping sauce…) now shows smaller and in normal letters after the title instead of all capitals.

version: v2.5.86
agent: Claude
change: Krua Thai BBQ: estimated weights added (Q02 ~110g, Q04 ~130g, Q05 ~60g, Q06 ~110g), shown in the name and logged as the item's amount. Q05 Chicken Wing values adjusted to 145 kcal, P 19, F 5, C 5 (owner's estimate). Rows edited in place, no new rows.

version: v2.5.85
agent: Claude
change: Krua Thai Mookata: BBQ section added (Q01, Q02, Q04, Q05, Q06). Owner-supplied estimates (¼ of the dipping sauce eaten, skin not eaten). Data only.

version: v2.5.84
agent: Claude
change: New restaurant Krua Thai Mookata (Restaurants list), salads first: SA01, SA03, SA05, SA09, SA45. Owner-supplied estimates (peanuts skipped, leftover dressing not eaten), all marked as estimates. Data only: rows appended to lib/food_library.csv, shown with the existing Starbucks-style menu.

version: v2.5.83
agent: Claude
change: Health check + release gate. Leaving McDonald's or a Grains & Co / Starbucks menu with items picked now asks first (the picks were cleared silently). Healthy facts tile icon class renamed (shared a name with the facts table). New tests/kcal (node tests/kcal/run.js): static checks (duplicate function names, ids, versions), key flows incl. today's bugs, and a tap-everything test; AGENTS.md: feature freeze, release checklist, known traps, what cannot be verified here.

version: v2.5.82
agent: Claude
change: Fix — foods picked as chips were counted twice when a photo or text also went to the AI (it saw them in the photo and added them again, e.g. "energy rice and millet mix", "carrot", tofu). The AI now gets the picked foods as ALREADY_COUNTED and must not return them, under any name (prompt kcal-3.7).

version: v2.5.81
agent: Claude
change: Smart suggestion tidy — the message is a card tinted by type (amber = watch, teal = good / room, coral = over) with an icon, a short coloured headline and one short line with the numbers (e.g. "Nicely balanced · 606 kcal left · protein 40 g to go"). Idea rows: name (2 lines max), kcal · P · F · C, then the Official / Estimate / Yours tag and what to ask for. Healthy facts is its own lilac tile with the five topics. Footer is one line.

version: v2.5.80
agent: Claude
change: Fix — tapping a saved or library food in Log a meal did nothing since 2.5.78 (the recipe page's new mode switch had the same name as the amount sheet's; renamed recSetMode).

version: v2.5.79
agent: Claude
change: Default library — "Common Goods Herbal Veggie Meal with Millet (dry)" renamed "Common Good Herbal Rice Meal with Millet (dry)" (same retailer-label values, 332 kcal per 100 g); added "Common Good Energy Rice Meal with Millet (dry)" (no label: same rice + millet base values, estimated). Portion now 1 serving = 75 g dry (one person, assumed). AI prompt kcal-3.6: a readable label in the photo beats the saved library; a saved food is used only for the same product and flavour, never copied to another; "one person's portion" uses the pack's serving or cooking amount.

version: v2.5.78
agent: Claude
change: Recipe redesign. A recipe opens read-only: photo, name, ingredients as a bullet list ("1 cup almond flour"), method as a numbered list, kcal card (Calculate / Update kcal, Save to My foods). Edit is its own mode (Edit → Done saves): one line per ingredient typed like the recipe, with food suggestions and "Paste a list"; the method is one box where Enter starts the next number. Healthy Donut back to the original recipe (coconut oil) for everyone.

version: v2.5.77
agent: Claude
change: Healthy Donut is now a starter recipe for everyone with My recipes (added once; deleting it keeps it gone). It has a photo (chocolate-glazed donut with pink sprinkles), pink sprinkles on top of the chocolate glaze (new ingredient + last step), and your saved copy gets the same update.

version: v2.5.76
agent: Claude
change: The donut recipe is now called "Healthy Donut" (renamed in your list too, unless you already edited the name).

version: v2.5.75
agent: Claude
change: My recipes: "Gut-friendly donuts (nora.dora99)" added to your list (makes 8; 13 ingredients with olive oil instead of coconut oil and 60 g dark chocolate for the glaze; 8 steps). It is saved once when you open My recipes; tap Calculate kcal to get the numbers. Deleting it keeps it gone.

version: v2.5.74
agent: Claude
change: My recipes, its own subscription (your account included; other accounts need a code). Profile groups both under "Subscription settings": Smart suggestion and My recipes, each with its own switch. Log a meal → My recipes (under Restaurants) → list with photo thumbnail and name → ＋ for a new recipe. A recipe has a name, an optional photo (one, shrunk on the phone), Makes (e.g. 12 cookies), Ingredients (item + amount; typing suggests your foods, raw foods and the library), Process (numbered steps) and Kcal. "Calculate kcal" (then "Update kcal" after changes) sits at the bottom of the Kcal card: library picks with grams or a count are worked out on the phone (teal dot), the rest go to the AI in one call (orange dot). Shows the whole batch and per piece. "Save to My foods" saves one piece (e.g. 1 cookie) so it can be logged from Log a meal.

version: v2.5.73
agent: Claude
change: Smart suggestion follows your goal. Fat loss is unchanged. Muscle build: late in the day with food left it says "700 kcal still to eat" with bigger snacks (Greek yoghurt + granola, milk + banana, peanut butter toast); under 250 kcal left suggests a protein snack instead of cucumber and tea; no "lighter ideas" after a big meal; up to 300 kcal over is "fine when building muscle" and the bar isn't red; meal ideas go up to 1,000 kcal (breakfast 700, snacks 400) and include fuller plates (chicken rice + egg, fish soup + extra fish, teriyaki don full rice, poke bowl full rice, yong tau foo dry). Maintain: "Room to spare" now says a snack is fine if hungry. Healthy facts: lowest kcal is marked teal on Flours and Berries only for fat loss.

version: v2.5.72
agent: Claude
change: Healthy facts: new Fats tab, for high LDL. 21 everyday foods per usual portion (100 g meat / fish / tofu, 1 tbsp oil / butter / ghee, 1 egg, 20 g chocolate, 100 ml santan), sorted by saturated fat, lowest first, with a bar showing how much of the day's limit it uses (13 g ≈ 6% of 2,000 kcal, American Heart Association); red when one portion is more than half. Includes prawns, chicken breast vs thigh with skin, lean pork and lean beef vs beef mince and pork belly, egg, salmon, tofu, olive / canola / palm / coconut oil, butter, ghee, desiccated coconut, coconut water, santan, milk and dark chocolate. Cholesterol column with a footnote: food cholesterol does not directly become LDL; saturated fat is the main driver. Values from USDA.

version: v2.5.71
agent: Claude
change: Potato and sweet potato fixed. Typing "potato" showed sweet potato (there was no potato row); now Potato (white, raw) comes first. Sweet potato split by colour, since they differ a lot: Sweet potato (orange flesh) 86 kcal / 100 g (USDA), Sweet potato (purple flesh) 123 kcal and Japanese sweet potato (purple skin · yellow flesh) 126 kcal (Japan's official food table, 8th ed. 2023). Also found by: kentang → potato; ubi keledek → orange; ubi ungu, purple sweet potato → purple; satsumaimo → Japanese. Japanese cucumber / kyuri → cucumber (13 vs 15 kcal per 100 g, same row). Raw rows now say what they are and where the numbers come from, e.g. "Raw broccoli · USDA", "Raw leafy greens · USDA avg", "Raw sweet potato (purple flesh) · Japan MEXT"; typed names show first: "Siew pak choy · raw leafy greens · USDA avg".

version: v2.5.70
agent: Claude
change: Raw foods in search, per 100 g from USDA with a usual portion: leafy greens, broccoli, carrot, tomato, capsicum, cucumber, mushroom, pumpkin, sweet potato, edamame, berries, banana, apple, avocado, chia seeds, egg. One row covers many names: typing siew pak choy, spinach, kailan, kangkong, choy sum, lettuce… shows "Siew pak choy (leafy greens)"; blueberry / strawberry / raspberry → berries; bell pepper → capsicum; ubi keledek → sweet potato; telur → egg. Raw rows come first in the list. Typing and tapping Analyse still goes to the AI, which now also gets the matching raw row as a hint.

version: v2.5.69
agent: Claude
change: Healthy facts: new Sugar tab. Sugars per 100 g (white, brown, coconut, molasses): kcal, GI, iron, potassium, calcium; note that a teaspoon of molasses gives only about 0.3 mg iron. 0-kcal sweeteners ranked, most recommended first: 1 allulose, 2 monk fruit and stevia (pure extract, equal), 4 erythritol (2023 clotting study), 5 dextrose / maltodextrin in red (filler in "0 kcal" packets; raises blood sugar). Columns: kcal, GI, sweetness vs sugar, one-line "watch". Sources: USDA, FDA, WHO, University of Sydney GI database, Nature Medicine 2023.

version: v2.5.68
agent: Claude
change: Healthy facts, a page inside Smart suggestion (tap "Healthy facts" at the bottom). Three tabs, numbers only: Flours (almond vs oat flour per 100 g), Berries (blueberry vs raspberry vs blackberry: kcal, carbs, fibre, sugar, protein, then vitamin C, vitamin K, manganese and anthocyanins) and Vitamin stars (A, B3, C, D, E: a photo of the best everyday food, amount per 100 g and % of daily need). Best value in each column in teal. All values from USDA FoodData Central and the USDA flavonoid database; photos from Wikimedia Commons, credited on the page.

version: v2.5.67
agent: Claude
change: Smart suggestion rebuilt around one question: what to eat next. No more grades (On track / Tight / Over), no meal slots and no per-meal kcal: the bar shows eaten and left, and the hint gives one friendly fact about the day so far, re-read after every log. In order: nothing logged (morning tip + protein-rich breakfast ideas, or a gentle "log it when you can"), nothing logged for 6 h in the evening, over / on target, little room (light bites), fat or carbs mostly used (lean or lighter-carb ideas; konjac rice / noodles as a swap), sugar mostly used (kopi O kosong, plain tea), protein behind (protein-rich ideas, or protein snacks in the evening), a hearty meal (lighter ideas), fibre low by evening, room to spare in the evening (healthy snacks), plenty of room, great protein, nicely balanced. Ideas are sized to what's left: your own logged meals first, then restaurant builds from published values (Grains & Co, Subway, Starbucks / McDonald's breakfasts), then a few estimates with at most one hawker dish; "no rice" dishes are gone, snacks never show as meals, nothing fat-heavy.

version: v2.5.66
agent: Claude
change: Ya Kun added under Restaurants (or type "ya kun"): pick drink (kopi, teh, yuan yang, Milo, Horlicks, lemon tea, barley, honey lemon), milk (plain = condensed, C, O), cup (hot 6/8/12 oz, iced 12/22 oz) and sugar (normal, siew dai, kosong for O and C). Official Ya Kun values per 100 mL (their HPB Siew Dai nutrition sheet) × cup. Estimates, marked on the entry: siew dai / kosong (half / all of the added sugar out) and iced cups (about 2/3 drink, 1/3 ice). Left out: ginger tea, ginger water, soya series and hot honey lemon (their own numbers don't add up); Ya Kun publishes nothing for food. Typing "kopi c" also lists the Ya Kun cups. Fix: 2.5.65 had put all Starbucks items (cakes too) into Smart suggestion ideas; back to breakfast only.

version: v2.5.65
agent: Claude
change: Starbucks menu now covers food beyond breakfast: Bakery (croissants, bagels, muffins, foldover, sausage roll), Sandwiches & light bites (sriracha chicken pita, tuna & cheese sandwich, yogurt parfait), Pies & quiche, Cakes & cookies. All tick on/off, official Starbucks Singapore values per serving. Left out: 4 cakes with no published fat, and all drinks (by choice: no push toward sweet drinks). Three items have no published fibre (pita, 2 Christmas cookies): fibre is an estimate and the entry says so. Starbucks items now also show up in search.

version: v2.5.64
agent: Claude
change: Simpler tapping in tick-list menus. Starbucks breakfast sets: pick one (tap another to switch; nothing is logged until Add); morning items: tick on/off. Grains & Co: bases, supplements and dressings tick on/off; only proteins keep "tap again for double". Checked the other menus: Subway (one sub/bread/cheese), McDonald's (cart quantities) and Stuff'd (counts match their ordering app) were already right.

version: v2.5.63
agent: Claude
change: Adjust on a logged item (tap the meal → tap the item, or swipe → ✎): one-tap Less fat −25% / −50% (skin off, less oil), Less carbs −25% / −50% (half bun / rice), Portion ¾ / ½. Works on any item; kcal follows (9 kcal per g fat, 4 per g carbs). The original numbers are kept ("was 541"), the item shows "Adjusted · estimate" and the meal gets a note. Tap the same button again to undo it.

version: v2.5.62
agent: Claude
change: Stuff'd builder: Nacho Chips option (Koala estimate ~300 kcal, marked "est."; Stuff'd publishes no values for it); a logged entry with nachos is marked estimated. Re-checked all 44 Stuff'd library rows against the live official page: all match.

version: v2.5.61
agent: Claude
change: Stuff'd sauces are counted like add-ons (tap again for ×2), so the same sauce twice works, as in their ordering app; still up to 2 in total, and no sauce is fine.

version: v2.5.60
agent: Claude
change: Stuff'd add-ons match their ordering app: chicken, beef, cheese, guacamole and hummus, counted (tap again for ×2 / ×3; at the limit a tap clears it), up to 3 in total, for all four types. "Tap again for double" on the main is gone; extra meat is an add-on (one main portion each).

version: v2.5.59
agent: Claude
change: Stuff'd builder (Restaurants, or type "stuffd"): Kebab / Burrito / Quesadilla / Daily Bowl with Stuff'd's official per-part values (stuffd.com/sg/nutrition). Pick a wrap and a main (tap again for double); salad is ticked by default (≤ 5), toppings ≤ 5, sauces ≤ 2, add-ons ≤ 3, as in Stuff'd's ordering app. Yuzu Sesame fibre and Soba sugar look like typos on the official table and are logged as estimates. "Meal it" and nachos are left out (no official values).

version: v2.5.58
agent: Claude
change: Smart suggestion fix: a meal only counts as breakfast / lunch / dinner when logged in that meal's window (from 6:00 / 11:30 / 17:30). Before, a snack logged at 3:30 pm counted as dinner, so dinner dropped out of the plan. Tested that adding, editing and deleting entries and swapping today's carb day update the hint straight away.

version: v2.5.57
agent: Claude
change: "Koala suggestion" renamed "Smart suggestion" and reworked. The hint now gives a status (On track / Lots of room / Tight / Over) plus macro flags (protein behind, fat or carbs nearly used), e.g. "Tight · dinner ~450 · no snack today". The sheet shows today's kcal against the usual pace, a "Rest of today" forecast (next meal kcal with protein / fat / carb aims, later meals, snack allowance only if hungry), and ideas. No snack room → water, plain tea / black coffee and zero-sugar drinks instead; snacks are lean protein when a macro is off. Lots of room: use it for protein if behind, otherwise no need to use it all. Over: done for today, don't cut tomorrow, drinks instead of food. Still scripted, no AI.

version: v2.5.56
agent: Claude
change: "What to eat next" renamed "Koala suggestion". Between meals (before 11:30 / 17:30) it now holds the next meals' kcal back (dinner: 30% of the day's target, at least 400) and only offers a snack from what's spare (max 200), or says to save it all for dinner. Meal ideas are real meals (≥ 45% of the meal's kcal), not snacks; when protein is behind, low-protein dishes are left out and small protein items show as "Add to dinner" or as the snack.

version: v2.5.55
agent: Claude
change: McDonald's works like a cart — tapping an item adds it and goes back to the McDonald's menu (toast "Added …"); the bottom bar reads "View cart ›". Cart: − / + per line (− on the last one removes it), totals, "Add to log". Search clears after a pick.

version: v2.5.54
agent: Claude
change: What to eat next is now a subscription. Profile → Meal ideas: enter the code → Subscribe; after that a switch turns it on/off (saved in the profile, follows the account). Without it the Today-card hint is hidden. cyy.add@gmail.com is included without a code. Only the code's SHA-256 is in the app.

version: v2.5.53
agent: Claude
change: McDonald's (Singapore) — Restaurants → McDonald's (or type "mcd"): 9 categories → short rows, each item's versions/sizes as chips (McSpicy Regular/Cheese/B.L.T/Double…, Fries S/M/L, Coke S/M/L). Tap = 1, again ×2, again off; one tray collects picks from every category → review (✕ to drop) → Add logs one meal, no AI. 99 à la carte items (sets and Happy Meals left out) with McDonald's SG published values (Dec 2023) in the default library, so "big mac" etc. also show in type-ahead. Sugar isn't published: drinks use carbs − fibre (estimate); food sugar shows "–". McDonald's mains also appear in What to eat next → Eating out. Chilli Lime items not added (no published values).

version: v2.5.52
agent: Claude
change: What to eat next — a hint line on the Today card (today only) that follows the day: 🍽️ ideas before the first meal, 👍 on track, 💪 protein behind (carbs/fat 25+ points ahead of protein), ⏱️ eating faster than usual for the time of day (with the kcal that keeps dinner on target), 🌱 over (that's OK, let it go). Tap → "What to eat next": the next meal's kcal and protein/fat/carb aim, a short friendly note (plus "over on N of the last 7 days" on normal days), and ideas from your meals & My foods, typical eat-out meals (Koala estimates) and protein top-ups from the default library. Tapping an idea puts it in Log meal; nothing is logged until Add. Worked out in the app, no AI call.

version: v2.5.51
agent: Claude
change: Carb cycling weekly schedule — the day letters (M…S) stay still and only the High/Med/Low bars slide, endlessly in either direction (‹ › still move one day). Changes are now a draft: Done saves (no change → nothing saved, swaps kept), Cancel or ✕ discards and keeps the old schedule. Turning cycling on and pressing Cancel leaves it off.

version: v2.5.50
agent: Claude
change: Profile — removed "Where you usually eat". The AI no longer gets a user region; it uses typical recipes for the dish, or the restaurant/place named in the text (prompt kcal-3.5).

version: v2.5.49
agent: Claude
change: Carb cycling — weekly schedule (Mon–Sun) replaces "Day 1". Turning cycling on opens "Weekly schedule": slide the pattern (or ‹ ›) to match your week, Done. Mode then shows this week with dates; tapping a day no longer changes the pattern. Tap two upcoming days → "⇄ Swap" (this week only, Undo; "Reset swap" back to the schedule). "Change weekly schedule" applies from today. Older Day 1 plans read as the same weekly schedule. Info card: carb cycling section adds "let it go" + exercise-per-day table.

version: v2.5.48
agent: Claude
change: Default library — Common Goods Herbal Veggie Meal with Millet (dry): 332 kcal per 100 g (retailer label), portion 1 cup = 150 g (rice-cooker cup, assumed).

version: v2.5.47
agent: Claude
change: Log box — “;” (or a new line) ends an item. The type-ahead only searches the text after the last “;”, and picking a saved food removes just that part, keeping what you typed before (“1 banana; wh” → pick Whey → chip + “1 banana; ”). Trailing “;” is dropped before the text goes to the AI.

version: v2.5.46
agent: Claude
change: Log box type-ahead — a row is picked when the finger lifts (not on click), so a tap still works after using iOS's Cut / Paste menu in the box; a finger that scrolls the list picks nothing.

version: v2.5.45
agent: Claude
change: Per-item actions on a logged meal — open a meal, swipe an item left: ☆ save that item to My foods, ✏️ edit its amount, 🗑 remove it (Undo; removing the last item removes the meal). Item editor: weight in g/ml with −/+ (plus a linked “pcs” field when the AI counted pieces); every number scales and the meal total updates; “Numbers” opens the six values to fix one by hand. Saves on close, Undo on the toast. Meal ✏️ is name-only when the meal has items. AI now returns a piece count for countable food (prompt kcal-3.4).

version: v2.5.44
agent: Claude
change: Faster, leaner AI (prompt kcal-3.3) — the AI now gets only the saved/default foods whose names match the typed text (max 10; none for photo-only), no past meals, instead of the whole library + 40 meals (~35k → ~3k characters). Gemini thinking set to low (retries without it if a model refuses). Each model gets 25 s, not 60 s, before the next one is tried. Profile → “Where you usually eat” (optional) tells the AI local recipes/portions/drink habits; a restaurant named in the text wins. Amounts marked as guesses (“about”, “say”, “~”) are checked against the photo; firm ones (“2 prawns”, “ate half”) still win.

version: v2.5.43
agent: Claude
change: My foods page — Log box (empty) → My foods “Manage ›”: every saved food, newest first, with search; near-duplicate names tagged “similar”. Swipe left → pencil (edit name, per 100 g / per serving, serving size and the six numbers; saves on close, rename keeps the same food) or bin (Undo). Save food: a name close to one already saved shows “Similar: …” with Replace (default) or Keep both.

version: v2.5.42
agent: Claude
change: Water (and every other log) no longer lost when the app is closed right after a tap — changes not yet confirmed in the cloud are remembered on the phone and win over the older cloud copy on the next open, then get sent. Log box type-ahead no longer shows "Logged before" meals (Recent chips stay).

version: v2.5.41
agent: Claude
change: Log a meal — picking a saved food (after its amount), a "logged before" meal or a Recent chip no longer logs at once; it becomes a chip in the box (✕ to drop) and you keep typing or pick more. Chips only → button reads "Add · N kcal" and logs with saved numbers, no AI. Chips + text/photo → Analyse sends only the text/photo to the AI and merges everything into one meal.

version: v2.5.40
agent: Claude
change: Restaurants → Starbucks (Singapore) breakfast: 7 breakfast-set items + 4 morning items as a tap list (tap = 1, again = ×2), logged straight away with no AI. Numbers are Starbucks SG's published item values (food only; sugar not published, shown as –). Typing "starbucks" in Log offers it. Grains & Co and Starbucks now share one tick-list builder.

version: v2.5.39
agent: Claude
change: Meal rows (Home and All meals) swipe left to show icon actions: star (save to My foods), pencil (edit), bin (delete, with Undo). Tapping a meal opens a details-only page (items, AI note, what you wrote). Edit form keeps just name and numbers. Removed the per-item amount stepper / Remove and the Meal page's button bar.

version: v2.5.38
agent: Claude
change: Meal sheet item editor redesigned — no tinted block or big round buttons; one line under the item with a compact − amount + stepper and Remove on the right.

version: v2.5.37
agent: Claude
change: Meal sheet — Remove under an item's amount stepper takes that item out of the meal (total drops; Undo puts it back). Hidden when the meal has one item (use Delete).

version: v2.5.36
agent: Claude
change: Meal sheet — tap an item to change its amount (− / + or type grams). The item, its label and the meal total scale with it; no AI, saves itself. Items without a weight scale by portions (×0.5 steps).

version: v2.5.35
agent: Claude
change: Restaurants → Subway (Singapore). One-screen builder: Breakfast / All day, sub, size (6-inch / Footlong / Wrap; breakfast is wrap only), bread, cheese, any sauces with one Little (½) / Normal amount, veggies; logged straight away with no AI. Numbers are Subway Singapore's published component values (Aug 2026 guide, Jul 2026 breakfast guide), footlong = ×2. Two guide values printed in kJ (egg omelette patty, yellow mustard) are converted to kcal. Typing "subway" in Log offers the builder.

version: v2.5.34
agent: Claude
change: Grains & Co library items now carry sugar and fibre as Koala estimates (typical food-table share of each item's published carbs; new Estimated column). Bowls count them on the dashboard; the Meal sheet marks them with * and a note "Sugar and fibre are Koala estimates".

version: v2.5.33
agent: Claude
change: Kcal Grains & Co builder: "Add bowl" logs the bowl straight away from the published numbers (each item listed, ×2 counted), no AI call. Sugar and fibre show "–" (not published).

version: v2.5.32
agent: Claude
change: Kcal: Log meal, Restaurants and the Grains & Co builder open at the same full height, so moving between them no longer jumps.

version: v2.5.31
agent: Claude
change: Kcal Log meal: "🍽 Restaurants" button under the photo buttons opens a restaurant list; Grains & Co opens its bowl builder (more restaurants can be added later). Typing "grains" still opens it too.

version: v2.5.30
agent: Claude
change: Kcal: type "grains" (or "grains and co", "g&c") in Log meal to get one "Grains & Co bowl" row that opens the tick-what's-in-your-bowl form; the separate button is gone.

version: v2.5.29
agent: Claude
change: Default library: 41 Grains & Co custom-bowl items (7 bases, 9 proteins, 17 supplements, 8 dressings) from grainsandco.sg/nutritional-information, per portion (kcal, protein, fat, carbs; sugar/fibre not published, so the AI estimates them). Log meal → "Grains & Co bowl": tap items (tap again ×2) with a live total, "Use this bowl" writes the list into the meal text for Analyse. Published library numbers are no longer "corrected" to the macros.

version: v2.5.28
agent: Claude
change: Kcal sign-in back to how the original FitLog worked: Google pop-up via firebaseapp.com everywhere; the home-screen icon now opens in Safari (no standalone mode), so no extra Google OAuth redirect settings are needed. Re-add the home-screen icon once.

version: v2.5.27
agent: Claude
change: Kcal meals: Home shows the latest 3 and All meals shows every day, both as simple rows (time · name · kcal ›). Tapping a meal opens a Meal sheet: total kcal, 5 macro chips, each item with its amount, kcal and macros, the AI note and what you wrote, then ☆ Save / Edit / Delete (Edit and Save return to the meal). Rows no longer expand.

version: v2.5.26
agent: Claude
change: Kcal carb cycling: one row of weekday columns (Mon–Sun) — tap a day's letter to make it Day 1 and the High/Med/Low bars rotate to match; separate Day 1 picker row removed.

version: v2.5.25
agent: Claude
change: Kcal plan = goal × protein level × carb cycling (spec/kcal-plan-rules.md). Mode sheet: the chosen goal opens Protein (Easier / Balanced / High, shown in grams; default Balanced) and a Carb cycling switch (needs Balanced or High protein and activity not Sedentary; High +15% / Low −15% carbs, H M L H M L M from a chosen Day 1, starting on the next Day 1, week total = goal, never below resting burn or 100 g carbs). Each goal remembers its own level and cycling; plans stay per day. Dashboard tag shows the carb day. New "How it works" info card (from Mode i and Profile i): how your goal is made, your choices, safety. Profile shows one plan row that opens Mode.

version: v2.5.24
agent: Claude
change: Kcal dashboard reminders made gentle: an over-target macro only tints its eaten number soft coral (no badge), and the ring stays white when over — "kcal over" is the reminder.

version: v2.5.23
agent: Claude
change: Kcal dashboard: when a macro is over target only the eaten amount turns red (red badge); the "/target g" and the bar stay as they were.

version: v2.5.22
agent: Claude
change: Default food library: every food now has a natural logging portion (new Portion column: 1 slice (30 g), 1 glass (250 ml), 1 tbsp (16 g), 1 can (320 ml), 1 scoop, 1 sachet, 1 biscuit…) — 95 of 103 foods; 8 stay in grams where a portion weight would be a guess. Nutrition values unchanged. Kcal's amount picker logs in that unit first (Slices / Glasses / Scoops…) with grams/ml as the alternative; the AI also sees the usual portion.

version: v2.5.21
agent: Claude
change: Kcal: tap the plan tag (e.g. "Fat loss ▾") on the dashboard to switch mode. Modes are per day — changed on today it applies from today on; on a past day, that day only — and each day's target uses the weight logged up to that day, so past days no longer shift. Week preview, calendar and trends judge each day against its own goal.

version: v2.5.20
agent: Claude
change: Kcal: Sign in sits in the header (photo + "Kcal" + Sign in) instead of a separate card; in Profile, Sign in / Sign out is in the top account card. New "i" next to Daily target opens Plan details: resting burn, daily burn, goal, and a protein/fat/carbs table (g, kcal, %, g/kg) with sugar and fibre limits.

version: v2.5.19
agent: Claude
change: Kcal: calories always match the macros. AI items now include alcohol grams; if an item's kcal is more than 15% away from 4·P + 4·C − 2·fibre + 9·F + 7·alcohol, kcal is corrected to the macros (labels stay as read). In Edit, changing protein/fat/carbs/fibre recalculates kcal, and changing kcal scales the macros. Prompt kcal-3.2.

version: v2.5.18
agent: Claude
change: Kcal: Home meals card is fixed — latest 3 meals as plain rows (name + kcal), nothing expands there. Tapping a meal or "All meals ›" opens the full list, where meals expand to macros, items, ☆ Save / Edit / Delete; Edit and Save return to the list. Fix: Edit from the list opened behind it.

version: v2.5.17
agent: Claude
change: Kcal Log meal: fix squashed text box / clipped title (sheet content no longer shrinks). Text box moved to the top with a type-ahead dropdown (recent meals re-log in one tap, My foods and default library open the amount picker); empty box shows My foods. The dropdown floats, so the photo buttons below never move. Separate My foods search section removed.

version: v2.5.16
agent: Claude
change: Kcal: "All meals ›" without the +N count; date pill text back to normal size; calendar's Today is a small "Go to today" link; Trends metric picker is 4 icon tabs and Week/Month/Year is a compact W/M/Y switch in the chart header.

version: v2.5.15
agent: Claude
change: Kcal: meals card shows the latest 3 with "+N more · All meals ›" opening a day-by-day meal history (tap a meal to open it, tap a day to go there). Tap the date pill to open a calendar (dots = logged, red = over goal). Last 7 days card opens Trends: Kcal / Water / Exercise / Weight by Week / Month / Year, goal line, tap a bar for its value, averages and days on goal.

version: v2.5.14
agent: Claude
change: Kcal: ☆ Save on a meal (whole meal or one item) → Save food sheet with Per 100 g (shows ml for drinks) or Per serving (xx g); values converted from the AI's amounts. My foods list + search (also searches the default library) in Log meal → amount in grams/ml or servings with quick chips → Add. AI items now carry a numeric amount and unit (prompt kcal-3.1).

version: v2.5.13
agent: Claude
change: Kcal dashboard: right side now reads Goal / Eaten / Burned (burned = today's exercise) instead of "x eaten of y kcal"; goal tag shows the plan name only.

version: v2.5.12
agent: Claude
change: Kcal: meal rows are collapsed (time, name, kcal) and expand on tap to show macros, item breakdown, Edit and Delete. Fix: tapping a meal to edit did nothing in 2.5.11 (a removed element was still referenced).

version: v2.5.11
agent: Claude
change: Kcal: page order dashboard → meals → water → exercise (new: log activity with minutes and/or kcal, kcal estimated from minutes) → weight → last 7 days. New header with photo, name and date pill. No Save buttons: weight uses − / + steppers and saves itself, goal weight on the same sheet, meal edits save when the sheet closes. Water: +150 / +250 / +500 cups and undo. Logged meals feed the AI memory automatically ("Save food" removed). Removed help and explanation text; sheets close with ✕.

version: v2.5.10
agent: Claude
change: Kcal always uses the light theme, even when the phone is in dark mode.

version: v2.5.9
agent: Claude
change: Kcal palette changed from power blue to Tiffany blue (hero, buttons, icon, theme colour), light and dark. Cloud-save message shows once per session and confirms "Saved to cloud ✓" when it recovers.

version: v2.5.8
agent: Claude
change: Kcal redesign after "ugly, don't know how to use": one blue hero card (kcal-left ring + protein/fat/carbs/sugar/fibre), one big "＋ Log meal" button at the bottom opening a simple sheet (Take photo / Choose photo / words / Analyse, plus eat-it-again chips and manual entry), water as one row with − / +, weight as one row opening its own sheet, meals list with an "Analysing…" placeholder while Gemini works, and a 3-step "How to use" card until a target is set and a first meal logged. Neutral background; blue only for the hero and actions; red only for over.

version: v2.5.7
agent: Claude
change: Kcal: fix "Could not save to cloud" — if Firestore rules refuse the new v3 docs, data is kept in the existing settings doc (key kcal3, v2 settings untouched); saves are batched and retried, errors show their code. Profile sheet: Done is a plain text button, Sign out moved to the bottom, new Goal weight (kg to go + progress bar on the Weight card), and an info card on how targets are worked out. 7-day chart shows the target line.

version: v2.5.6
agent: Claude
change: Kcal: sign-in from the home-screen app. There it uses a redirect through the site's own /__/auth (vercel.json proxies it to Firebase), since pop-ups do not work in a home-screen app; Safari tabs keep the pop-up. Sign-in errors now show their code.

version: v2.5.5
agent: Claude
change: Kcal: Undo after every log; "Again" chips re-log a recent meal in one tap with no AI call; "Type numbers yourself" for manual entries, also offered when Gemini fails; Last 7 days bar chart against target (tap a day to open it); Weight log with change since a week ago and a trend line (latest weight updates the profile and targets); home-screen icon and app manifest.

version: v2.5.4
agent: Claude
change: Kcal app live at /app-kcal/ for personal use (/ stays on the Renovating page). Google sign-in; up to 2 photos and/or text → Gemini estimate of kcal, P, F, C, sugar, fibre per item (totals summed in the app, not by the model); edit, delete or save an entry as one of your foods; profile with 3 suggested targets (muscle build / maintain / fat loss) and bars that turn red when over; water tracker. Food memory = your saved foods + the default food library. New photo-aware prompt (app-kcal/gemini-prompt.js). /api/gemini restored. New scheduled check .github/workflows/gemini-check.yml probes every Gemini model daily and weekly (needs repo secret GEMINI_API_KEY).

version: v2.5.3
agent: Claude
change: Temporary closure for revamp. index.html replaced by a Renovating page; api/ routes removed. Full app restorable from tag v2.5.2.

version: v2.5.2
agent: Claude
change: FoodLog renamed to DailyLog, GymLog renamed to GymPlanner. Added a KOALA MOVE section above KOALA TABLE to log active kcal directly (no AI call). Daily heading now shows Goal / Eat / Move as plain info (no over/under calculation or bar). Koala Stomach meal rows now show kcal on the right with macros below, matching item rows. Momentum's active-day kcal now sources from DailyLog's own Move entries instead of GymPlanner data.

version: v2.5.1
agent: Codex
change: Increase Custom Food save limit to 1000, update Gemini model fallback for FoodLog, and rework the UserLibrary Custom Food mobile list layout.

version: gym-defaults-2026-05-29
agent: Codex
change: GymLog now adds one 12-rep set by default, uses updated starter kg values, and includes Regular Squat, Sumo Squat, Sumo Deadlift, Face Pull, and RDL aliases.

version: v2.5.0-restore-2026-05-29
agent: Codex
change: Restore the v2.5.0 rel release source, including Profile Body Composition and Monthly Health Report, while keeping GymLog exercise-default updates.
