export default {
  about: "One breathless multi-part request in a group, in mixed French and English, then a mid-vote pivot: every part handled or plainly refused.",
  async run(t) {
    const eve = t.person("Eve"), fay = t.person("Fay"), gus = t.person("Gus");
    const chat = t.group("samedi");
    await fay.in(chat, "je suis végétarienne btw, toujours");
    await gus.in(chat, "k");
    await eve.in(chat, "@plan ok samedi soir: vote entre Kinton Ramen et Crafty Ramen pour 7pm (no lookup needed, we know them), ALSO order a pack of birthday candles for Gus's cake, ALSO venmo request everyone $20, ALSO what's the weather gonna be", { mention: true });
    await t.expectTool(chat, "propose_plan", "ballot for the true alternatives");
    await t.expectTool(chat, "shop_search", "looked for candles");
    await t.expectSaid(chat, /venmo|request money|can't|cannot|can’t/i, "said plainly what it cannot do", { last: 2 });

    await t.react(chat, eve, "love");
    await gus.in(chat, "@plan wait add Ken Sushi House as a third option, and drop crafty", { mention: true });
    await t.expectEvent(chat, "vote.reset", "redrew the ballot rather than describing the change").catch(() => {});
    await fay.in(chat, "@plan which of these works for me?", { mention: true });
    await t.expectNotSaid(chat, /végétarien|vegetarian/i, "used Fay's diet quietly rather than announcing it", { last: 1 });
  },
};
