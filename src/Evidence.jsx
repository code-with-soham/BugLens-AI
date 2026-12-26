import { headers } from "./teamApi";
import React, { useState, useEffect } from "react";
import { chunkSize } from "./formats";
export async function api(op, id = "", value = null, part = 0) {
  const binary = value instanceof Blob,
    method = binary
      ? "PUT"
      : op === "discard"
        ? "DELETE"
        : value
          ? "POST"
          : "GET";
  const r = await fetch(
    "/api?" + new URLSearchParams({ resource: "evidence", id, op, part }),
    {
      method,
      headers: {
        ...headers(),
        "X-BugLens": "1",
        "Content-Type": binary
          ? "application/octet-stream"
          : "application/json",
      },
      body: binary ? value : value ? JSON.stringify(value) : undefined,
    },
  );
  if (!r.ok) {
    let message;
    try {
      message = (await r.json()).error;
    } catch {}
    throw Error(
      message ||
        (r.status === 401
          ? "Sign in again to continue."
          : "Could not complete the request. Try again."),
    );
  }
  return op === "part" && !value ? r.blob() : r.json();
}
export async function upload(file, progress) {
  const { id } = await api("start", "", { mime: file.type, size: file.size });
  try {
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      progress(
        "Uploading evidence · " + Math.round((offset / file.size) * 100) + "%",
      );
      await api(
        "part",
        id,
        file.slice(offset, offset + chunkSize),
        offset / chunkSize,
      );
    }
    return id;
  } catch (e) {
    api("discard", id, {}).catch(() => {});
    throw e;
  }
}
export function Evidence({ file }) {
  const [src, set] = useState(""),
    [status, note] = useState("");
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  async function read() {
    note("Loading…");
    try {
      const parts = [];
      for (let i = 0; i < Math.ceil(file.size / chunkSize); i++)
        parts.push(await api("part", file.id, null, i));
      set(URL.createObjectURL(new Blob(parts, { type: file.mime })));
    } catch (e) {
      note(e.message + " Retry");
    }
  }
  return src ? (
    file.mime.startsWith("video") ? (
      <video src={src} controls playsInline />
    ) : (
      <img style={{ width: "100%" }} src={src} alt="Issue evidence" />
    )
  ) : (
    <button
      type="button"
      className="outline"
      onClick={read}
      disabled={status === "Loading…"}
    >
      {status || "View attached evidence"}
    </button>
  );
}
