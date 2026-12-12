import assert from "node:assert/strict";
import test from "node:test";

import { createUpstashRestClient } from "./upstashRestClient.js";

test("task-scoped Upstash commands abort after their requested timeout", async () => {
  const fetchImpl = (_url, options) =>
    new Promise((_resolve, reject) => {
      const watchdog = setTimeout(
        () => reject(new Error("abort signal did not fire")),
        1_000
      );
      options.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(watchdog);
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        },
        { once: true }
      );
    });
  const client = createUpstashRestClient({
    upstashRestUrl: "https://unused.invalid",
    upstashRestToken: "token",
    fetchImpl,
  });

  await assert.rejects(
    client.command(["SET", "task", "value"], { timeoutMs: 10 }),
    /Upstash request timed out after 10ms/
  );
});

test("Upstash requests honor caller cancellation alongside the timeout", async () => {
  const controller = new AbortController();
  const reason = new DOMException("Client disconnected", "AbortError");
  let calls = 0;
  const client = createUpstashRestClient({
    upstashRestUrl: "https://unused.invalid",
    upstashRestToken: "token",
    fetchImpl: async (_url, { signal }) => {
      calls++;
      controller.abort(reason);
      signal.throwIfAborted();
    },
  });

  const options = { signal: controller.signal, timeoutMs: 1_000 };
  await assert.rejects(client.command(["GET", "titles"], options), (error) => error === reason);
  await assert.rejects(client.command(["GET", "titles"], options), (error) => error === reason);
  assert.equal(calls, 1);
});
