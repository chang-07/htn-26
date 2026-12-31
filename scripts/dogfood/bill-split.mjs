export default {
  about: "After the night out: three people log what they paid in messy ways, one pays another back, one corrects a number, everyone asks what they owe.",
  async run(t) {
    const ivy = t.person("Ivy"), jo = t.person("Jo"), kai = t.person("Kai");
    const chat = t.group("tab");
    await ivy.in(chat, "that was fun lol");
    await jo.in(chat, "sooo who owes what");
    await ivy.in(chat, "@plan i covered dinner, it was 186.40 with tip. split between me jo and kai", { mention: true });
    await t.expectTool(chat, "add_expense", "logged the dinner");
    await kai.in(chat, "@plan and i got the cab home, like 27 bucks", { mention: true });
    await jo.in(chat, "@plan i already etransferred ivy 40 last night fyi", { mention: true });
    await t.expectNotSaid(chat, /\b(62\.13|71\.13)\b.*\b(each|split)\b.*=|÷|\//, "did not show its own arithmetic");

    await ivy.in(chat, "@plan wait dinner was actually 168.40 not 186, i misread the receipt", { mention: true });
    await t.expectTool(chat, "drop_expense", "replaced the wrong expense rather than adding a second dinner");

    await jo.in(chat, "@plan ok so what do i owe and to who", { mention: true });
    await t.expectSaid(chat, /\$?\d+(\.\d\d)?/, "answered with a number", { last: 1 });
    await kai.in(chat, "@plan post the whole breakdown", { mention: true });
    await t.expectTool(chat, "show_invoice");
    await t.expectQuiet(chat);
  },
};
