@AGENTS.md

## 100x skills

- In a cloud session, if the `100x` command is missing, run `.claude/hooks/install-100x.sh` once before using any `/100x` command. Startup hooks do not run in Claude project threads.
- The 100x judge is Claude (Opus, medium effort). The install script sets it as `review.model`; start it with this app's own subagent tool. If no judge is set, or it cannot start, use another Claude model, never another company's.
- Never start another company's model, as a judge or a helper, without asking Dex first, because it can cost money. This overrides the 100x skills, which otherwise prefer a judge from another vendor.
