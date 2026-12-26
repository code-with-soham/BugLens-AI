export const chunkSize = 2 * 1024 * 1024;
export const maxBytes = 6 * chunkSize;
export const types = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
];
export const clock = (seconds) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((x) => String(x).padStart(2, "0"))
    .join(":") +
  "." +
  Math.floor((seconds % 1) * 10);
