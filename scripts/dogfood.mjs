#!/usr/bin/env node
/**
 * Dogfood harness: use a feature the way people would, and read what happened.
 *
 *   npm run dogfood                    list the scenarios
 *   npm run dogfood -- pairing         run one (or several: pairing group-dinner)
 *   npm run dogfood -- all
 *   npm run dogfood -- pairing --keep  leave the chats and profiles in place to poke at afterwards
 *
 * A scenario (scripts/dogfood/<name>.mjs) is a short script of simulated people
 * texting the agent. The model really runs, so this is the opposite of
 * `npm run smoke`: not deterministic, not free (dev-LLM usage; needs `npm run
 * llm`), and a failed expectation is a finding to read, not a broken build.
 * Every run prints the conversation as it happens and saves it to .dogfood/.
 *
 * Everyone here has a +1555 number in a non-UUID chat, so the Linq transport
 * is dry: nothing can text a real person. The match pool IS the real one, so
 * people get a throwaway home town and are forgotten at the end.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BASE = process.env.DOGFOOD_BASE ?? "http://127.0.0.1:5173";
const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "dogfood");
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const wanted = args.filter((a) => !a.startsWith("--"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, body) => (await fetch(BASE + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const tty = process.stdout.isTTY;
const paint = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (s) => paint(2, s), red = (s) => paint(31, s), green = (s) => paint(32, s), yellow = (s) => paint(33, s), bold = (s) => paint(1, s);

/** One log line of /api/dev/logs: "12:08:42.980 info  tool   {json}". */
function parseLogs(text) {
  return text.split("\n").filter(Boolean).map((line) => {
    const m = line.match(/^(\S+)\s+(\S+)\s+(\S+)\s+(.*)$/);
    let fields = {};
    try { fields = JSON.parse(m?.[4] ?? "{}"); } catch {}
    return { time: m?.[1], level: m?.[2], event: m?.[3], fields, raw: line };
  });
}

class Run {
  constructor(name) {
    this.name = name;
    this.stamp = Date.now().toString(36);
    this.town = `Testville${this.stamp}`; // keeps pool searches inside this run
    this.chats = new Map(); // chat id -> { label, seenOut, seenLogs }
    this.people = [];
    this.lines = [];
    this.failed = 0;
    this.passed = 0;
    this.tokens = 0;
  }

  out(line, plain = line) { console.log(line); this.lines.push(plain); }

  /** A simulated person with their own number and their own direct chat with the agent. */
  person(name) {
    const n = this.people.length + 1;
    const p = { name, handle: `+1555${String(Date.now()).slice(-5)}${n}`.slice(0, 12), chat: `dog-${this.name}-${name.toLowerCase()}-${this.stamp}` };
    this.people.push(p);
    this.track(p.chat, `${name}'s DM`);
    const run = this;
    return {
      ...p,
      /** Text the agent directly and wait for its turn to finish. */
      dm: (text) => run.say(p.chat, p, text),
      /** Text a group chat. `mention: true` is an @mention of the agent. */
      in: (chat, text, opts = {}) => run.say(chat, p, text, { group: true, ...opts }),
      /** Save a profile without the onboarding conversation. Their first DM must already have happened. */
      profile: (fields) => run.tool(p.chat, "save_profile", { name, area: run.town, diet: "none", budget: "$30", skipped: ["links"], ...fields }),
    };
  }

  group(label) {
    const chat = `dog-${this.name}-${label}-${this.stamp}`;
    this.track(chat, `group "${label}"`);
    return chat;
  }

  track(chat, label) { if (!this.chats.has(chat)) this.chats.set(chat, { label, seenOut: 0, seenLogs: 0 }); }

  async logs(chat) { return parseLogs(await (await fetch(`${BASE}/api/dev/logs?chat=${encodeURIComponent(chat)}&limit=300`)).text()); }
  async transcript(chat) { return (await (await fetch(`${BASE}/api/dev/dump?chat=${encodeURIComponent(chat)}`)).json()).transcript ?? []; }

