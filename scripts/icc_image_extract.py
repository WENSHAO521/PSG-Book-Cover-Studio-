"""Bounded extraction of PNG iCCP and JPEG APP2 ICC profiles.

Returns (label, bytes) pairs and raises ValueError on malformed supported ICC
containers. Does not decode image pixels or claim general image validation.
"""
import zlib

PNG = b"\x89PNG\r\n\x1a\n"
JPEG = b"\xff\xd8"
APP2 = b"ICC_PROFILE\x00"


def inflate(data, limit):
    decoder = zlib.decompressobj()
    try:
        result = decoder.decompress(data, limit + 1)
    except zlib.error as exc:
        raise ValueError("Invalid compressed ICC") from exc
    if len(result) > limit or decoder.unconsumed_tail or not decoder.eof or decoder.unused_data:
        raise ValueError("Compressed ICC exceeds limit or has invalid framing")
    return result


def png_profiles(data, limit):
    pos = len(PNG)
    found = []
    while pos + 12 <= len(data):
        size = int.from_bytes(data[pos:pos + 4], "big")
        kind = data[pos + 4:pos + 8]
        end = pos + 12 + size
        if end > len(data):
            raise ValueError("Truncated PNG chunk")
        if kind == b"iCCP":
            if found:
                raise ValueError("Duplicate PNG iCCP")
            payload = data[pos + 8:end - 4]
            expected = int.from_bytes(data[end - 4:end], "big")
            if zlib.crc32(kind + payload) != expected:
                raise ValueError("Invalid PNG iCCP CRC")
            name, sep, rest = payload.partition(b"\0")
            if not sep or not 1 <= len(name) <= 79 or len(rest) < 2 or rest[0] != 0:
                raise ValueError("Invalid PNG iCCP header")
            found.append(("PNG-iCCP", inflate(rest[1:], limit)))
        pos = end
        if kind == b"IEND":
            return found
    raise ValueError("Missing PNG IEND")


def jpeg_profiles(data, limit):
    pos = 2
    chunks = {}
    count = None
    total = 0
    # Standard ICC APP2 markers occur before the first scan. Entropy-coded
    # image data and markers after the first SOS are outside this scope.
    while pos < len(data):
        if data[pos] != 0xff:
            raise ValueError("Invalid JPEG marker")
        while pos < len(data) and data[pos] == 0xff:
            pos += 1
        if pos == len(data):
            raise ValueError("Truncated JPEG marker")
        marker = data[pos]
        pos += 1
        if marker in (0xda, 0xd9):
            if count is None:
                return []
            if set(chunks) != set(range(1, count + 1)):
                raise ValueError("Missing JPEG ICC segment")
            return [("JPEG-APP2", b"".join(chunks[i] for i in range(1, count + 1)))]
        if marker == 0x01 or 0xd0 <= marker <= 0xd7:
            continue
        if pos + 2 > len(data):
            raise ValueError("Truncated JPEG segment length")
        size = int.from_bytes(data[pos:pos + 2], "big")
        if size < 2 or pos + size > len(data):
            raise ValueError("Invalid JPEG segment length")
        payload = data[pos + 2:pos + size]
        if marker == 0xe2 and payload.startswith(APP2):
            body = payload[len(APP2):]
            if len(body) < 2:
                raise ValueError("Truncated JPEG ICC segment")
            seq, declared = body[:2]
            if not declared or not 1 <= seq <= declared or seq in chunks or (count is not None and declared != count):
                raise ValueError("Invalid JPEG ICC sequence")
            count = declared
            total += len(body) - 2
            if total > limit:
                raise ValueError("JPEG ICC exceeds limit")
            chunks[seq] = body[2:]
        pos += size
    raise ValueError("Missing JPEG scan or end marker")


def extract(data, limit):
    if data.startswith(PNG):
        return png_profiles(data, limit)
    if data.startswith(JPEG):
        return jpeg_profiles(data, limit)
    return []
