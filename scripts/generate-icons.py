import struct
import zlib
from pathlib import Path

def chunk(kind, data):
    return struct.pack('!I', len(data)) + kind + data + struct.pack('!I', zlib.crc32(kind + data) & 0xffffffff)

for size in (192, 512):
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            a, b = x / size, y / size
            stem = .29 <= a <= .39 and .24 <= b <= .76
            arm = .38 <= a <= .70 and abs(b - (.51 - (a - .38) * .83)) < .065
            leg = .38 <= a <= .70 and abs(b - (.49 + (a - .38) * .83)) < .065
            rows.extend((196, 239, 115) if stem or arm or leg else (20, 40, 32))
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('!2I5B', size, size, 8, 2, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b'')
    Path(f'apps/web/public/icon-{size}.png').write_bytes(data)