  /** Print whatever the agent said or did, in any chat of this run, since the last look. */
  async flush() {
    for (const [chat, c] of this.chats) {
      const logs = await this.logs(chat);
      // The log is a ring buffer, so count from the end when it has wrapped.
      const fresh = logs.slice(Math.min(c.seenLogs, logs.length));
      c.seenLogs = logs.length;
      for (const e of fresh) {
        if (e.event === "tool" && e.fields.tool !== "send_message") this.out(dim(`      ⚙ ${e.fields.tool} ${String(e.fields.args ?? "").slice(0, 160)}`), `      [tool] ${e.fields.tool} ${e.fields.args ?? ""}`);
        else if (e.event === "turn.end") this.tokens += e.fields.tokens ?? 0;
        else if (e.level === "warn" || e.level === "error") this.out(yellow(`      ! ${e.event} ${JSON.stringify(e.fields).slice(0, 200)}`), `      [${e.level}] ${e.event} ${JSON.stringify(e.fields)}`);
        else if (/^(intro|match|vote|rsvp|booking|research)\./.test(e.event)) this.out(dim(`      · ${e.event} ${JSON.stringify(e.fields).slice(0, 140)}`), `      [event] ${e.event} ${JSON.stringify(e.fields)}`);
      }
      const said = (await this.transcript(chat)).filter((m) => m.direction === "out");
      for (const m of said.slice(c.seenOut)) this.out(`  ${bold("bot")} → ${c.label}: ${m.body}`, `  bot -> ${c.label}: ${m.body}`);
      c.seenOut = said.length;
    }
  }

  /** Send a message and wait until the agent's turn (if it takes one) is over and things go quiet. */
  async say(chat, person, text, opts = {}) {
    this.track(chat, chat);
    const label = this.chats.get(chat).label;
    this.out(`\n  ${bold(person.name)} → ${label}: ${text}`, `\n  ${person.name} -> ${label}: ${text}`);
    const count = (logs, event) => logs.filter((e) => e.event === event).length;
    const first = await this.logs(chat);
    const before = { end: count(first, "turn.end"), start: count(first, "turn.start"), stored: count(first, "message.stored") };
    await post("/api/dev/message", { chat, from: person.handle, text, ...opts });
    const deadline = Date.now() + (opts.timeout ?? 150) * 1000;
    const sent = Date.now();
    while (Date.now() < deadline) {
      await sleep(1500);
      const logs = await this.logs(chat);
      if (count(logs, "turn.end") > before.end) break;
      // Stored without waking the agent (group chatter): no turn is coming.
      const asleep = count(logs, "message.stored") > before.stored && count(logs, "turn.start") === before.start;
      if (asleep && Date.now() - sent > 5000) break;
    }
    await sleep(1500);
    await this.flush();
  }

  /** Call one of the agent's tools directly: no model, no tokens. For setup, and for forcing a branch. */
  async tool(chat, tool, toolArgs) {
    const { result } = await post("/api/dev/tool", { chat, tool, args: toolArgs });
    this.out(dim(`      ⚙ (direct) ${tool} → ${String(result).slice(0, 140)}`), `      [direct tool] ${tool} ${JSON.stringify(toolArgs)} -> ${result}`);
    await this.flush();
    return result;
  }

  /** `on: "rsvp"` or `on: "cart", shop` reacts to that card instead of the ballot. */
  async react(chat, person, reaction, on = {}) {
    this.out(`\n  ${bold(person.name)} reacts ${reaction}${on.on ? ` on the ${on.on}` : ""} in ${this.chats.get(chat)?.label ?? chat}`);
    await post("/api/dev/react", { chat, from: person.handle, reaction, ...on });
    await sleep(2500);
    await this.flush();
  }

  /** The person accepts the location prompt on their phone. */
  async shareLocation(person, locality, region) {
    this.out(`\n  ${bold(person.name)} shares a location: ${locality}`);
    await post("/api/dev/location", { chat: person.chat, from: person.handle, locality, region });
    await sleep(2500);
    await this.flush();
  }

  /** Wait for something that happens on its own: a scheduled text, a callback from another chat. */
  async wait(seconds, why) {
    this.out(dim(`      … ${seconds}s: ${why}`), `      [wait ${seconds}s] ${why}`);
    await sleep(seconds * 1000);
    await this.flush();
  }

  // --------------------------------------------------------- expectations
  // A miss is printed and counted, and the scenario carries on: the point is to
  // see the whole conversation, not to stop at the first surprise.

  verdict(ok, what, detail) {
    ok ? this.passed++ : this.failed++;
    this.out(`    ${ok ? green("✓") : red("✗")} ${what}${!ok && detail ? dim(`  — ${detail}`) : ""}`, `    ${ok ? "PASS" : "FAIL"} ${what}${!ok && detail ? ` — ${detail}` : ""}`);
    return ok;
  }

