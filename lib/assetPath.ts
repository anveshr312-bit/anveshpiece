// The URL prefix is computed from the shipped bytes at build time.
export function assetPath(path: string) {
  return "/art/" + process.env.NEXT_PUBLIC_ART_REVISION + path;
}
