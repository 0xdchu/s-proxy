#!/bin/bash
# s-proxy macOS installer (Apple Silicon).
#
#   curl -fsSL https://github.com/0xdchu/s-proxy/releases/latest/download/install.sh | bash
#
# Why this exists: the app is ad-hoc signed but not notarized. A DMG downloaded in a browser
# gets the quarantine flag and macOS then says "s-proxy is damaged". A file fetched with curl
# carries no quarantine flag, so it opens normally. This script downloads the DMG with curl,
# copies the app to /Applications and checks the signature. It never uses sudo.
#
# Options (environment variables):
#   S_PROXY_VERSION=1.6.0      install a specific version instead of the latest
#   S_PROXY_DIR=/some/folder   install there instead of /Applications (used for testing)
set -euo pipefail

REPO="0xdchu/s-proxy"
APP_NAME="s-proxy.app"
DEST_DIR="${S_PROXY_DIR:-/Applications}"

say() { printf '==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = "Darwin" ] || die "this installer is for macOS only (Windows: use the .exe/.msi on the release page)."
[ "$(uname -m)" = "arm64" ] || die "the macOS build is Apple Silicon (arm64) only; this Mac reports $(uname -m)."
[ -d "$DEST_DIR" ] && [ -w "$DEST_DIR" ] || die "cannot write to $DEST_DIR (run as an admin user, or set S_PROXY_DIR)."

VERSION="${S_PROXY_VERSION:-}"
if [ -z "$VERSION" ]; then
  say "Looking up the latest version"
  final_url="$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest")"
  VERSION="${final_url##*/v}"
fi
case "$VERSION" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) die "could not determine the version (got '$VERSION')." ;;
esac

# Is the app itself running? Match only a process whose command line STARTS with the app's binary
# path. An unanchored `pgrep -f` also matched any wrapper whose arguments merely mention the path
# (a terminal tool, `ps | grep`, a script) and refused to install for no reason.
regex_escape() { printf '%s' "$1" | sed -e 's/[][\\.*^$+?(){}|/]/\\&/g'; }
APP_BIN_PREFIX="$(regex_escape "$DEST_DIR/$APP_NAME/Contents/MacOS/")"
if pgrep -f "^${APP_BIN_PREFIX}" >/dev/null 2>&1; then
  die "s-proxy is running. Quit it from the tray icon (Quit), then run this again."
fi

WORK="$(mktemp -d)"
MOUNT="$WORK/mnt"
mkdir -p "$MOUNT"
cleanup() {
  hdiutil detach "$MOUNT" -quiet >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

DMG="$WORK/s-proxy.dmg"
URL="https://github.com/$REPO/releases/download/v$VERSION/s-proxy_${VERSION}_aarch64.dmg"
say "Downloading s-proxy $VERSION"
curl -fL --progress-bar -o "$DMG" "$URL" || die "download failed: $URL"

say "Opening the disk image"
hdiutil attach "$DMG" -nobrowse -readonly -noverify -mountpoint "$MOUNT" -quiet || die "could not open the disk image."
[ -d "$MOUNT/$APP_NAME" ] || die "$APP_NAME not found inside the disk image."

TARGET="$DEST_DIR/$APP_NAME"
if [ -e "$TARGET" ]; then
  say "Replacing the existing $TARGET"
  rm -rf "$TARGET"
fi
say "Copying to $DEST_DIR"
ditto "$MOUNT/$APP_NAME" "$TARGET"

# Belt and braces: curl does not set quarantine, but clear it if some tool did.
xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null || true

say "Checking the signature"
codesign --verify --deep --strict "$TARGET" || die "signature check failed; the app was not installed cleanly."

printf '\ns-proxy %s is installed at %s\n' "$VERSION" "$TARGET"
printf 'Open it from Launchpad, or run:  open "%s"\n' "$TARGET"