  async expectTool(chat, tool, what = `called ${tool}`) {
    // A call that threw is logged as tool.failed, not tool: the model still chose it.
    const used = (await this.logs(chat)).filter((e) => e.event === "tool" || e.event === "tool.failed").map((e) => e.fields.tool);
    return this.verdict(used.includes(tool), what, `tools so far: ${[...new Set(used)].join(", ") || "none"}`);
  }

  async expectNoTool(chat, tool, what = `did not call ${tool}`) {
    const used = (await this.logs(chat)).filter((e) => e.event === "tool").map((e) => e.fields.tool);
    return this.verdict(!used.includes(tool), what);
  }

  /** Something the agent said in this chat matches. `last: n` looks only at its last n messages. */
  async expectSaid(chat, pattern, what, { last = 3 } = {}) {
    const said = (await this.transcript(chat)).filter((m) => m.direction === "out").slice(-last).map((m) => m.body ?? "");
    return this.verdict(said.some((s) => pattern.test(s)), what, `last said: ${JSON.stringify(said.at(-1) ?? "").slice(0, 160)}`);
  }

  async expectNotSaid(chat, pattern, what, { last = 50 } = {}) {
    const said = (await this.transcript(chat)).filter((m) => m.direction === "out").slice(-last).map((m) => m.body ?? "");
    const hit = said.find((s) => pattern.test(s));
    return this.verdict(!hit, what, hit && `said: ${JSON.stringify(hit).slice(0, 160)}`);
  }

  async expectEvent(chat, event, what = `logged ${event}`) {
    return this.verdict((await this.logs(chat)).some((e) => e.event === event), what);
  }

  async expectQuiet(chat, what = "no warnings or errors") {
    const bad = (await this.logs(chat)).filter((e) => e.level === "warn" || e.level === "error");
    return this.verdict(bad.length === 0, what, bad.map((e) => e.event).join(", "));
  }

  async cleanup() {
    for (const p of this.people) await post("/api/dev/tool", { chat: p.chat, tool: "forget_person", args: { who: p.name } }).catch(() => {});
  }
}

const available = fs.readdirSync(DIR).filter((f) => f.endsWith(".mjs")).map((f) => f.replace(/\.mjs$/, ""));
const load = async (name) => (await import(pathToFileURL(path.join(DIR, `${name}.mjs`)).href)).default;

if (!wanted.length) {
  console.log("scenarios:\n");
  for (const name of available) console.log(`  ${name.padEnd(16)} ${(await load(name)).about}`);
  console.log("\nnpm run dogfood -- <scenario…|all> [--keep]");
  process.exit(0);
}

try {
  await fetch(BASE + "/");
} catch {
  console.error(`No dev server at ${BASE}. Start it with \`npm run dev\` (and \`npm run llm\` for the dev model).`);
  process.exit(2);
}

let failures = 0;
for (const name of wanted.includes("all") ? available : wanted) {
  if (!available.includes(name)) { console.error(`No scenario "${name}". Have: ${available.join(", ")}`); process.exit(2); }
  const scenario = await load(name);
  const run = new Run(name);
  run.out(`\n${bold(`▶ ${name}`)} ${dim(scenario.about)}`, `# ${name}\n\n${scenario.about}\n`);
  const started = Date.now();
  try {
    await scenario.run(run);
  } catch (err) {
    run.verdict(false, "scenario ran to the end", String(err?.stack ?? err).slice(0, 400));
  } finally {
    if (!flags.has("--keep")) await run.cleanup();
  }
  const summary = `${run.passed} passed, ${run.failed} failed · ${Math.round((Date.now() - started) / 1000)}s · ${run.tokens.toLocaleString()} tokens`;
  run.out(`\n  ${run.failed ? red(summary) : green(summary)}`, `\n${summary}`);
  fs.mkdirSync(".dogfood", { recursive: true });
  const file = `.dogfood/${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.md`;
  fs.writeFileSync(file, "```\n" + run.lines.join("\n") + "\n```\n");
  console.log(dim(`  saved ${file}${flags.has("--keep") ? ` · chats kept: ${[...run.chats.keys()].join(", ")}` : ""}`));
  failures += run.failed;
}
process.exit(failures ? 1 : 0);
