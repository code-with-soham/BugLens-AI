export const eligible = (f) =>
  f.type === "blob" &&
  /\.(?:[cm]?[jt]sx?|json)$/i.test(f.path) &&
  !/(^|\/)(node_modules|dist|build|coverage|vendor|\.next|out|generated)\//i.test(
    f.path,
  ) &&
  !/(?:\.min\.[jt]s|\.d\.ts|lock\.json|tsconfig[^/]*\.json|jsconfig\.json)$/i.test(
    f.path,
  ) &&
  f.size <= 200000;
export function decode(blob) {
  if (
    blob.encoding !== "base64" ||
    blob.size > 200000 ||
    blob.content.length > 300000
  )
    throw Error();
  const source = new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(blob.content), (ch) => ch.charCodeAt(0)),
  );
  return source;
}
