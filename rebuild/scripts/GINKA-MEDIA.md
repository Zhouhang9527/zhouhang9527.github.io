# Blog voice publication

The ordinary Pages staging command uses the immutable GitHub commit and SHA-256 inventory in
\`ginka-voice-release.json\`. It emits profile URLs pointing at that revision and excludes
voice bytes from the staged site. Existing Pages deployments that used local clips should drop
the tracked \`ginka-pack/voice/\` files from the next deployment commit (not from Git history).
A local-only preview can pass \`--local-voice\`.

To refresh the media branch, build the private pack, stage with \`--local-voice --voice-export <new-directory>\`,
and publish only the exported Ogg files to the dedicated media branch. Update the pinned revision and
hash inventory together; staging refuses to publish profiles that refer to different audio.
The complete raw archive and debug manifest are not site assets.
