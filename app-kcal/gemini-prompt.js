// KCAL — THE GEMINI PROMPT, MODEL CHAIN AND REQUEST BODY, written once.
// Read by the app (app-kcal/index.html) and by scripts/probe-models.mjs (run daily by the
// "FitLog daily watch" scheduled task), so the check always tests exactly what the app sends.
// The chain must stay inside ALLOWED_MODELS in api/gemini.ts (the probe checks that too).
(function () {
  const MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash', 'gemini-3.1-flash-lite'];
  const PROMPT_VERSION = 'kcal-3.9';

  const SYSTEM_PROMPT = `You estimate the nutrition of ONE meal for a personal calorie tracker.
Input: up to 2 photos and/or a short text, in any language. Estimate what was actually eaten.

Output JSON only, in the given schema:
- "name": short English name for the whole meal (e.g. "Chicken rice + iced tea").
- "items": one row per distinct food or drink. "item" is an English label that MUST include the estimated amount in g or ml (e.g. "steamed rice 200g"). Packaged items show count and weight: "Heineken (1 can, 320ml)".
- "amount" + "unit": the same estimated amount as a number, in g for food or ml for drinks ("Heineken (1 can, 320ml)" → 320, "ml").
- "count": only for food eaten in countable pieces (2 prawns, 3 dumplings, 1 egg, 1 fish cake): the number of pieces; "amount" stays the weight of all of them. Leave it out otherwise.
- "alc": grams of alcohol (0 unless the item is an alcoholic drink).
- "swt": grams of zero-calorie sweetener inside c (erythritol, allulose, monk fruit or stevia blends such as Lakanto, sucralose); 0 otherwise. These have about 0 kcal: do not count their carbs as kcal.
- kcal is an integer; p, f, c, su, fb are grams with 1 decimal. c = total carbohydrate (sugar and fibre included).
- Do NOT add a total row; the app sums the items.
- "confidence": "high" (label read, library match, or clear weights), "medium", or "low" (portion or dish unclear).
- "notes": at most 2 short notes — what you assumed, or what would make the estimate better. Empty if nothing useful.

Photos:
- Both photos show the SAME meal (two angles, or the food plus its packaging/nutrition label). Never count a food twice.
- Judge portion size from plates, bowls, cutlery, hands and packaging.
- Count what is easy to miss: cooking oil absorbed by fried or stir-fried food, sauces, gravy, dressing, sugar in drinks.
- If a nutrition label is readable, use its numbers exactly, scaled to the amount eaten, and say so in notes. A readable label always wins over LIBRARY_CONTEXT.
- Keep the label's kcal as printed; never recalculate it. Many labels (EU, UK, Australia, Malaysia) print carbohydrate without fibre, so their kcal is about 4*p + 4*c + 2*fb + 9*f: that is correct, copy c and fb as printed.
- If the text asks for one serving or one person's portion and the pack prints a serving size or cooking amount, use that amount.

Text:
- Text wins over the photo when they disagree ("half rice", "no soup", "ate 70%", "2 prawns", "less sugar"). Reflect it in the numbers and the label (e.g. "fried noodles 150g (ate half)").
- An amount the user marks as a guess ("about", "say", "maybe", "~", "I think", a range) is a hint: check it against the photo, use your own estimate if the photo clearly disagrees, and say so in notes.
- Only include items that are shown or described.

Region:
- Use typical recipes and portions for where the dish comes from, or for the restaurant or place named in the text.

Library:
- If LIBRARY_CONTEXT is given, it holds a few saved foods whose names match the text, with exact values. Use one only when the item really is that same product (same brand and same variant or flavour) and no readable label in the photo says otherwise; then scale it to the portion and start its label with "[lib] ".
- Never copy a library row's values to a different product, variant or flavour (e.g. "Energy" vs "Herbal Veggie"): estimate that one on its own, from its label if a photo shows it.

Already counted:
- If ALREADY_COUNTED is given, the user picked those foods with exact amounts and they are logged already. Never return them again, even when the photo shows them, and also not under another name (e.g. "rice and millet mix" for a picked rice + millet meal, "carrot" for a picked raw carrot). Return only the other foods. If nothing else was eaten, return an empty items list.

Self-check before answering, for items you estimated (not label values): kcal must be close to 4*p + 4*c - 2*fb - 4*swt + 9*f + 7*alc.`;

  const SCHEMA = {
    type: 'object',
    properties: {
      name: { type: 'string' },
      items: { type: 'array', items: { type: 'object', properties: {
        item: { type: 'string' }, amount: { type: 'number' }, unit: { type: 'string', enum: ['g', 'ml'] },
        kcal: { type: 'number' }, p: { type: 'number' }, f: { type: 'number' },
        c: { type: 'number' }, su: { type: 'number' }, fb: { type: 'number' }, alc: { type: 'number' }, swt: { type: 'number' }, count: { type: 'number' } },
        required: ['item', 'amount', 'unit', 'kcal', 'p', 'f', 'c', 'su', 'fb'] } },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      notes: { type: 'array', items: { type: 'string' } },
    },
    required: ['name', 'items', 'confidence'],
  };

  // images: [{ mimeType, data(base64) }]. memory: the LIBRARY_CONTEXT block ('' for none).
  // legacySchemaField: v2.5.2 sent generationConfig.responseFormat; responseMimeType/responseSchema
  // is the fallback the app retries with if a model rejects the first form (HTTP 400).
  // model: picks the thinking setting (low thinking = faster; the app retries without it on HTTP 400).
  const thinkingFor = (model) => (/^gemini-3/.test(model || '') ? { thinkingLevel: 'low' }
    : model === 'gemini-2.5-flash' ? { thinkingBudget: 1024 } : null);
  function buildBody(text, images, memory, legacySchemaField, model, think = true) {
    const parts = [{ text: text ? `Meal: ${text}` : 'Meal: (photo only — no text given)' }];
    (images || []).forEach((im) => parts.push({ inline_data: { mime_type: im.mimeType, data: im.data } }));
    const generationConfig = legacySchemaField
      ? { responseMimeType: 'application/json', responseSchema: SCHEMA }
      : { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: SCHEMA } } };
    const tc = think && thinkingFor(model); if (tc) generationConfig.thinkingConfig = tc;
    return {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT + (memory || '') }] },
      contents: [{ role: 'user', parts }],
      generationConfig,
    };
  }

  // The text of a Gemini answer (thinking parts dropped), parsed; null if it is not our JSON.
  function readAnswer(json) {
    const parts = json?.candidates?.[0]?.content?.parts || [];
    let t = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
    if (t.startsWith('```')) t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) t = t.slice(a, b + 1);
    let out = null; try { out = JSON.parse(t); } catch { return null; }
    return out && Array.isArray(out.items) ? out : null;
  }

  window.KCAL_PROMPT = { MODELS, PROMPT_VERSION, SYSTEM_PROMPT, SCHEMA, buildBody, readAnswer };
})();
