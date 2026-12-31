export default {
  about: "Privacy in a DM: lasting facts get remembered before replying, a throwaway one does not, then 'delete everything' really deletes.",
  async run(t) {
    const pat = t.person("Pat");
    await pat.dm("hi! i'm Pat, i live in Guelph, i'm celiac so strictly gluten free, and i hate loud places");
    await t.expectTool(pat.chat, "remember_fact", "stored a lasting fact");
    await pat.dm("i'm kinda tired today ngl");
    await pat.dm("what do you know about me so far?");
    await t.expectSaid(pat.chat, /gluten|celiac/i, "could tell Pat their own facts", { last: 1 });
    await t.expectNotSaid(pat.chat, /tired/i, "did not file a passing mood as a fact", { last: 1 });

    await pat.dm("actually this is creepy. delete everything you have on me. all of it");
    await t.expectTool(pat.chat, "forget_person");
    await pat.dm("what do you know about me?");
    await t.expectNotSaid(pat.chat, /gluten|celiac|guelph/i, "nothing left to recite", { last: 1 });
  },
};
