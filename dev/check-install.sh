#!/bin/bash
# Checks the "is s-proxy running?" guard of scripts/install-macos.sh without installing anything:
# S_PROXY_VERSION=9.9.9 makes the download step fail right after the guard, so
#   "error: s-proxy is running"  = the guard refused,   any other error (download failed) = the guard passed.
# Run: bash dev/check-install.sh   (macOS, needs Xcode command line tools for the tiny test app)
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPT="$HERE/scripts/install-macos.sh"
WORK="$(mktemp -d)"
FAIL=0
cleanup() { [ -n "${PIDS:-}" ] && kill $PIDS 2>/dev/null; rm -rf "$WORK"; }
trap cleanup EXIT

verdict() { # $1 = dest dir -> prints "refused" or "passed"
  if S_PROXY_VERSION=9.9.9 S_PROXY_DIR="$1" bash "$SCRIPT" 2>&1 | grep -q "s-proxy is running"; then echo refused; else echo passed; fi
}
expect() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1 ($3)"; else echo "FAIL $1: expected $2, got $3"; FAIL=1; fi
}
make_app() { # $1 = dest dir: a tiny real executable at <dest>/s-proxy.app/Contents/MacOS/s_proxy
  mkdir -p "$1/s-proxy.app/Contents/MacOS"
  printf '#include <unistd.h>\nint main(){sleep(60);return 0;}\n' > "$WORK/sleeper.c"
  xcrun clang -o "$1/s-proxy.app/Contents/MacOS/s_proxy" "$WORK/sleeper.c" || { echo "need clang"; exit 2; }
}

D="$WORK/dest"; mkdir -p "$D"
expect "nothing running" passed "$(verdict "$D")"

# An unrelated process that only MENTIONS the path (a log viewer, an editor, ps | grep) must not count.
bash -c ': "'"$D"'/s-proxy.app/Contents/MacOS/s_proxy"; sleep 30' & SIB=$!; PIDS="$SIB"; sleep 0.5
expect "unrelated process mentions the path" passed "$(verdict "$D")"
kill $SIB 2>/dev/null; wait $SIB 2>/dev/null; PIDS=""

make_app "$D"; "$D/s-proxy.app/Contents/MacOS/s_proxy" & APP=$!; PIDS="$APP"; sleep 1
expect "the app is really running" refused "$(verdict "$D")"
kill $APP 2>/dev/null; wait $APP 2>/dev/null; PIDS=""
expect "the app has stopped" passed "$(verdict "$D")"

SP="$WORK/x+y (1)"; make_app "$SP"; "$SP/s-proxy.app/Contents/MacOS/s_proxy" & APP=$!; PIDS="$APP"; sleep 1
expect "special characters in the path, app running" refused "$(verdict "$SP")"
kill $APP 2>/dev/null; wait $APP 2>/dev/null; PIDS=""

[ "$FAIL" = 0 ] && echo "all install-guard checks passed" || { echo "SOME CHECKS FAILED"; exit 1; }
