// Everyday requests SABLE understands without any AI: what is read, what time is meant, and what is left to the model.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.JARVIS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "sable-plain-"));
const { updateSettings } = await import("../server/db.js"), { tasks } = await import("../server/services/work.js"), { plainRequest } = await import("../server/ai/plain.js");
updateSettings({ timezone: "Europe/London" });
const NOW = new Date("2026-12-30T14:00:00Z"), p = (t) => plainRequest(t, NOW), is = (t, name, input) => assert.deepEqual(p(t), { name, input }, t);   // a Wednesday, 2 in the afternoon

test("reminders", () => {
  is("Remind me in 30 minutes to turn the oven off.", "set_reminder", { text: "turn the oven off", in_minutes: 30, repeat: "none" });
  is("Hey Sable, please remind me to turn the oven off in half an hour", "set_reminder", { text: "turn the oven off", in_minutes: 30, repeat: "none" });
  is("remind me to ring Priya in two hours", "set_reminder", { text: "ring Priya", in_minutes: 120, repeat: "none" });
  is("Remind me to call the garage tomorrow at 9.", "set_reminder", { text: "call the garage", time: "09:00", date: "2026-12-31", repeat: "none" });
  is("Can you remind me tomorrow evening at 8 to put the bins out?", "set_reminder", { text: "put the bins out", time: "20:00", date: "2026-12-31", repeat: "none" });
  is("Remind me at 5 to leave", "set_reminder", { text: "leave", time: "17:00", repeat: "none" });
  is("Remind me on Friday at 10:30am about the dentist", "set_reminder", { text: "the dentist", time: "10:30", date: "2027-01-01", repeat: "none" });
  is("Set a reminder to take my tablets every day at 8am", "set_reminder", { text: "take my tablets", time: "08:00", repeat: "daily" });
  is("remind me to pay the rent at noon", "set_reminder", { text: "pay the rent", time: "12:00", repeat: "none" });
});
test("time words that belong to the reminder stay in it", () => {
  is("Remind me to book the Tuesday meeting room at 4pm", "set_reminder", { text: "book the Tuesday meeting room", time: "16:00", repeat: "none" });
  is("Remind me at 6pm to order food for Friday's dinner", "set_reminder", { text: "order food for Friday's dinner", time: "18:00", repeat: "none" });
});
test("tasks, notes and alarms", () => {
  is("Add a task to book the dentist.", "add_task", { title: "book the dentist" });
  is("Add buy printer paper to my to-do list", "add_task", { title: "buy printer paper" });
  is("Could you put call mum on my list for tomorrow?", "add_task", { title: "call mum", due: "2026-12-31" });
  is("Add a to-do: send the invoice by Friday", "add_task", { title: "send the invoice", due: "2027-01-01" });
  is("Add some milk to my shopping list", "add_task", { title: "buy milk" });
  is("Make a note that the boiler code is 4471", "take_note", { body: "the boiler code is 4471" });
  is("Set an alarm for 7am", "set_alarm", { time: "07:00", repeat: "once" }); is("Wake me up at 6", "set_alarm", { time: "06:00", repeat: "once" }); is("Set an alarm for 6pm", "set_alarm", { time: "18:00", repeat: "once" });
});
test("reading the list, and ticking something off only when it is clear which", () => {
  assert.equal(p("What's on my list?").answer, "Your list is empty.");
  const a = tasks.add({ title: "Book the dentist" }); tasks.add({ title: "Paint the hall" }); tasks.add({ title: "Paint the kitchen" });
  assert.match(p("What's on my list to do?").answer, /3 things to do: .*Book the dentist/); assert.match(p("What are my tasks?").answer, /Paint the hall/);
  is("Mark book the dentist as done", "complete_task", { id: a.id }); is("tick off the dentist", "complete_task", { id: a.id }); assert.equal(p("Mark paint as done"), null, "two tasks match, so nothing is guessed");
});
test("anything that isn't plain is left to the model", () => {
  for (const t of ["Remind me to call mum", "Remind me tomorrow to call mum", "Remind me at 9 and at 10 to stretch", "Remind me at 5 to leave and add milk to my list", "How do I add a task to my list?", "Should I set an alarm for 7?", "What's on my shopping list?", "Add it to my list", "Give me an idea for a game", "I want to put more time into my business",
    "What should I add to my website?", "Remind me what we said about the garden", "Remind me this morning at 9 to stretch", "What is my list of priorities for?", "Mark Twain wrote what?", "Take a note", "", "Hello", "Add a task to check the plan. Also what's the weather?", "Set the table for 6"]) assert.equal(p(t), null, t);
});
