#!/usr/bin/env bash
set -euo pipefail

mkdir -p browser-results
ready() {
  for ((attempt=0; attempt<40; attempt++)); do
    if curl --fail --silent --max-time 2 http://127.0.0.1:8080/actuator/health/readiness | grep -q '"status":"UP"'; then
      return 0
    fi
    sleep 2
  done
  echo 'Disposable backend did not become ready' >&2
  return 1
}
run_group() {
  local name="$1"
  shift
  docker compose -f .peer-backend/compose.yaml restart backend || return
  ready || return
  PLAYWRIGHT_JUNIT_OUTPUT_FILE="$PWD/browser-results/$name.xml" \
    npx playwright test --workers=1 --reporter=line,junit,github "$@"
}

ready
failed=0
run_group legacy e2e/quizhub.spec.ts || failed=1
run_group product e2e/product-expansion.spec.ts || failed=1
run_group candidate e2e/finalization.spec.ts --grep 'catalog filters|teacher imports' || failed=1
run_group autosave e2e/autosave.spec.ts || failed=1
run_group release-auth e2e/release-auth.spec.ts || failed=1
exit "$failed"
