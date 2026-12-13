import {readFileSync} from "node:fs";
import {demoRequest} from "../app/demo.ts";

const {payload, profile, frames, seed} = JSON.parse(readFileSync(0, "utf8"));
const saved = new Map();
Object.defineProperty(globalThis, "localStorage", {value: {
  getItem: key => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, value),
  removeItem: key => saved.delete(key),
}});
globalThis.fetch = async () => Response.json(payload);
Object.defineProperty(globalThis, "crypto", {value: {getRandomValues: array => {
  array[0] = seed;
  return array;
}}});
await demoRequest("/guest", "POST");
await demoRequest("/profile", "PUT", profile);
const responses = [];
for (const frame of frames) responses.push(await demoRequest(frame.path, frame.method, frame.data));
process.stdout.write(JSON.stringify(responses));
