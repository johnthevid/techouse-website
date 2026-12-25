@AGENTS.md

## 100x skills

- In a cloud session, if the `100x` command is missing, run `.claude/hooks/install-100x.sh` once before using any `/100x` command. Startup hooks do not run in Claude project threads.
- Leave the 100x judge model unset. Never start another company's model, as a judge or a helper, without asking Dex first, because it can cost money. This overrides the 100x skills, which otherwise pick one themselves when no judge is set.
