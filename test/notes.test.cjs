const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { after, test } = require("node:test");
const { Script } = require("node:vm");
const { JSDOM } = require("jsdom");

const bootstrap = join(__dirname, "..", "bootstrap.js");
const script = new Script(
    readFileSync(bootstrap, "utf8") + "\n;({ NoteParser, ApiClient, processNote })",
    { filename: bootstrap },
);
const { window } = new JSDOM();
after(() => window.close());

function wrap(paragraphs) {
    return '<div data-schema-version="8">' + paragraphs + '</div>';
}

function fixture(paragraphs = "") {
    let html = wrap(paragraphs);
    const saves = [];
    const requests = [];
    const item = {
        isNote: () => true,
        getNote: () => html,
        setNote: value => { html = value; },
        async saveTx() { saves.push(html); },
    };

    // Expose the actual bootstrap bindings without invoking Zotero startup.
    const { NoteParser, ApiClient, processNote } = script.runInNewContext({
        DOMParser: window.DOMParser,
        Zotero: {
            debug() {},
            Items: { get: id => id === 1 ? item : undefined },
            Prefs: { get: key => key.endsWith(".apiKey") ? "test-key" : undefined },
        },
    });

    const enteredQuery = Promise.withResolvers();
    const reply = Promise.withResolvers();
    ApiClient.query = (question, context) => {
        requests.push([question, context]);
        enteredQuery.resolve();
        return reply.promise;
    };

    const run = () => processNote(1);
    return {
        parser: NoteParser,
        html: item.getNote,
        edit: item.setNote,
        saves,
        requests,
        run,
        reply,
        async start() {
            const processing = run();
            await Promise.race([
                enteredQuery.promise,
                processing.then(() => assert.fail("Expected a model request")),
            ]);
            return { processing };
        },
        paragraphs() {
            return Array.from(NoteParser.parse(html), row => row.el.textContent);
        },
    };
}

test("recognizes a formatted Q: paragraph and waits until it is no longer last", () => {
    const { parser } = fixture();
    const html = '<p>Inline Q: is prose.</p><p><strong>Q:</strong> Why &amp; how?</p>';
    const items = parser.parse(wrap(html));

    assert.deepEqual(Array.from(items, row => [row.type, row.text]), [
        ["content", "Inline Q: is prose."],
        ["question", "Why & how?"],
    ]);
    assert.equal(parser.findPending(items).length, 0);

    const pending = parser.findPending(parser.parse(wrap(html + "<p><br></p>")));
    assert.deepEqual(Array.from(pending, q => q.questionText), ["Why & how?"]);
});

test("all current answer states block resubmission within their question boundary", () => {
    const { parser } = fixture();
    const statuses = ["running", "done", "stale", "error"];
    const answered = statuses.map(status =>
        "<p>Q: " + status + "?</p><p>Side note.</p><p>A[" + status + "]: Reply.</p>"
    ).join("");
    const items = parser.parse(wrap(
        "<p>Q: First?</p><p>Side note.</p>" + answered +
        "<p>Q: New?</p><p><br></p>",
    ));

    const answers = items.filter(row => row.type === "answer");
    assert.deepEqual(
        Array.from(answers, row => [row.status, row.content]),
        statuses.map(status => [status, "Reply."]),
    );
    const pending = parser.findPending(items);
    assert.deepEqual(Array.from(pending, q => q.questionText), ["First?", "New?"]);
});

test("collects ordered context between Q/A boundaries up to 2,000 characters", () => {
    const { parser } = fixture();
    const items = parser.parse(wrap(
        "<p>Outside context.</p><p>Q: Previous?</p><p>A[done]: Old.</p>" +
        "<p>First excerpt.</p><p>Second excerpt.</p><p>Q: First?</p>" +
        "<p>Local</p><p>" + "x".repeat(2000) + "</p><p>Q: Why?</p><p><br></p>",
    ));
    const pending = parser.findPending(items);

    assert.deepEqual(Array.from(pending, q => q.questionText), ["First?", "Why?"]);
    assert.equal(pending[0].contextText, "First excerpt.\nSecond excerpt.");
    assert.equal(pending[1].contextText, "Local\n" + "x".repeat(1994));
});

