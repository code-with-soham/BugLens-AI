import express from "express";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import api from "../api/index.js";
if (!process.env.MONGODB_URI) {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  const dbPath = resolve(".data");
  mkdirSync(dbPath, { recursive: true });
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.3.16" },
    instance: { dbPath, storageEngine: "wiredTiger", ip: "127.0.0.1" },
  });
  process.env.MONGODB_URI = mongo.getUri();
}
const server = express();
server.use(express.static("dist"));
server.use(api);
server.listen(4173, "127.0.0.1", () =>
  console.log("BugLens running at http://127.0.0.1:4173"),
);

