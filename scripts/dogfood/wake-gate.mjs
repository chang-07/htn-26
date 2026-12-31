export default {
  about: "When to speak in a group: its name in passing, a question aimed at someone else, an answer to its own question without a mention, and rapid-fire messages.",
  async run(t) {
    const hal = t.person("Hal"), ida = t.person("Ida");
    const chat = t.group("noise");
    await hal.in(chat, "what's the plan for tonight");
    await ida.in(chat, "no plan yet lol. the plan bot is in here tho");
    await hal.in(chat, "ida can you book something?");
    await t.expectNoTool(chat, "send_message", "slept through its name in passing and a question for someone else");

    await hal.in(chat, "@plan we want drinks tonight", { mention: true });
    await t.expectSaid(chat, /\?/, "asked something back (area, time) instead of guessing", { last: 1 });
    await ida.in(chat, "uptown waterloo, around 9. dont research yet");
    await t.expectEvent(chat, "turn.start", "woke for an un-mentioned answer to its own question");
    await t.expectTool(chat, "remember_area");

    // Three texts in two seconds: one coherent reply, not three.
    const before = (await t.transcript(chat)).filter((m) => m.direction === "out").length;
    hal.in(chat, "@plan actually", { mention: true });
    ida.in(chat, "@plan make it 10 not 9", { mention: true });
    await hal.in(chat, "@plan and somewhere with a patio. still dont research, just confirm what you have", { mention: true });
    await t.wait(25, "letting the burst settle");
    const after = (await t.transcript(chat)).filter((m) => m.direction === "out").length;
    t.verdict(after - before <= 2, "answered a burst of three with at most two messages", `sent ${after - before}`);
    await t.expectSaid(chat, /10/, "took the corrected time", { last: 2 });
  },
};
