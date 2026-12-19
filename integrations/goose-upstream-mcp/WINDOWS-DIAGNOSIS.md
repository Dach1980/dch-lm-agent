# Windows differential checkpoint

Run [50552959612 / 155985943814](https://github.com/Dach1980/dch-lm-agent/actions/runs/50552959612/job/155985943814) started the verified stock Windows CLI from the already packed ZIP and read the synthetic lesson over DCH STDIO. The first draft failed with `DRAFT_INPUT_OR_RENDER_REJECTED`. The fixture's subsequent 400 was secondary; this was not LM Studio. No Desktop session ran. No ZIP was delivered.

The follow-up distinguishes context-bound edit, browser discovery/launch, SVG, figure insertion, diff, and journal persistence failures using fixed codes. Only these codes are logged or sent to Goose, not input text, absolute paths, browser logs, or credentials. No timeouts were increased. The same unpacked ZIP now runs direct STDIO before stock CLI. A browser discovery failure alone triggers an explicit comparison using the runner's already-installed Edge binary. That comparison is not evidence of a final fix until both runs are checked. An unsuccessful tool call is recorded once instead of being translated into a misleading HTTP 400.

Linux regression: strict TypeScript check, direct SDK test with normal Chromium, bundle test with normal Chromium, and a deliberate missing browser returning `DRAFT_BROWSER_NOT_FOUND` with no saved draft and an identical repeat stopped. Windows diagnostic is pending.

Historic seven-turn limit was confirmed in [the old overlay](https://github.com/Dach1980/dch-lm-agent/blob/425d5a7b748727f22fa2e29297bcadebb7049572/integrations/goose-desktop/runtime-overlay.patch#L89-L118), distinct from the eight-call bridge budget and its 480-second timer. No original live logs establish which limit or error actually stopped the previous session.
