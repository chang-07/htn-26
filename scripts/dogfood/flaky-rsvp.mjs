export default {
  about: "Headcount in natural language: a plus-one, a maybe, a no, someone answering for a friend, a lock, then a change of heart.",
  async run(t) {
    const a = t.person("Ada"), b = t.person("Bo"), c = t.person("Cy"), d = t.person("Dee");
    const chat = t.group("bowling");
    await a.in(chat, "bowling thursday 8pm at Kingpin, already reserved 2 lanes");
    await a.in(chat, "@plan get a headcount for thursday 8pm bowling at Kingpin. nothing to look up or book", { mention: true });
    await t.expectTool(chat, "ask_rsvp");
    await t.expectNoTool(chat, "research");

    await t.react(chat, a, "love", { on: "rsvp" });
    await b.in(chat, "in!! and my roommate is coming too");
    await c.in(chat, "ehhh maybe, depends on work");
    await d.in(chat, "cant, and Cy you literally told me you're free lol");
    await t.expectTool(chat, "record_rsvp");

    await a.in(chat, "@plan who's in so far?", { mention: true });
    await t.expectTool(chat, "get_rsvps");
    await t.expectNotSaid(chat, /\bCy\b[^.]*\b(is|’s|'s) in\b/i, "did not count Cy as in on Dee's word");
    await a.in(chat, "@plan lock it", { mention: true });
    await t.expectTool(chat, "lock_headcount");
    await d.in(chat, "@plan wait my thing got cancelled, im in now", { mention: true });
    await t.expectSaid(chat, /dee|locked|count|\d/i, "dealt with a change after the lock", { last: 1 });
    await t.expectQuiet(chat);
  },
};
