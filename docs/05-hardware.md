# 5. Hardware & Testing on a Mac

## The printer: Speed-X SP-650UL

A 3-inch (80 mm) thermal printer that does **both receipts and labels**, with
**USB and LAN** interfaces. **We use USB.** Two things about it shape the whole
print pipeline.

### Connection: USB

The printer connects over **USB**. We send **raw ESC/POS bytes through the OS
print queue**:

- **macOS:** `lp -o raw -d <queue>`
- **Windows:** winspool with the `RAW` datatype

Same bytes on both platforms; only that one call differs.

A second backend, **Electron silent print of HTML**, handles A4 / A5 warranty
invoices and A4 label sheets on an ordinary printer, if the shop has one.

*(The unit also has a LAN port. We are not using it. Worth knowing only because
the ESC/POS bytes would be identical over TCP 9100, so switching transports
later would be a settings change rather than a rewrite — but the plan is USB.)*

Sending raw bytes **through the OS spooler** rather than grabbing the USB
endpoint directly is a deliberate choice. Talking to the device with libusb
would mean replacing the vendor driver with WinUSB on the shop's Windows
machine — fragile, and it breaks the moment someone reinstalls the printer.
Going through the spooler keeps the normal driver installed while still giving
us full ESC/POS control over cut, alignment, fonts, and the cash drawer.

**Setup on each machine:** install the printer as usual, then pick its queue
from a dropdown in Admin → Hardware, with a **Test print** button beside it.
The selected queue is stored per machine, so the Mac and the shop PC each keep
their own.

**Testing on the Mac:** plug the printer into the Mac and add it in
Printers & Scanners as a **Generic / Raw** queue — printers in this class are
Xprinter-family clones and macOS accepts them as raw queues without a vendor
driver. Then `lp -o raw` sends the same bytes the Windows build will send. Real
hardware, real output, on the development machine.

### It is 80 mm, so that is the default receipt width

At 203 dpi, an 80 mm printer has roughly **72 mm of printable width, about 576
dots** — the standard for this class, to be confirmed on the unit itself. All
receipt templates default to 80 mm; the designer still supports 58 mm in case
a second printer is ever added.

### Label mode needs one probe before Phase 6

The unit prints labels as well as receipts. Printers like this usually switch
into a **TSPL** label mode for gap-sensing and label calibration, while
staying ESC/POS for receipts — but that varies by firmware and must be
confirmed rather than assumed.

**A short probe, worth doing early:**

1. Send an ESC/POS receipt to the raw queue — confirms the primary path.
2. Send a TSPL block (`SIZE`, `GAP`, `BARCODE`, `PRINT`) — if a label comes
   out correctly positioned, the label path is TSPL.
3. If TSPL is not supported, render the label to a monochrome bitmap and send
   it as an ESC/POS raster image (`GS v 0`). This works on effectively any
   printer in this class; the trade-off is that gap sensing may need the label
   height set manually.

Whichever way it lands, it only changes the label backend — the label designer
above it is unaffected.

### Label sizes are constrained by the 80 mm roll

Anything printed on this unit must fit within ~72 mm of width. Practical sizes:
75×50 mm, 50×30 mm, or 40×30 mm two-across, depending on the label stock
bought. **Roll stock has to be gapped label material**, not plain receipt
paper, for the sensor to position correctly.

**A4 sticker sheets** stay in the plan and are unaffected by this printer —
they go to an ordinary inkjet or laser printer, if the shop has one.

### Cash drawer

Drawers open from a kick pulse through the printer's RJ11 port —
`ESC p 0 25 250` in ESC/POS, sent on the same socket as the receipt. If no
drawer is attached the command is harmless, so it can be left enabled.

## Barcode scanner

USB scanners are **keyboard-wedge** devices: they type the barcode and press
Enter. No driver, no SDK, identical on macOS and Windows.

The billing screen keeps a hidden focused input and watches for a burst of
keystrokes faster than a human can type, ending in Enter. That is the entire
integration. It is also how **IMEI scanning** works when selling a handset —
the same input, a longer code.

**Testing on a Mac:** type a barcode quickly and press Enter, or plug the real
scanner into the Mac, where it works with no setup.

## Testing strategy, in order of fidelity

1. **Print preview window** — the receipt rendered on screen at true 80 mm
   width. Catches layout, wrapping, and overflow bugs, which is where most
   receipt problems actually live.
2. **Raw ESC/POS to the real printer from the Mac over USB**, through a Generic
   / Raw CUPS queue. This is the main development loop — actual paper, actual
   cut, actual barcode density.
3. **A Windows VM** (Parallels or UTM) for a pass against the Windows build
   before each release. The bytes are identical; only the spooler call differs,
   so there is little room for the two platforms to diverge.

## Setup checklist for the shop machine

- Install the printer over USB, select its queue in Admin → Hardware, and run
  the test prints for receipt, label, and drawer kick. (If it is ever moved to
  LAN, give it a static IP and change that one setting.)
- Confirm the label roll is gapped label stock and calibrate once.
- Point the backup path at a USB stick that stays in the machine.
- Put the PC on a UPS. SQLite in WAL mode survives a hard power cut; a print
  job in flight does not.
