import { RequestError } from "../storage/contracts.ts";
// Read bounded dimensions before storing; public responses always use the detected image MIME.
export function validateCatalogImage(bytes: Buffer): string {
  const invalid = (): never => {
    throw new RequestError(
      400,
      "Choisissez une photo JPEG, PNG ou WebP valide de moins de 1,5 Mo (3 000 px maximum).",
    );
  };
  const dimensions = (width: number, height: number, mime: string) =>
    !width ||
    !height ||
    width > 3000 ||
    height > 3000 ||
    width * height > 4_000_000
      ? invalid()
      : mime;
  if (bytes.length < 30 || bytes.length > 1_500_000) return invalid();
  if (
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.toString("ascii", 12, 16) === "IHDR" &&
    bytes.readUInt32BE(8) === 13 &&
    bytes.toString("ascii", bytes.length - 8, bytes.length - 4) === "IEND"
  )
    return dimensions(
      bytes.readUInt32BE(16),
      bytes.readUInt32BE(20),
      "image/png",
    );
  if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  ) {
    let at = 2;
    while (at + 4 < bytes.length) {
      if (bytes[at++] !== 0xff) return invalid();
      while (bytes[at] === 0xff) at++;
      const marker = bytes[at++];
      if (at + 2 > bytes.length) return invalid();
      const size = bytes.readUInt16BE(at);
      if (size < 2 || at + size > bytes.length) return invalid();
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker)
      ) {
        if (size < 8) return invalid();
        return dimensions(
          bytes.readUInt16BE(at + 5),
          bytes.readUInt16BE(at + 3),
          "image/jpeg",
        );
      }
      at += size;
    }
    return invalid();
  }
  if (
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP" ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.readUInt32LE(16) > bytes.length - 20
  )
    return invalid();
  const chunk = bytes.toString("ascii", 12, 16);
  let width = 0,
    height = 0;
  if (
    chunk === "VP8 " &&
    bytes.subarray(23, 26).equals(Buffer.from([0x9d, 0x01, 0x2a]))
  ) {
    width = bytes.readUInt16LE(26) & 0x3fff;
    height = bytes.readUInt16LE(28) & 0x3fff;
  } else if (chunk === "VP8L" && bytes[20] === 0x2f) {
    const bits = bytes.readUInt32LE(21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >>> 14) & 0x3fff) + 1;
  } else if (chunk === "VP8X") {
    width = bytes.readUIntLE(24, 3) + 1;
    height = bytes.readUIntLE(27, 3) + 1;
  }
  return dimensions(width, height, "image/webp");
}
