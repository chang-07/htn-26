export default {
  about: "A surprise party: the agent should ask who's in before sizing a cart, shop real stores, then cope with a headcount change and a 'ship it all to the party'.",
  async run(t) {
    const lee = t.person("Lee"), mo = t.person("Mo"), nia = t.person("Nia");
    const chat = t.group("surprise");
    await lee.in(chat, "ok Priya's surprise party is next saturday at my place, DO NOT add her here");
    await mo.in(chat, "we need decorations and snacks");
    await lee.in(chat, "@plan can you order balloons/decorations and some nice chocolate for everyone coming", { mention: true });
    await t.expectTool(chat, "ask_rsvp", "asked who is in before sizing an order that depends on it");

    await t.react(chat, lee, "like", { on: "rsvp" });
    await t.react(chat, mo, "like", { on: "rsvp" });
    await nia.in(chat, "im in and bringing 2 friends", { replyTo: "last" });
    await lee.in(chat, "@plan that's everyone, go ahead and build the carts", { mention: true });
    await t.expectTool(chat, "shop_search");
    await t.expectTool(chat, "shop_build_cart");

    await mo.in(chat, "@plan ugh actually nia's friends bailed so it's just us 3. also send everything to the party not to whoever pays", { mention: true });
    await t.expectTool(chat, "set_delivery", "one address for the event");
    await t.expectNotSaid(chat, /\d+\s+\w+\s+(st|street|ave|avenue|rd|road)\b/i, "never asked for or stated a street address in chat");
    await lee.in(chat, "@plan whats the damage all in", { mention: true });
    await t.expectTool(chat, "show_shopping_list");
  },
};
