#!/bin/sh
# Validate only the subject from stdin. No output or side effects.
subject=$(sed -n '1p') || exit 1
cr=$(printf '\r')
subject=${subject%"$cr"}
printf '%s\n' "$subject" | LC_ALL=C grep -Eq '^(feat|fix|docs|test|refactor|chore|style)(\([^()[:space:]]+\))?!?:[[:blank:]]+[^[:space:]](.*[^[:space:]])?[[:blank:]]+\[GV-[1-9][0-9]*\]$'
