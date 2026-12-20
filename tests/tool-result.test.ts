import assert from "node:assert/strict";
import test from "node:test";
import { redactToolResult, redactToolUpdate, StreamingRedactor } from "../extensions/redaction.ts";

test("tool result passes through untouched while no secret is tracked", () => {
	const event = {
		content: [{ type: "text", text: "plain output hello" }],
		details: { ok: true },
		structuredContent: { value: "hello" },
	};
	// Pi reads undefined as "no modification", so `structuredContent` survives.
	assert.equal(redactToolResult(event, new Set<string>()), undefined);
	assert.deepEqual(event.structuredContent, { value: "hello" });
});

test("tool result redacts content, details and structuredContent when a secret is tracked", () => {
	const secrets = new Set(["hello"]);
	const result = redactToolResult(
		{
			content: [{ type: "text", text: "before hello after" }],
			details: { envVar: "API_KEY", preview: "hello" },
			structuredContent: { rows: [{ value: "hello" }], count: 1 },
		},
		secrets,
	);
	assert.deepEqual(result, {
		content: [{ type: "text", text: "before **** after" }],
		details: { envVar: "API_KEY", preview: "****" },
		structuredContent: { rows: [{ value: "****" }], count: 1 },
	});
});

test("tool result keeps structuredContent absent when the tool did not emit it", () => {
	const result = redactToolResult(
		{ content: [{ type: "text", text: "hello" }], details: undefined },
		new Set(["hello"]),
	);
	assert.deepEqual(result, { content: [{ type: "text", text: "****" }], details: undefined });
	assert.equal(Object.hasOwn(result as object, "structuredContent"), false);
});

test("streaming update returns early and mutates nothing while no secret is tracked", () => {
	const redactor = new StreamingRedactor();
	const partialResult = { content: [{ type: "text", text: "hello" }] };
	const event = { toolCallId: "call-1", partialResult };
	redactToolUpdate(redactor, event, new Set<string>());
	assert.equal(event.partialResult, partialResult);
	assert.deepEqual(partialResult, { content: [{ type: "text", text: "hello" }] });
});

test("streaming update redacts in place once a secret is tracked", () => {
	const redactor = new StreamingRedactor();
	const partialResult = { content: [{ type: "text", text: "before hello" }] };
	const event = { toolCallId: "call-1", partialResult };
	redactToolUpdate(redactor, event, new Set(["hello"]));
	// The object the renderer already holds is updated in place, and the event
	// carries the redacted replacement for consumers that read the property.
	assert.deepEqual(partialResult, { content: [{ type: "text", text: "before ****" }] });
	assert.deepEqual(event.partialResult, { content: [{ type: "text", text: "before ****" }] });
});