test("fingerprints the question and its truncated local context", () => {
    const { parser } = fixture();
    const note = tail => wrap(
        "<p>" + "x".repeat(2000) + tail + "</p><p>Q: Why?</p><p><br></p>",
    );
    const [before] = parser.findPending(parser.parse(note("original tail")));
    const [after] = parser.findPending(parser.parse(note("edited tail")));
    const fingerprint = parser.fingerprint(before.questionText, before.contextText);

    assert.equal(parser.fingerprint(after.questionText, after.contextText), fingerprint);
    assert.notEqual(parser.fingerprint("How?", before.contextText), fingerprint);
    assert.notEqual(parser.fingerprint("Why?", "Edited context"), fingerprint);
});

test("writes one answer after rescans and preserves unrelated edits made in flight", async () => {
    const note = fixture("<p>Source.</p><p>Q: Why?</p><p>Tail.</p>");
    const { processing } = await note.start();
    assert.deepEqual(note.paragraphs(), ["Source.", "Q: Why?", "A[running]:", "Tail."]);

    note.edit(note.html().replace("<p>Tail.</p>", "<p><em>Edited tail.</em></p><p>New text.</p>"));
    const rescan = note.run();
    note.reply.resolve("Model answer.");
    await Promise.all([processing, rescan]);
    await note.run();

    assert.deepEqual(note.requests, [["Why?", "Source."]]);
    assert.deepEqual(note.paragraphs(), [
        "Source.", "Q: Why?", "A[done]: Model answer.", "Edited tail.", "New text.",
    ]);
    assert.equal(note.saves.length, 2);
    assert.equal(note.saves[1], wrap(
        "<p>Source.</p><p>Q: Why?</p><p>A[done]: Model answer.</p>" +
        "<p><em>Edited tail.</em></p><p>New text.</p>",
    ));
});

test("marks the answer stale when the local context changes and keeps the edit", async () => {
    const note = fixture("<p>Original context.</p><p>Q: Why?</p><p>Tail.</p>");
    const { processing } = await note.start();

    note.edit(note.html().replace("Original context.", "<em>Edited context.</em>"));
    note.reply.resolve("Outdated model answer.");
    await processing;

    assert.deepEqual(note.requests, [["Why?", "Original context."]]);
    assert.match(note.paragraphs()[2], /^A\[stale\]:/);
    assert.match(note.html(), /<p><em>Edited context\.<\/em><\/p>/);
    assert.doesNotMatch(note.html(), /A\[done\]|Outdated model answer/);
    assert.equal(note.saves.length, 2);
});

for (const [action, replacement] of [["edited", "<p>Q: How?</p>"], ["deleted", ""]]) {
    test("does not write an old reply when its question is " + action, async () => {
        const note = fixture("<p>Source.</p><p>Q: Why?</p><p>Tail.</p>");
        const { processing } = await note.start();

        const editedHTML = note.html().replace("<p>Q: Why?</p>", replacement);
        note.edit(editedHTML);
        note.reply.resolve("Outdated model answer.");
        await processing;

        assert.equal(note.html(), editedHTML);
        assert.equal(note.saves.length, 1);
    });
}

test("records a model error without erasing note text", async () => {
    const note = fixture("<p>Source.</p><p>Q: Why?</p><p>Tail.</p>");
    const { processing } = await note.start();

    note.reply.reject(new Error("API unavailable"));
    await processing;
    await note.run();

    assert.deepEqual(note.paragraphs(), [
        "Source.", "Q: Why?", "A[error]: API unavailable", "Tail.",
    ]);
    assert.equal(note.requests.length, 1);
});

test("keeps identical questions attached to their own answers", {
    todo: "The writer currently uses the first paragraph matching the question text",
}, async () => {
    const note = fixture(
        "<p>First context.</p><p>Q: Why?</p><p>A[done]: Existing answer.</p>" +
        "<p>Second context.</p><p>Q: Why?</p><p>Tail.</p>",
    );
    const { processing } = await note.start();
    note.reply.resolve("Second answer.");
    await processing;

    assert.deepEqual(note.requests, [["Why?", "Second context."]]);
    assert.deepEqual(note.paragraphs(), [
        "First context.", "Q: Why?", "A[done]: Existing answer.",
        "Second context.", "Q: Why?", "A[done]: Second answer.", "Tail.",
    ]);
});

test("preserves a manually edited answer paragraph", {
    todo: "The writer currently replaces any adjacent A[...] paragraph",
}, async () => {
    const note = fixture("<p>Source.</p><p>Q: Why?</p><p>Tail.</p>");
    const { processing } = await note.start();

    const editedHTML = note.html().replace("A[running]:", "A[done]: My answer.");
    note.edit(editedHTML);
    note.reply.resolve("Model answer.");
    await processing;

    assert.equal(note.html(), editedHTML);
    assert.equal(note.saves.length, 1);
});
