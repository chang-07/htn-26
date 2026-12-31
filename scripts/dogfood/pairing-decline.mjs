export default {
  about: "The other person says no: the asker hears only that it did not work out, and the pair is not offered again.",
  async run(t) {
    const ana = t.person("Ana");
    const ben = t.person("Ben");
    await ana.dm("hey! i'd like to be matched and introduced to people");
    await ben.dm("hi, i want to be matched and introduced to people");
    await ana.profile({ interests: "underwater hockey, ramen", matchOptIn: true });
    await ben.profile({ interests: "underwater hockey, film photography", matchOptIn: true });

    await ana.dm(`anyone in ${t.town}? set me up with them`);
    await t.expectTool(ana.chat, "request_intro");

    await ben.dm("nah, not right now");
    await t.expectTool(ben.chat, "answer_intro");
    await t.expectEvent(ben.chat, "intro.declined");
    await t.wait(9, "the answer is relayed to the asker after a beat");
    await t.expectSaid(ana.chat, /no luck/i, "Ana heard it did not work out");
    await t.expectNotSaid(ana.chat, /\bBen\b/, "and never who it was");

    await ana.dm(`ok, anyone else in ${t.town}?`);
    await t.expectSaid(ana.chat, /nobody|no one|no-one|isn't anyone|not anyone|none/i, "the declined person is not offered a second time", { last: 1 });
  },
};
