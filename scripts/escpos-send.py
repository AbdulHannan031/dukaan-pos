"""
Sends a rendered receipt to a USB thermal printer as an ESC/POS raster.

The picture the app already previews becomes the bytes the printer receives, so
the driver never gets a say in paper size. That is the whole point: this printer
prints perfectly when spoken to directly, and feeds a blank strip when Windows
hands it a page it does not recognise.

  python3 scripts/escpos-send.py scripts/shots/escpos-receipt.png
"""
import ctypes
import sys

from PIL import Image

VENDOR, PRODUCT = 0x0416, 0x5011
DOTS = 576            # printable width of an 80 mm head at 203 dpi
BAND = 128            # rows per raster command; small enough for every clone
THRESHOLD = 160       # below this is burned black

ESC, GS = b"\x1b", b"\x1d"
INIT = ESC + b"@"
CUT = GS + b"V\x42\x00"


def raster(path: str) -> bytes:
    im = Image.open(path).convert("L")

    # Rendering rounds to whole CSS pixels, so the bitmap can land a dot or two
    # off. Pad or crop to the head's exact width rather than resampling, which
    # would soften the text.
    if im.width != DOTS:
        canvas = Image.new("L", (DOTS, im.height), 255)
        canvas.paste(im.crop((0, 0, min(im.width, DOTS), im.height)), (0, 0))
        im = canvas

    # A hard threshold, not dithering: this is black text on white, and
    # dithering only makes small type look grey and ragged.
    px = im.point(lambda v: 0 if v < THRESHOLD else 255, mode="L").load()

    width_bytes = DOTS // 8
    out = bytearray(INIT)

    for top in range(0, im.height, BAND):
        rows = min(BAND, im.height - top)
        data = bytearray(width_bytes * rows)
        for y in range(rows):
            base = y * width_bytes
            for x in range(DOTS):
                if px[x, top + y] == 0:
                    data[base + (x >> 3)] |= 0x80 >> (x & 7)
        out += (
            GS
            + b"v0\x00"
            + bytes([width_bytes & 0xFF, width_bytes >> 8, rows & 0xFF, rows >> 8])
            + bytes(data)
        )

    out += b"\n\n\n" + CUT
    return bytes(out)


def send(payload: bytes) -> None:
    lib = ctypes.CDLL("/usr/local/lib/libusb-1.0.dylib")

    class DevHandle(ctypes.Structure):
        pass

    lib.libusb_open_device_with_vid_pid.restype = ctypes.POINTER(DevHandle)
    lib.libusb_open_device_with_vid_pid.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint16,
        ctypes.c_uint16,
    ]

    if lib.libusb_init(None) < 0:
        sys.exit("could not start libusb")
    handle = lib.libusb_open_device_with_vid_pid(None, VENDOR, PRODUCT)
    if not handle:
        sys.exit("printer not found")

    lib.libusb_set_auto_detach_kernel_driver(handle, 1)
    if lib.libusb_claim_interface(handle, 0) < 0:
        sys.exit("could not claim the printer")

    sent = 0
    # Bulk endpoints have a limit per transfer; a long receipt goes in chunks.
    for i in range(0, len(payload), 4096):
        chunk = payload[i : i + 4096]
        written = ctypes.c_int(0)
        rc = lib.libusb_bulk_transfer(
            handle, 0x01, chunk, len(chunk), ctypes.byref(written), 10000
        )
        if rc < 0:
            sys.exit(f"transfer failed at byte {i} (libusb error {rc})")
        sent += written.value

    lib.libusb_release_interface(handle, 0)
    lib.libusb_close(handle)
    lib.libusb_exit(None)
    print(f"sent {sent} bytes")


job = raster(sys.argv[1])
print(f"{len(job)} bytes of ESC/POS")
send(job)
