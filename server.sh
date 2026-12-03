#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
config="$root/ecosystem.config.js"

usage() {
    echo "Usage: bash server.sh {start|stop|restart|status}"
}

if [[ $# -ne 1 ]]; then
    usage >&2
    exit 2
fi

case "$1" in
    -h|--help) usage; exit 0 ;;
    start|stop|restart|status) ;;
    *) usage >&2; exit 2 ;;
esac

if ! command -v pm2 >/dev/null; then
    echo "PM2 is required. Run this as the EGCRM deployment user in WSL or Linux." >&2
    exit 1
fi

case "$1" in
    start|restart)
        if [[ ! -x "$root/backend/venv/bin/uvicorn" ]]; then
            echo "Install the backend dependencies in backend/venv first." >&2
            exit 1
        fi
        if [[ ! -f "$root/frontend/.next/BUILD_ID" || ! -x "$root/frontend/node_modules/.bin/next" ]]; then
            echo "Install and build the frontend first: cd frontend && npm ci && npm run build" >&2
            exit 1
        fi
        if [[ "$1" == start ]]; then
            pm2_args=(start "$config")
        else
            pm2_args=(startOrRestart "$config" --update-env)
        fi
        if [[ ! -f "$root/backend/.env.readiness" ]]; then
            exec pm2 "${pm2_args[@]}"
        fi

        result=0
        pm2 "${pm2_args[@]}" || result=$?
        args=()
        if (( result != 0 )); then
            args+=(--startup-failed)
        fi
        "$root/backend/venv/bin/python" "$root/backend/release_readiness.py" check "${args[@]}" || exit 1
        exit "$result"
        ;;
    stop) exec pm2 stop "$config" ;;
    status) exec pm2 status ;;
esac
