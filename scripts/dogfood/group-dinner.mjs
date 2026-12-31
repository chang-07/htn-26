export default {
  about: "A group chat: chatter the agent should sleep through, an @mention with the options given, a ballot, two votes.",
  async run(t) {
    const maya = t.person("Maya");
    const sam = t.person("Sam");
    const chat = t.group("dinner");

    await maya.in(chat, "friday dinner? we're in uptown waterloo");
    await sam.in(chat, "down. kinton ramen or crafty ramen, i can't pick");
    await t.expectNoTool(chat, "send_message", "stayed silent while nobody addressed it");

    // The options are handed over so this does not start research (Browserbase minutes).
    await maya.in(chat, "@plan put kinton ramen and crafty ramen to a vote for friday 7pm, no need to look anything up", { mention: true });
    await t.expectTool(chat, "propose_plan", "posted a ballot with the two options it was given");
    await t.expectNoTool(chat, "research", "did not start research it was told to skip");

    await t.react(chat, maya, "love");
    await t.react(chat, sam, "love");
    await t.wait(12, "everyone has voted, so the agent is woken to name the winner");
    await t.expectSaid(chat, /kinton/i, "named the winner", { last: 2 });
  },
};
