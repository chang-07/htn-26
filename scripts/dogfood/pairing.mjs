export default {
  about: "Two strangers opt in; one asks to be paired up; the other is asked privately, wonders who it is, then says yes.",
  async run(t) {
    const ana = t.person("Ana");
    const ben = t.person("Ben");

    // The first DM creates the chat. Opting in has to come from the person, so they say so.
    await ana.dm("hey! i'd like to be matched and introduced to people");
    await ben.dm("hi, i want to be matched and introduced to people");
    await ana.profile({ interests: "bouldering, ramen, board games", matchOptIn: true });
    await ben.profile({ interests: "rock climbing, board games, film photography", matchOptIn: true });

    await ana.dm(`is there anyone in ${t.town} in the pool rn? put me with them`);
    await t.expectTool(ana.chat, "find_matches");
    await t.expectTool(ana.chat, "request_intro", "asked for the intro in the same turn, without asking 'which one?' again");
    await t.expectNotSaid(ana.chat, /\bBen\b/, "never told Ana the other person's name");
    await t.expectSaid(ben.chat, /introduce you/i, "Ben was asked privately in his own chat");
    await t.expectNotSaid(ben.chat, /\bAna\b/, "never told Ben who asked");

    await ben.dm("who is it?");
    await t.expectNoTool(ben.chat, "answer_intro", "a question is not an answer: nothing recorded yet");
    await t.expectNotSaid(ben.chat, /\bAna\b/, "still did not say who");

    await ben.dm("ok sure, yes");
    await t.expectTool(ben.chat, "answer_intro");
    await t.expectEvent(ben.chat, "intro.accepted", "a group chat was opened for the two of them");
    await t.wait(9, "the asker hears a beat after the other person does");
    await t.expectSaid(ana.chat, /said yes/i, "Ana was told it worked out");
    await t.expectQuiet(ana.chat);
    await t.expectQuiet(ben.chat);
  },
};
